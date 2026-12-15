// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { loadLocalEnv } from "./lib/load-local-env.mjs";

loadLocalEnv();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const projectRef = getProjectRef(supabaseUrl);
const hasServiceRole = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
const hasAccessToken = Boolean(process.env.SUPABASE_ACCESS_TOKEN?.trim());

console.log("Slotly Supabase service-role guide");
console.log("");
console.log(`Project ref: ${projectRef ?? "unknown"}`);
console.log(`${hasServiceRole ? "PASS" : "MISS"} SUPABASE_SERVICE_ROLE_KEY local env`);
console.log(`${hasAccessToken ? "PASS" : "MISS"} SUPABASE_ACCESS_TOKEN local env`);
console.log("");

console.log("Use this only as a local bootstrap secret.");
console.log("Do not add SUPABASE_SERVICE_ROLE_KEY to Vercel, GitHub, docs, screenshots, or logs.");
console.log("");

if (!projectRef) {
  console.log("Set NEXT_PUBLIC_SUPABASE_URL first, then rerun this command.");
  process.exitCode = 1;
} else {
  console.log("Retrieve the service-role key:");
  console.log("1. Run supabase login if the CLI is not already authenticated.");
  console.log(`2. Run supabase projects api-keys --project-ref ${projectRef} -o json`);
  console.log("3. Copy only the service_role key into your local .env.local.");
  console.log("");
  console.log("Local .env.local line:");
  console.log("SUPABASE_SERVICE_ROLE_KEY=<paste-service-role-key-here>");
  console.log("");
  console.log("Then bootstrap the production smoke account:");
  console.log("npm run smoke:bootstrap -- --apply");
  console.log("");
  console.log("After bootstrap succeeds, remove SUPABASE_SERVICE_ROLE_KEY from .env.local if you do not need it again.");
}

function getProjectRef(value) {
  if (!value?.trim()) return null;

  try {
    const hostname = new URL(value).hostname;
    const [first] = hostname.split(".");
    return first || null;
  } catch {
    return null;
  }
}
