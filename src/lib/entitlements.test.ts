// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hasPremiumDomain, planForEmail } from "./entitlements";

describe("email entitlements", () => {
  const original = process.env.PREMIUM_EMAIL_DOMAINS;
  beforeEach(() => {
    process.env.PREMIUM_EMAIL_DOMAINS = "example.org, Partner.test";
  });
  afterEach(() => {
    process.env.PREMIUM_EMAIL_DOMAINS = original;
  });

  it("grants Team access to configured premium domains", () => {
    expect(planForEmail("leader@example.org")).toBe("TEAM");
    expect(planForEmail("Leader@Example.org")).toBe("TEAM");
    expect(hasPremiumDomain("events@partner.test")).toBe(true);
  });

  it("keeps other domains on the free plan", () => {
    expect(planForEmail("leader@example.com")).toBe("FREE");
    expect(planForEmail("missing-domain")).toBe("FREE");
    expect(hasPremiumDomain("leader@example.com")).toBe(false);
  });

  it("grants nothing when unset", () => {
    delete process.env.PREMIUM_EMAIL_DOMAINS;
    expect(planForEmail("leader@example.org")).toBe("FREE");
  });
});
