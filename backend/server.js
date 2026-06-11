// ═══════════════════════════════════════════════════════════════
//  TASKORA — Server Entry Point (server.js)
//  Run: node server.js
//  Env: see .env.example
// ═══════════════════════════════════════════════════════════════

require("dotenv").config();
const express    = require("express");
const mongoose   = require("mongoose");
const cors       = require("cors");
const helmet     = require("helmet");
const morgan     = require("morgan");
const cron       = require("node-cron");

const routes              = require("./routes");
const { apiLimiter }      = require("./middleware");
const { runProfitOptimizer, startNewCycle, closeCycleAndComputePayouts } = require("./engines/payoutEngine");
const { EarningCycle }    = require("./models");

const app  = express();
const PORT = process.env.PORT || 5000;

// ── Security & parsing ────────────────────────────────────────────
app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000",
  credentials: true,
}));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan("combined"));

// ── Rate limiting ─────────────────────────────────────────────────
app.use("/api/", apiLimiter);

// ── Routes ────────────────────────────────────────────────────────
app.use("/api", routes);

// ── Health check ──────────────────────────────────────────────────
app.get("/health", (_, res) => res.json({ status: "ok", ts: new Date().toISOString() }));

// ── 404 ───────────────────────────────────────────────────────────
app.use((_, res) => res.status(404).json({ error: "Route not found" }));

// ── Global error handler ──────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: "Internal server error" });
});

// ── Database connection ───────────────────────────────────────────
async function connectDB() {
  const uri = process.env.MONGODB_URI || "mongodb://localhost:27017/taskora";
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  console.log("✅ MongoDB connected:", uri);
}

// ── Cron Jobs ─────────────────────────────────────────────────────
function initCronJobs() {
  // Run profit optimizer every day at 3 AM
  cron.schedule("0 3 * * *", async () => {
    console.log("[Cron] Running profit optimizer...");
    await runProfitOptimizer();
  });

  // Auto-close cycles that have passed their end date (check hourly)
  cron.schedule("0 * * * *", async () => {
    const overdueCycle = await EarningCycle.findOne({
      status: "active",
      endDate: { $lte: new Date() },
    }).sort({ cycleNumber: -1 });

    if (overdueCycle) {
      console.log(`[Cron] Auto-closing overdue cycle #${overdueCycle.cycleNumber}`);
      await closeCycleAndComputePayouts(overdueCycle._id);
    }
  });

  // Reset task daily counts at midnight
  cron.schedule("0 0 * * *", async () => {
    const { Task } = require("./models");
    await Task.updateMany({}, { todayCount: 0 });
    console.log("[Cron] Task daily counters reset");
  });

  console.log("✅ Cron jobs initialized");
}

// ── Startup ───────────────────────────────────────────────────────
async function start() {
  try {
    await connectDB();

    // Ensure there's always an active cycle
    const activeCycle = await EarningCycle.findOne({ status: "active" });
    if (!activeCycle) {
      console.log("[Startup] No active cycle found — creating first cycle...");
      await startNewCycle(30, 60, 280);
    }

    initCronJobs();

    app.listen(PORT, () => {
      console.log(`🚀 Taskora server running on port ${PORT}`);
      console.log(`   API: http://localhost:${PORT}/api`);
      console.log(`   Health: http://localhost:${PORT}/health`);
    });
  } catch (err) {
    console.error("❌ Startup failed:", err);
    process.exit(1);
  }
}

start();
