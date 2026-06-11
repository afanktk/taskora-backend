// ═══════════════════════════════════════════════════════════════
//  TASKORA — API Routes
//  POST /api/auth/register
//  POST /api/auth/login
//  GET  /api/tasks
//  POST /api/tasks/:id/complete
//  GET  /api/user/me
//  POST /api/user/daily-bonus
//  POST /api/withdraw/request
//  GET  /api/withdraw/history
//  POST /api/postback/:network       (CPA verified callbacks)
//  GET  /api/admin/*                 (admin routes)
// ═══════════════════════════════════════════════════════════════

const express  = require("express");
const bcrypt   = require("bcryptjs");
const jwt      = require("jsonwebtoken");
const crypto   = require("crypto");
const router   = express.Router();

const { User, Task, Transaction, EarningCycle, WithdrawalRequest, RevenueRecord, FraudLog } = require("../models");
const { authenticate, adminOnly, fraudCheck, verifyPostback, authLimiter, apiLimiter } = require("../middleware");
const {
  creditCoinsToUser,
  recordVerifiedRevenue,
  distributeReferralBonus,
  closeCycleAndComputePayouts,
  startNewCycle,
  runProfitOptimizer,
} = require("../engines/payoutEngine");

const JWT_SECRET   = process.env.JWT_SECRET || "taskora_jwt_secret_change_in_prod";
const JWT_EXPIRES  = "7d";

function makeToken(userId) {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

function generateReferralCode() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

// ═══════════════════════════════════════════════════════════════
//  AUTH ROUTES
// ═══════════════════════════════════════════════════════════════

// POST /api/auth/register
router.post("/auth/register", authLimiter, async (req, res) => {
  try {
    const { name, email, password, referralCode } = req.body;

    if (!name || !email || !password)
      return res.status(400).json({ error: "Name, email and password required" });

    if (password.length < 8)
      return res.status(400).json({ error: "Password must be at least 8 characters" });

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing)
      return res.status(409).json({ error: "Email already registered" });

    const passwordHash = await bcrypt.hash(password, 12);
    const myReferralCode = generateReferralCode();

    // Resolve referrer
    let referrer = null;
    if (referralCode) {
      referrer = await User.findOne({ referralCode: referralCode.toUpperCase() });
    }

    const ip = req.ip || req.connection.remoteAddress;
    const activeCycle = await EarningCycle.findOne({ status: "active" }).sort({ cycleNumber: -1 });

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      referralCode: myReferralCode,
      referredBy: referrer?._id || null,
      currentCycle: activeCycle?._id || null,
      ipAddresses: [ip],
      lastLoginAt: new Date(),
      lastLoginIp: ip,
    });

    // Increment referrer's count
    if (referrer) {
      await User.findByIdAndUpdate(referrer._id, { $inc: { referralCount: 1 } });
    }

    const token = makeToken(user._id);
    res.status(201).json({
      token,
      user: {
        id: user._id, name: user.name, email: user.email,
        coinBalance: 0, level: 1, referralCode: myReferralCode,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Registration failed" });
  }
});

// POST /api/auth/login
router.post("/auth/login", authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ error: "Email and password required" });

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user || !user.passwordHash)
      return res.status(401).json({ error: "Invalid credentials" });

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match)
      return res.status(401).json({ error: "Invalid credentials" });

    if (user.status === "banned")
      return res.status(403).json({ error: "Account banned" });

    const ip = req.ip || req.connection.remoteAddress;
    await User.findByIdAndUpdate(user._id, {
      lastLoginAt: new Date(),
      lastLoginIp: ip,
      $addToSet: { ipAddresses: ip },
    });

    const token = makeToken(user._id);
    res.json({
      token,
      user: {
        id: user._id, name: user.name, email: user.email,
        coinBalance: user.coinBalance, level: user.level, xp: user.xp,
        referralCode: user.referralCode, status: user.status,
      },
    });
  } catch (err) {
    res.status(500).json({ error: "Login failed" });
  }
});

// ═══════════════════════════════════════════════════════════════
//  USER ROUTES
// ═══════════════════════════════════════════════════════════════

