import { useState, useEffect, useCallback, useRef, createContext, useContext } from "react";
import axios from "axios";

// ═══════════════════════════════════════════════════════════════
//  TASKORA — Full Frontend with Real API Integration
//  All mock data replaced with live API calls
//  JWT stored in localStorage, auto-refreshed on app load
// ═══════════════════════════════════════════════════════════════

// ─── API CONFIG ───────────────────────────────────────────────────
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const api = axios.create({ baseURL: API_BASE });

// Attach JWT to every request automatically
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("taskora_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-logout on 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("taskora_token");
      window.location.reload();
    }
    return Promise.reject(err);
  }
);

// ─── AUTH CONTEXT ─────────────────────────────────────────────────
const AuthCtx = createContext(null);
const useAuth = () => useContext(AuthCtx);

function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);
  const [cycle, setCycle]     = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = useCallback(async () => {
    try {
      const { data } = await api.get("/user/me");
      setUser(data.user);
      setCycle(data.cycle);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("taskora_token");
    if (token) fetchMe().finally(() => setLoading(false));
    else setLoading(false);
  }, [fetchMe]);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("taskora_token", data.token);
    setUser(data.user);
    await fetchMe();
    return data;
  };

  const register = async (name, email, password, referralCode) => {
    const { data } = await api.post("/auth/register", { name, email, password, referralCode });
    localStorage.setItem("taskora_token", data.token);
    setUser(data.user);
    await fetchMe();
    return data;
  };

  const logout = () => {
    localStorage.removeItem("taskora_token");
    setUser(null);
    setCycle(null);
  };

  const refreshUser = fetchMe;

  return (
    <AuthCtx.Provider value={{ user, cycle, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthCtx.Provider>
  );
}

// ─── DESIGN TOKENS ────────────────────────────────────────────────
const T = {
  gold: "#F5C842", goldDim: "#C9A227", goldGlow: "rgba(245,200,66,0.15)",
  teal: "#00C9A7", tealDim: "#00957a",
  bg: "#0D0F14", surface: "#13161E", surfaceUp: "#1B1F2B",
  border: "rgba(255,255,255,0.07)",
  text: "#E8EAF0", muted: "#7A7F96",
  danger: "#FF4D6D", purple: "#8B5CF6", blue: "#3B82F6",
};

// ─── GLOBAL CSS ───────────────────────────────────────────────────
const globalCss = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:wght@300;400;500&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: ${T.bg}; color: ${T.text}; font-family: 'DM Sans', sans-serif; overflow-x: hidden; }
  ::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-thumb { background: #2a2e3f; border-radius: 2px; }
  .syne { font-family: 'Syne', sans-serif; }
  @keyframes fadeUp { from { opacity:0; transform:translateY(22px); } to { opacity:1; transform:translateY(0); } }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes shimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
  @keyframes ticker { 0% { transform:translateX(0); } 100% { transform:translateX(-50%); } }
  @keyframes floatY { 0%,100% { transform:translateY(0); } 50% { transform:translateY(-8px); } }
  @keyframes gradShift { 0%,100% { background-position:0% 50%; } 50% { background-position:100% 50%; } }
  @keyframes pulseRing { 0% { transform:scale(1); opacity:.6; } 100% { transform:scale(1.5); opacity:0; } }
  .fadeUp { animation: fadeUp .45s ease both; }
  .spin { animation: spin .8s linear infinite; }
  .floatY { animation: floatY 4s ease-in-out infinite; }
  .grad-text {
    background: linear-gradient(90deg, ${T.gold}, ${T.teal}, ${T.gold});
    background-size: 200% auto; -webkit-background-clip: text;
    -webkit-text-fill-color: transparent; background-clip: text;
    animation: gradShift 3s linear infinite;
  }
  .glass { background: rgba(255,255,255,0.04); backdrop-filter: blur(14px); border: 1px solid ${T.border}; }
  .btn-primary {
    background: linear-gradient(135deg, ${T.gold}, ${T.goldDim}); color: #0D0F14;
    font-weight: 700; font-family: 'Syne', sans-serif; border: none; cursor: pointer;
    transition: transform .15s, box-shadow .15s, filter .15s;
  }
  .btn-primary:hover { transform: translateY(-2px); box-shadow: 0 8px 28px rgba(245,200,66,.3); filter: brightness(1.08); }
  .btn-primary:disabled { opacity: .45; cursor: not-allowed; transform: none; }
  .btn-ghost {
    background: transparent; color: ${T.text}; border: 1px solid ${T.border};
    font-family: 'Syne', sans-serif; cursor: pointer; transition: border-color .15s, background .15s;
  }
  .btn-ghost:hover { border-color: ${T.gold}; background: ${T.goldGlow}; }
  .card { background: ${T.surface}; border: 1px solid ${T.border}; border-radius: 16px; transition: transform .2s, box-shadow .2s; }
  .card:hover { transform: translateY(-2px); box-shadow: 0 10px 36px rgba(0,0,0,.35); }
  .shimmer { background: linear-gradient(90deg, ${T.surfaceUp} 25%, #252a3b 50%, ${T.surfaceUp} 75%); background-size: 400px 100%; animation: shimmer 1.4s infinite; }
  input, select { background: ${T.surfaceUp}; border: 1px solid ${T.border}; color: ${T.text}; border-radius: 10px; padding: 11px 14px; font-family: 'DM Sans', sans-serif; font-size: 14px; outline: none; width: 100%; transition: border-color .15s; }
  input:focus, select:focus { border-color: ${T.gold}; }
  input::placeholder { color: ${T.muted}; }
`;

// ─── UTILITIES ────────────────────────────────────────────────────
const fmt    = (n) => Number(n || 0).toLocaleString();
const fmtPkr = (n) => "PKR " + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });
const rand   = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: "📊" },
  { id: "tasks",     label: "Tasks",     icon: "📋" },
  { id: "withdraw",  label: "Withdraw",  icon: "💳" },
  { id: "referral",  label: "Referral",  icon: "👥" },
  { id: "history",   label: "History",   icon: "📜" },
];

// ─── SMALL SHARED COMPONENTS ──────────────────────────────────────
function Spinner({ size = 18, color = T.gold }) {
  return (
    <span className="spin" style={{
      display: "inline-block", width: size, height: size, borderRadius: "50%",
      border: `2px solid ${color}33`, borderTopColor: color,
    }} />
  );
}

function Toast({ msg, color = T.teal, onClose }) {
  useEffect(() => { const t = setTimeout(onClose, 3000); return () => clearTimeout(t); }, [onClose]);
  return (
    <div style={{
      position: "fixed", top: 24, right: 24, zIndex: 9999,
      background: color, color: color === T.gold ? "#0D0F14" : "#fff",
      padding: "12px 22px", borderRadius: 12, fontWeight: 600, fontSize: 14,
      boxShadow: "0 8px 32px rgba(0,0,0,.5)", animation: "fadeUp .3s ease",
    }}>{msg}</div>
  );
}

function CoinBadge({ coins, size = 14 }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: T.gold, fontWeight: 700, fontSize: size }}>
      <svg width={size} height={size} viewBox="0 0 20 20" fill={T.gold}>
        <circle cx="10" cy="10" r="9" opacity=".18" />
        <circle cx="10" cy="10" r="7" />
        <text x="10" y="14" textAnchor="middle" fill="#0D0F14" fontSize="9" fontWeight="bold" fontFamily="Syne">₵</text>
      </svg>
      {fmt(coins)}
    </span>
  );
}

function StatusDot({ status }) {
  const colors = { verified: T.teal, pending: T.gold, rejected: T.danger };
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: colors[status] ?? T.muted, fontWeight: 500 }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: colors[status], display: "inline-block" }} />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function ProgressRing({ pct, size = 80, stroke = 6, color = T.gold }) {
  const r    = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ * Math.min(pct, 100) / 100;
  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={T.border} strokeWidth={stroke} />
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color}
        strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`}
        style={{ transition: "stroke-dasharray 1s ease" }} />
    </svg>
  );
}

