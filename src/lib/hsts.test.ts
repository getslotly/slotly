// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, describe, expect, it, vi } from "vitest";

async function hstsHeaders() {
  const { default: nextConfig } = await import("../../next.config");
  const rules = (await nextConfig.headers?.()) ?? [];
  return rules.map(
    (rule) =>
      rule.headers.find((h) => h.key === "Strict-Transport-Security")?.value,
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Strict-Transport-Security", () => {
  it("defaults to one year without preload or subdomains", async () => {
    vi.resetModules();
    vi.stubEnv("HSTS_PRELOAD", undefined);
    expect(await hstsHeaders()).toEqual(["max-age=31536000", "max-age=31536000"]);
  });

  it("sends the preload policy when HSTS_PRELOAD is true", async () => {
    vi.resetModules();
    vi.stubEnv("HSTS_PRELOAD", "true");
    expect(await hstsHeaders()).toEqual([
      "max-age=63072000; includeSubDomains; preload",
      "max-age=63072000; includeSubDomains; preload",
    ]);
  });
});