// GET /api/user/me
router.get("/user/me", authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select("-passwordHash -deviceFingerprints -ipAddresses");

    const activeCycle = await EarningCycle.findOne({ status: "active" }).sort({ cycleNumber: -1 });
    const daysLeft = activeCycle
      ? Math.max(0, Math.ceil((new Date(activeCycle.endDate) - new Date()) / 86400000))
      : null;

    // Today's coins earned
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const todayAgg = await Transaction.aggregate([
      { $match: { user: user._id, type: "task_reward", status: "verified", createdAt: { $gte: today } } },
      { $group: { _id: null, total: { $sum: "$coins" } } },
    ]);

    res.json({
      user,
      cycle: activeCycle ? {
        number: activeCycle.cycleNumber,
        daysLeft,
        endDate: activeCycle.endDate,
        startDate: activeCycle.startDate,
      } : null,
      todayCoins: todayAgg[0]?.total ?? 0,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch user" });
  }
});

// POST /api/user/daily-bonus
router.post("/user/daily-bonus", authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const now  = new Date();
    const last = user.lastDailyBonus;

    if (last) {
      const hoursSince = (now - new Date(last)) / 3600000;
      if (hoursSince < 22) {
        const nextIn = Math.ceil(22 - hoursSince);
        return res.status(429).json({ error: `Daily bonus resets in ${nextIn} hours` });
      }
    }

    // Streak bonus: +5 coins per streak day, max +50
    const streak    = (user.dailyStreak || 0) + 1;
    const baseCoins = 25;
    const bonus     = Math.min(streak * 5, 50);
    const totalCoins = baseCoins + bonus;

    await creditCoinsToUser({ userId: user._id, coins: totalCoins, type: "daily_bonus" });
    await User.findByIdAndUpdate(user._id, {
      lastDailyBonus: now,
      dailyStreak: streak,
    });

    res.json({ coins: totalCoins, streak, message: `+${totalCoins} coins claimed!` });
  } catch (err) {
    res.status(500).json({ error: "Failed to claim daily bonus" });
  }
});

