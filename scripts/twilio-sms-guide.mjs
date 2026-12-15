// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { loadLocalEnv } from "./lib/load-local-env.mjs";

loadLocalEnv();

const checks = [
  {
    key: "TWILIO_ACCOUNT_SID",
    label: "Twilio account SID",
    validate: (value) => /^AC[a-f0-9]{32}$/i.test(value),
  },
  {
    key: "TWILIO_AUTH_TOKEN",
    label: "Twilio auth token",
    validate: (value) => value.length >= 20,
  },
  {
    key: "TWILIO_FROM_NUMBER",
    label: "Twilio sender phone number",
    validate: (value) => /^\+[1-9]\d{6,14}$/.test(value),
  },
];

console.log("Slotly Twilio SMS guide");
console.log("");

for (const check of checks) {
  const value = process.env[check.key]?.trim();
  const present = Boolean(value);
  const valid = present ? check.validate(value) : false;
  const mark = present ? (valid ? "PASS" : "WARN") : "MISS";
  console.log(`${mark} ${check.key} - ${check.label}`);
}

console.log("");
console.log("Why this matters:");
console.log("- SMS reminders are available in workflow rules and event-type reminder settings.");
console.log("- Without Twilio env values, Slotly records SMS reminder attempts as skipped.");
console.log("- Invitees need a phone number on the booking form for SMS reminders to send.");
console.log("");

console.log("Setup steps:");
console.log("1. Create or use a Twilio Messaging-capable phone number.");
console.log("2. Copy the Account SID, Auth Token, and E.164 sender number.");
console.log("3. Add the values to Vercel production:");
for (const check of checks) {
  if (!process.env[check.key]?.trim()) console.log(`vercel env add ${check.key} production`);
}
console.log("");

console.log("Verify after adding values:");
console.log("vercel env pull .env.local --environment=production --yes");
console.log("npm run launch:env");
console.log("npm run launch:ready");
console.log("");
console.log("Runtime verification:");
console.log("- Settings > Production readiness should show SMS reminders as Ready.");
console.log("- Enable an SMS reminder workflow, book with a phone number, and confirm Twilio logs the message.");
