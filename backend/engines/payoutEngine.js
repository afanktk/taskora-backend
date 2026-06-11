// ═══════════════════════════════════════════════════════════════
//  TASKORA — Payout Calculation Engine
//
//  Formula:
//    Total Revenue (R)  = verified revenue from all sources
//    Payout Pool (P)    = MAX 60% of R  (admin-adjustable, never > 60%)
//    Platform Profit    = MIN 40% of R  (guaranteed)
//
//    User Payout = (User Coins ÷ Total Cycle Coins) × Payout Pool
//
//  This engine:
//    1. Closes an earning cycle
//    2. Aggregates verified revenue for that cycle
//    3. Calculates each user's proportional share
//    4. Writes payout records to EarningCycle.payouts[]
//    5. Creates WithdrawalRequest stubs pending admin approval
//    6. Starts the next cycle
//
//  Profit Optimization Engine (auto-adjusts task coin rewards):
//    - High-ROI tasks: increase coin reward slightly (engagement)
//    - Low-ROI tasks: reduce coin reward or disable
//    - Target: every coin issued costs ≤ 60% of the revenue it generates
// ═══════════════════════════════════════════════════════════════

const {
  EarningCycle,
  Transaction,
  RevenueRecord,
  User,
  Task,
  WithdrawalRequest,
} = require("../models");

const MAX_PAYOUT_PCT = 60;   // platform can NEVER pay more than 60%
const MIN_PROFIT_PCT = 40;   // guaranteed floor

// ─── CLOSE CYCLE & COMPUTE PAYOUTS ───────────────────────────────
async function closeCycleAndComputePayouts(cycleId, adminOverridePct = null) {
  const cycle = await EarningCycle.findById(cycleId);
  if (!cycle) throw new Error("Cycle not found");
  if (cycle.status !== "active") throw new Error("Cycle is not active");

  console.log(`[PayoutEngine] Closing cycle #${cycle.cycleNumber}...`);
  await EarningCycle.findByIdAndUpdate(cycleId, { status: "calculating" });

  // ── Step 1: Sum verified revenue for this cycle ────────────────
  const revenueAgg = await RevenueRecord.aggregate([
    { $match: { cycle: cycle._id, verified: true } },
    { $group: { _id: null, total: { $sum: "$amountUsd" } } },
  ]);
  const totalRevenueUsd = revenueAgg[0]?.total ?? 0;

  if (totalRevenueUsd === 0) {
    console.warn("[PayoutEngine] Zero revenue for cycle — no payouts issued.");
    await EarningCycle.findByIdAndUpdate(cycleId, {
      status: "completed",
      totalRevenueUsd: 0,
      payoutPoolUsd: 0,
      platformProfitUsd: 0,
      completedAt: new Date(),
    });
    return { totalRevenueUsd: 0, payoutPoolUsd: 0, payouts: [] };
  }

  // ── Step 2: Calculate payout pool ─────────────────────────────
  const payoutPct   = Math.min(
    adminOverridePct ?? cycle.payoutPoolPct,
    MAX_PAYOUT_PCT
  );
  const payoutPoolUsd      = totalRevenueUsd * (payoutPct / 100);
  const platformProfitUsd  = totalRevenueUsd - payoutPoolUsd;
  const pkrRate            = cycle.pkrRate;  // set at cycle start from live rate

  console.log(`[PayoutEngine] Revenue: $${totalRevenueUsd.toFixed(2)}`);
  console.log(`[PayoutEngine] Payout pool (${payoutPct}%): $${payoutPoolUsd.toFixed(2)}`);
  console.log(`[PayoutEngine] Platform profit: $${platformProfitUsd.toFixed(2)}`);

  // ── Step 3: Aggregate verified coins per user for this cycle ──
  const userCoinAgg = await Transaction.aggregate([
    {
      $match: {
        cycle: cycle._id,
        status: "verified",
        type: { $in: ["task_reward", "referral_bonus", "daily_bonus"] },
      },
    },
    {
      $group: {
        _id: "$user",
        totalCoins: { $sum: "$coins" },
      },
    },
  ]);

  const totalCoinsInCycle = userCoinAgg.reduce((s, u) => s + u.totalCoins, 0);

  if (totalCoinsInCycle === 0) {
    console.warn("[PayoutEngine] No coins issued this cycle.");
    await EarningCycle.findByIdAndUpdate(cycleId, {
      status: "completed",
      totalRevenueUsd,
      payoutPoolUsd: 0,
      platformProfitUsd: totalRevenueUsd,
      totalCoinsInCycle: 0,
      completedAt: new Date(),
    });
    return { totalRevenueUsd, payoutPoolUsd: 0, payouts: [] };
  }

  // ── Step 4: Compute per-user payouts ──────────────────────────
  const payoutRecords = [];
  const withdrawalRequests = [];

  for (const entry of userCoinAgg) {
    const shareRatio = entry.totalCoins / totalCoinsInCycle;
    const usdAmount  = payoutPoolUsd * shareRatio;
    const pkrAmount  = usdAmount * pkrRate;

    // Only process if PKR amount is meaningful (≥ PKR 50)
    if (pkrAmount < 50) continue;

    const user = await User.findById(entry._id);
    if (!user || user.status === "banned") continue;

    payoutRecords.push({
      user:       entry._id,
      coins:      entry.totalCoins,
      shareRatio: shareRatio,
      usdAmount:  parseFloat(usdAmount.toFixed(4)),
      pkrAmount:  parseFloat(pkrAmount.toFixed(2)),
      status:     "pending",
    });

    // Create withdrawal request stub (user still needs to submit payment details)
    if (user.wallet?.accountNumber) {
      withdrawalRequests.push({
        user:           entry._id,
        cycle:          cycleId,
        coinsRedeemed:  entry.totalCoins,
        pkrAmount:      parseFloat(pkrAmount.toFixed(2)),
        method:         user.wallet.method || "jazzcash",
        accountNumber:  user.wallet.accountNumber,
        status:         "pending",
      });
    }

    // Deduct coins from user balance (they're now "converted")
    await User.findByIdAndUpdate(entry._id, {
      $inc: { coinBalance: -entry.totalCoins, lifetimePaid: pkrAmount },
    });
  }

  // ── Step 5: Save payout data to cycle ─────────────────────────
  await EarningCycle.findByIdAndUpdate(cycleId, {
    status: "completed",
    totalRevenueUsd,
    payoutPoolUsd:     parseFloat(payoutPoolUsd.toFixed(4)),
    payoutPoolPct:     payoutPct,
    platformProfitUsd: parseFloat(platformProfitUsd.toFixed(4)),
    totalCoinsInCycle,
    payouts: payoutRecords,
    completedAt: new Date(),
  });

  // ── Step 6: Bulk-create withdrawal requests ────────────────────
  if (withdrawalRequests.length > 0) {
    await WithdrawalRequest.insertMany(withdrawalRequests);
  }

  // ── Step 7: Start next cycle ───────────────────────────────────
  await startNewCycle(cycle.durationDays, cycle.payoutPoolPct, pkrRate);

  console.log(`[PayoutEngine] Cycle #${cycle.cycleNumber} complete. ${payoutRecords.length} payouts queued.`);
  return {
    totalRevenueUsd,
    payoutPoolUsd,
    platformProfitUsd,
    totalCoinsInCycle,
    payoutCount: payoutRecords.length,
    payouts: payoutRecords,
  };
}

