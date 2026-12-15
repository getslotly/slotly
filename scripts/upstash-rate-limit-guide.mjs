// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { loadLocalEnv } from "./lib/load-local-env.mjs";

loadLocalEnv();

const restUrl = process.env.UPSTASH_REDIS_REST_URL;
const restToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const hasRestUrl = Boolean(restUrl?.trim());
const hasRestToken = Boolean(restToken?.trim());
const validRestUrl = hasRestUrl ? isHttpsUrl(restUrl) : false;

console.log("Slotly durable rate limiting guide");
console.log("");
console.log(`${hasRestUrl ? (validRestUrl ? "PASS" : "WARN") : "MISS"} UPSTASH_REDIS_REST_URL`);
console.log(`${hasRestToken ? "PASS" : "MISS"} UPSTASH_REDIS_REST_TOKEN`);
console.log("");

console.log("Why this matters:");
console.log("- Slotly works without Upstash, but rate limits are per server instance.");
console.log("- Upstash Redis makes middleware rate limits durable across Vercel instances.");
console.log("- This protects login, booking, and public routes more consistently in production.");
console.log("");

console.log("Setup steps:");
console.log("1. Create an Upstash Redis database in the same general region as the Vercel project.");
console.log("2. Copy the REST URL and REST token from Upstash.");
console.log("3. Add both values to Vercel production:");
if (!hasRestUrl) console.log("vercel env add UPSTASH_REDIS_REST_URL production");
if (!hasRestToken) console.log("vercel env add UPSTASH_REDIS_REST_TOKEN production");
if (hasRestUrl && hasRestToken) console.log("Both Upstash env values are present locally.");
console.log("");

console.log("Verify after adding values:");
console.log("vercel env pull .env.local --environment=production --yes");
console.log("npm run launch:env");
console.log("npm run launch:ready");
console.log("");

console.log("Runtime signal:");
console.log("- Requests include X-RateLimit-* headers when middleware rate limiting is active.");
console.log("- Settings > Production readiness should show Durable rate limiting as Ready after deploy.");

if (hasRestUrl && !validRestUrl) process.exitCode = 1;

function isHttpsUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}