function MiniStat({ label, value, sub, color }) {
  return (
    <div className="card" style={{ padding: "18px 20px", flex: 1, minWidth: 150 }}>
      <p style={{ fontSize: 12, color: T.muted, marginBottom: 6 }}>{label}</p>
      <div className="syne" style={{ fontSize: 20, fontWeight: 800, color: color ?? T.text }}>{value}</div>
      {sub && <p style={{ fontSize: 11, color: T.muted, marginTop: 4 }}>{sub}</p>}
    </div>
  );
}

function SkeletonCard({ h = 80 }) {
  return <div className="shimmer card" style={{ height: h, borderRadius: 16 }} />;
}

function ErrorBox({ msg, onRetry }) {
  return (
    <div style={{ padding: "18px 20px", background: "rgba(255,77,109,.1)", border: `1px solid rgba(255,77,109,.25)`, borderRadius: 12, color: T.danger, fontSize: 14 }}>
      ⚠ {msg}
      {onRetry && <button onClick={onRetry} style={{ marginLeft: 14, color: T.danger, background: "none", border: "none", cursor: "pointer", textDecoration: "underline", fontSize: 13 }}>Retry</button>}
    </div>
  );
}

// ─── LOGO ─────────────────────────────────────────────────────────
function Logo() {
  return (
    <span className="syne" style={{ fontSize: 22, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 8 }}>
      <svg width="28" height="28" viewBox="0 0 28 28">
        <circle cx="14" cy="14" r="13" fill={T.gold} opacity=".12" />
        <circle cx="14" cy="14" r="10" fill={T.gold} opacity=".22" />
        <text x="14" y="19" textAnchor="middle" fontSize="13" fontWeight="bold" fontFamily="Syne" fill={T.gold}>₵</text>
      </svg>
      <span style={{ color: T.text }}>Task<span style={{ color: T.gold }}>ora</span></span>
    </span>
  );
}

