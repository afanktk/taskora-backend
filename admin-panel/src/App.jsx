// admin-panel/src/main.jsx
import React, { useState, useEffect } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import AdminApp from "./App"; // AdminPanel.jsx renamed to App.jsx
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const api = axios.create({ baseURL: API_BASE });
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("taskora_admin_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ── Admin Login Page ──────────────────────────────────────────
function AdminLogin({ onLogin }) {
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [error, setError]       = useState(null);
  const [loading, setLoading]   = useState(false);

  const css = `
    @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap');
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #080B10; color: #DDE1ED; font-family: 'Plus Jakarta Sans', sans-serif; }
    @keyframes fadeUp { from { opacity:0; transform:translateY(18px); } to { opacity:1; transform:translateY(0); } }
    input { background: #151B25; border: 1px solid rgba(255,255,255,0.07); color: #DDE1ED; border-radius: 10px; padding: 12px 14px; font-family: 'Plus Jakarta Sans', sans-serif; font-size: 14px; outline: none; width: 100%; transition: border-color .15s; }
    input:focus { border-color: #3B82F6; }
    input::placeholder { color: #636880; }
  `;

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login", { email, password });
      if (data.user?.role !== "admin") {
        setError("Access denied — admin accounts only.");
        return;
      }
      localStorage.setItem("taskora_admin_token", data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err.response?.data?.error || "Login failed. Check credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <style>{css}</style>
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "radial-gradient(ellipse 70% 50% at 50% 0%, rgba(59,130,246,.1) 0%, transparent 70%), #080B10" }}>
        <div style={{ width: "100%", maxWidth: 400, background: "#0E1219", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 16, padding: 40, animation: "fadeUp .4s ease" }}>

          {/* Logo */}
          <div style={{ textAlign: "center", marginBottom: 32 }}>
            <p style={{ fontFamily: "Syne", fontSize: 11, letterSpacing: 3, color: "#636880", marginBottom: 8 }}>TASKORA</p>
            <h1 style={{ fontFamily: "Syne", fontSize: 24, fontWeight: 800, color: "#DDE1ED" }}>Admin Panel</h1>
            <p style={{ fontSize: 13, color: "#636880", marginTop: 8 }}>Authorized access only</p>
          </div>

          {error && (
            <div style={{ padding: "10px 14px", background: "rgba(255,77,109,.1)", border: "1px solid rgba(255,77,109,.25)", borderRadius: 9, color: "#FF4D6D", fontSize: 13, marginBottom: 18 }}>
              {error}
            </div>
          )}

          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label style={{ fontSize: 12, color: "#636880", display: "block", marginBottom: 6 }}>Admin Email</label>
              <input type="email" placeholder="admin@taskora.app" value={email} onChange={e => setEmail(e.target.value)} required />
            </div>
            <div>
              <label style={{ fontSize: 12, color: "#636880", display: "block", marginBottom: 6 }}>Password</label>
              <input type="password" placeholder="••••••••••" value={password} onChange={e => setPassword(e.target.value)} required />
            </div>
            <button type="submit" disabled={loading} style={{
              marginTop: 8, padding: "13px", borderRadius: 10, fontSize: 15, fontWeight: 700,
              fontFamily: "Syne", border: "none", cursor: loading ? "not-allowed" : "pointer",
              background: loading ? "#1B2333" : "linear-gradient(135deg, #3B82F6, #8B5CF6)",
              color: loading ? "#636880" : "#fff", transition: "all .15s",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            }}>
              {loading ? "Signing in…" : "Sign In to Admin →"}
            </button>
          </form>

          <p style={{ textAlign: "center", fontSize: 11, color: "#636880", marginTop: 24 }}>
            🔒 This panel is restricted to Taskora administrators only.
          </p>
        </div>
      </div>
    </>
  );
}

// ── Root with auth guard ──────────────────────────────────────
function Root() {
  const [admin, setAdmin]     = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("taskora_admin_token");
    if (!token) { setChecking(false); return; }
    api.get("/user/me")
      .then(({ data }) => {
        if (data.user?.role === "admin") setAdmin(data.user);
        else localStorage.removeItem("taskora_admin_token");
      })
      .catch(() => localStorage.removeItem("taskora_admin_token"))
      .finally(() => setChecking(false));
  }, []);

  if (checking) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#080B10", color: "#3B82F6", fontFamily: "Plus Jakarta Sans" }}>
        Verifying access…
      </div>
    );
  }

  if (!admin) return <AdminLogin onLogin={setAdmin} />;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/*" element={<AdminApp onLogout={() => { localStorage.removeItem("taskora_admin_token"); setAdmin(null); }} adminUser={admin} api={api} />} />
      </Routes>
    </BrowserRouter>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<Root />);
