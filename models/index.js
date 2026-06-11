// ═══════════════════════════════════════════════════════════════
//  TASKORA — MongoDB Schemas (Mongoose)
//  Collections: User, Task, Transaction, WithdrawalRequest,
//               EarningCycle, FraudLog, RevenueRecord
// ═══════════════════════════════════════════════════════════════

const mongoose = require("mongoose");
const { Schema } = mongoose;

// ── 1. USER ──────────────────────────────────────────────────────
const UserSchema = new Schema(
  {
    name:          { type: String, required: true, trim: true },
    email:         { type: String, required: true, unique: true, lowercase: true },
    passwordHash:  { type: String },                      // null for Google OAuth users
    googleId:      { type: String, default: null },

    // Coins & earnings
    coinBalance:   { type: Number, default: 0, min: 0 },
    totalCoinsEarned: { type: Number, default: 0 },
    lifetimePaid:  { type: Number, default: 0 },          // PKR paid historically

    // Level / XP system
    level:         { type: Number, default: 1 },
    xp:            { type: Number, default: 0 },          // 0-100 per level

    // Daily bonus
    lastDailyBonus: { type: Date, default: null },
    dailyStreak:   { type: Number, default: 0 },

    // Referral
    referralCode:  { type: String, unique: true },        // generated on register
    referredBy:    { type: Schema.Types.ObjectId, ref: "User", default: null },
    referralCount: { type: Number, default: 0 },
    referralBonusCoins: { type: Number, default: 0 },

    // Current earning cycle ref
    currentCycle:  { type: Schema.Types.ObjectId, ref: "EarningCycle", default: null },

    // Account status
    status:        { type: String, enum: ["active", "suspended", "banned"], default: "active" },
    role:          { type: String, enum: ["user", "admin"], default: "user" },

    // Fraud / risk
    fraudScore:    { type: Number, default: 0 },          // 0-100; >70 = auto-flag
    ipAddresses:   [{ type: String }],
    deviceFingerprints: [{ type: String }],
    vpnDetected:   { type: Boolean, default: false },
    flaggedAt:     { type: Date, default: null },

    // Withdrawal wallet
    wallet: {
      method: { type: String, enum: ["jazzcash", "easypaisa", "bank", ""], default: "" },
      accountNumber: { type: String, default: "" },
    },

    emailVerified: { type: Boolean, default: false },
    lastLoginAt:   { type: Date, default: null },
    lastLoginIp:   { type: String, default: null },
  },
  { timestamps: true }
);

UserSchema.index({ email: 1 });
UserSchema.index({ referralCode: 1 });
UserSchema.index({ fraudScore: -1 });


// ── 2. TASK ───────────────────────────────────────────────────────
const TaskSchema = new Schema(
  {
    title:       { type: String, required: true },
    description: { type: String },
    category:    { type: String, enum: ["ads", "surveys", "offers"], required: true },
    network:     { type: String, required: true },        // "AdGate", "CPX Research", etc.
    networkOfferId: { type: String },                     // external offer ID from network
    badge:       { type: String, enum: ["Easy", "Hot", "High", "Top"], default: "Easy" },

    // Coin reward — dynamic, set by admin or profit optimizer
    coinReward:  { type: Number, required: true, min: 0 },

    // Revenue this task generates per completion (USD) — from network postback
    revenuePerCompletion: { type: Number, default: 0 },

    // Profit margin for this task
    profitMarginPct: { type: Number, default: 40 },       // admin sets, default 40%

    estimatedDuration: { type: String, default: "2m" },   // display string

    // Availability
    isActive:    { type: Boolean, default: true },
    dailyLimit:  { type: Number, default: 500 },          // max completions/day
    todayCount:  { type: Number, default: 0 },

    // Analytics
    totalCompletions: { type: Number, default: 0 },
    totalRevenue:     { type: Number, default: 0 },       // USD
    totalCoinsIssued: { type: Number, default: 0 },
    roi:              { type: Number, default: 0 },       // revenuePerCompletion / coinCost

    requiresVerification: { type: Boolean, default: true },
  },
  { timestamps: true }
);

TaskSchema.index({ category: 1, isActive: 1 });
TaskSchema.index({ roi: -1 });


// ── 3. TRANSACTION (coin ledger) ─────────────────────────────────
const TransactionSchema = new Schema(
  {
    user:        { type: Schema.Types.ObjectId, ref: "User", required: true },
    task:        { type: Schema.Types.ObjectId, ref: "Task", default: null },
    cycle:       { type: Schema.Types.ObjectId, ref: "EarningCycle", default: null },

    type: {
      type: String,
      enum: ["task_reward", "referral_bonus", "daily_bonus", "payout", "penalty", "admin_credit"],
      required: true,
    },

    coins:       { type: Number, required: true },        // positive = credit, negative = debit
    status:      { type: String, enum: ["pending", "verified", "rejected"], default: "pending" },

    // CPA postback data
    postbackId:  { type: String, default: null },         // from network
    postbackRaw: { type: Schema.Types.Mixed, default: null },

    // Revenue credited to platform from this transaction (USD)
    revenueUsd:  { type: Number, default: 0 },

    meta:        { type: Schema.Types.Mixed, default: {} },
    verifiedAt:  { type: Date, default: null },
    rejectedAt:  { type: Date, default: null },
    rejectionReason: { type: String, default: null },
  },
  { timestamps: true }
);

TransactionSchema.index({ user: 1, status: 1 });
TransactionSchema.index({ postbackId: 1 });
TransactionSchema.index({ createdAt: -1 });


