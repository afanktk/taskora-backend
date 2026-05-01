// ═══════════════════════════════════════════════════════════════
//  TASKORA — Legal Pages
//  Privacy Policy · Terms of Service · Disclaimer
//  Drop this file into your frontend/src/pages/Legal.jsx
// ═══════════════════════════════════════════════════════════════

const css = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0D0F14; color: #E8EAF0; font-family: 'DM Sans', sans-serif; }
  .legal-wrap { max-width: 760px; margin: 0 auto; padding: 80px 32px; }
  .legal-wrap h1 { font-family: 'Syne', sans-serif; font-size: 2rem; font-weight: 800; color: #F5C842; margin-bottom: 8px; }
  .legal-wrap h2 { font-family: 'Syne', sans-serif; font-size: 1.1rem; font-weight: 700; margin: 32px 0 10px; color: #E8EAF0; }
  .legal-wrap p, .legal-wrap li { font-size: 15px; line-height: 1.8; color: #B0B5C8; margin-bottom: 10px; }
  .legal-wrap ul { padding-left: 20px; margin-bottom: 12px; }
  .legal-wrap li { margin-bottom: 6px; }
  .legal-wrap a { color: #00C9A7; text-decoration: none; }
  .legal-wrap .meta { font-size: 13px; color: #7A7F96; margin-bottom: 36px; }
  .legal-wrap .divider { border: none; border-top: 1px solid rgba(255,255,255,0.07); margin: 48px 0; }
  .tab-bar { display: flex; gap: 0; background: #1B1F2B; border-radius: 12px; padding: 4px; margin-bottom: 48px; }
  .tab-btn { flex: 1; padding: 10px; border-radius: 9px; border: none; cursor: pointer; font-family: 'Syne', sans-serif; font-size: 13px; font-weight: 600; transition: all .15s; background: transparent; color: #7A7F96; }
  .tab-btn.active { background: #F5C842; color: #0D0F14; }
  nav.top-nav { position: fixed; top: 0; left: 0; right: 0; z-index: 100; background: rgba(13,15,20,0.9); backdrop-filter: blur(12px); border-bottom: 1px solid rgba(255,255,255,0.07); display: flex; align-items: center; justify-content: space-between; padding: 14px 40px; }
`;

const LAST_UPDATED = "April 1, 2025";
const COMPANY      = "Taskora";
const EMAIL        = "support@taskora.app";
const WEBSITE      = "https://taskora.app";

// ─── PRIVACY POLICY ──────────────────────────────────────────
const PrivacyPolicy = () => (
  <div>
    <h1>Privacy Policy</h1>
    <p className="meta">Last updated: {LAST_UPDATED} · Effective immediately upon registration</p>

    <p>
      At {COMPANY}, accessible from {WEBSITE}, one of our main priorities is the privacy of our visitors and users.
      This Privacy Policy document contains types of information that is collected and recorded by {COMPANY} and how we use it.
    </p>

    <h2>1. Information We Collect</h2>
    <p>When you register or use Taskora, we may collect the following information:</p>
    <ul>
      <li><strong>Personal Identification:</strong> Name, email address, phone number (for withdrawal accounts)</li>
      <li><strong>Device Information:</strong> IP address, device fingerprint, browser type, operating system</li>
      <li><strong>Usage Data:</strong> Tasks completed, coins earned, login timestamps, pages visited</li>
      <li><strong>Payment Information:</strong> JazzCash/EasyPaisa account number, bank IBAN (for payouts only — we do not store payment card data)</li>
      <li><strong>Referral Data:</strong> Referral codes used and referral relationships</li>
    </ul>

    <h2>2. How We Use Your Information</h2>
    <ul>
      <li>To operate and maintain the Taskora platform</li>
      <li>To process coin rewards, payout calculations, and withdrawal requests</li>
      <li>To detect and prevent fraud, bot activity, and abuse</li>
      <li>To send transactional emails (verification, withdrawal confirmations, cycle summaries)</li>
      <li>To improve our platform, tasks, and user experience</li>
      <li>To comply with legal obligations</li>
    </ul>

    <h2>3. Fraud Detection & Device Data</h2>
    <p>
      To protect the integrity of our rewards system, Taskora collects IP addresses and device fingerprints.
      This data is used solely to prevent duplicate accounts, VPN abuse, and fraudulent task completions.
      It is never sold to third parties.
    </p>

    <h2>4. Third-Party Services</h2>
    <p>We integrate with the following third-party services which have their own privacy policies:</p>
    <ul>
      <li><strong>AdGate Media, OfferToro, Wannads</strong> — Offerwall partners (task completion tracking)</li>
      <li><strong>CPX Research, Pollfish</strong> — Survey partners</li>
      <li><strong>Google AdMob, Unity Ads</strong> — Rewarded ad partners</li>
      <li><strong>Google Analytics</strong> — Website analytics (anonymized)</li>
      <li><strong>Google OAuth</strong> — Optional sign-in (we only receive your name and email)</li>
    </ul>

    <h2>5. Cookies</h2>
    <p>
      Taskora uses cookies and similar tracking technologies to maintain your session, remember preferences,
      and analyze site traffic. You can disable cookies in your browser settings, though some features
      may not function correctly without them.
    </p>

    <h2>6. Data Retention</h2>
    <p>
      We retain your account data for as long as your account is active or as needed to provide services.
      Transaction records are kept for 3 years for legal and financial compliance. You may request deletion
      of your account by emailing <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
    </p>

    <h2>7. Your Rights</h2>
    <ul>
      <li>Request access to your personal data</li>
      <li>Request correction of inaccurate data</li>
      <li>Request deletion of your account and data</li>
      <li>Opt out of non-transactional emails</li>
    </ul>

    <h2>8. Children's Privacy</h2>
    <p>
      Taskora is not intended for users under the age of 18. We do not knowingly collect data from minors.
      If you believe a minor has registered, contact us immediately.
    </p>

    <h2>9. Changes to This Policy</h2>
    <p>
      We may update this Privacy Policy from time to time. We will notify registered users of significant
      changes via email. Your continued use of the platform after changes constitutes acceptance.
    </p>

    <h2>10. Contact Us</h2>
    <p>If you have questions about this Privacy Policy, contact us at: <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
  </div>
);

// ─── TERMS OF SERVICE ─────────────────────────────────────────
const TermsOfService = () => (
  <div>
    <h1>Terms of Service</h1>
    <p className="meta">Last updated: {LAST_UPDATED} · By using Taskora you agree to these terms</p>

    <p>
      These Terms of Service ("Terms") govern your use of the Taskora platform operated by {COMPANY}.
      Please read them carefully before registering or using our services.
    </p>

    <h2>1. Eligibility</h2>
    <ul>
      <li>You must be at least 18 years of age to use Taskora</li>
      <li>You must have a valid email address and provide accurate registration information</li>
      <li>One account per person — multiple accounts are strictly prohibited</li>
      <li>You must not use VPNs, proxies, or bot software to complete tasks</li>
    </ul>

    <h2>2. The Coin & Rewards System</h2>
    <p>
      Taskora uses a virtual coin system. <strong>Coins are NOT currency and have no fixed monetary value.</strong>
      They represent a proportional share of the platform's payout pool at the end of each earning cycle.
    </p>
    <ul>
      <li>Coins are earned by completing verified tasks (ads, surveys, app installs)</li>
      <li>Only completions verified via CPA postbacks from our network partners are credited</li>
      <li>Unverified completions receive zero coins regardless of effort</li>
      <li>Coin values fluctuate based on total platform revenue and total coins in circulation</li>
    </ul>

    <h2>3. Payout System</h2>
    <p>The payout formula is:</p>
    <ul>
      <li>Total Revenue (R) = verified earnings from all offerwall/ad partners</li>
      <li>Payout Pool (P) = maximum 60% of R (admin may set lower)</li>
      <li>Platform Profit = minimum 40% of R (guaranteed)</li>
      <li>Your Payout = (Your Coins ÷ Total Cycle Coins) × Payout Pool</li>
    </ul>
    <p>
      Payouts are calculated at the end of each earning cycle (30, 60, or 90 days) and require admin approval.
      Minimum withdrawal threshold is 5,000 coins. {COMPANY} reserves the right to adjust the payout percentage
      within the stated maximum.
    </p>

    <h2>4. Prohibited Activities</h2>
    <p>The following are strictly prohibited and will result in immediate account termination without payout:</p>
    <ul>
      <li>Creating multiple accounts (ban evasion, coin farming)</li>
      <li>Using VPNs, proxies, Tor, or IP-masking tools</li>
      <li>Using bots, scripts, or automated tools to complete tasks</li>
      <li>Clicking, viewing, or interacting with ads fraudulently</li>
      <li>Sharing accounts or allowing others to complete tasks on your behalf</li>
      <li>Attempting to exploit, hack, or reverse-engineer the platform</li>
      <li>Providing false information during registration or withdrawal</li>
    </ul>

    <h2>5. Account Suspension & Banning</h2>
    <p>
      Taskora uses automated fraud detection. Accounts flagged for suspicious activity may be suspended
      pending review. Banned accounts forfeit all accumulated coins and are ineligible for payouts.
      Taskora's fraud decisions are final.
    </p>

    <h2>6. Referral Program</h2>
    <ul>
      <li>Referral bonuses (5–10% of referee's earnings) are paid from platform profit only</li>
      <li>Self-referral, fake referrals, and referral rings are prohibited</li>
      <li>Referral bonuses may be revoked if the referred user is found fraudulent</li>
    </ul>

    <h2>7. Intellectual Property</h2>
    <p>
      All content on Taskora — including the brand, logo, UI, and code — is the intellectual property of {COMPANY}.
      You may not copy, reproduce, or redistribute any part of the platform.
    </p>

    <h2>8. Limitation of Liability</h2>
    <p>
      {COMPANY} is not liable for: loss of earnings due to technical failures, changes in partner network payouts,
      incorrect payment details provided by users, or any indirect/consequential damages.
      Total liability is limited to the coin balance in your account at the time of dispute.
    </p>

    <h2>9. Modifications</h2>
    <p>
      We reserve the right to modify these Terms at any time. Continued use of the platform after changes
      constitutes acceptance. We will notify users of material changes via email.
    </p>

    <h2>10. Governing Law</h2>
    <p>These Terms are governed by the laws of Pakistan. Disputes shall be resolved through binding arbitration.</p>

    <h2>11. Contact</h2>
    <p>Questions about these Terms? Email us: <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
  </div>
);

// ─── DISCLAIMER ───────────────────────────────────────────────
const Disclaimer = () => (
  <div>
    <h1>Disclaimer</h1>
    <p className="meta">Last updated: {LAST_UPDATED}</p>

    <h2>1. Not a Lottery or Gambling Platform</h2>
    <p>
      Taskora is a legitimate rewards platform where users earn coins by completing real tasks.
      It is <strong>not</strong> a lottery, sweepstakes, gambling, or games-of-chance platform.
      Coin earnings are directly tied to verified task completions — not random chance.
    </p>

    <h2>2. Coins Are Not Currency</h2>
    <p>
      Virtual coins issued by Taskora have no fixed monetary value and are not legal tender, cryptocurrency,
      or any form of regulated financial instrument. Coin-to-PKR conversion rates vary each cycle based
      on actual verified platform revenue. Past payout rates do not guarantee future rates.
    </p>

    <h2>3. No Guaranteed Income</h2>
    <p>
      Taskora does not guarantee any specific level of earnings. Actual payouts depend on:
    </p>
    <ul>
      <li>The total verified revenue generated in the earning cycle</li>
      <li>The total number of coins earned by all users in that cycle</li>
      <li>Your individual verified coin balance</li>
      <li>Admin-set payout pool percentage (maximum 60%)</li>
    </ul>

    <h2>4. Third-Party Task Verification</h2>
    <p>
      Task completion and coin credit depend on verification signals received from third-party CPA networks
      (AdGate, OfferToro, etc.). Taskora is not responsible for delays, failures, or disputes arising
      from third-party network systems. Only postback-verified completions are credited.
    </p>

    <h2>5. Ad Content Disclaimer</h2>
    <p>
      Advertisements shown through Taskora's partner networks are provided by third parties.
      Taskora does not endorse, guarantee, or take responsibility for any products, services,
      or content advertised through these offers.
    </p>

    <h2>6. Tax Responsibility</h2>
    <p>
      Users are solely responsible for declaring and paying any applicable taxes on income earned through
      Taskora in their jurisdiction. Taskora does not provide tax advice.
    </p>

    <h2>7. Platform Availability</h2>
    <p>
      Taskora does not guarantee uninterrupted access. The platform may be unavailable during maintenance,
      updates, or due to technical issues. Scheduled downtime will be announced in advance when possible.
    </p>

    <h2>8. Contact</h2>
    <p>For questions regarding this disclaimer: <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
  </div>
);

// ─── LEGAL PAGE ROUTER COMPONENT ──────────────────────────────
// Add to your React Router: <Route path="/legal" element={<LegalPages />} />
// Or use as a standalone page.

export default function LegalPages({ defaultTab = "privacy" }) {
  const [tab, setTab] = React.useState(defaultTab);

  const TABS = [
    { id: "privacy",    label: "Privacy Policy" },
    { id: "terms",      label: "Terms of Service" },
    { id: "disclaimer", label: "Disclaimer" },
  ];

  const CONTENT = {
    privacy:    <PrivacyPolicy />,
    terms:      <TermsOfService />,
    disclaimer: <Disclaimer />,
  };

  return (
    <>
      <style>{css}</style>

      {/* Top Nav */}
      <nav className="top-nav">
        <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "#E8EAF0" }}>
          Task<span style={{ color: "#F5C842" }}>ora</span>
        </span>
        <a href="/" style={{ color: "#7A7F96", fontSize: 14, textDecoration: "none" }}>← Back to Platform</a>
      </nav>

      <div className="legal-wrap" style={{ paddingTop: 120 }}>
        {/* Tab switcher */}
        <div className="tab-bar">
          {TABS.map((t) => (
            <button key={t.id} className={`tab-btn${tab === t.id ? " active" : ""}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        {CONTENT[tab]}

        <hr className="divider" />
        <p style={{ fontSize: 13, color: "#7A7F96", textAlign: "center" }}>
          Questions? Contact us at <a href={`mailto:${EMAIL}`} style={{ color: "#00C9A7" }}>{EMAIL}</a>
        </p>
      </div>
    </>
  );
}

// NOTE: This component uses React.useState — make sure React is imported in your project.
// In Vite/CRA: import React, { useState } from "react"; and replace React.useState with useState.