// GET /api/user/transactions
router.get("/user/transactions", authenticate, async (req, res) => {
  try {
    const page  = parseInt(req.query.page) || 1;
    const limit = 20;
    const txns  = await Transaction.find({ user: req.user._id })
      .populate("task", "title category")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    const total = await Transaction.countDocuments({ user: req.user._id });
    res.json({ transactions: txns, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch transactions" });
  }
});

// ═══════════════════════════════════════════════════════════════
//  TASK ROUTES
// ═══════════════════════════════════════════════════════════════

// GET /api/tasks
router.get("/tasks", authenticate, async (req, res) => {
  try {
    const { category } = req.query;
    const filter = { isActive: true };
    if (category && category !== "all") filter.category = category;

    // Higher-level users see higher-reward tasks
    const minReward = req.user.level >= 5 ? 50 : 0;
    if (minReward > 0) filter.coinReward = { $gte: minReward };

    const tasks = await Task.find(filter)
      .select("-totalRevenue -totalCoinsIssued -roi")
      .sort({ coinReward: -1, badge: 1 });

    res.json({ tasks });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch tasks" });
  }
});

// POST /api/tasks/:id/start  (mark user as attempting — logged for fraud)
router.post("/tasks/:id/start", authenticate, fraudCheck, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task || !task.isActive)
      return res.status(404).json({ error: "Task not found or unavailable" });

    // Daily task limit per user per task
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const alreadyDone = await Transaction.countDocuments({
      user: req.user._id, task: task._id, createdAt: { $gte: today },
    });
    if (alreadyDone >= 1)
      return res.status(409).json({ error: "Task already completed today" });

    res.json({
      taskId: task._id,
      title:  task.title,
      network: task.network,
      networkOfferId: task.networkOfferId,
      message: "Task started — complete the offer on the network to earn coins",
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to start task" });
  }
});

// ═══════════════════════════════════════════════════════════════
//  POSTBACK ROUTES (CPA Network callbacks)
//  These are called by the offerwall/survey networks when a user
//  completes an offer. They carry the user_id and revenue amount.
// ═══════════════════════════════════════════════════════════════

// Generic postback handler
async function handlePostback(req, res, networkName) {
  try {
    const {
      user_id,
      offer_id,
      amount,       // USD revenue for this completion
      transaction_id,
      status,       // some networks send "1" = complete
    } = req.query;

    if (!user_id || !transaction_id)
      return res.status(400).send("Missing required params");

    // Verify user exists
    const user = await User.findById(user_id);
    if (!user || user.status === "banned")
      return res.status(400).send("Invalid user");

    // Find matching task
    const task = await Task.findOne({ networkOfferId: offer_id, network: networkName, isActive: true });

    const revenueUsd = parseFloat(amount) || (task?.revenuePerCompletion ?? 0);
    const coins      = task?.coinReward ?? 10;

    // Record revenue (deduped by transaction_id)
    const revenue = await recordVerifiedRevenue({
      source:      networkName,
      offerId:     offer_id,
      userId:      user._id,
      taskId:      task?._id || null,
      amountUsd:   revenueUsd,
      postbackId:  transaction_id,
      postbackData: req.query,
    });

    if (!revenue) {
      // Duplicate postback
      return res.status(200).send("1"); // networks expect "1" for success
    }

    // Credit coins to user
    await creditCoinsToUser({
      userId:    user._id,
      taskId:    task?._id || null,
      coins,
      type:      "task_reward",
      postbackId: transaction_id,
      revenueUsd,
    });

    // Distribute referral bonus if applicable
    if (user.referredBy) {
      await distributeReferralBonus(user.referredBy, coins);
    }

    console.log(`[Postback:${networkName}] User ${user._id} earned ${coins} coins, $${revenueUsd} revenue`);
    res.status(200).send("1");
  } catch (err) {
    console.error(`[Postback:${networkName}] Error:`, err);
    res.status(500).send("error");
  }
}

router.get("/postback/adgate",   verifyPostback("adgate"),   (req, res) => handlePostback(req, res, "AdGate"));
router.get("/postback/offertoro",verifyPostback("offertoro"),(req, res) => handlePostback(req, res, "OfferToro"));
router.get("/postback/wannads",  verifyPostback("wannads"),  (req, res) => handlePostback(req, res, "Wannads"));
router.get("/postback/cpx",      verifyPostback("cpx"),      (req, res) => handlePostback(req, res, "CPX Research"));
router.get("/postback/pollfish", verifyPostback("pollfish"), (req, res) => handlePostback(req, res, "Pollfish"));

// ═══════════════════════════════════════════════════════════════
//  WITHDRAWAL ROUTES
// ═══════════════════════════════════════════════════════════════

const MIN_WITHDRAW_COINS = 5000;

// POST /api/withdraw/request
router.post("/withdraw/request", authenticate, async (req, res) => {
  try {
    const { method, accountNumber, bankName, coins } = req.body;

    if (!method || !accountNumber)
      return res.status(400).json({ error: "Payment method and account required" });

    const user = await User.findById(req.user._id);

    if (user.coinBalance < MIN_WITHDRAW_COINS)
      return res.status(400).json({
        error: `Minimum ${MIN_WITHDRAW_COINS} coins required. You have ${user.coinBalance}.`,
      });

    const coinsToRedeem = Math.min(parseInt(coins) || user.coinBalance, user.coinBalance);

    // Get active cycle for payout calculation
    const activeCycle = await EarningCycle.findOne({ status: "active" }).sort({ cycleNumber: -1 });
    if (!activeCycle)
      return res.status(400).json({ error: "No active earning cycle found" });

    // Estimate PKR (actual amount calculated at cycle close)
    const estimatedUsd = coinsToRedeem * 0.0003; // rough estimate
    const estimatedPkr = estimatedUsd * (activeCycle.pkrRate ?? 280);

    // Save wallet info for future cycles
    await User.findByIdAndUpdate(user._id, {
      "wallet.method": method,
      "wallet.accountNumber": accountNumber,
    });

    const request = await WithdrawalRequest.create({
      user:          user._id,
      cycle:         activeCycle._id,
      coinsRedeemed: coinsToRedeem,
      pkrAmount:     parseFloat(estimatedPkr.toFixed(2)),
      method,
      accountNumber,
      bankName:      bankName || null,
      status:        "pending",
    });

    res.status(201).json({
      message: "Withdrawal request submitted. Will be processed at end of earning cycle.",
      requestId: request._id,
      estimatedPkr: estimatedPkr.toFixed(2),
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to submit withdrawal request" });
  }
});

// GET /api/withdraw/history
router.get("/withdraw/history", authenticate, async (req, res) => {
  try {
    const requests = await WithdrawalRequest.find({ user: req.user._id })
      .populate("cycle", "cycleNumber startDate endDate")
      .sort({ createdAt: -1 })
      .limit(20);
    res.json({ requests });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch withdrawal history" });
  }
});

// ═══════════════════════════════════════════════════════════════
//  ADMIN ROUTES
// ═══════════════════════════════════════════════════════════════

// GET /api/admin/dashboard
router.get("/admin/dashboard", authenticate, adminOnly, async (req, res) => {
  try {
    const activeCycle = await EarningCycle.findOne({ status: "active" }).sort({ cycleNumber: -1 });

    const [
      totalUsers, activeUsers, bannedUsers,
      totalRevAgg, pendingWithdrawals, pendingCount,
      flaggedUsers, openFraudLogs,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ status: "active" }),
      User.countDocuments({ status: "banned" }),
      RevenueRecord.aggregate([
        { $match: { verified: true, cycle: activeCycle?._id } },
        { $group: { _id: null, total: { $sum: "$amountUsd" } } },
      ]),
      WithdrawalRequest.aggregate([
        { $match: { status: "pending" } },
        { $group: { _id: null, total: { $sum: "$pkrAmount" } } },
      ]),
      WithdrawalRequest.countDocuments({ status: "pending" }),
      User.countDocuments({ fraudScore: { $gte: 70 }, status: "active" }),
      FraudLog.countDocuments({ resolved: false }),
    ]);

    const cycleRevenue    = totalRevAgg[0]?.total ?? 0;
    const payoutPool      = cycleRevenue * ((activeCycle?.payoutPoolPct ?? 60) / 100);
    const platformProfit  = cycleRevenue - payoutPool;

    res.json({
      overview: {
        totalUsers, activeUsers, bannedUsers,
        cycleRevenue: parseFloat(cycleRevenue.toFixed(2)),
        payoutPool:   parseFloat(payoutPool.toFixed(2)),
        platformProfit: parseFloat(platformProfit.toFixed(2)),
        payoutPct:    activeCycle?.payoutPoolPct ?? 60,
      },
      withdrawals: {
        pendingCount,
        pendingAmountPkr: pendingWithdrawals[0]?.total ?? 0,
      },
      fraud: { flaggedUsers, openFraudLogs },
      cycle: activeCycle,
    });
  } catch (err) {
    res.status(500).json({ error: "Dashboard fetch failed" });
  }
});