// ─── START NEW CYCLE ──────────────────────────────────────────────
async function startNewCycle(durationDays = 30, payoutPoolPct = 60, pkrRate = 280) {
  const lastCycle = await EarningCycle.findOne().sort({ cycleNumber: -1 });
  const nextNum   = (lastCycle?.cycleNumber ?? 0) + 1;
  const start     = new Date();
  const end       = new Date(start.getTime() + durationDays * 24 * 60 * 60 * 1000);

  const newCycle = await EarningCycle.create({
    cycleNumber: nextNum,
    durationDays,
    startDate: start,
    endDate: end,
    status: "active",
    payoutPoolPct,
    pkrRate,
  });

  console.log(`[PayoutEngine] New cycle #${nextNum} started. Ends: ${end.toISOString()}`);
  return newCycle;
}

// ─── PROFIT OPTIMIZATION ENGINE ───────────────────────────────────
// Runs periodically (e.g., daily via cron) to auto-adjust task coin rewards
async function runProfitOptimizer() {
  const tasks = await Task.find({ isActive: true });
  const results = [];

  for (const task of tasks) {
    if (task.totalCompletions === 0) continue;

    // Revenue earned per coin issued
    const revenuePerCoin = task.totalRevenue / Math.max(task.totalCoinsIssued, 1);

    // Cost per coin in USD (based on max 60% payout rule)
    // Each coin's "cost" = (its share of payout pool at cycle end)
    // For optimization: if revenue/coin > threshold → task is profitable
    const PROFIT_THRESHOLD = 0.002; // $0.002 per coin minimum ROI

    let update = {};

    if (revenuePerCoin < PROFIT_THRESHOLD * 0.5) {
      // Very low ROI — disable task
      update = { isActive: false };
      results.push({ task: task._id, action: "disabled", roi: revenuePerCoin });
    } else if (revenuePerCoin < PROFIT_THRESHOLD) {
      // Low ROI — reduce coin reward by 20%
      const newReward = Math.max(1, Math.floor(task.coinReward * 0.8));
      update = { coinReward: newReward };
      results.push({ task: task._id, action: "reduced", from: task.coinReward, to: newReward });
    } else if (revenuePerCoin > PROFIT_THRESHOLD * 3) {
      // High ROI — can increase reward by 15% to drive more completions
      const newReward = Math.ceil(task.coinReward * 1.15);
      update = { coinReward: newReward };
      results.push({ task: task._id, action: "increased", from: task.coinReward, to: newReward });
    }

    // Recalculate ROI field
    update.roi = parseFloat(revenuePerCoin.toFixed(6));

    if (Object.keys(update).length > 0) {
      await Task.findByIdAndUpdate(task._id, update);
    }
  }

  console.log(`[ProfitOptimizer] Processed ${tasks.length} tasks. ${results.length} adjusted.`);
  return results;
}

