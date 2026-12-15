// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { loadLocalEnv } from "./lib/load-local-env.mjs";

loadLocalEnv();

const checks = [
  {
    key: "STRIPE_SECRET_KEY",
    label: "Stripe secret key",
    validate: (value) => /^sk_(test|live)_/.test(value),
  },
  {
    key: "STRIPE_WEBHOOK_SECRET",
    label: "Stripe webhook signing secret",
    validate: (value) => /^whsec_/.test(value),
  },
  {
    key: "STRIPE_PRO_PRICE_ID",
    label: "Standard subscription price ID (legacy env key)",
    validate: (value) => /^price_/.test(value),
  },
  {
    key: "STRIPE_TEAM_PRICE_ID",
    label: "Team subscription price ID",
    validate: (value) => /^price_/.test(value),
  },
  {
    key: "STRIPE_CONNECT_REQUIRED",
    label: "Require Connect for paid booking transfers",
    optional: true,
    validate: (value) => value === "true" || value === "false",
  },
  {
    key: "STRIPE_APPLICATION_FEE_PERCENT",
    label: "Platform fee percent for connected paid bookings",
    optional: true,
    validate: (value) => Number.isFinite(Number(value)) && Number(value) >= 0,
  },
];

const baseUrl = process.env.NEXT_PUBLIC_MARKETING_URL || "http://localhost:3000";
const webhookUrl = `${baseUrl.replace(/\/+$/, "")}/api/billing/webhook`;

console.log("Slotly Stripe billing guide");
console.log("");
console.log(`Webhook endpoint: ${webhookUrl}`);
console.log("");

for (const check of checks) {
  const value = process.env[check.key];
  const present = Boolean(value?.trim());
  const valid = present ? check.validate(value.trim()) : false;
  const mark = present ? (valid ? "PASS" : "WARN") : check.optional ? "SKIP" : "MISS";
  console.log(`${mark} ${check.key} - ${check.label}`);
}

console.log("");
console.log("Stripe setup steps:");
console.log("1. Create Standard ($10/month) and Team ($15/seat/month) recurring prices in Stripe.");
console.log("   Enterprise starts at $10,000/year and uses a sales-assisted contract.");
console.log("2. Add a webhook endpoint for the Slotly production URL above.");
console.log("3. Subscribe the webhook endpoint to these events:");
console.log("   - customer.subscription.created");
console.log("   - customer.subscription.updated");
console.log("   - customer.subscription.deleted");
console.log("   - checkout.session.completed");
console.log("   - checkout.session.expired");
console.log("   - account.updated");
console.log("4. Enable Stripe Connect Express if hosts will sell paid booking links.");
console.log("5. Add the production env values in Vercel.");
console.log("");

console.log("Vercel commands for missing required values:");
for (const check of checks.filter((candidate) => !candidate.optional)) {
  if (!process.env[check.key]?.trim()) console.log(`vercel env add ${check.key} production`);
}
console.log("");

console.log("Optional Connect env values:");
console.log("vercel env add STRIPE_CONNECT_REQUIRED production");
console.log("vercel env add STRIPE_APPLICATION_FEE_PERCENT production");
console.log("");

console.log("Verify after adding values:");
console.log("vercel env pull .env.local --environment=production --yes");
console.log("npm run launch:env");
console.log("npm run launch:ready");
console.log("");
console.log("Runtime verification:");
console.log("- Settings > Production readiness should show Payments as Ready after a connected host completes onboarding.");
console.log("- A paid event type should redirect invitees to Stripe Checkout before confirmation.");
