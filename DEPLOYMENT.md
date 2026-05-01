# ═══════════════════════════════════════════════════════════
#  TASKORA — Complete Deployment Guide
#  From zero to live production platform
# ═══════════════════════════════════════════════════════════

## COMPLETE FILE STRUCTURE (Final)

```
taskora/                          ← root of your project
├── .gitignore
├── render.yaml                   ← Render.com infra config
│
├── backend/
│   ├── package.json
│   ├── server.js                 ← Express entry point
│   ├── .env.example              ← Copy to .env
│   ├── models/
│   │   └── index.js              ← All MongoDB schemas (7 models)
│   ├── routes/
│   │   └── index.js              ← All 40+ API routes
│   ├── middleware/
│   │   └── index.js              ← Auth + fraud detection
│   ├── engines/
│   │   └── payoutEngine.js       ← Core profit/payout logic
│   ├── auth/
│   │   └── googleAuth.js         ← Google OAuth + email service
│   └── tests/
│       └── taskora.test.js       ← Full Jest test suite
│
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   ├── .env.example
│   └── src/
│       ├── main.jsx              ← React Router entry
│       ├── App.jsx               ← Main app (Taskora_v2_APIConnected)
│       ├── fingerprint.js        ← FingerprintJS integration
│       └── pages/
│           └── Legal.jsx         ← Privacy / ToS / Disclaimer
│
└── admin-panel/
    ├── package.json              ← Same as frontend but separate app
    └── src/
        └── App.jsx               ← AdminPanel.jsx
```

---

## STEP 1 — GitHub Setup

```bash
# 1. Create a new repo on GitHub (e.g. taskora-platform)
# 2. Clone it locally
git clone https://github.com/yourusername/taskora-platform.git
cd taskora-platform

# 3. Copy all Taskora files into this folder
#    (following the structure above)

# 4. Initial commit
git add .
git commit -m "Initial Taskora platform"
git push origin main
```

---

## STEP 2 — MongoDB Atlas Setup

1. Go to https://cloud.mongodb.com
2. Click **Create a free account** (or log in)
3. Click **Build a Database** → choose **M0 Free Tier** → select region closest to Pakistan (Mumbai)
4. Set username/password → remember these!
5. Under **Network Access** → Add IP Address → **Allow access from anywhere** (0.0.0.0/0)
6. Click **Connect** → **Drivers** → copy the connection string
   - Looks like: `mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/`
   - Add `taskora` at the end: `mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/taskora`
7. Save this as your `MONGODB_URI`

---

## STEP 3 — Google OAuth Setup

1. Go to https://console.cloud.google.com
2. Create a new project: "Taskora"
3. Go to **APIs & Services** → **OAuth consent screen**
   - App name: Taskora
   - User support email: your email
   - Scopes: add `email`, `profile`
4. Go to **Credentials** → **Create Credentials** → **OAuth Client ID**
   - Application type: **Web application**
   - Authorized redirect URIs: `https://taskora-api.onrender.com/auth/google/callback`
   - (also add `http://localhost:5000/auth/google/callback` for local dev)
5. Copy **Client ID** and **Client Secret** → save as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`

---

## STEP 4 — Gmail App Password (for emails)

1. Go to your Gmail account → Security
2. Enable **2-Step Verification**
3. Go to Security → **App Passwords**
4. App: Mail, Device: Other (type "Taskora")
5. Copy the 16-character password → save as `SMTP_PASS`
6. Your Gmail address → save as `SMTP_USER`

---

## STEP 5 — Render.com Deployment

### Deploy Backend

1. Go to https://render.com → Sign up with GitHub
2. Click **New** → **Web Service**
3. Connect your GitHub repo → select it
4. Settings:
   - **Name**: `taskora-api`
   - **Root Directory**: `backend`
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Plan**: Free (or Starter for production)
5. Click **Advanced** → **Add Environment Variables**:
   ```
   MONGODB_URI       = [your Atlas connection string]
   JWT_SECRET        = [64-char random hex — see below]
   FRONTEND_URL      = https://taskora.onrender.com
   GOOGLE_CLIENT_ID  = [from step 3]
   GOOGLE_CLIENT_SECRET = [from step 3]
   GOOGLE_CALLBACK_URL = https://taskora-api.onrender.com/auth/google/callback
   SMTP_HOST         = smtp.gmail.com
   SMTP_PORT         = 587
   SMTP_USER         = [your gmail]
   SMTP_PASS         = [your app password]
   NODE_ENV          = production
   PORT              = 5000
   ```
6. Click **Create Web Service**
7. Wait 2-3 minutes. Check logs for: `✅ MongoDB connected` and `🚀 Taskora server running`
8. Note your backend URL: `https://taskora-api.onrender.com`