// GET /api/admin/users
router.get("/admin/users", authenticate, adminOnly, async (req, res) => {
  try {
    const page   = parseInt(req.query.page) || 1;
    const limit  = 25;
    const search = req.query.search;
    const filter = {};
    if (search) filter.$or = [{ name: new RegExp(search, "i") }, { email: new RegExp(search, "i") }];
    if (req.query.status) filter.status = req.query.status;
    if (req.query.flagged === "true") filter.fraudScore = { $gte: 70 };

    const users = await User.find(filter)
      .select("-passwordHash -deviceFingerprints")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    const total = await User.countDocuments(filter);
    res.json({ users, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch users" });
  }
});

// PATCH /api/admin/users/:id/status
router.patch("/admin/users/:id/status", authenticate, adminOnly, async (req, res) => {
  try {
    const { status } = req.body;
    if (!["active", "suspended", "banned"].includes(status))
      return res.status(400).json({ error: "Invalid status" });

    const user = await User.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ message: `User ${status}`, user });
  } catch (err) {
    res.status(500).json({ error: "Status update failed" });
  }
});

// GET /api/admin/withdrawals
router.get("/admin/withdrawals", authenticate, adminOnly, async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    const requests = await WithdrawalRequest.find(filter)
      .populate("user", "name email coinBalance")
      .populate("cycle", "cycleNumber")
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({ requests });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch withdrawals" });
  }
});

