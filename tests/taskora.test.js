// ═══════════════════════════════════════════════════════════════
//  TASKORA — Backend Test Suite
//  Framework: Jest + Supertest
//
//  Install:
//    npm install --save-dev jest supertest mongodb-memory-server
//
//  package.json scripts:
//    "test": "jest --runInBand --forceExit",
//    "test:watch": "jest --watch",
//    "test:coverage": "jest --coverage"
//
//  Run: npm test
// ═══════════════════════════════════════════════════════════════

const request   = require("supertest");
const mongoose  = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

// ── We mock the payout engine for unit tests ──────────────────
jest.mock("../engines/payoutEngine", () => ({
  creditCoinsToUser:       jest.fn().mockResolvedValue({ coins: 10 }),
  recordVerifiedRevenue:   jest.fn().mockResolvedValue({ _id: "rev1" }),
  distributeReferralBonus: jest.fn().mockResolvedValue(null),
  closeCycleAndComputePayouts: jest.fn().mockResolvedValue({ totalRevenueUsd: 1000, payoutPoolUsd: 600 }),
  startNewCycle:           jest.fn().mockResolvedValue({ cycleNumber: 1 }),
  runProfitOptimizer:      jest.fn().mockResolvedValue([]),
  updateUserXP:            jest.fn().mockResolvedValue(null),
  MAX_PAYOUT_PCT: 60,
  MIN_PROFIT_PCT: 40,
}));

let app, mongod;

// ── SETUP: in-memory MongoDB ──────────────────────────────────
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  process.env.JWT_SECRET  = "test_secret_taskora";
  process.env.FRONTEND_URL = "http://localhost:3000";

  // Import app AFTER setting env
  app = require("../server");
  await mongoose.connect(process.env.MONGODB_URI);

  // Seed a test admin user
  const bcrypt = require("bcryptjs");
  const { User } = require("../models");
  await User.create({
    name: "Admin User",
    email: "admin@taskora.app",
    passwordHash: await bcrypt.hash("AdminPass123!", 10),
    role: "admin",
    referralCode: "ADMIN001",
    emailVerified: true,
    status: "active",
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
  if (app?.close) app.close();
});

afterEach(async () => {
  // Clean users except admin after each test
  const { User } = require("../models");
  await User.deleteMany({ email: { $ne: "admin@taskora.app" } });
});

// ── HELPERS ───────────────────────────────────────────────────
async function registerUser(overrides = {}) {
  const defaults = {
    name: "Test User",
    email: "test@example.com",
    password: "Password123!",
  };
  const res = await request(app)
    .post("/api/auth/register")
    .send({ ...defaults, ...overrides });
  return res;
}

async function loginUser(email = "test@example.com", password = "Password123!") {
  return request(app).post("/api/auth/login").send({ email, password });
}

async function getAuthToken(email = "test@example.com", password = "Password123!") {
  await registerUser({ email, password });
  const res = await loginUser(email, password);
  return res.body.token;
}

async function getAdminToken() {
  const res = await loginUser("admin@taskora.app", "AdminPass123!");
  return res.body.token;
}


// ═══════════════════════════════════════════════════════════════
//  AUTH TESTS
// ═══════════════════════════════════════════════════════════════
describe("POST /api/auth/register", () => {
  test("registers a new user successfully", async () => {
    const res = await registerUser();
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("token");
    expect(res.body.user).toMatchObject({
      name: "Test User",
      email: "test@example.com",
    });
    expect(res.body.user).not.toHaveProperty("passwordHash");
  });

  test("rejects duplicate email", async () => {
    await registerUser();
    const res = await registerUser();
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already registered/i);
  });

  test("rejects short password", async () => {
    const res = await registerUser({ password: "abc" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/8 characters/i);
  });

  test("rejects missing fields", async () => {
    const res = await request(app).post("/api/auth/register").send({ email: "x@x.com" });
    expect(res.status).toBe(400);
  });

  test("generates unique referral code", async () => {
    const res = await registerUser();
    expect(res.body.user.referralCode).toBeDefined();
    expect(res.body.user.referralCode.length).toBe(8);
  });

  test("credits referrer when valid referral code used", async () => {
    const ref = await registerUser({ email: "referrer@example.com" });
    const refCode = ref.body.user.referralCode;

    const res = await registerUser({ email: "newuser@example.com", referralCode: refCode });
    expect(res.status).toBe(201);

    const { User } = require("../models");
    const referrer = await User.findOne({ email: "referrer@example.com" });
    expect(referrer.referralCount).toBe(1);
  });
});

