// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildAuthEmails } from "../../scripts/lib/auth-emails.mjs";

const dir = path.resolve(__dirname, "../../supabase/templates");
const brand = JSON.parse(readFileSync(path.join(dir, "brand.json"), "utf8"));
const emails = buildAuthEmails(brand);

describe("Supabase auth email templates", () => {
  it.each(Object.keys(emails))("%s.html matches scripts/build-auth-emails.mjs (run npm run emails:build)", (name) => {
    expect(readFileSync(path.join(dir, `${name}.html`), "utf8")).toBe(emails[name as keyof typeof emails].html);
  });

  it("puts the Supabase action in every email", () => {
    for (const [name, { html }] of Object.entries(emails)) {
      const action = name === "reauthentication" ? "{{ .Token }}" : 'href="{{ .ConfirmationURL }}"';
      expect(html, name).toContain(action);
    }
  });

  it("stays generic when brand.json is empty", () => {
    const generic = buildAuthEmails({});
    for (const { html } of Object.values(generic)) {
      expect(html).toContain('src="{{ .SiteURL }}/email/slotly-logo.png"');
      expect(html).not.toMatch(/getslotly\.io|mailto:/);
    }
  });
});