// PATCH /api/admin/withdrawals/:id/approve
router.patch("/admin/withdrawals/:id/approve", authenticate, adminOnly, async (req, res) => {
  try {
    const { transactionRef } = req.body;
    const request = await WithdrawalRequest.findByIdAndUpdate(
      req.params.id,
      {
        status:         "paid",
        approvedBy:     req.user._id,
        approvedAt:     new Date(),
        paidAt:         new Date(),
        transactionRef: transactionRef || null,
        adminNote:      req.body.note || null,
      },
      { new: true }
    ).populate("user", "name email");

    if (!request) return res.status(404).json({ error: "Request not found" });
    res.json({ message: "Withdrawal approved and marked paid", request });
  } catch (err) {
    res.status(500).json({ error: "Approval failed" });
  }
});

// PATCH /api/admin/withdrawals/:id/reject
router.patch("/admin/withdrawals/:id/reject", authenticate, adminOnly, async (req, res) => {
  try {
    const request = await WithdrawalRequest.findByIdAndUpdate(
      req.params.id,
      { status: "rejected", adminNote: req.body.reason || "Rejected by admin", rejectedAt: new Date() },
      { new: true }
    );
    if (!request) return res.status(404).json({ error: "Request not found" });
    // Refund coins
    await User.findByIdAndUpdate(request.user, { $inc: { coinBalance: request.coinsRedeemed } });
    res.json({ message: "Withdrawal rejected — coins refunded", request });
  } catch (err) {
    res.status(500).json({ error: "Rejection failed" });
  }
});

// GET /api/admin/tasks
router.get("/admin/tasks", authenticate, adminOnly, async (req, res) => {
  try {
    const tasks = await Task.find().sort({ roi: -1, totalRevenue: -1 });
    res.json({ tasks });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch tasks" });
  }
});

// PATCH /api/admin/tasks/:id
router.patch("/admin/tasks/:id", authenticate, adminOnly, async (req, res) => {
  try {
    const allowed = ["coinReward", "isActive", "revenuePerCompletion", "profitMarginPct", "dailyLimit"];
    const update  = {};
    allowed.forEach((k) => { if (req.body[k] !== undefined) update[k] = req.body[k]; });

    const task = await Task.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!task) return res.status(404).json({ error: "Task not found" });
    res.json({ task });
  } catch (err) {
    res.status(500).json({ error: "Task update failed" });
  }
});

// POST /api/admin/cycle/close
router.post("/admin/cycle/close", authenticate, adminOnly, async (req, res) => {
  try {
    const { cycleId, payoutPct } = req.body;
    const result = await closeCycleAndComputePayouts(cycleId, payoutPct);
    res.json({ message: "Cycle closed", result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/cycle/start
router.post("/admin/cycle/start", authenticate, adminOnly, async (req, res) => {
  try {
    const { durationDays, payoutPoolPct, pkrRate } = req.body;
    const cycle = await startNewCycle(durationDays, payoutPoolPct, pkrRate);
    res.status(201).json({ cycle });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/optimizer/run
router.post("/admin/optimizer/run", authenticate, adminOnly, async (req, res) => {
  try {
    const results = await runProfitOptimizer();
    res.json({ message: "Optimizer complete", results });
  } catch (err) {
    res.status(500).json({ error: "Optimizer failed" });
  }
});

// GET /api/admin/fraud-logs
router.get("/admin/fraud-logs", authenticate, adminOnly, async (req, res) => {
  try {
    const logs = await FraudLog.find({ resolved: false })
      .populate("user", "name email fraudScore status")
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ logs });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch fraud logs" });
  }
});

// PATCH /api/admin/fraud-logs/:id/resolve
router.patch("/admin/fraud-logs/:id/resolve", authenticate, adminOnly, async (req, res) => {
  try {
    const log = await FraudLog.findByIdAndUpdate(req.params.id, {
      resolved: true, resolvedBy: req.user._id, resolvedAt: new Date(),
    }, { new: true });
    res.json({ log });
  } catch (err) {
    res.status(500).json({ error: "Resolve failed" });
  }
});

module.exports = router;