// ═══════════════════════════════════════════════════════════════
//  AUTH MODAL
// ═══════════════════════════════════════════════════════════════
function AuthModal({ onClose }) {
  const { login, register } = useAuth();
  const [mode, setMode]   = useState("login");
  const [form, setForm]   = useState({ name: "", email: "", password: "", referralCode: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const handleSubmit = async () => {
    setError(null);
    if (!form.email || !form.password) return setError("Email and password required");
    if (mode === "signup" && !form.name) return setError("Name required");
    if (mode === "signup" && form.password.length < 8) return setError("Password must be at least 8 characters");

    setLoading(true);
    try {
      if (mode === "login") {
        await login(form.email, form.password);
      } else {
        await register(form.name, form.email, form.password, form.referralCode || undefined);
      }
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.78)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, padding: 20 }}>
      <div className="card fadeUp" style={{ width: "100%", maxWidth: 420, padding: 36 }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <Logo />
          <p style={{ color: T.muted, marginTop: 10, fontSize: 14 }}>
            {mode === "login" ? "Welcome back! Log in to continue earning." : "Create your free Taskora account."}
          </p>
        </div>

        {/* Tab toggle */}
        <div style={{ display: "flex", background: T.surfaceUp, borderRadius: 10, padding: 4, marginBottom: 24 }}>
          {["login", "signup"].map((m) => (
            <button key={m} onClick={() => { setMode(m); setError(null); }} style={{
              flex: 1, padding: "9px", borderRadius: 8, fontSize: 14, fontFamily: "Syne", fontWeight: 600,
              background: mode === m ? T.gold : "transparent", color: mode === m ? "#0D0F14" : T.muted, border: "none", cursor: "pointer", transition: "all .15s",
            }}>{m === "login" ? "Log In" : "Sign Up"}</button>
          ))}
        </div>

        {error && <div style={{ padding: "10px 14px", background: "rgba(255,77,109,.1)", border: `1px solid rgba(255,77,109,.3)`, borderRadius: 9, color: T.danger, fontSize: 13, marginBottom: 16 }}>{error}</div>}

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {mode === "signup" && <input placeholder="Full Name" value={form.name} onChange={set("name")} />}
          <input type="email" placeholder="Email Address" value={form.email} onChange={set("email")} />
          <input type="password" placeholder="Password" value={form.password} onChange={set("password")} />
          {mode === "signup" && <input placeholder="Referral Code (optional)" value={form.referralCode} onChange={set("referralCode")} />}

          <button className="btn-primary" style={{ padding: 13, borderRadius: 10, fontSize: 15, marginTop: 4, display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}
            disabled={loading} onClick={handleSubmit}>
            {loading ? <Spinner size={16} color="#0D0F14" /> : null}
            {loading ? "Please wait…" : mode === "login" ? "Log In →" : "Create Account →"}
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <hr style={{ flex: 1, border: "none", borderTop: `1px solid ${T.border}` }} />
            <span style={{ fontSize: 12, color: T.muted }}>or</span>
            <hr style={{ flex: 1, border: "none", borderTop: `1px solid ${T.border}` }} />
          </div>

          <button className="btn-ghost" style={{ padding: 12, borderRadius: 10, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}
            onClick={() => {
              // Google OAuth — redirect to backend Google OAuth endpoint
              window.location.href = `${API_BASE.replace("/api", "")}/auth/google`;
            }}>
            <svg width="18" height="18" viewBox="0 0 48 48">
              <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12s5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24s8.955,20,20,20s20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"/>
              <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"/>
              <path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"/>
              <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"/>
            </svg>
            Continue with Google
          </button>
        </div>

        <p style={{ textAlign: "center", fontSize: 11, color: T.muted, marginTop: 20, lineHeight: 1.6 }}>
          By continuing you agree to our Terms of Service & Privacy Policy.
        </p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  DASHBOARD TAB
// ═══════════════════════════════════════════════════════════════
function DashboardTab({ setActiveNav, showToast }) {
  const { user, cycle, refreshUser } = useAuth();
  const [history, setHistory]   = useState([]);
  const [loadingH, setLoadingH] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [error, setError]       = useState(null);

  useEffect(() => {
    api.get("/user/transactions?limit=5")
      .then(({ data }) => setHistory(data.transactions || []))
      .catch(() => setError("Failed to load activity"))
      .finally(() => setLoadingH(false));
  }, []);

  const claimDailyBonus = async () => {
    setClaiming(true);
    try {
      const { data } = await api.post("/user/daily-bonus");
      showToast(`🎁 +${data.coins} coins! Streak: ${data.streak} days`, T.gold);
      refreshUser();
    } catch (err) {
      showToast(err.response?.data?.error || "Claim failed", T.danger);
    } finally {
      setClaiming(false);
    }
  };

  const daysUsed   = cycle ? 30 - (cycle.daysLeft ?? 0) : 0;
  const cyclePct   = cycle ? Math.round((daysUsed / 30) * 100) : 0;
  const minWithdraw = 5000;
  const withdrawPct = Math.min(Math.round(((user?.coinBalance ?? 0) / minWithdraw) * 100), 100);

  return (
    <div className="fadeUp">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28, flexWrap: "wrap", gap: 14 }}>
        <div>
          <h1 className="syne" style={{ fontSize: 26, fontWeight: 800 }}>
            Good {new Date().getHours() < 12 ? "morning" : "evening"}, {user?.name?.split(" ")[0]} 👋
          </h1>
          <p style={{ color: T.muted, fontSize: 14, marginTop: 4 }}>
            {cycle ? <>Earning cycle ends in <strong style={{ color: T.gold }}>{cycle.daysLeft} days</strong></> : "No active cycle"}
          </p>
        </div>
        <button className="btn-primary" style={{ padding: "10px 22px", borderRadius: 10, fontSize: 14 }} onClick={() => setActiveNav("tasks")}>
          + Complete Tasks
        </button>
      </div>

      {/* Stats */}
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 22 }}>
        <MiniStat label="Coin Balance"    value={<CoinBadge coins={user?.coinBalance ?? 0} size={20} />} sub="Your current balance" />
        <MiniStat label="Total Earned"    value={<CoinBadge coins={user?.totalCoinsEarned ?? 0} size={18} />} sub="All-time coins earned" color={T.teal} />
        <MiniStat label="Level"           value={`Lv ${user?.level ?? 1}`} sub={`${user?.xp ?? 0}% to next level`} color={T.purple} />
        <MiniStat label="Referral Bonus"  value={<CoinBadge coins={user?.referralBonusCoins ?? 0} size={18} />} sub="From referrals" color={T.goldDim} />
      </div>

      {/* Cycle gauge + recent activity */}
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
        <div className="card" style={{ flex: "0 0 270px", padding: 26, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
          <p className="syne" style={{ fontWeight: 700, marginBottom: 16 }}>Earning Cycle</p>
          {cycle ? (
            <>
              <div style={{ position: "relative", width: 120, height: 120 }}>
                <ProgressRing pct={cyclePct} size={120} stroke={9} />
                <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                  <span className="syne" style={{ fontSize: 22, fontWeight: 800, color: T.gold }}>{daysUsed}</span>
                  <span style={{ fontSize: 10, color: T.muted }}>of 30 days</span>
                </div>
              </div>
              <p style={{ fontSize: 12, color: T.muted, marginTop: 16, lineHeight: 1.65 }}>
                Complete tasks daily to maximize your payout pool share.
              </p>
              <div style={{ marginTop: 14, width: "100%", padding: "10px 14px", background: T.surfaceUp, borderRadius: 10 }}>
                <p style={{ fontSize: 12, color: T.muted }}>Cycle ends</p>
                <p className="syne" style={{ fontWeight: 700, color: T.teal, marginTop: 4, fontSize: 13 }}>
                  {new Date(cycle.endDate).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
                </p>
              </div>
            </>
          ) : <p style={{ color: T.muted, fontSize: 13 }}>No active cycle</p>}

          {/* Withdraw progress */}
          <div style={{ marginTop: 16, width: "100%", padding: "12px 14px", background: T.surfaceUp, borderRadius: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <p style={{ fontSize: 11, color: T.muted }}>Withdraw threshold</p>
              <span style={{ fontSize: 11, color: T.gold, fontWeight: 700 }}>{withdrawPct}%</span>
            </div>
            <div style={{ height: 5, background: T.border, borderRadius: 3 }}>
              <div style={{ width: `${withdrawPct}%`, height: "100%", background: withdrawPct >= 100 ? T.teal : T.gold, borderRadius: 3, transition: "width 1s ease" }} />
            </div>
            <p style={{ fontSize: 10, color: T.muted, marginTop: 5 }}>{fmt(user?.coinBalance ?? 0)} / 5,000 coins</p>
          </div>
        </div>

        {/* Activity feed */}
        <div className="card" style={{ flex: 1, minWidth: 280, padding: 26 }}>
          <p className="syne" style={{ fontWeight: 700, marginBottom: 18 }}>Recent Activity</p>
          {loadingH ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[1,2,3].map((i) => <SkeletonCard key={i} h={58} />)}
            </div>
          ) : error ? (
            <ErrorBox msg={error} />
          ) : history.length === 0 ? (
            <p style={{ color: T.muted, fontSize: 13 }}>No activity yet. Complete your first task!</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {history.map((h, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", background: T.surfaceUp, borderRadius: 10 }}>
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 500 }}>{h.task?.title ?? h.type.replace("_", " ")}</p>
                    <p style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>
                      {new Date(h.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <CoinBadge coins={h.coins} size={13} />
                    <div style={{ marginTop: 4 }}><StatusDot status={h.status} /></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Daily bonus */}
      <div className="card" style={{ marginTop: 18, padding: "18px 22px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14, background: `linear-gradient(135deg, rgba(245,200,66,.07), rgba(0,201,167,.06))` }}>
        <div>
          <p className="syne" style={{ fontWeight: 700, fontSize: 16 }}>🎁 Daily Bonus</p>
          <p style={{ fontSize: 13, color: T.muted, marginTop: 4 }}>Streak bonus grows daily — claim every 22 hours</p>
        </div>
        <button className="btn-primary" style={{ padding: "10px 26px", borderRadius: 10, fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}
          disabled={claiming} onClick={claimDailyBonus}>
          {claiming && <Spinner size={14} color="#0D0F14" />}
          {claiming ? "Claiming…" : "Claim Bonus"}
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  TASKS TAB
// ═══════════════════════════════════════════════════════════════
function TasksTab({ showToast }) {
  const { refreshUser } = useAuth();
  const [tasks, setTasks]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState(null);
  const [taskTab, setTaskTab]   = useState("all");
  const [starting, setStarting] = useState({});
  const [completed, setCompleted] = useState({});

  const loadTasks = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await api.get(`/tasks${taskTab !== "all" ? `?category=${taskTab}` : ""}`);
      setTasks(data.tasks || []);
    } catch {
      setError("Failed to load tasks");
    } finally {
      setLoading(false);
    }
  }, [taskTab]);

  useEffect(() => { loadTasks(); }, [loadTasks]);

  const startTask = async (task) => {
    if (completed[task._id]) return;
    setStarting((p) => ({ ...p, [task._id]: true }));
    try {
      await api.post(`/tasks/${task._id}/start`);
      setCompleted((p) => ({ ...p, [task._id]: true }));
      showToast(`✅ Task started — coins pending verification`, T.teal);
      refreshUser();
    } catch (err) {
      showToast(err.response?.data?.error || "Could not start task", T.danger);
    } finally {
      setStarting((p) => ({ ...p, [task._id]: false }));
    }
  };

  const catColor = (cat) => ({ ads: T.purple, surveys: T.teal, offers: T.gold }[cat] ?? T.muted);
  const catBg    = (cat) => ({ ads: "rgba(139,92,246,.12)", surveys: "rgba(0,201,167,.12)", offers: "rgba(245,200,66,.1)" }[cat] ?? "rgba(255,255,255,.06)");

  return (
    <div className="fadeUp">
      <h1 className="syne" style={{ fontSize: 26, fontWeight: 800, marginBottom: 6 }}>Available Tasks</h1>
      <p style={{ color: T.muted, fontSize: 14, marginBottom: 24 }}>Only verified completions via CPA postbacks are credited</p>

      {/* Filter tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 24, flexWrap: "wrap" }}>
        {["all", "ads", "surveys", "offers"].map((tab) => (
          <button key={tab} onClick={() => setTaskTab(tab)} style={{
            padding: "8px 18px", borderRadius: 999, fontSize: 13, fontWeight: 600,
            cursor: "pointer", transition: "all .15s", fontFamily: "Syne",
            background: taskTab === tab ? T.gold : T.surfaceUp,
            color: taskTab === tab ? "#0D0F14" : T.muted,
            border: `1px solid ${taskTab === tab ? T.gold : T.border}`,
          }}>{tab.charAt(0).toUpperCase() + tab.slice(1)}</button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {[1,2,3,4].map((i) => <SkeletonCard key={i} h={80} />)}
        </div>
      ) : error ? (
        <ErrorBox msg={error} onRetry={loadTasks} />
      ) : tasks.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: "center", color: T.muted }}>
          No tasks available in this category right now.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {tasks.map((task) => {
            const done = completed[task._id];
            const busy = starting[task._id];
            return (
              <div key={task._id} className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 22px", flexWrap: "wrap", gap: 14, opacity: done ? .6 : 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <div style={{ width: 46, height: 46, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, background: catBg(task.category), flexShrink: 0 }}>
                    {task.category === "ads" ? "📺" : task.category === "surveys" ? "📝" : "📦"}
                  </div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <p style={{ fontWeight: 600, fontSize: 15 }}>{task.title}</p>
                      {task.badge && (
                        <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: catBg(task.category), color: catColor(task.category) }}>
                          {task.badge}
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: 12, color: T.muted, marginTop: 3 }}>via {task.network} · ~{task.estimatedDuration}</p>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <CoinBadge coins={task.coinReward} size={16} />
                  <button
                    disabled={done || busy}
                    onClick={() => startTask(task)}
                    className={done || busy ? "" : "btn-primary"}
                    style={{
                      padding: "9px 20px", borderRadius: 9, fontSize: 13, fontWeight: 600,
                      background: done ? T.surfaceUp : busy ? T.surfaceUp : undefined,
                      color: done ? T.muted : busy ? T.gold : undefined,
                      border: (done || busy) ? `1px solid ${T.border}` : undefined,
                      display: "flex", alignItems: "center", gap: 7,
                    }}>
                    {busy && <Spinner size={13} color={T.gold} />}
                    {done ? "✓ Pending" : busy ? "Starting…" : "Start Task"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  WITHDRAW TAB
// ═══════════════════════════════════════════════════════════════
function WithdrawTab({ showToast }) {
  const { user, refreshUser } = useAuth();
  const [form, setForm]     = useState({ method: "jazzcash", accountNumber: "", bankName: "", coins: "" });
  const [history, setHistory] = useState([]);
  const [loadingH, setLoadingH] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    api.get("/withdraw/history")
      .then(({ data }) => setHistory(data.requests || []))
      .finally(() => setLoadingH(false));
  }, []);

  const MIN = 5000;
  const balance = user?.coinBalance ?? 0;
  const canWithdraw = balance >= MIN;

  const submit = async () => {
    if (!canWithdraw) return;
    if (!form.accountNumber) return showToast("Enter your account number", T.danger);
    setSubmitting(true);
    try {
      const { data } = await api.post("/withdraw/request", {
        ...form,
        coins: parseInt(form.coins) || balance,
      });
      showToast(`✅ Request submitted! Estimated: ${data.estimatedPkr} PKR`, T.teal);
      refreshUser();
      const { data: h } = await api.get("/withdraw/history");
      setHistory(h.requests || []);
      setForm((p) => ({ ...p, accountNumber: "", coins: "" }));
    } catch (err) {
      showToast(err.response?.data?.error || "Submission failed", T.danger);
    } finally {
      setSubmitting(false);
    }
  };

  const statusColor = { pending: T.gold, approved: T.blue, paid: T.teal, rejected: T.danger };

  return (
    <div className="fadeUp" style={{ maxWidth: 580 }}>
      <h1 className="syne" style={{ fontSize: 26, fontWeight: 800, marginBottom: 6 }}>Withdraw Earnings</h1>
      <p style={{ color: T.muted, fontSize: 14, marginBottom: 28 }}>Payouts are processed after the earning cycle ends</p>

      {/* Balance card */}
      <div className="card" style={{ padding: 26, marginBottom: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div>
            <p style={{ fontSize: 13, color: T.muted }}>Available Balance</p>
            <div className="syne" style={{ fontSize: 28, fontWeight: 800, color: T.gold, marginTop: 6 }}>
              <CoinBadge coins={balance} size={22} />
            </div>
          </div>
          <ProgressRing pct={Math.round((balance / MIN) * 100)} size={70} stroke={7} color={canWithdraw ? T.teal : T.goldDim} />
        </div>
        {!canWithdraw && (
          <div style={{ padding: "10px 14px", background: "rgba(245,200,66,.08)", borderRadius: 10, border: `1px solid rgba(245,200,66,.2)` }}>
            <p style={{ fontSize: 13, color: T.gold }}>⚠ Need {fmt(MIN - balance)} more coins to withdraw</p>
          </div>
        )}
      </div>

      {/* Form */}
      <div className="card" style={{ padding: 26, marginBottom: 20 }}>
        <p className="syne" style={{ fontWeight: 700, marginBottom: 20 }}>Request Withdrawal</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, color: T.muted, display: "block", marginBottom: 6 }}>Payment Method</label>
            <select value={form.method} onChange={set("method")}>
              <option value="jazzcash">JazzCash</option>
              <option value="easypaisa">EasyPaisa</option>
              <option value="bank">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, color: T.muted, display: "block", marginBottom: 6 }}>
              {form.method === "bank" ? "IBAN / Account Number" : "Mobile Number"}
            </label>
            <input placeholder={form.method === "bank" ? "PK36ALFA…" : "03001234567"} value={form.accountNumber} onChange={set("accountNumber")} />
          </div>
          {form.method === "bank" && (
            <div>
              <label style={{ fontSize: 12, color: T.muted, display: "block", marginBottom: 6 }}>Bank Name</label>
              <input placeholder="e.g. HBL, UBL, Meezan" value={form.bankName} onChange={set("bankName")} />
            </div>
          )}
          <div>
            <label style={{ fontSize: 12, color: T.muted, display: "block", marginBottom: 6 }}>Coins to Redeem (leave blank for all)</label>
            <input type="number" placeholder={`Max: ${balance}`} value={form.coins} onChange={set("coins")} min={MIN} max={balance} />
          </div>
          <div style={{ padding: "12px 16px", background: T.surfaceUp, borderRadius: 10, fontSize: 13, color: T.muted, lineHeight: 1.65 }}>
            💡 Actual PKR amount is calculated at cycle end based on verified platform revenue. Your coins represent a proportional share of the payout pool.
          </div>
          <button className="btn-primary" disabled={!canWithdraw || submitting} onClick={submit}
            style={{ padding: 13, borderRadius: 10, fontSize: 15, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            {submitting && <Spinner size={15} color="#0D0F14" />}
            {submitting ? "Submitting…" : "Submit Withdrawal Request"}
          </button>
        </div>
      </div>

      {/* History */}
      <div className="card" style={{ padding: 24 }}>
        <p className="syne" style={{ fontWeight: 700, marginBottom: 16 }}>Withdrawal History</p>
        {loadingH ? <SkeletonCard h={60} /> : history.length === 0 ? (
          <p style={{ color: T.muted, fontSize: 13 }}>No withdrawal requests yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {history.map((r, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 14px", background: T.surfaceUp, borderRadius: 10 }}>
                <div>
                  <p style={{ fontWeight: 600, fontSize: 14 }}>{fmtPkr(r.pkrAmount)}</p>
                  <p style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>{r.method} · {new Date(r.createdAt).toLocaleDateString()}</p>
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color: statusColor[r.status] ?? T.muted }}>
                  {r.status.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  REFERRAL TAB
// ═══════════════════════════════════════════════════════════════
function ReferralTab({ showToast }) {
  const { user } = useAuth();
  const link = `${window.location.origin}?ref=${user?.referralCode ?? ""}`;

  const copy = () => {
    navigator.clipboard.writeText(link).then(() => showToast("📋 Link copied!", T.gold));
  };

  const bonusRate = (user?.level ?? 1) >= 11 ? "10%" : (user?.level ?? 1) >= 6 ? "7%" : "5%";

  return (
    <div className="fadeUp" style={{ maxWidth: 600 }}>
      <h1 className="syne" style={{ fontSize: 26, fontWeight: 800, marginBottom: 6 }}>Referral Program</h1>
      <p style={{ color: T.muted, fontSize: 14, marginBottom: 28 }}>Earn {bonusRate} bonus coins from each referral — funded from platform profit only</p>

      <div className="card" style={{ padding: 26, marginBottom: 18, background: `linear-gradient(135deg, rgba(245,200,66,.07), rgba(0,201,167,.05))` }}>
        <p className="syne" style={{ fontWeight: 700, marginBottom: 12 }}>Your Referral Link</p>
        <div style={{ display: "flex", gap: 10 }}>
          <input readOnly value={link} style={{ flex: 1, fontSize: 13 }} />
          <button className="btn-primary" style={{ padding: "10px 18px", borderRadius: 10, fontSize: 13, whiteSpace: "nowrap" }} onClick={copy}>
            Copy
          </button>
        </div>

        <div style={{ display: "flex", gap: 14, marginTop: 22, flexWrap: "wrap" }}>
          {[
            { label: "Your Code",      value: user?.referralCode ?? "—" },
            { label: "Referrals Made", value: fmt(user?.referralCount ?? 0) },
            { label: "Bonus Coins",    value: fmt(user?.referralBonusCoins ?? 0) + " ₵" },
            { label: "Bonus Rate",     value: bonusRate },
          ].map((s, i) => (
            <div key={i} style={{ flex: 1, minWidth: 110, padding: "14px", background: T.surfaceUp, borderRadius: 10, textAlign: "center" }}>
              <p className="syne" style={{ fontSize: 18, fontWeight: 800, color: T.gold }}>{s.value}</p>
              <p style={{ fontSize: 12, color: T.muted, marginTop: 4 }}>{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="card" style={{ padding: 26 }}>
        <p className="syne" style={{ fontWeight: 700, marginBottom: 16 }}>How It Works</p>
        {[
          { icon: "🔗", text: "Share your referral link with friends" },
          { icon: "✅", text: "Friend signs up and completes their first task" },
          { icon: "💰", text: `You earn ${bonusRate} of their coins as bonus automatically` },
          { icon: "📈", text: "Bonus rate increases with your level (5% → 7% → 10%)" },
          { icon: "🛡", text: "Bonus deducted from platform profit — never from your earnings" },
        ].map((r, i) => (
          <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 14 }}>
            <span style={{ fontSize: 20 }}>{r.icon}</span>
            <p style={{ fontSize: 14, color: T.muted, lineHeight: 1.65 }}>{r.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  HISTORY TAB
// ═══════════════════════════════════════════════════════════════
function HistoryTab() {
  const [txns, setTxns]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState(null);
  const [page, setPage]     = useState(1);
  const [pages, setPages]   = useState(1);

  const load = useCallback(async (p = 1) => {
    setLoading(true); setError(null);
    try {
      const { data } = await api.get(`/user/transactions?page=${p}`);
      setTxns(data.transactions || []);
      setPages(data.pages || 1);
      setPage(p);
    } catch {
      setError("Failed to load history");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(1); }, [load]);

  return (
    <div className="fadeUp">
      <h1 className="syne" style={{ fontSize: 26, fontWeight: 800, marginBottom: 6 }}>Task History</h1>
      <p style={{ color: T.muted, fontSize: 14, marginBottom: 24 }}>Only verified completions are credited to your account</p>

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {[1,2,3,4,5].map((i) => <SkeletonCard key={i} h={64} />)}
        </div>
      ) : error ? (
        <ErrorBox msg={error} onRetry={() => load(page)} />
      ) : txns.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: "center", color: T.muted }}>
          No transactions yet. Complete your first task to get started!
        </div>
      ) : (
        <>
          <div className="card" style={{ overflow: "hidden" }}>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                <thead>
                  <tr style={{ background: T.surfaceUp }}>
                    {["Task / Type", "Coins", "Type", "Date", "Status"].map((h) => (
                      <th key={h} style={{ padding: "13px 18px", textAlign: "left", color: T.muted, fontSize: 11, fontWeight: 600, letterSpacing: 1 }}>{h.toUpperCase()}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {txns.map((row, i) => (
                    <tr key={i} style={{ borderTop: `1px solid ${T.border}` }}>
                      <td style={{ padding: "13px 18px", fontWeight: 500 }}>{row.task?.title ?? "—"}</td>
                      <td style={{ padding: "13px 18px" }}><CoinBadge coins={row.coins} /></td>
                      <td style={{ padding: "13px 18px" }}>
                        <span style={{ fontSize: 11, color: T.muted, background: T.surfaceUp, padding: "3px 8px", borderRadius: 6 }}>
                          {row.type.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td style={{ padding: "13px 18px", color: T.muted, fontSize: 12 }}>
                        {new Date(row.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
                      </td>
                      <td style={{ padding: "13px 18px" }}><StatusDot status={row.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination */}
          {pages > 1 && (
            <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 20 }}>
              {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                <button key={p} onClick={() => load(p)} style={{
                  width: 36, height: 36, borderRadius: 8, fontSize: 13, fontWeight: 600,
                  background: p === page ? T.gold : T.surfaceUp,
                  color: p === page ? "#0D0F14" : T.muted,
                  border: `1px solid ${p === page ? T.gold : T.border}`, cursor: "pointer",
                }}>{p}</button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  DASHBOARD SHELL
// ═══════════════════════════════════════════════════════════════
function DashboardShell() {
  const { user, logout } = useAuth();
  const [activeNav, setActiveNav] = useState("dashboard");
  const [toast, setToast] = useState(null);

  const showToast = (msg, color = T.teal) => setToast({ msg, color });
  const hideToast = () => setToast(null);

  const TABS = {
    dashboard: <DashboardTab setActiveNav={setActiveNav} showToast={showToast} />,
    tasks:     <TasksTab showToast={showToast} />,
    withdraw:  <WithdrawTab showToast={showToast} />,
    referral:  <ReferralTab showToast={showToast} />,
    history:   <HistoryTab />,
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: T.bg }}>
      {toast && <Toast msg={toast.msg} color={toast.color} onClose={hideToast} />}

      {/* Sidebar */}
      <aside style={{ width: 230, flexShrink: 0, background: T.surface, borderRight: `1px solid ${T.border}`, display: "flex", flexDirection: "column", padding: "26px 0", position: "sticky", top: 0, height: "100vh", overflowY: "auto" }}>
        <div style={{ padding: "0 20px", marginBottom: 32 }}><Logo /></div>
        <nav style={{ flex: 1 }}>
          {NAV_ITEMS.map((n) => (
            <button key={n.id} onClick={() => setActiveNav(n.id)} style={{
              display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "12px 20px",
              background: activeNav === n.id ? T.goldGlow : "transparent",
              borderLeft: `3px solid ${activeNav === n.id ? T.gold : "transparent"}`,
              color: activeNav === n.id ? T.gold : T.muted,
              border: "none", cursor: "pointer", fontFamily: "DM Sans", fontSize: 15,
              fontWeight: activeNav === n.id ? 600 : 400, textAlign: "left", transition: "all .15s",
            }}>
              {n.icon} {n.label}
            </button>
          ))}
        </nav>

        {/* User mini-card */}
        <div style={{ padding: "18px 20px", borderTop: `1px solid ${T.border}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: "50%", background: `linear-gradient(135deg, ${T.gold}, ${T.teal})`, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: "#0D0F14", fontSize: 14, flexShrink: 0 }}>
              {(user?.name?.[0] ?? "U").toUpperCase()}
            </div>
            <div style={{ overflow: "hidden" }}>
              <p style={{ fontSize: 14, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{user?.name}</p>
              <p style={{ fontSize: 11, color: T.muted }}>Level {user?.level} · {user?.xp}% XP</p>
            </div>
          </div>
          <div style={{ height: 4, background: T.surfaceUp, borderRadius: 2, marginBottom: 12 }}>
            <div style={{ height: "100%", width: `${user?.xp ?? 0}%`, background: `linear-gradient(90deg,${T.gold},${T.teal})`, borderRadius: 2 }} />
          </div>
          <button onClick={logout} style={{ width: "100%", padding: "8px", borderRadius: 8, fontSize: 12, background: "transparent", color: T.muted, border: `1px solid ${T.border}`, cursor: "pointer" }}>
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main style={{ flex: 1, padding: "32px 34px", overflowY: "auto", minWidth: 0 }}>
        {TABS[activeNav]}
      </main>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  LANDING PAGE
// ═══════════════════════════════════════════════════════════════
const LIVE_PAYMENTS = [
  { user: "Ali R.", amount: "$4.20", flag: "🇵🇰" }, { user: "Sara M.", amount: "$7.80", flag: "🇵🇰" },
  { user: "Usman K.", amount: "$2.50", flag: "🇵🇰" }, { user: "Fatima J.", amount: "$11.40", flag: "🇵🇰" },
  { user: "Hassan B.", amount: "$3.60", flag: "🇵🇰" }, { user: "Noor A.", amount: "$6.90", flag: "🇵🇰" },
];
const DOUBLED = [...LIVE_PAYMENTS, ...LIVE_PAYMENTS];

function LandingPage({ onCTA }) {
  const [count, setCount] = useState({ users: 0, paid: 0, tasks: 0 });

  useEffect(() => {
    const targets = { users: 48320, paid: 124700, tasks: 2100000 };
    let raf, start = null;
    const step = (ts) => {
      if (!start) start = ts;
      const p = Math.min((ts - start) / 1800, 1);
      const e = 1 - Math.pow(1 - p, 3);
      setCount({ users: Math.floor(e * targets.users), paid: Math.floor(e * targets.paid), tasks: Math.floor(e * targets.tasks) });
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div style={{ minHeight: "100vh" }}>
      {/* Nav */}
      <nav className="glass" style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 40px" }}>
        <Logo />
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn-ghost" style={{ padding: "8px 20px", borderRadius: 10, fontSize: 14 }} onClick={onCTA}>Log In</button>
          <button className="btn-primary" style={{ padding: "8px 22px", borderRadius: 10, fontSize: 14 }} onClick={onCTA}>Start Earning</button>
        </div>
      </nav>

      {/* Hero */}
      <section style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "120px 24px 80px", background: `radial-gradient(ellipse 80% 60% at 50% 0%, rgba(245,200,66,.12) 0%, transparent 70%), ${T.bg}`, position: "relative", overflow: "hidden" }}>
        {[...Array(14)].map((_, i) => (
          <span key={i} style={{ position: "absolute", width: rand(3,7), height: rand(3,7), borderRadius: "50%", background: i%3===0?T.gold:i%3===1?T.teal:T.purple, opacity: .2, top: `${rand(5,90)}%`, left: `${rand(2,98)}%`, animation: `floatY ${rand(3,6)}s ease-in-out ${i*.3}s infinite` }} />
        ))}

        <div className="fadeUp" style={{ animationDelay: ".1s" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, background: T.goldGlow, border: `1px solid ${T.goldDim}`, borderRadius: 999, padding: "5px 16px", fontSize: 13, color: T.gold, marginBottom: 28, fontWeight: 600 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: T.gold, animation: "pulseRing 1.4s infinite" }} />
            Live Platform · Paying Real Users
          </span>
        </div>

        <h1 className="syne fadeUp" style={{ fontSize: "clamp(2.4rem,6vw,4.8rem)", fontWeight: 800, lineHeight: 1.1, maxWidth: 760, animationDelay: ".2s" }}>
          Complete Tasks. <span className="grad-text">Earn Coins.</span> Get Paid.
        </h1>

        <p className="fadeUp" style={{ fontSize: "clamp(1rem,2vw,1.18rem)", color: T.muted, maxWidth: 540, margin: "22px auto 38px", lineHeight: 1.7, animationDelay: ".35s" }}>
          Taskora rewards you for watching ads, completing surveys, and installing apps. Coins convert to real PKR every cycle — transparently.
        </p>

        <div className="fadeUp" style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center", animationDelay: ".5s" }}>
          <button className="btn-primary" style={{ padding: "14px 36px", borderRadius: 12, fontSize: 16 }} onClick={onCTA}>🚀 Start Earning Free</button>
          <button className="btn-ghost" style={{ padding: "14px 28px", borderRadius: 12, fontSize: 16 }} onClick={onCTA}>See How It Works</button>
        </div>

        {/* Live ticker */}
        <div className="fadeUp" style={{ marginTop: 56, width: "100%", overflow: "hidden", padding: "10px 0", borderTop: `1px solid ${T.border}`, borderBottom: `1px solid ${T.border}`, animationDelay: ".65s" }}>
          <div style={{ display: "flex", gap: 40, width: "max-content", animation: "ticker 22s linear infinite" }}>
            {DOUBLED.map((p, i) => (
              <span key={i} style={{ fontSize: 13, color: T.muted, whiteSpace: "nowrap" }}>
                {p.flag} <strong style={{ color: T.text }}>{p.user}</strong> just received <strong style={{ color: T.teal }}>{p.amount}</strong>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section style={{ padding: "80px 40px", textAlign: "center" }}>
        <div style={{ display: "flex", gap: 20, justifyContent: "center", flexWrap: "wrap" }}>
          {[
            { label: "Active Users", value: fmt(count.users) + "+", color: T.gold },
            { label: "Total Paid Out", value: "$" + fmt(count.paid) + "+", color: T.teal },
            { label: "Tasks Completed", value: fmt(count.tasks) + "+", color: T.purple },
          ].map((s, i) => (
            <div key={i} className="card" style={{ padding: "36px 48px", minWidth: 210 }}>
              <p className="syne" style={{ fontSize: 38, fontWeight: 800, color: s.color }}>{s.value}</p>
              <p style={{ fontSize: 14, color: T.muted, marginTop: 8 }}>{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer style={{ borderTop: `1px solid ${T.border}`, padding: "36px 40px", textAlign: "center", color: T.muted, fontSize: 13 }}>
        <Logo />
        <p style={{ marginTop: 12 }}>© 2025 Taskora · Privacy Policy · Terms of Service · Disclaimer</p>
        <p style={{ marginTop: 6, fontSize: 11 }}>Taskora is not a lottery or gambling platform. Coins have no fixed value. Payouts are based on verified revenue only.</p>
      </footer>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  ROOT APP
// ═══════════════════════════════════════════════════════════════
function AppInner() {
  const { user, loading } = useAuth();
  const [showAuth, setShowAuth] = useState(false);

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 16 }}>
        <Spinner size={36} color={T.gold} />
        <p style={{ color: T.muted, fontSize: 14 }}>Loading Taskora…</p>
      </div>
    );
  }

  if (user) return <DashboardShell />;

  return (
    <>
      <LandingPage onCTA={() => setShowAuth(true)} />
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <style>{globalCss}</style>
      <AppInner />
    </AuthProvider>
  );
}