**Generate JWT Secret:**
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### Deploy Frontend

1. Click **New** → **Static Site**
2. Connect same GitHub repo
3. Settings:
   - **Name**: `taskora`
   - **Root Directory**: `frontend`
   - **Build Command**: `npm install && npm run build`
   - **Publish Directory**: `dist`
4. Add Environment Variable:
   ```
   VITE_API_URL = https://taskora-api.onrender.com/api
   ```
5. Click **Create Static Site**
6. Your frontend URL: `https://taskora.onrender.com`

### Update Backend FRONTEND_URL
After frontend is deployed:
1. Go to backend service in Render
2. Update `FRONTEND_URL` to `https://taskora.onrender.com`
3. Click **Manual Deploy** → redeploy

---

## STEP 6 — First Admin User Setup

After backend is live, run this once:

```bash
# Option A: Using MongoDB Atlas Data Explorer
# Go to Atlas → Browse Collections → taskora → users
# Find your registered account → click Edit
# Change "role" field from "user" to "admin"
# Click Update

# Option B: Using mongosh (if installed)
mongosh "your_mongodb_uri"
use taskora
db.users.updateOne(
  { email: "your@email.com" },
  { $set: { role: "admin" } }
)
```

---

## STEP 7 — Offerwall Integration

### AdGate Media
1. Register at https://adgatemedia.com/publishers
2. Create a new site → copy your Publisher ID
3. In dashboard → Postback settings → set postback URL:
   ```
   https://taskora-api.onrender.com/api/postback/adgate?user_id={user_id}&offer_id={offer_id}&amount={payout}&transaction_id={transaction_id}
   ```
4. Copy your Secret Key → add to Render env as `ADGATE_SECRET`

### OfferToro
1. Register at https://www.offertoro.com/publishers
2. Set postback:
   ```
   https://taskora-api.onrender.com/api/postback/offertoro?user_id={userid}&offer_id={offerid}&amount={reward}&transaction_id={txid}
   ```
3. Add secret to `OFFERTORO_SECRET`

### CPX Research (Surveys)
1. Register at https://publishers.cpx-research.com
2. Set postback:
   ```
   https://taskora-api.onrender.com/api/postback/cpx?user_id={ext_user_id}&amount={payout}&transaction_id={hash}
   ```
3. Add hash key to `CPX_HASH_KEY`

### Pollfish
1. Register at https://www.pollfish.com/publisher
2. Go to API settings → Webhook URL:
   ```
   https://taskora-api.onrender.com/api/postback/pollfish?user_id={user_id}&amount={payout}&transaction_id={unique_id}
   ```

### Creating Tasks in Admin Panel
After signing up as admin and adding your offerwall accounts:
1. Go to Admin Panel → Tasks
2. Add each task with the correct `networkOfferId` matching your offerwall offer IDs
3. Set `revenuePerCompletion` based on the network's payout rate
4. Enable the task

---

## STEP 8 — Running Tests

```bash
cd backend

# Install dev dependencies
npm install

# Run all tests
npm test

# Run with coverage report
npm run test:coverage

# Watch mode (during development)
npm run test:watch
```

