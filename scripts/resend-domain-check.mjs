// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { Resend } from "resend";
import { loadLocalEnv } from "./lib/load-local-env.mjs";

loadLocalEnv();

const apiKey = process.env.RESEND_API_KEY;
const from = process.env.RESEND_FROM;
const shouldVerify = process.argv.includes("--verify");

if (!apiKey || !from) {
  console.log("Resend domain check");
  console.log("");
  if (!apiKey) console.log("FAIL RESEND_API_KEY is not set.");
  if (!from) console.log("FAIL RESEND_FROM is not set.");
  console.log("");
  console.log("Set values locally or pull production env before running:");
  console.log("vercel env pull .env.local");
  console.log("npm run resend:domain");
  process.exit(1);
}

const senderEmail = extractEmail(from);
const senderDomain = senderEmail?.split("@")[1];

if (!senderDomain || senderDomain === "resend.dev") {
  console.log("Resend domain check");
  console.log("");
  console.log(`FAIL RESEND_FROM does not contain a verified custom sender: ${from}`);
  process.exit(1);
}

const resend = new Resend(apiKey);
const { data, error } = await resend.domains.list();

if (error) {
  console.log("Resend domain check");
  console.log("");
  console.log(`FAIL Could not list Resend domains: ${error.message}`);
  process.exit(1);
}

const domains = Array.isArray(data?.data) ? data.data : [];
const domain = domains.find((candidate) => candidate.name === senderDomain);

console.log("Resend domain check");
console.log("");
console.log(`Sender: ${from}`);
console.log(`Domain: ${senderDomain}`);
console.log("");

if (!domain) {
  console.log(`FAIL ${senderDomain} was not found in Resend domains.`);
  console.log("Add and verify it in Resend, then rerun this command.");
  process.exit(1);
}

console.log(`Domain status: ${domain.status}`);
console.log(`Sending: ${domain.capabilities?.sending ?? "unknown"}`);
console.log(`Receiving: ${domain.capabilities?.receiving ?? "unknown"}`);

if (shouldVerify && domain.status !== "verified") {
  const verifyResult = await resend.domains.verify(domain.id);
  if (verifyResult.error) {
    console.log("");
    console.log(`FAIL Resend verify request failed: ${verifyResult.error.message}`);
    process.exit(1);
  }
  console.log("");
  console.log("Triggered Resend domain verification.");
}

const details = await resend.domains.get(domain.id);
if (details.error) {
  console.log("");
  console.log(`WARN Could not fetch DNS records: ${details.error.message}`);
} else {
  const records = details.data?.records ?? [];
  if (records.length) {
    console.log("");
    console.log("DNS records");
    for (const record of records) {
      console.log(`${record.status} ${record.type} ${record.name} -> ${record.value}`);
    }
  }
}

if (domain.status !== "verified" || domain.capabilities?.sending !== "enabled") {
  console.log("");
  console.log("FAIL Resend sender domain is not fully ready for sending.");
  process.exit(1);
}

console.log("");
console.log("Resend sender domain is ready for production sending.");

function extractEmail(value) {
  const angleMatch = value.match(/<([^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)>/);
  if (angleMatch) return angleMatch[1].toLowerCase();

  const directMatch = value.match(/[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+/);
  return directMatch?.[0].toLowerCase() ?? null;
}
