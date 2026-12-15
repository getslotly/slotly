// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { loadLocalEnv } from "./lib/load-local-env.mjs";

loadLocalEnv();

const baseUrl = normalizeBaseUrl(
  process.env.NEXT_PUBLIC_MARKETING_URL || "http://localhost:3000",
);

const checks = [
  ["RESEND_API_KEY", process.env.RESEND_API_KEY],
  ["RESEND_FROM", process.env.RESEND_FROM],
  ["RESEND_REPLY_TO", process.env.RESEND_REPLY_TO],
];

console.log("Slotly production email delivery verification");
console.log("");
console.log(`Dashboard URL: ${baseUrl}/dashboard/settings`);
console.log("");

console.log("Current email env status");
for (const [key, value] of checks) {
  console.log(`${value?.trim() ? "PASS" : "MISS"} ${key}`);
}
console.log("");

console.log("Automated checks");
console.log("1. vercel env pull .env.local --environment=production --yes");
console.log("2. npm run resend:domain");
console.log("3. npm run smoke:prod");
console.log("");

console.log("Manual delivery checks");
console.log("1. Sign in as an admin on production.");
console.log("2. Open Dashboard > Settings > Production readiness.");
console.log("3. Send the Settings test email.");
console.log("4. Confirm the message arrives in the admin inbox.");
console.log("5. In Resend, open Logs and confirm the message status is delivered.");
console.log("6. Book a real test meeting from a public booking link.");
console.log("7. Confirm the invitee and host booking emails arrive.");
console.log("8. In Resend Logs, confirm booking confirmation statuses are delivered.");
console.log("");

console.log("Expected sender path");
console.log(`From: ${process.env.RESEND_FROM || "RESEND_FROM not set"}`);
console.log(`Reply-To: ${process.env.RESEND_REPLY_TO || "RESEND_REPLY_TO not set"}`);
console.log("");

console.log("Troubleshooting");
console.log("- If Resend domain fails, fix SPF/DKIM in DNS before testing messages.");
console.log("- If Settings test returns 401, sign in again and retry from the dashboard.");
console.log("- If messages are sent but missing, check spam/quarantine and Resend suppression logs.");
console.log("- If booking emails fail, verify notification preferences are enabled for that host.");

function normalizeBaseUrl(value) {
  return value.replace(/\/+$/, "");
}
