// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

// Writes supabase/templates/*.html from scripts/lib/auth-emails.mjs and supabase/templates/brand.json.
// --check: write nothing; exit 1 if any template differs from what would be written.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildAuthEmails } from "./lib/auth-emails.mjs";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "templates");
const brand = JSON.parse(readFileSync(join(dir, "brand.json"), "utf8"));
const check = process.argv.includes("--check");
let stale = 0;

for (const [name, { subject, html }] of Object.entries(buildAuthEmails(brand))) {
  const file = join(dir, `${name}.html`);
  let current = null;
  try {
    current = readFileSync(file, "utf8");
  } catch {}
  if (current === html) continue;
  if (check) {
    stale++;
    console.log(`out of date: supabase/templates/${name}.html`);
  } else {
    writeFileSync(file, html);
    console.log(`wrote supabase/templates/${name}.html  (subject: ${subject})`);
  }
}
if (check && stale) {
  console.log("Run `npm run emails:build` to regenerate.");
  process.exit(1);
}
if (!check) console.log("Paste changed templates into Supabase (Authentication > Emails > Templates); see supabase/templates/README.md.");