// ─── REVENUE INGESTION (from postbacks) ───────────────────────────
async function recordVerifiedRevenue({ source, offerId, userId, taskId, amountUsd, postbackId, postbackData }) {
  // Prevent duplicate postbacks
  const existing = await RevenueRecord.findOne({ postbackId });
  if (existing) {
    console.warn(`[Revenue] Duplicate postback ignored: ${postbackId}`);
    return null;
  }

  const activeCycle = await EarningCycle.findOne({ status: "active" }).sort({ cycleNumber: -1 });

  const record = await RevenueRecord.create({
    source,
    offerId,
    user:      userId  || null,
    task:      taskId  || null,
    cycle:     activeCycle?._id || null,
    amountUsd,
    postbackId,
    postbackData,
    verified:  true,
    verifiedAt: new Date(),
    fraudCheckPassed: true,
  });

  // Update task revenue analytics
  if (taskId) {
    await Task.findByIdAndUpdate(taskId, {
      $inc: { totalRevenue: amountUsd, totalCompletions: 1 },
    });
  }

  return record;
}

// ─── CREDIT VERIFIED COINS TO USER ───────────────────────────────
async function creditCoinsToUser({ userId, taskId, coins, type = "task_reward", postbackId, revenueUsd = 0 }) {
  const activeCycle = await EarningCycle.findOne({ status: "active" }).sort({ cycleNumber: -1 });

  const txn = await Transaction.create({
    user:      userId,
    task:      taskId || null,
    cycle:     activeCycle?._id || null,
    type,
    coins,
    status:    "verified",
    postbackId,
    revenueUsd,
    verifiedAt: new Date(),
  });

  await User.findByIdAndUpdate(userId, {
    $inc: { coinBalance: coins, totalCoinsEarned: coins },
  });

  // Update task coin issuance stats
  if (taskId) {
    await Task.findByIdAndUpdate(taskId, {
      $inc: { totalCoinsIssued: coins },
    });
  }

  // Handle XP and leveling
  await updateUserXP(userId, coins);

  return txn;
}

// ─── XP & LEVEL SYSTEM ───────────────────────────────────────────
async function updateUserXP(userId, coinsEarned) {
  const user   = await User.findById(userId);
  const xpGain = Math.floor(coinsEarned / 10);       // 10 coins = 1 XP
  let newXp    = user.xp + xpGain;
  let newLevel = user.level;

  while (newXp >= 100) {
    newXp -= 100;
    newLevel += 1;
  }

  await User.findByIdAndUpdate(userId, { xp: newXp, level: newLevel });
}

// ─── REFERRAL BONUS DISTRIBUTION ─────────────────────────────────
async function distributeReferralBonus(referrerId, referreeCoinsEarned) {
  const referrer = await User.findById(referrerId);
  if (!referrer) return;

  // Bonus rate: 5% at level 1-5, 7% at 6-10, 10% at 11+
  const bonusRate = referrer.level >= 11 ? 0.10 : referrer.level >= 6 ? 0.07 : 0.05;
  const bonusCoins = Math.floor(referreeCoinsEarned * bonusRate);

  if (bonusCoins < 1) return;

  await creditCoinsToUser({
    userId:  referrerId,
    coins:   bonusCoins,
    type:    "referral_bonus",
    revenueUsd: 0,   // referral bonus is from platform profit, not extra revenue
  });

  await User.findByIdAndUpdate(referrerId, {
    $inc: { referralBonusCoins: bonusCoins },
  });
}

module.exports = {
  closeCycleAndComputePayouts,
  startNewCycle,
  runProfitOptimizer,
  recordVerifiedRevenue,
  creditCoinsToUser,
  distributeReferralBonus,
  updateUserXP,
  MAX_PAYOUT_PCT,
  MIN_PROFIT_PCT,
};
