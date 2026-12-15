// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

async function cspFor(source: string) {
  const rules = (await nextConfig.headers?.()) ?? [];
  const rule = rules.find((r) => r.source === source);
  const csp = rule?.headers.find((h) => h.key === "Content-Security-Policy")?.value ?? "";
  return csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("form-action")) ?? "";
}

describe("Content-Security-Policy form-action", () => {
  it("lets the checkout form hand off to Stripe Checkout on the main site", async () => {
    expect(await cspFor("/((?!embed/).*)")).toBe("form-action 'self' https://checkout.stripe.com");
  });

  it("keeps embeds limited to this site", async () => {
    expect(await cspFor("/embed/:path*")).toBe("form-action 'self'");
  });
});
