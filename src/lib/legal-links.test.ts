// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

// Each test re-imports the login, terms, privacy and DPA pages from a clean module cache, which can take
// more than the default 5 s on a busy machine (it timed out in the pre-commit hook). Give this file 20 s.
vi.setConfig({ testTimeout: 20_000 });

async function load(env: Record<string, string>) {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_HOSTED", "");
  vi.stubEnv("LEGAL_TERMS_URL", "");
  vi.stubEnv("LEGAL_PRIVACY_URL", "");
  vi.stubEnv("NEXT_PUBLIC_MARKETING_URL", "https://getslotly.io");
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  const hosted = await import("@/lib/hosted");
  const { SignupConsentLine } = await import("@/app/login/login-client");
  const { SelfHostedFooter } = await import("@/components/landing/marketing-shell");
  const pages = {
    terms: (await import("@/app/terms/page")).default,
    privacy: (await import("@/app/privacy/page")).default,
    dpa: (await import("@/app/legal/dpa/page")).default,
  };
  return {
    hosted,
    pages,
    consent: renderToStaticMarkup(createElement(SignupConsentLine)),
    footer: renderToStaticMarkup(createElement(SelfHostedFooter)),
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("legal link rule", () => {
  it("points to Slotly's pages on hosted and to the operator's http(s) URLs otherwise", async () => {
    const { resolveLegalHref } = await import("@/lib/hosted");
    expect(resolveLegalHref("terms", { hosted: true, termsUrl: "https://x.test/t" })).toBe("/terms");
    expect(resolveLegalHref("privacy", { hosted: true })).toBe("/privacy");
    expect(resolveLegalHref("terms", { hosted: false })).toBeNull();
    expect(resolveLegalHref("terms", { hosted: false, termsUrl: " https://acme.test/terms " })).toBe(
      "https://acme.test/terms",
    );
    expect(resolveLegalHref("privacy", { hosted: false, privacyUrl: "javascript:alert(1)" })).toBeNull();
    expect(resolveLegalHref("privacy", { hosted: false, privacyUrl: "/privacy" })).toBeNull();
  });
});

describe("hosted (getslotly.io)", () => {
  it("serves the legal pages and keeps the same links and wording", async () => {
    const { hosted, pages, consent } = await load({ NEXT_PUBLIC_HOSTED: "true" });
    expect(() => pages.terms()).not.toThrow();
    expect(() => pages.privacy()).not.toThrow();
    expect(() => pages.dpa()).not.toThrow();
    expect(consent).toContain("By continuing, you agree to Slotly&#x27;s");
    expect(consent).toContain('href="/terms"');
    expect(consent).toContain('href="/privacy"');
    expect(consent.replace(/<[^>]+>/g, "")).toBe(
      "By continuing, you agree to Slotly&#x27;s Terms and Privacy.",
    );
    expect(hosted.absoluteLegalHref("privacy")).toBe("https://getslotly.io/privacy");
    expect(hosted.absoluteLegalHref("terms")).toBe("https://getslotly.io/terms");
  });
});

describe("self-hosted", () => {
  it("doesn't serve Slotly's legal pages and shows no legal links without its own URLs", async () => {
    const { hosted, pages, consent, footer } = await load({});
    expect(() => pages.terms()).toThrow();
    expect(() => pages.privacy()).toThrow();
    expect(() => pages.dpa()).toThrow();
    expect(consent).toBe("");
    expect(footer).not.toMatch(/Terms|Privacy/);
    expect(hosted.absoluteLegalHref("privacy")).toBeNull();
    expect(hosted.absoluteLegalHref("terms")).toBeNull();
  });

  it("links to the operator's own documents when LEGAL_TERMS_URL / LEGAL_PRIVACY_URL are set", async () => {
    const { pages, consent, footer, hosted } = await load({
      LEGAL_TERMS_URL: "https://acme.test/terms",
      LEGAL_PRIVACY_URL: "https://acme.test/privacy",
    });
    expect(() => pages.terms()).toThrow();
    expect(consent).toContain("By continuing, you agree to the");
    expect(consent).not.toContain("Slotly");
    expect(consent).toContain('href="https://acme.test/terms"');
    expect(consent).toContain('href="https://acme.test/privacy"');
    expect(footer).toContain('href="https://acme.test/terms"');
    expect(footer).toContain('href="https://acme.test/privacy"');
    expect(hosted.absoluteLegalHref("privacy")).toBe("https://acme.test/privacy");
  });

  it("shows only the link that is set", async () => {
    const { consent, footer } = await load({ LEGAL_PRIVACY_URL: "https://acme.test/privacy" });
    expect(consent).toContain('href="https://acme.test/privacy"');
    expect(consent).not.toContain("Terms");
    expect(footer).not.toContain("Terms");
  });
});
