// frontend/src/main.jsx
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import App from "./App";           // Taskora_v2_APIConnected.jsx renamed to App.jsx
import LegalPages from "./pages/Legal";   // Step3_LegalPages.jsx renamed

// Handle Google OAuth callback:
// After Google login, backend redirects to /auth/callback?token=xxx
// This component reads the token and stores it
function OAuthCallback() {
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token  = params.get("token");
    const error  = params.get("error");
    if (token) {
      localStorage.setItem("taskora_token", token);
      window.location.replace("/");
    } else {
      console.error("OAuth error:", error);
      window.location.replace("/?error=oauth_failed");
    }
  }, []);
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0D0F14", color: "#F5C842", fontFamily: "Syne, sans-serif" }}>
      Signing you in…
    </div>
  );
}

// Email verification landing
function VerifyEmail() {
  const [status, setStatus] = React.useState("verifying");

  React.useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) { setStatus("invalid"); return; }
    fetch(`/api/auth/verify-email?token=${token}`)
      .then((r) => r.ok ? setStatus("success") : setStatus("invalid"))
      .catch(() => setStatus("invalid"));
  }, []);

  const msgs = {
    verifying: "Verifying your email…",
    success:   "✅ Email verified! You can now close this tab.",
    invalid:   "❌ Invalid or expired link. Please request a new one.",
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0D0F14", color: "#E8EAF0", fontFamily: "DM Sans, sans-serif", textAlign: "center", padding: 24 }}>
      <div style={{ maxWidth: 400 }}>
        <p style={{ fontSize: 20, fontWeight: 600 }}>{msgs[status]}</p>
        {status !== "verifying" && (
          <a href="/" style={{ display: "inline-block", marginTop: 20, color: "#F5C842" }}>← Back to Taskora</a>
        )}
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/"                element={<App />} />
        <Route path="/auth/callback"   element={<OAuthCallback />} />
        <Route path="/verify-email"    element={<VerifyEmail />} />
        <Route path="/legal"           element={<LegalPages />} />
        <Route path="/privacy"         element={<LegalPages defaultTab="privacy" />} />
        <Route path="/terms"           element={<LegalPages defaultTab="terms" />} />
        <Route path="/disclaimer"      element={<LegalPages defaultTab="disclaimer" />} />
        <Route path="*"                element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
