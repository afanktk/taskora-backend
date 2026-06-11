// ═══════════════════════════════════════════════════════════════
//  TASKORA — Middleware
//  • JWT auth
//  • Admin guard
//  • Rate limiter
//  • Fraud detection (IP, fingerprint, VPN, daily limits)
// ═══════════════════════════════════════════════════════════════

const jwt        = require("jsonwebtoken");
const rateLimit  = require("express-rate-limit");
const axios      = require("axios");
const { User, FraudLog } = require("../models");

const JWT_SECRET = process.env.JWT_SECRET || "taskora_jwt_secret_change_in_prod";

// ── Auth: verify JWT ──────────────────────────────────────────────
const authenticate = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer "))
      return res.status(401).json({ error: "No token provided" });

    const token = header.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const user = await User.findById(decoded.userId).select("-passwordHash");
    if (!user) return res.status(401).json({ error: "User not found" });

    if (user.status === "banned")
      return res.status(403).json({ error: "Account banned" });

    if (user.status === "suspended")
      return res.status(403).json({ error: "Account suspended — contact support" });

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
};

// ── Admin guard ───────────────────────────────────────────────────
const adminOnly = (req, res, next) => {
  if (!req.user || req.user.role !== "admin")
    return res.status(403).json({ error: "Admin access required" });
  next();
};

// ── Rate limiters ─────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,   // 15 min
  max: 10,
  message: { error: "Too many auth attempts, please try later" },
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,        // 1 min
  max: 60,
  message: { error: "Rate limit exceeded" },
});

const postbackLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,                   // postbacks can come fast from networks
});

// ── Fraud Detection Engine ────────────────────────────────────────
const DAILY_COIN_LIMIT = 2000;   // max coins a single user can earn per day

// VPN/Proxy detection using ip-api.com (free tier)
const isVpnOrProxy = async (ip) => {
  try {
    if (ip === "127.0.0.1" || ip === "::1") return false;
    const res = await axios.get(
      `http://ip-api.com/json/${ip}?fields=proxy,hosting,vpn`,
      { timeout: 2000 }
    );
    return res.data.proxy || res.data.hosting || res.data.vpn;
  } catch {
    return false; // fail open — don't block if check fails
  }
};

// Main fraud middleware — runs on task completion attempts
const fraudCheck = async (req, res, next) => {
  try {
    const user        = req.user;
    const ip          = req.ip || req.connection.remoteAddress;
    const fingerprint = req.headers["x-device-fingerprint"] || null;
    const flags       = [];

    // 1. VPN / Proxy check
    const vpn = await isVpnOrProxy(ip);
    if (vpn) {
      flags.push("vpn_detected");
      await User.findByIdAndUpdate(user._id, { vpnDetected: true });
    }

    // 2. IP seen on multiple accounts
    const ipConflict = await User.countDocuments({
      _id: { $ne: user._id },
      ipAddresses: ip,
      status: { $ne: "banned" },
    });
    if (ipConflict >= 2) flags.push("shared_ip_multiple_accounts");

    // 3. Device fingerprint clash
    if (fingerprint) {
      const fpConflict = await User.countDocuments({
        _id: { $ne: user._id },
        deviceFingerprints: fingerprint,
      });
      if (fpConflict >= 1) flags.push("shared_device_fingerprint");
    }

    // 4. Daily coin limit check
    const { Transaction } = require("../models");
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayCoins = await Transaction.aggregate([
      {
        $match: {
          user: user._id,
          type: "task_reward",
          status: "verified",
          createdAt: { $gte: today },
        },
      },
      { $group: { _id: null, total: { $sum: "$coins" } } },
    ]);
    const coinsToday = todayCoins[0]?.total ?? 0;
    if (coinsToday >= DAILY_COIN_LIMIT) {
      return res.status(429).json({ error: "Daily earning limit reached. Try again tomorrow." });
    }

    // 5. Fraud score logic
    let scoreIncrease = 0;
    if (flags.includes("vpn_detected")) scoreIncrease += 30;
    if (flags.includes("shared_ip_multiple_accounts")) scoreIncrease += 25;
    if (flags.includes("shared_device_fingerprint")) scoreIncrease += 35;

    if (scoreIncrease > 0) {
      const newScore = Math.min(100, user.fraudScore + scoreIncrease);
      await User.findByIdAndUpdate(user._id, { fraudScore: newScore });

      // Log fraud event
      await FraudLog.create({
        user: user._id,
        ip,
        fingerprint,
        event: flags.join(", "),
        severity: scoreIncrease >= 50 ? "high" : "medium",
        details: { flags, scoreIncrease, newScore },
        autoAction: newScore >= 70 ? "flagged" : null,
      });

      // Auto-suspend at critical fraud score
      if (newScore >= 85) {
        await User.findByIdAndUpdate(user._id, { status: "suspended", flaggedAt: new Date() });
        return res.status(403).json({ error: "Account flagged for review. Contact support." });
      }

      // Soft block on VPN
      if (flags.includes("vpn_detected")) {
        return res.status(403).json({ error: "VPN/Proxy detected. Please disable and retry." });
      }
    }

    // Track IP and fingerprint for this user
    const updates = {};
    if (!user.ipAddresses.includes(ip)) updates["$addToSet"] = { ipAddresses: ip };
    if (fingerprint && !user.deviceFingerprints.includes(fingerprint)) {
      updates["$addToSet"] = { ...(updates["$addToSet"] || {}), deviceFingerprints: fingerprint };
    }
    if (Object.keys(updates).length > 0) {
      await User.findByIdAndUpdate(user._id, updates);
    }

    req.fraudFlags = flags;
    req.coinsEarnedToday = coinsToday;
    next();
  } catch (err) {
    console.error("Fraud check error:", err);
    next(); // fail open
  }
};

// ── Postback signature verifier ──────────────────────────────────
// Each offerwall sends a secret key; we verify the hash
const verifyPostback = (networkName) => (req, res, next) => {
  const secrets = {
    adgate:  process.env.ADGATE_SECRET,
    offertoro: process.env.OFFERTORO_SECRET,
    wannads: process.env.WANNADS_SECRET,
    cpx:     process.env.CPX_HASH_KEY,
    pollfish: process.env.POLLFISH_SECRET,
  };

  const secret = secrets[networkName];
  if (!secret) return next(); // skip if secret not configured in env

  const crypto = require("crypto");
  const provided = req.query.signature || req.headers["x-signature"];
  if (!provided) return res.status(400).json({ error: "Missing postback signature" });

  // Each network has different hashing schemes — this is a generic HMAC SHA256 example
  const payload  = req.query.user_id + req.query.offer_id + req.query.amount;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");

  if (provided !== expected)
    return res.status(403).json({ error: "Invalid postback signature" });

  next();
};

module.exports = {
  authenticate,
  adminOnly,
  authLimiter,
  apiLimiter,
  postbackLimiter,
  fraudCheck,
  verifyPostback,
  DAILY_COIN_LIMIT,
};