Expected output:
```
PASS tests/taskora.test.js
  AUTH Tests
    ✓ registers a new user successfully
    ✓ rejects duplicate email
    ✓ rejects short password
    ...
  Payout Engine — Unit Tests
    ✓ MAX_PAYOUT_PCT is exactly 60
    ✓ payout pool never exceeds 60% of revenue
    ...

Test Suites: 1 passed
Tests:       35+ passed
```

---

## STEP 9 — Custom Domain (Optional)

### Buy a domain
- Namecheap, GoDaddy, or Cloudflare Registrar
- Recommended: `taskora.app` or `taskora.pk`

### Connect to Render
1. Backend service → Settings → **Custom Domain** → add `api.taskora.app`
2. Frontend service → Settings → **Custom Domain** → add `taskora.app`
3. In your domain registrar DNS settings, add:
   ```
   CNAME  api     →  taskora-api.onrender.com
   CNAME  @       →  taskora.onrender.com
   ```
4. Render auto-provisions SSL (Let's Encrypt) — wait ~10 minutes

### Update all URLs
After custom domain is live, update in Render env vars:
```
FRONTEND_URL      = https://taskora.app
VITE_API_URL      = https://api.taskora.app/api
GOOGLE_CALLBACK_URL = https://api.taskora.app/auth/google/callback
```
Also update Google OAuth authorized redirect URIs to `https://api.taskora.app/auth/google/callback`

---

## STEP 10 — Pre-Launch Security Checklist

- [ ] JWT_SECRET is a 64-char random string (NOT the default)
- [ ] MONGODB_URI is for a production Atlas cluster (not local)
- [ ] .env file is in .gitignore (never committed to GitHub)
- [ ] FRONTEND_URL set to your actual domain (not *)
- [ ] CORS allows only your frontend domain
- [ ] All offerwall postback secrets configured
- [ ] Admin account created and role set to "admin"
- [ ] First earning cycle started (auto-created on server start)
- [ ] SSL certificate active (https:// on all URLs)
- [ ] At least one task created and enabled in admin panel
- [ ] Test full user journey: register → task → withdrawal request
- [ ] Test daily bonus
- [ ] Test admin dashboard loads correctly
- [ ] Test postback with a manual curl:
  ```bash
  curl "https://api.taskora.app/api/postback/adgate?user_id=YOUR_USER_ID&offer_id=test&amount=0.50&transaction_id=test_txn_001"
  # Should return: 1
  ```

---

## STEP 11 — Post-Launch Monitoring

### Render Dashboard
- Monitor memory/CPU usage on backend service
- Set up email alerts for service crashes

### MongoDB Atlas
- Enable **Database Auditing** for security
- Set up **Alerts** for high connection counts
- Monitor **Real-time Performance** panel

### Key metrics to watch
- Daily active users
- Tasks completed per day
- Revenue per day (RevenueRecord collection)
- Fraud score distribution (FraudLog collection)
- Withdrawal request queue length

---

## QUICK REFERENCE — All API Endpoints

```
POST  /api/auth/register
POST  /api/auth/login
POST  /api/auth/send-verification
GET   /api/auth/verify-email?token=
POST  /api/auth/forgot-password
POST  /api/auth/reset-password
GET   /auth/google
GET   /auth/google/callback

GET   /api/user/me
POST  /api/user/daily-bonus
GET   /api/user/transactions

GET   /api/tasks
POST  /api/tasks/:id/start

GET   /api/postback/adgate
GET   /api/postback/offertoro
GET   /api/postback/wannads
GET   /api/postback/cpx
GET   /api/postback/pollfish

POST  /api/withdraw/request
GET   /api/withdraw/history

GET   /api/admin/dashboard
GET   /api/admin/users
PATCH /api/admin/users/:id/status
GET   /api/admin/withdrawals
PATCH /api/admin/withdrawals/:id/approve
PATCH /api/admin/withdrawals/:id/reject
GET   /api/admin/tasks
PATCH /api/admin/tasks/:id
POST  /api/admin/cycle/close
POST  /api/admin/cycle/start
POST  /api/admin/optimizer/run
GET   /api/admin/fraud-logs
PATCH /api/admin/fraud-logs/:id/resolve

GET   /health
```