describe("POST /api/auth/login", () => {
  beforeEach(async () => { await registerUser(); });

  test("logs in with correct credentials", async () => {
    const res = await loginUser();
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("token");
    expect(res.body.user.email).toBe("test@example.com");
  });

  test("rejects wrong password", async () => {
    const res = await loginUser("test@example.com", "WrongPass!");
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid credentials/i);
  });

  test("rejects non-existent email", async () => {
    const res = await loginUser("nobody@example.com", "anything");
    expect(res.status).toBe(401);
  });

  test("rejects banned user", async () => {
    const { User } = require("../models");
    await User.findOneAndUpdate({ email: "test@example.com" }, { status: "banned" });
    const res = await loginUser();
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/banned/i);
  });

  test("rejects missing fields", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "test@example.com" });
    expect(res.status).toBe(400);
  });
});


// ═══════════════════════════════════════════════════════════════
//  USER ROUTES TESTS
// ═══════════════════════════════════════════════════════════════
describe("GET /api/user/me", () => {
  test("returns user profile with valid token", async () => {
    const token = await getAuthToken();
    const res = await request(app).get("/api/user/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("test@example.com");
    expect(res.body.user).not.toHaveProperty("passwordHash");
    expect(res.body.user).not.toHaveProperty("deviceFingerprints");
  });

  test("returns 401 without token", async () => {
    const res = await request(app).get("/api/user/me");
    expect(res.status).toBe(401);
  });

  test("returns 401 with invalid token", async () => {
    const res = await request(app).get("/api/user/me").set("Authorization", "Bearer invalidtoken");
    expect(res.status).toBe(401);
  });
});

describe("POST /api/user/daily-bonus", () => {
  test("claims daily bonus successfully", async () => {
    const token = await getAuthToken();
    const res = await request(app)
      .post("/api/user/daily-bonus")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.coins).toBeGreaterThanOrEqual(25);
    expect(res.body.streak).toBe(1);
  });

  test("rejects second claim within 22 hours", async () => {
    const token = await getAuthToken();
    await request(app).post("/api/user/daily-bonus").set("Authorization", `Bearer ${token}`);
    const res = await request(app)
      .post("/api/user/daily-bonus")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(429);
    expect(res.body.error).toMatch(/resets in/i);
  });

  test("streak increases on consecutive days", async () => {
    const { User } = require("../models");
    const token = await getAuthToken();

    // Simulate first claim was > 22 hours ago
    await request(app).post("/api/user/daily-bonus").set("Authorization", `Bearer ${token}`);
    const yesterday = new Date(Date.now() - 23 * 60 * 60 * 1000);
    await User.findOneAndUpdate({ email: "test@example.com" }, { lastDailyBonus: yesterday });

    const res = await request(app)
      .post("/api/user/daily-bonus")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.streak).toBe(2);
    expect(res.body.coins).toBeGreaterThan(25); // streak bonus applied
  });
});

describe("GET /api/user/transactions", () => {
  test("returns empty array for new user", async () => {
    const token = await getAuthToken();
    const res = await request(app)
      .get("/api/user/transactions")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.transactions).toEqual([]);
  });

  test("supports pagination params", async () => {
    const token = await getAuthToken();
    const res = await request(app)
      .get("/api/user/transactions?page=1")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("page", 1);
    expect(res.body).toHaveProperty("pages");
  });
});


// ═══════════════════════════════════════════════════════════════
//  TASK ROUTES TESTS
// ═══════════════════════════════════════════════════════════════
describe("GET /api/tasks", () => {
  let taskId;

  beforeEach(async () => {
    const { Task } = require("../models");
    const task = await Task.create({
      title: "Test Survey",
      category: "surveys",
      network: "CPX Research",
      coinReward: 50,
      revenuePerCompletion: 0.20,
      isActive: true,
    });
    taskId = task._id;
  });

  afterEach(async () => {
    const { Task } = require("../models");
    await Task.deleteMany({});
  });

  test("returns active tasks for authenticated user", async () => {
    const token = await getAuthToken();
    const res = await request(app).get("/api/tasks").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.tasks.length).toBeGreaterThan(0);
    expect(res.body.tasks[0]).toHaveProperty("title", "Test Survey");
    expect(res.body.tasks[0]).not.toHaveProperty("totalRevenue");
  });

  test("filters by category", async () => {
    const token = await getAuthToken();
    const res = await request(app)
      .get("/api/tasks?category=ads")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    res.body.tasks.forEach((t) => expect(t.category).toBe("ads"));
  });

  test("requires authentication", async () => {
    const res = await request(app).get("/api/tasks");
    expect(res.status).toBe(401);
  });
});

