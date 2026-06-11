// ═══════════════════════════════════════════════════════════════
//  TASKORA — Password Reset Page + Email Verification Banner
//
//  Files to create:
//    frontend/src/pages/ResetPassword.jsx  ← this file
//
//  Add to frontend/src/main.jsx routes:
//    <Route path="/reset-password" element={<ResetPassword />} />
//    <Route path="/forgot-password" element={<ForgotPassword />} />
// ═══════════════════════════════════════════════════════════════

import { useState, useEffect } from "react";
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const api = axios.create({ baseURL: API_BASE });

// ─── SHARED STYLES ────────────────────────────────────────────
const css = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0D0F14; color: #E8EAF0; font-family: 'DM Sans', sans-serif; }
  @keyframes fadeUp { from { opacity:0; transform:translateY(18px); } to { opacity:1; transform:translateY(0); } }
  @keyframes spin { to { transform: rotate(360deg); } }
  input { background: #1B1F2B; border: 1px solid rgba(255,255,255,0.07); color: #E8EAF0; border-radius: 10px; padding: 12px 14px; font-family: 'DM Sans',sans-serif; font-size: 14px; outline: none; width: 100%; transition: border-color .15s; }
  input:focus { border-color: #F5C842; }
  input::placeholder { color: #7A7F96; }
`;

function Spinner() {
  return <span style={{ display:"inline-block", width:16, height:16, borderRadius:"50%", border:"2px solid rgba(13,15,20,.3)", borderTopColor:"#0D0F14", animation:"spin .7s linear infinite" }} />;
}

function PageShell({ children }) {
  return (
    <>
      <style>{css}</style>
      <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", padding:24,
        background:"radial-gradient(ellipse 70% 50% at 50% 0%, rgba(245,200,66,.1) 0%, transparent 70%), #0D0F14" }}>
        <div style={{ width:"100%", maxWidth:420, background:"#13161E", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:40, animation:"fadeUp .4s ease" }}>
          {/* Logo */}
          <div style={{ textAlign:"center", marginBottom:28 }}>
            <a href="/" style={{ textDecoration:"none" }}>
              <span style={{ fontFamily:"Syne,sans-serif", fontSize:22, fontWeight:800, color:"#E8EAF0" }}>
                Task<span style={{ color:"#F5C842" }}>ora</span>
              </span>
            </a>
          </div>
          {children}
        </div>
      </div>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════
//  FORGOT PASSWORD PAGE
//  Route: /forgot-password
// ═══════════════════════════════════════════════════════════════
export function ForgotPassword() {
  const [email, setEmail]     = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent]       = useState(false);
  const [error, setError]     = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (!email) return setError("Please enter your email address");
    setLoading(true); setError(null);
    try {
      await api.post("/auth/forgot-password", { email });
      setSent(true);
    } catch (err) {
      // Always show success (security — don't reveal if email exists)
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell>
      {sent ? (
        <div style={{ textAlign:"center" }}>
          <div style={{ fontSize:48, marginBottom:16 }}>📧</div>
          <h2 style={{ fontFamily:"Syne,sans-serif", fontSize:20, fontWeight:700, marginBottom:10 }}>Check Your Email</h2>
          <p style={{ fontSize:14, color:"#7A7F96", lineHeight:1.65, marginBottom:24 }}>
            If <strong style={{ color:"#E8EAF0" }}>{email}</strong> is registered, you'll receive a password reset link shortly. Check your spam folder if you don't see it.
          </p>
          <a href="/" style={{ color:"#F5C842", fontSize:13, textDecoration:"none" }}>← Back to Taskora</a>
        </div>
      ) : (
        <>
          <h2 style={{ fontFamily:"Syne,sans-serif", fontSize:20, fontWeight:700, marginBottom:6, textAlign:"center" }}>Forgot Password?</h2>
          <p style={{ fontSize:13, color:"#7A7F96", textAlign:"center", marginBottom:24, lineHeight:1.6 }}>
            Enter your email and we'll send you a reset link.
          </p>

          {error && (
            <div style={{ padding:"10px 14px", background:"rgba(255,77,109,.1)", border:"1px solid rgba(255,77,109,.25)", borderRadius:9, color:"#FF4D6D", fontSize:13, marginBottom:16 }}>
              {error}
            </div>
          )}

          <form onSubmit={submit} style={{ display:"flex", flexDirection:"column", gap:14 }}>
            <div>
              <label style={{ fontSize:12, color:"#7A7F96", display:"block", marginBottom:6 }}>Email Address</label>
              <input type="email" placeholder="your@email.com" value={email} onChange={e => setEmail(e.target.value)} required />
            </div>
            <button type="submit" disabled={loading} style={{
              padding:13, borderRadius:10, fontSize:15, fontWeight:700,
              fontFamily:"Syne,sans-serif", border:"none",
              background: loading ? "#1B1F2B" : "linear-gradient(135deg,#F5C842,#C9A227)",
              color: loading ? "#7A7F96" : "#0D0F14",
              cursor: loading ? "not-allowed" : "pointer",
              display:"flex", alignItems:"center", justifyContent:"center", gap:8,
            }}>
              {loading && <Spinner />}
              {loading ? "Sending…" : "Send Reset Link"}
            </button>
          </form>

          <p style={{ textAlign:"center", marginTop:20, fontSize:13 }}>
            <a href="/" style={{ color:"#7A7F96", textDecoration:"none" }}>← Back to Taskora</a>
          </p>
        </>
      )}
    </PageShell>
  );
}

// ═══════════════════════════════════════════════════════════════
//  RESET PASSWORD PAGE
//  Route: /reset-password?token=xxxx
// ═══════════════════════════════════════════════════════════════
export function ResetPassword() {
  const [password, setPassword]   = useState("");
  const [confirm, setConfirm]     = useState("");
  const [loading, setLoading]     = useState(false);
  const [success, setSuccess]     = useState(false);
  const [error, setError]         = useState(null);
  const [showPw, setShowPw]       = useState(false);
  const [strength, setStrength]   = useState(0);

  const token = new URLSearchParams(window.location.search).get("token");

  // Password strength checker
  useEffect(() => {
    let score = 0;
    if (password.length >= 8)                     score++;
    if (/[A-Z]/.test(password))                   score++;
    if (/[0-9]/.test(password))                   score++;
    if (/[^A-Za-z0-9]/.test(password))            score++;
    setStrength(score);
  }, [password]);

  const strengthLabel = ["", "Weak", "Fair", "Good", "Strong"];
  const strengthColor = ["", "#FF4D6D", "#F5C842", "#3B82F6", "#00C9A7"];

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!token) return setError("Invalid reset link. Please request a new one.");
    if (password.length < 8) return setError("Password must be at least 8 characters");
    if (password !== confirm) return setError("Passwords do not match");

    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, password });
      setSuccess(true);
    } catch (err) {
      setError(err.response?.data?.error || "Reset failed. Link may have expired.");
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <PageShell>
        <div style={{ textAlign:"center" }}>
          <div style={{ fontSize:48, marginBottom:16 }}>❌</div>
          <h2 style={{ fontFamily:"Syne,sans-serif", fontWeight:700, marginBottom:10 }}>Invalid Link</h2>
          <p style={{ color:"#7A7F96", fontSize:14, marginBottom:20 }}>This reset link is invalid or has expired.</p>
          <a href="/forgot-password" style={{ color:"#F5C842", fontSize:14 }}>Request a new reset link →</a>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      {success ? (
        <div style={{ textAlign:"center" }}>
          <div style={{ fontSize:48, marginBottom:16 }}>✅</div>
          <h2 style={{ fontFamily:"Syne,sans-serif", fontSize:20, fontWeight:700, marginBottom:10 }}>Password Reset!</h2>
          <p style={{ fontSize:14, color:"#7A7F96", marginBottom:24 }}>
            Your password has been updated successfully. You can now log in.
          </p>
          <a href="/" style={{
            display:"inline-block", padding:"12px 28px", borderRadius:10,
            background:"linear-gradient(135deg,#F5C842,#C9A227)", color:"#0D0F14",
            fontFamily:"Syne,sans-serif", fontWeight:700, fontSize:14, textDecoration:"none",
          }}>Log In to Taskora →</a>
        </div>
      ) : (
        <>
          <h2 style={{ fontFamily:"Syne,sans-serif", fontSize:20, fontWeight:700, marginBottom:6, textAlign:"center" }}>Set New Password</h2>
          <p style={{ fontSize:13, color:"#7A7F96", textAlign:"center", marginBottom:24 }}>
            Choose a strong password for your Taskora account.
          </p>

          {error && (
            <div style={{ padding:"10px 14px", background:"rgba(255,77,109,.1)", border:"1px solid rgba(255,77,109,.25)", borderRadius:9, color:"#FF4D6D", fontSize:13, marginBottom:16 }}>
              {error}
            </div>
          )}

          <form onSubmit={submit} style={{ display:"flex", flexDirection:"column", gap:14 }}>
            <div>
              <label style={{ fontSize:12, color:"#7A7F96", display:"block", marginBottom:6 }}>New Password</label>
              <div style={{ position:"relative" }}>
                <input
                  type={showPw ? "text" : "password"}
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  style={{ paddingRight:44 }}
                  required
                />
                <button type="button" onClick={() => setShowPw(p => !p)} style={{
                  position:"absolute", right:12, top:"50%", transform:"translateY(-50%)",
                  background:"none", border:"none", cursor:"pointer", color:"#7A7F96", fontSize:16,
                }}>{showPw ? "🙈" : "👁"}</button>
              </div>

              {/* Strength bar */}
              {password && (
                <div style={{ marginTop:8 }}>
                  <div style={{ height:4, background:"#1B1F2B", borderRadius:2, overflow:"hidden" }}>
                    <div style={{
                      height:"100%", borderRadius:2, transition:"all .3s ease",
                      width:`${(strength / 4) * 100}%`,
                      background: strengthColor[strength],
                    }} />
                  </div>
                  <p style={{ fontSize:11, color: strengthColor[strength], marginTop:4 }}>
                    {strengthLabel[strength]}
                    {strength < 3 && " — add uppercase, numbers or symbols"}
                  </p>
                </div>
              )}
            </div>

            <div>
              <label style={{ fontSize:12, color:"#7A7F96", display:"block", marginBottom:6 }}>Confirm Password</label>
              <input
                type="password"
                placeholder="Repeat your password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                style={{ borderColor: confirm && confirm !== password ? "#FF4D6D" : undefined }}
                required
              />
              {confirm && confirm !== password && (
                <p style={{ fontSize:11, color:"#FF4D6D", marginTop:4 }}>Passwords don't match</p>
              )}
            </div>

            <button type="submit" disabled={loading || strength < 2} style={{
              padding:13, borderRadius:10, fontSize:15, fontWeight:700,
              fontFamily:"Syne,sans-serif", border:"none",
              background: (loading || strength < 2) ? "#1B1F2B" : "linear-gradient(135deg,#F5C842,#C9A227)",
              color: (loading || strength < 2) ? "#7A7F96" : "#0D0F14",
              cursor: (loading || strength < 2) ? "not-allowed" : "pointer",
              display:"flex", alignItems:"center", justifyContent:"center", gap:8,
            }}>
              {loading && <Spinner />}
              {loading ? "Saving…" : "Reset Password"}
            </button>
          </form>
        </>
      )}
    </PageShell>
  );
}

// ═══════════════════════════════════════════════════════════════
//  EMAIL VERIFICATION BANNER
//  Drop inside DashboardShell — shows after login if unverified
//
//  Usage in App.jsx (DashboardShell):
//    import { EmailVerificationBanner } from "./pages/ResetPassword";
//    <EmailVerificationBanner user={user} />
// ═══════════════════════════════════════════════════════════════
export function EmailVerificationBanner({ user, showToast }) {
  const [sending, setSending] = useState(false);
  const [sent, setSent]       = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (!user || user.emailVerified || dismissed) return null;

  const resend = async () => {
    setSending(true);
    try {
      await api.post("/auth/send-verification");
      setSent(true);
      if (showToast) showToast("📧 Verification email sent!", "#F5C842");
    } catch {
      if (showToast) showToast("Failed to send email. Try again.", "#FF4D6D");
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{
      position:"sticky", top:0, zIndex:50,
      background:"linear-gradient(135deg, rgba(245,200,66,.15), rgba(245,200,66,.08))",
      border:"1px solid rgba(245,200,66,.3)",
      borderRadius:12, padding:"12px 18px", marginBottom:20,
      display:"flex", alignItems:"center", justifyContent:"space-between",
      flexWrap:"wrap", gap:10,
    }}>
      <div style={{ display:"flex", alignItems:"center", gap:10 }}>
        <span style={{ fontSize:18 }}>📧</span>
        <div>
          <p style={{ fontSize:14, fontWeight:600, color:"#F5C842" }}>Verify your email address</p>
          <p style={{ fontSize:12, color:"#C9A227", marginTop:2 }}>
            Check <strong>{user.email}</strong> for a verification link to unlock all features.
          </p>
        </div>
      </div>
      <div style={{ display:"flex", gap:8 }}>
        {!sent ? (
          <button onClick={resend} disabled={sending} style={{
            padding:"7px 16px", borderRadius:8, fontSize:12, fontWeight:700,
            fontFamily:"Syne,sans-serif", border:"none",
            background: sending ? "rgba(245,200,66,.2)" : "#F5C842",
            color: sending ? "#C9A227" : "#0D0F14",
            cursor: sending ? "not-allowed" : "pointer",
            display:"flex", alignItems:"center", gap:5,
          }}>
            {sending && <span style={{ width:11, height:11, borderRadius:"50%", border:"2px solid rgba(0,0,0,.2)", borderTopColor:"#0D0F14", display:"inline-block", animation:"spin .7s linear infinite" }} />}
            {sending ? "Sending…" : "Resend Email"}
          </button>
        ) : (
          <span style={{ fontSize:12, color:"#00C9A7", fontWeight:600 }}>✅ Email sent!</span>
        )}
        <button onClick={() => setDismissed(true)} style={{
          padding:"7px 10px", borderRadius:8, fontSize:12, fontWeight:600,
          background:"transparent", color:"#C9A227", border:"1px solid rgba(245,200,66,.3)", cursor:"pointer",
        }}>✕</button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
//  HOW TO WIRE THESE INTO YOUR APP
// ═══════════════════════════════════════════════════════════════
/*
  1. ROUTES — Add to frontend/src/main.jsx:

     import { ForgotPassword, ResetPassword } from "./pages/ResetPassword";

     <Route path="/forgot-password" element={<ForgotPassword />} />
     <Route path="/reset-password"  element={<ResetPassword />} />


  2. EMAIL VERIFICATION BANNER — Add to DashboardShell in App.jsx:

     import { EmailVerificationBanner } from "./pages/ResetPassword";

     // Inside <main> tag at the top of DashboardShell, before {TABS[activeNav]}:
     <EmailVerificationBanner user={user} showToast={showToast} />


  3. FORGOT PASSWORD LINK — Add to AuthModal in App.jsx:

     // After the login button, add:
     <p style={{ textAlign:"center", fontSize:13, marginTop:8 }}>
       <a href="/forgot-password" style={{ color: T.muted, textDecoration:"none" }}>
         Forgot your password?
       </a>
     </p>
*/

export default ResetPassword;
