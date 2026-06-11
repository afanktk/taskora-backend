// ═══════════════════════════════════════════════════════════════
//  TASKORA — Device Fingerprinting (Step 4)
//  Uses FingerprintJS (free open-source version)
//  Install: npm install @fingerprintjs/fingerprintjs
//
//  Add this to your React frontend's main entry (main.jsx or index.js)
// ═══════════════════════════════════════════════════════════════

import FingerprintJS from "@fingerprintjs/fingerprintjs";

// ── Initialize fingerprint once on app load ───────────────────
let cachedFingerprint = null;

export async function getDeviceFingerprint() {
  if (cachedFingerprint) return cachedFingerprint;
  try {
    const fp     = await FingerprintJS.load();
    const result = await fp.get();
    cachedFingerprint = result.visitorId;
    return cachedFingerprint;
  } catch {
    return null;
  }
}

// ── Attach fingerprint to every Axios request ─────────────────
// Add this to your api.js (where you configure the axios instance)
//
// import { getDeviceFingerprint } from "./fingerprint";
//
// api.interceptors.request.use(async (config) => {
//   const token = localStorage.getItem("taskora_token");
//   if (token) config.headers.Authorization = `Bearer ${token}`;
//
//   const fp = await getDeviceFingerprint();
//   if (fp) config.headers["x-device-fingerprint"] = fp;
//
//   return config;
// });

// ── How it works on the backend ───────────────────────────────
// The fraud middleware (middleware/index.js) reads:
//   const fingerprint = req.headers["x-device-fingerprint"] || null;
//
// If the same fingerprint is found on 2+ different user accounts,
// it adds "shared_device_fingerprint" to fraud flags and increases
// the user's fraud score by 35 points.
//
// This catches:
//   - Multi-accounting from same device
//   - Shared device farms
//   - Emulator resets with same hardware fingerprint

export default getDeviceFingerprint;
