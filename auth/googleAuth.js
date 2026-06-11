// ═══════════════════════════════════════════════════════════════
//  TASKORA — Google OAuth + Email System
//  File: backend/auth/googleAuth.js + emailService.js
//
//  Install:
//    npm install passport passport-google-oauth20 nodemailer
// ═══════════════════════════════════════════════════════════════

// ─────────────────────────────────────────────────────────────
//  PART 1: Google OAuth  (backend/auth/googleAuth.js)
// ─────────────────────────────────────────────────────────────
const passport       = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const jwt            = require("jsonwebtoken");
const crypto         = require("crypto");
const { User, EarningCycle } = require("../models");

const JWT_SECRET  = process.env.JWT_SECRET || "taskora_secret";
const JWT_EXPIRES = "7d";

function generateReferralCode() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

function makeToken(userId) {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

// Configure Google Strategy
passport.use(
  new GoogleStrategy(
    {
      clientID:     process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL:  process.env.GOOGLE_CALLBACK_URL || "http://localhost:5000/auth/google/callback",
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email    = profile.emails?.[0]?.value;
        const name     = profile.displayName;
        const googleId = profile.id;

        if (!email) return done(new Error("No email from Google"), null);

        // Find or create user
        let user = await User.findOne({ $or: [{ googleId }, { email }] });

        if (!user) {
          const activeCycle = await EarningCycle.findOne({ status: "active" }).sort({ cycleNumber: -1 });
          user = await User.create({
            name,
            email: email.toLowerCase(),
            googleId,
            referralCode: generateReferralCode(),
            emailVerified: true,   // Google accounts are pre-verified
            currentCycle: activeCycle?._id || null,
            lastLoginAt: new Date(),
          });
        } else if (!user.googleId) {
          // Merge: existing email account, attach Google ID
          user = await User.findByIdAndUpdate(
            user._id,
            { googleId, emailVerified: true, lastLoginAt: new Date() },
            { new: true }
          );
        } else {
          await User.findByIdAndUpdate(user._id, { lastLoginAt: new Date() });
        }

        done(null, user);
      } catch (err) {
        done(err, null);
      }
    }
  )
);

// ── Google OAuth Routes (add to server.js or routes/index.js) ──
// GET /auth/google
// GET /auth/google/callback

function mountGoogleRoutes(app) {
  const express = require("express");

  // Initiate Google login
  app.get(
    "/auth/google",
    passport.authenticate("google", { scope: ["profile", "email"], session: false })
  );

  // Google callback
  app.get(
    "/auth/google/callback",
    passport.authenticate("google", { session: false, failureRedirect: `${process.env.FRONTEND_URL}/login?error=google_failed` }),
    (req, res) => {
      const token = makeToken(req.user._id);
      // Redirect to frontend with token in URL (frontend reads and stores it)
      res.redirect(`${process.env.FRONTEND_URL}/auth/callback?token=${token}`);
    }
  );
}