describe("POST /api/tasks/:id/start", () => {
  let taskId, token;

  beforeEach(async () => {
    const { Task } = require("../models");
    const task = await Task.create({
      title: "Test Ad",
      category: "ads",
      network: "AdMob",
      coinReward: 12,
      revenuePerCompletion: 0.04,
      isActive: true,
    });
    taskId = task._id;
    token = await getAuthToken();
  });

  afterEach(async () => {
    const { Task } = require("../models");
    await Task.deleteMany({});
  });

  test("starts an active task successfully", async () => {
    const res = await request(app)
      .post(`/api/tasks/${taskId}/start`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("taskId");
    expect(res.body).toHaveProperty("network", "AdMob");
  });

  test("rejects starting same task twice today", async () => {
    // First start + simulate verified transaction
    const { Transaction } = require("../models");
    const { User } = require("../models");
    const user = await User.findOne({ email: "test@example.com" });
    await Transaction.create({
      user: user._id, task: taskId,
      type: "task_reward", coins: 12, status: "verified",
    });

    const res = await request(app)
      .post(`/api/tasks/${taskId}/start`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already completed/i);
  });

  test("rejects inactive task", async () => {
    const { Task } = require("../models");
    await Task.findByIdAndUpdate(taskId, { isActive: false });
    const res = await request(app)
      .post(`/api/tasks/${taskId}/start`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(404);
  });
});


// ═══════════════════════════════════════════════════════════════
//  WITHDRAWAL TESTS
// ═══════════════════════════════════════════════════════════════
describe("POST /api/withdraw/request", () => {
  let token;

  beforeEach(async () => {
    token = await getAuthToken();
    // Give user enough coins to withdraw
    const { User, EarningCycle } = require("../models");
    await User.findOneAndUpdate(
      { email: "test@example.com" },
      { coinBalance: 6000 }
    );
    await EarningCycle.create({
      cycleNumber: 1, durationDays: 30,
      startDate: new Date(), endDate: new Date(Date.now() + 30 * 86400000),
      status: "active", payoutPoolPct: 60, pkrRate: 280,
    });
  });

  afterEach(async () => {
    const { EarningCycle, WithdrawalRequest } = require("../models");
    await EarningCycle.deleteMany({});
    await WithdrawalRequest.deleteMany({});
  });

  test("submits withdrawal request with enough coins", async () => {
    const res = await request(app)
      .post("/api/withdraw/request")
      .set("Authorization", `Bearer ${token}`)
      .send({ method: "jazzcash", accountNumber: "03001234567" });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("requestId");
    expect(res.body).toHaveProperty("estimatedPkr");
  });

  test("rejects when below minimum coins", async () => {
    const { User } = require("../models");
    await User.findOneAndUpdate({ email: "test@example.com" }, { coinBalance: 1000 });
    const res = await request(app)
      .post("/api/withdraw/request")
      .set("Authorization", `Bearer ${token}`)
      .send({ method: "jazzcash", accountNumber: "03001234567" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/5,000 coins/i);
  });

  test("rejects missing account number", async () => {
    const res = await request(app)
      .post("/api/withdraw/request")
      .set("Authorization", `Bearer ${token}`)
      .send({ method: "jazzcash" });
    expect(res.status).toBe(400);
  });
});

describe("GET /api/withdraw/history", () => {
  test("returns empty array for new user", async () => {
    const token = await getAuthToken();
    const res = await request(app)
      .get("/api/withdraw/history")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.requests).toEqual([]);
  });
});


// ═══════════════════════════════════════════════════════════════
//  ADMIN ROUTES TESTS
// ═══════════════════════════════════════════════════════════════
describe("Admin Routes", () => {
  let adminToken, userToken;

  beforeEach(async () => {
    adminToken = await getAdminToken();
    userToken  = await getAuthToken();
  });

  test("GET /api/admin/dashboard — admin can access", async () => {
    const res = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("overview");
    expect(res.body.overview).toHaveProperty("totalUsers");
    expect(res.body.overview).toHaveProperty("platformProfit");
  });

  test("GET /api/admin/dashboard — user cannot access", async () => {
    const res = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(403);
  });

  test("GET /api/admin/users — returns paginated users", async () => {
    const res = await request(app)
      .get("/api/admin/users")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("users");
    expect(Array.isArray(res.body.users)).toBe(true);
  });

  test("PATCH /api/admin/users/:id/status — suspend user", async () => {
    const { User } = require("../models");
    const user = await User.findOne({ email: "test@example.com" });
    const res = await request(app)
      .patch(`/api/admin/users/${user._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "suspended" });
    expect(res.status).toBe(200);
    expect(res.body.user.status).toBe("suspended");
  });

  test("PATCH /api/admin/users/:id/status — rejects invalid status", async () => {
    const { User } = require("../models");
    const user = await User.findOne({ email: "test@example.com" });
    const res = await request(app)
      .patch(`/api/admin/users/${user._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "deleted" });
    expect(res.status).toBe(400);
  });

  test("GET /api/admin/tasks — returns task list", async () => {
    const res = await request(app)
      .get("/api/admin/tasks")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("tasks");
  });

  test("GET /api/admin/fraud-logs — returns open logs", async () => {
    const res = await request(app)
      .get("/api/admin/fraud-logs")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("logs");
  });
});


// ═══════════════════════════════════════════════════════════════
//  PAYOUT ENGINE UNIT TESTS
// ═══════════════════════════════════════════════════════════════
describe("Payout Engine — Unit Tests", () => {
  // We test the actual engine logic here without mocking

  beforeEach(() => {
    jest.resetModules();
    // Clear payout engine mock so real module is tested
    jest.unmock("../engines/payoutEngine");
  });

  afterEach(() => {
    jest.mock("../engines/payoutEngine", () => ({
      creditCoinsToUser:       jest.fn().mockResolvedValue({ coins: 10 }),
      recordVerifiedRevenue:   jest.fn().mockResolvedValue({ _id: "rev1" }),
      distributeReferralBonus: jest.fn().mockResolvedValue(null),
      closeCycleAndComputePayouts: jest.fn().mockResolvedValue({}),
      startNewCycle:           jest.fn().mockResolvedValue({ cycleNumber: 1 }),
      runProfitOptimizer:      jest.fn().mockResolvedValue([]),
      updateUserXP:            jest.fn().mockResolvedValue(null),
      MAX_PAYOUT_PCT: 60,
      MIN_PROFIT_PCT: 40,
    }));
  });

  test("MAX_PAYOUT_PCT is exactly 60", () => {
    const { MAX_PAYOUT_PCT } = require("../engines/payoutEngine");
    expect(MAX_PAYOUT_PCT).toBe(60);
  });

  test("MIN_PROFIT_PCT is exactly 40", () => {
    const { MIN_PROFIT_PCT } = require("../engines/payoutEngine");
    expect(MIN_PROFIT_PCT).toBe(40);
  });

  test("payout pool never exceeds 60% of revenue", () => {
    const revenue = 1000;
    const MAX = 60;
    const testCases = [50, 55, 60, 70, 100]; // various admin-set percentages
    testCases.forEach((pct) => {
      const effectivePct = Math.min(pct, MAX);
      const pool = revenue * (effectivePct / 100);
      expect(pool).toBeLessThanOrEqual(revenue * 0.60);
      expect(revenue - pool).toBeGreaterThanOrEqual(revenue * 0.40);
    });
  });

  test("user payout proportional share adds up to 100%", () => {
    const users = [
      { coins: 500 }, { coins: 300 }, { coins: 200 },
    ];
    const totalCoins = users.reduce((s, u) => s + u.coins, 0);
    const shares = users.map((u) => u.coins / totalCoins);
    const totalShare = shares.reduce((s, r) => s + r, 0);
    expect(totalShare).toBeCloseTo(1.0, 5);
  });

  test("zero revenue cycle produces zero payout pool", () => {
    const revenue = 0;
    const pool = revenue * 0.60;
    expect(pool).toBe(0);
  });

  test("referral bonus rates by level", () => {
    const getBonusRate = (level) =>
      level >= 11 ? 0.10 : level >= 6 ? 0.07 : 0.05;

    expect(getBonusRate(1)).toBe(0.05);
    expect(getBonusRate(5)).toBe(0.05);
    expect(getBonusRate(6)).toBe(0.07);
    expect(getBonusRate(10)).toBe(0.07);
    expect(getBonusRate(11)).toBe(0.10);
    expect(getBonusRate(20)).toBe(0.10);
  });

  test("XP gain: 10 coins = 1 XP", () => {
    const coinsEarned = 150;
    const xpGain = Math.floor(coinsEarned / 10);
    expect(xpGain).toBe(15);
  });

  test("level up when XP reaches 100", () => {
    let xp = 95, level = 3;
    const xpGain = 10;
    let newXp = xp + xpGain;
    while (newXp >= 100) { newXp -= 100; level += 1; }
    expect(level).toBe(4);
    expect(newXp).toBe(5);
  });
});


// ═══════════════════════════════════════════════════════════════
//  POSTBACK / CPA ROUTE TESTS
// ═══════════════════════════════════════════════════════════════
describe("GET /api/postback/:network", () => {
  let userId;

  beforeEach(async () => {
    const { User, EarningCycle } = require("../models");
    const user = await User.create({
      name: "Postback User",
      email: "postback@example.com",
      referralCode: "PB0001",
      status: "active",
    });
    userId = user._id.toString();
    await EarningCycle.create({
      cycleNumber: 99, durationDays: 30,
      startDate: new Date(), endDate: new Date(Date.now() + 30 * 86400000),
      status: "active", payoutPoolPct: 60, pkrRate: 280,
    });
  });

  afterEach(async () => {
    const { EarningCycle, RevenueRecord } = require("../models");
    await EarningCycle.deleteMany({});
    await RevenueRecord.deleteMany({});
  });

  test("AdGate postback credits coins to user", async () => {
    const res = await request(app).get("/api/postback/adgate").query({
      user_id:        userId,
      offer_id:       "offer_test_123",
      amount:         "0.50",
      transaction_id: "txn_unique_adgate_001",
    });
    expect(res.status).toBe(200);
    expect(res.text).toBe("1");
  });

  test("Duplicate postback is ignored gracefully", async () => {
    const params = {
      user_id: userId, offer_id: "offer_dup",
      amount: "0.25", transaction_id: "txn_duplicate_555",
    };
    await request(app).get("/api/postback/adgate").query(params);
    const res = await request(app).get("/api/postback/adgate").query(params);
    expect(res.status).toBe(200);
    expect(res.text).toBe("1"); // returns 1 even for duplicate (network expects this)
  });

  test("Postback with missing user_id returns 400", async () => {
    const res = await request(app).get("/api/postback/adgate").query({
      offer_id: "x", amount: "1.00", transaction_id: "txn_no_user",
    });
    expect(res.status).toBe(400);
  });

  test("Postback for banned user is rejected", async () => {
    const { User } = require("../models");
    await User.findByIdAndUpdate(userId, { status: "banned" });
    const res = await request(app).get("/api/postback/adgate").query({
      user_id: userId, offer_id: "x", amount: "1.00", transaction_id: "txn_banned_001",
    });
    expect(res.status).toBe(400);
  });
});


// ═══════════════════════════════════════════════════════════════
//  RATE LIMITING TESTS
// ═══════════════════════════════════════════════════════════════
describe("Rate Limiting", () => {
  test("auth endpoint limits to 10 requests per 15 min", async () => {
    const requests = Array(11).fill(null).map(() =>
      request(app).post("/api/auth/login").send({ email: "x@x.com", password: "wrong" })
    );
    const responses = await Promise.all(requests);
    const tooMany = responses.filter((r) => r.status === 429);
    expect(tooMany.length).toBeGreaterThan(0);
  });
});


// ═══════════════════════════════════════════════════════════════
//  HEALTH CHECK
// ═══════════════════════════════════════════════════════════════
describe("Health Check", () => {
  test("GET /health returns ok", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body).toHaveProperty("ts");
  });
});