// ── 4. EARNING CYCLE ──────────────────────────────────────────────
// One cycle record per period (30/60/90 days). All users share the same cycle.
const EarningCycleSchema = new Schema(
  {
    cycleNumber:  { type: Number, required: true, unique: true },
    durationDays: { type: Number, default: 30 },
    startDate:    { type: Date, required: true },
    endDate:      { type: Date, required: true },

    status:       { type: String, enum: ["active", "calculating", "completed"], default: "active" },

    // Revenue & payout (filled at end of cycle)
    totalRevenueUsd:  { type: Number, default: 0 },
    payoutPoolUsd:    { type: Number, default: 0 },       // MAX 60% of revenue
    payoutPoolPct:    { type: Number, default: 60 },      // admin can lower this
    platformProfitUsd:{ type: Number, default: 0 },

    // Coin totals at snapshot
    totalCoinsInCycle: { type: Number, default: 0 },      // sum of all verified coins
    pkrRate:          { type: Number, default: 280 },     // USD→PKR rate at payout time

    // Per-user payouts (computed by payout engine)
    payouts: [
      {
        user:       { type: Schema.Types.ObjectId, ref: "User" },
        coins:      { type: Number },
        shareRatio: { type: Number },                     // coins / totalCoins
        pkrAmount:  { type: Number },
        usdAmount:  { type: Number },
        status:     { type: String, enum: ["pending", "approved", "paid", "rejected"], default: "pending" },
        paidAt:     { type: Date, default: null },
      },
    ],

    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);


// ── 5. WITHDRAWAL REQUEST ─────────────────────────────────────────
const WithdrawalRequestSchema = new Schema(
  {
    user:         { type: Schema.Types.ObjectId, ref: "User", required: true },
    cycle:        { type: Schema.Types.ObjectId, ref: "EarningCycle", required: true },

    coinsRedeemed: { type: Number, required: true },
    pkrAmount:    { type: Number, required: true },

    method:       { type: String, enum: ["jazzcash", "easypaisa", "bank"], required: true },
    accountNumber:{ type: String, required: true },
    bankName:     { type: String, default: null },        // for bank transfers

    status:       { type: String, enum: ["pending", "approved", "paid", "rejected"], default: "pending" },
    adminNote:    { type: String, default: null },

    approvedBy:   { type: Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt:   { type: Date, default: null },
    paidAt:       { type: Date, default: null },
    rejectedAt:   { type: Date, default: null },

    transactionRef: { type: String, default: null },      // bank/jazzcash TXN ID
  },
  { timestamps: true }
);

WithdrawalRequestSchema.index({ user: 1, status: 1 });
WithdrawalRequestSchema.index({ status: 1, createdAt: -1 });


// ── 6. REVENUE RECORD ─────────────────────────────────────────────
// Raw revenue events from offerwall/survey postbacks
const RevenueRecordSchema = new Schema(
  {
    source:      { type: String, required: true },        // "adgate", "cpx", "admob", etc.
    offerId:     { type: String },
    user:        { type: Schema.Types.ObjectId, ref: "User", default: null },
    task:        { type: Schema.Types.ObjectId, ref: "Task", default: null },
    cycle:       { type: Schema.Types.ObjectId, ref: "EarningCycle", default: null },

    amountUsd:   { type: Number, required: true },
    currency:    { type: String, default: "USD" },

    postbackId:  { type: String, unique: true, sparse: true },
    postbackData:{ type: Schema.Types.Mixed },

    verified:    { type: Boolean, default: false },
    verifiedAt:  { type: Date, default: null },

    // Fraud check result
    fraudCheckPassed: { type: Boolean, default: null },
    fraudFlags:  [{ type: String }],
  },
  { timestamps: true }
);

RevenueRecordSchema.index({ cycle: 1, verified: 1 });
RevenueRecordSchema.index({ source: 1, createdAt: -1 });


// ── 7. FRAUD LOG ──────────────────────────────────────────────────
const FraudLogSchema = new Schema(
  {
    user:        { type: Schema.Types.ObjectId, ref: "User", default: null },
    ip:          { type: String },
    fingerprint: { type: String },
    event:       { type: String, required: true },        // "duplicate_account", "vpn_detected", etc.
    severity:    { type: String, enum: ["low", "medium", "high", "critical"], default: "medium" },
    details:     { type: Schema.Types.Mixed },
    autoAction:  { type: String, default: null },         // "flagged", "suspended", "banned"
    resolved:    { type: Boolean, default: false },
    resolvedBy:  { type: Schema.Types.ObjectId, ref: "User", default: null },
    resolvedAt:  { type: Date, default: null },
  },
  { timestamps: true }
);

FraudLogSchema.index({ user: 1, resolved: 1 });
FraudLogSchema.index({ severity: 1, resolved: 1 });


// ── EXPORTS ───────────────────────────────────────────────────────
module.exports = {
  User:              mongoose.model("User", UserSchema),
  Task:              mongoose.model("Task", TaskSchema),
  Transaction:       mongoose.model("Transaction", TransactionSchema),
  EarningCycle:      mongoose.model("EarningCycle", EarningCycleSchema),
  WithdrawalRequest: mongoose.model("WithdrawalRequest", WithdrawalRequestSchema),
  RevenueRecord:     mongoose.model("RevenueRecord", RevenueRecordSchema),
  FraudLog:          mongoose.model("FraudLog", FraudLogSchema),
};