// ─────────────────────────────────────────────────────────────
//  PART 2: Email Service  (backend/services/emailService.js)
// ─────────────────────────────────────────────────────────────
const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransporter({
  host:   process.env.SMTP_HOST   || "smtp.gmail.com",
  port:   parseInt(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const FROM = `"Taskora" <${process.env.SMTP_USER}>`;

// ── Branded Email HTML wrapper ────────────────────────────────
function emailTemplate(title, bodyHtml) {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { margin:0; padding:0; background:#0D0F14; font-family: 'Segoe UI', Arial, sans-serif; }
    .wrap { max-width: 560px; margin: 40px auto; background: #13161E; border-radius: 16px; overflow: hidden; border: 1px solid rgba(255,255,255,0.07); }
    .header { background: linear-gradient(135deg, #1B1F2B, #13161E); padding: 32px 36px; border-bottom: 1px solid rgba(255,255,255,0.07); }
    .logo { font-size: 24px; font-weight: 800; color: #E8EAF0; }
    .logo span { color: #F5C842; }
    .body { padding: 36px; color: #E8EAF0; font-size: 15px; line-height: 1.7; }
    .btn { display: inline-block; background: linear-gradient(135deg, #F5C842, #C9A227); color: #0D0F14; padding: 14px 32px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 15px; margin: 20px 0; }
    .code { font-family: monospace; font-size: 28px; font-weight: 700; color: #F5C842; background: #1B1F2B; padding: 14px 24px; border-radius: 10px; display: inline-block; margin: 16px 0; letter-spacing: 4px; }
    .footer { padding: 20px 36px; border-top: 1px solid rgba(255,255,255,0.07); color: #7A7F96; font-size: 12px; text-align: center; }
    p { color: #B0B5C8; }
    h2 { color: #E8EAF0; margin-bottom: 8px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <div class="logo">Task<span>ora</span></div>
    </div>
    <div class="body">
      <h2>${title}</h2>
      ${bodyHtml}
    </div>
    <div class="footer">
      © 2025 Taskora · <a href="${process.env.FRONTEND_URL}/privacy" style="color:#7A7F96">Privacy Policy</a> · 
      <a href="${process.env.FRONTEND_URL}/terms" style="color:#7A7F96">Terms</a><br/>
      If you didn't request this email, you can safely ignore it.
    </div>
  </div>
</body>
</html>`;
}

// ── Send: Email Verification ──────────────────────────────────
async function sendVerificationEmail(user, token) {
  const link = `${process.env.FRONTEND_URL}/verify-email?token=${token}`;
  await transporter.sendMail({
    from: FROM,
    to: user.email,
    subject: "Verify your Taskora email",
    html: emailTemplate("Verify Your Email", `
      <p>Hi <strong>${user.name}</strong>,</p>
      <p>Thanks for joining Taskora! Click the button below to verify your email and start earning coins.</p>
      <a href="${link}" class="btn">Verify Email →</a>
      <p style="font-size:13px;color:#7A7F96;">Link expires in 24 hours.<br/>${link}</p>
    `),
  });
}

// ── Send: Password Reset ──────────────────────────────────────
async function sendPasswordResetEmail(user, token) {
  const link = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
  await transporter.sendMail({
    from: FROM,
    to: user.email,
    subject: "Reset your Taskora password",
    html: emailTemplate("Reset Your Password", `
      <p>Hi <strong>${user.name}</strong>,</p>
      <p>We received a request to reset your password. Click the button below to set a new password.</p>
      <a href="${link}" class="btn">Reset Password →</a>
      <p style="font-size:13px;color:#7A7F96;">This link expires in 1 hour. If you didn't request this, ignore it safely.<br/>${link}</p>
    `),
  });
}

// ── Send: Withdrawal Confirmation ────────────────────────────
async function sendWithdrawalConfirmation(user, request) {
  await transporter.sendMail({
    from: FROM,
    to: user.email,
    subject: "✅ Withdrawal Processed — Taskora",
    html: emailTemplate("Your Withdrawal is Processed!", `
      <p>Hi <strong>${user.name}</strong>,</p>
      <p>Great news! Your withdrawal request has been approved and processed.</p>
      <table style="width:100%;border-collapse:collapse;margin:20px 0;">
        <tr><td style="padding:10px;color:#7A7F96;border-bottom:1px solid rgba(255,255,255,0.07);">Amount</td><td style="padding:10px;color:#F5C842;font-weight:700;border-bottom:1px solid rgba(255,255,255,0.07);">PKR ${request.pkrAmount.toLocaleString()}</td></tr>
        <tr><td style="padding:10px;color:#7A7F96;border-bottom:1px solid rgba(255,255,255,0.07);">Method</td><td style="padding:10px;border-bottom:1px solid rgba(255,255,255,0.07);">${request.method.toUpperCase()}</td></tr>
        <tr><td style="padding:10px;color:#7A7F96;">Account</td><td style="padding:10px;">${request.accountNumber}</td></tr>
      </table>
      <p>Funds should arrive within 24 hours. Keep earning to grow your balance!</p>
    `),
  });
}

// ── Send: Daily Summary (optional engagement email) ──────────
async function sendDailySummary(user, stats) {
  await transporter.sendMail({
    from: FROM,
    to: user.email,
    subject: `💰 You earned ${stats.todayCoins} coins today — Taskora`,
    html: emailTemplate("Today's Earning Summary", `
      <p>Hi <strong>${user.name}</strong>,</p>
      <p>Here's what you earned today:</p>
      <div style="text-align:center;margin:20px 0;">
        <div class="code">${stats.todayCoins} ₵</div>
        <p style="font-size:13px;">coins earned today</p>
      </div>
      <p>Total balance: <strong style="color:#F5C842;">${user.coinBalance.toLocaleString()} coins</strong></p>
      <p>Cycle ends in: <strong style="color:#00C9A7;">${stats.daysLeft} days</strong></p>
      <a href="${process.env.FRONTEND_URL}/tasks" class="btn">Earn More Coins →</a>
    `),
  });
}

// ─────────────────────────────────────────────────────────────
//  PART 3: Verification & Reset Routes (add to routes/index.js)
// ─────────────────────────────────────────────────────────────
/*
  Add these to your backend routes file:

  const crypto   = require("crypto");
  const bcrypt   = require("bcryptjs");
  const { sendVerificationEmail, sendPasswordResetEmail } = require("../services/emailService");

  // POST /api/auth/send-verification
  router.post("/auth/send-verification", authenticate, async (req, res) => {
    const token  = crypto.randomBytes(32).toString("hex");
    const expiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    await User.findByIdAndUpdate(req.user._id, {
      verificationToken: token,
      verificationExpiry: expiry,
    });
    await sendVerificationEmail(req.user, token);
    res.json({ message: "Verification email sent" });
  });

  // GET /api/auth/verify-email?token=xxx
  router.get("/auth/verify-email", async (req, res) => {
    const { token } = req.query;
    const user = await User.findOne({
      verificationToken: token,
      verificationExpiry: { $gt: new Date() },
    });
    if (!user) return res.status(400).json({ error: "Invalid or expired token" });
    await User.findByIdAndUpdate(user._id, {
      emailVerified: true,
      verificationToken: null,
      verificationExpiry: null,
    });
    res.json({ message: "Email verified successfully" });
  });

  // POST /api/auth/forgot-password
  router.post("/auth/forgot-password", authLimiter, async (req, res) => {
    const user = await User.findOne({ email: req.body.email?.toLowerCase() });
    if (!user) return res.json({ message: "If that email exists, a reset link was sent" });
    const token  = crypto.randomBytes(32).toString("hex");
    const expiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await User.findByIdAndUpdate(user._id, { resetToken: token, resetExpiry: expiry });
    await sendPasswordResetEmail(user, token);
    res.json({ message: "If that email exists, a reset link was sent" });
  });

  // POST /api/auth/reset-password
  router.post("/auth/reset-password", authLimiter, async (req, res) => {
    const { token, password } = req.body;
    if (!token || !password || password.length < 8)
      return res.status(400).json({ error: "Token and password (min 8 chars) required" });
    const user = await User.findOne({ resetToken: token, resetExpiry: { $gt: new Date() } });
    if (!user) return res.status(400).json({ error: "Invalid or expired reset token" });
    const passwordHash = await bcrypt.hash(password, 12);
    await User.findByIdAndUpdate(user._id, {
      passwordHash, resetToken: null, resetExpiry: null,
    });
    res.json({ message: "Password reset successfully" });
  });
*/

// ─────────────────────────────────────────────────────────────
//  PART 4: Add to User Schema (models/index.js)
// ─────────────────────────────────────────────────────────────
/*
  Add these fields to UserSchema:

  verificationToken:  { type: String, default: null },
  verificationExpiry: { type: Date,   default: null },
  resetToken:         { type: String, default: null },
  resetExpiry:        { type: Date,   default: null },
*/

// ─────────────────────────────────────────────────────────────
//  PART 5: Add to server.js
// ─────────────────────────────────────────────────────────────
/*
  const passport = require("passport");
  require("./auth/googleAuth"); // loads the strategy

  app.use(passport.initialize());

  // Mount Google OAuth routes
  const { mountGoogleRoutes } = require("./auth/googleAuth");
  mountGoogleRoutes(app);
*/

// ─────────────────────────────────────────────────────────────
//  PART 6: .env additions needed
// ─────────────────────────────────────────────────────────────
/*
  # Google OAuth (get from https://console.cloud.google.com)
  GOOGLE_CLIENT_ID=your_google_client_id
  GOOGLE_CLIENT_SECRET=your_google_client_secret
  GOOGLE_CALLBACK_URL=https://yourapi.com/auth/google/callback

  # Email (use Gmail App Password or SendGrid/Mailgun)
  SMTP_HOST=smtp.gmail.com
  SMTP_PORT=587
  SMTP_USER=your@gmail.com
  SMTP_PASS=your_app_password
*/

module.exports = {
  mountGoogleRoutes,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendWithdrawalConfirmation,
  sendDailySummary,
};
