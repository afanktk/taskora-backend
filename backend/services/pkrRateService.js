// ═══════════════════════════════════════════════════════════════
//  TASKORA — PKR Auto Rate Updater
//  File: backend/services/pkrRateService.js
//
//  Fetches live USD→PKR rate from Open Exchange Rates API
//  (free tier: 1000 requests/month)
//
//  Install: npm install axios (already in package.json)
//
//  Sign up free at: https://openexchangerates.org
//  Add to .env: EXCHANGE_RATE_API_KEY=your_key_here
//
//  Called by:
//    1. Cron job in server.js (daily at 6 AM)
//    2. Admin when starting a new cycle
//    3. Admin when closing a cycle
// ═══════════════════════════════════════════════════════════════

const axios   = require("axios");
const { EarningCycle } = require("../models");

// ─── Fallback rate if API fails ───────────────────────────────
const FALLBACK_PKR_RATE = 278;

// ─── Rate cache (in-memory, survives restarts via DB) ─────────
let cachedRate      = null;
let cachedAt        = null;
const CACHE_TTL_MS  = 6 * 60 * 60 * 1000; // 6 hours

// ─── Fetch live USD → PKR rate ────────────────────────────────
async function fetchLivePkrRate() {
  // Return cached rate if still fresh
  if (cachedRate && cachedAt && Date.now() - cachedAt < CACHE_TTL_MS) {
    console.log(`[PKRRate] Using cached rate: ${cachedRate} PKR/USD`);
    return cachedRate;
  }

  const apiKey = process.env.EXCHANGE_RATE_API_KEY;

  // Strategy 1: Open Exchange Rates (recommended — free tier)
  if (apiKey) {
    try {
      const res = await axios.get(
        `https://openexchangerates.org/api/latest.json?app_id=${apiKey}&symbols=PKR`,
        { timeout: 5000 }
      );
      const rate = res.data?.rates?.PKR;
      if (rate && rate > 100) {
        cachedRate = Math.round(rate);
        cachedAt   = Date.now();
        console.log(`[PKRRate] Live rate fetched: ${cachedRate} PKR/USD`);
        return cachedRate;
      }
    } catch (err) {
      console.warn("[PKRRate] Open Exchange Rates API failed:", err.message);
    }
  }

  // Strategy 2: ExchangeRate-API (free, no key needed for basic)
  try {
    const res = await axios.get(
      "https://open.er-api.com/v6/latest/USD",
      { timeout: 5000 }
    );
    const rate = res.data?.rates?.PKR;
    if (rate && rate > 100) {
      cachedRate = Math.round(rate);
      cachedAt   = Date.now();
      console.log(`[PKRRate] Fallback rate fetched: ${cachedRate} PKR/USD`);
      return cachedRate;
    }
  } catch (err) {
    console.warn("[PKRRate] ExchangeRate-API failed:", err.message);
  }

  // Strategy 3: Use last known rate from active cycle
  try {
    const cycle = await EarningCycle.findOne({ status: "active" }).sort({ cycleNumber: -1 });
    if (cycle?.pkrRate && cycle.pkrRate > 100) {
      console.log(`[PKRRate] Using cycle rate: ${cycle.pkrRate} PKR/USD`);
      return cycle.pkrRate;
    }
  } catch {
    // ignore
  }

  // Final fallback
  console.warn(`[PKRRate] All sources failed — using hardcoded fallback: ${FALLBACK_PKR_RATE}`);
  return FALLBACK_PKR_RATE;
}

// ─── Update active cycle with latest PKR rate ─────────────────
async function updateActiveCyclePkrRate() {
  try {
    const rate  = await fetchLivePkrRate();
    const cycle = await EarningCycle.findOne({ status: "active" }).sort({ cycleNumber: -1 });

    if (!cycle) {
      console.log("[PKRRate] No active cycle to update");
      return rate;
    }

    const oldRate = cycle.pkrRate;
    await EarningCycle.findByIdAndUpdate(cycle._id, { pkrRate: rate });

    if (oldRate !== rate) {
      console.log(`[PKRRate] Cycle #${cycle.cycleNumber} rate updated: ${oldRate} → ${rate} PKR/USD`);
    }

    return rate;
  } catch (err) {
    console.error("[PKRRate] Update failed:", err.message);
    return FALLBACK_PKR_RATE;
  }
}

// ─── Get current rate (for use in payout calculations) ────────
async function getCurrentPkrRate() {
  return fetchLivePkrRate();
}

// ─── Admin API: GET /api/admin/pkr-rate ───────────────────────
// Add this route to routes/index.js:
/*
  const { getCurrentPkrRate, updateActiveCyclePkrRate } = require("../services/pkrRateService");

  // GET /api/admin/pkr-rate
  router.get("/admin/pkr-rate", authenticate, adminOnly, async (req, res) => {
    try {
      const rate = await getCurrentPkrRate();
      res.json({ rate, source: "live", updatedAt: new Date() });
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch rate" });
    }
  });

  // POST /api/admin/pkr-rate/refresh
  router.post("/admin/pkr-rate/refresh", authenticate, adminOnly, async (req, res) => {
    try {
      const rate = await updateActiveCyclePkrRate();
      res.json({ rate, message: "PKR rate updated in active cycle" });
    } catch (err) {
      res.status(500).json({ error: "Rate refresh failed" });
    }
  });
*/

// ─── Add to server.js cron jobs ───────────────────────────────
/*
  const { updateActiveCyclePkrRate } = require("./services/pkrRateService");

  // Update PKR rate daily at 6 AM
  cron.schedule("0 6 * * *", async () => {
    console.log("[Cron] Updating PKR exchange rate...");
    await updateActiveCyclePkrRate();
  });

  // Also update on server startup
  updateActiveCyclePkrRate().catch(console.error);
*/

// ─── Update payout engine to use live rate ────────────────────
/*
  In engines/payoutEngine.js, inside closeCycleAndComputePayouts():

  // Replace hardcoded pkrRate with:
  const { getCurrentPkrRate } = require("../services/pkrRateService");
  const pkrRate = cycle.pkrRate || await getCurrentPkrRate();
*/

module.exports = {
  fetchLivePkrRate,
  updateActiveCyclePkrRate,
  getCurrentPkrRate,
  FALLBACK_PKR_RATE,
};
