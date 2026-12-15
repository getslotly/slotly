// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  upsert: vi.fn(),
  rateLimited: null as Response | null,
}));

vi.mock("@/lib/auth", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/lib/prisma", () => ({
  prisma: { waitlistSignup: { upsert: mocks.upsert }, user: { update: vi.fn() } },
}));
vi.mock("@/lib/route-rate-limit", () => ({
  rateLimitOrResponse: vi.fn(async () => mocks.rateLimited),
}));

describe("paid-plan checkout while billing is not live", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_MARKETING_URL", "https://getslotly.io");
    vi.stubEnv("STRIPE_SECRET_KEY", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  for (const signedIn of [true, false]) {
    it(`sends a ${signedIn ? "signed-in" : "signed-out"} visitor to the waitlist page, never a JSON error`, async () => {
      mocks.requireUser.mockImplementation(async () => {
        if (!signedIn) throw new Error("Unauthorized");
        return { id: "u1", email: "a@example.test", stripeCustomerId: null };
      });
      const { GET } = await import("@/app/api/billing/checkout/route");

      const res = await GET(new Request("https://getslotly.io/api/billing/checkout?plan=team"));

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("https://getslotly.io/billing/coming-soon?plan=team");
    });
  }

  it("sends the billing portal link to the same page", async () => {
    mocks.requireUser.mockResolvedValue({ id: "u1", stripeCustomerId: "cus_1" });
    const { GET } = await import("@/app/api/billing/portal/route");

    const res = await GET(new Request("https://getslotly.io/api/billing/portal"));

    expect(res.headers.get("location")).toBe("https://getslotly.io/billing/coming-soon");
  });
});

describe("POST /api/waitlist", () => {
  beforeEach(() => {
    mocks.upsert.mockReset();
    mocks.rateLimited = null;
  });

  const post = async (body: unknown) => {
    const { POST } = await import("@/app/api/waitlist/route");
    return POST(
      new Request("https://getslotly.io/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  };

  it("stores the email and plan once, normalized", async () => {
    const res = await post({ email: "  Pat@Example.TEST ", plan: "team" });

    expect(res.status).toBe(200);
    expect(mocks.upsert).toHaveBeenCalledWith({
      where: { email_plan: { email: "pat@example.test", plan: "team" } },
      create: { email: "pat@example.test", plan: "team" },
      update: {},
    });
  });

  it("rejects a bad email or unknown plan without storing anything", async () => {
    expect((await post({ email: "not-an-email", plan: "standard" })).status).toBe(400);
    expect((await post({ email: "pat@example.test", plan: "enterprise" })).status).toBe(400);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("stops when rate limited", async () => {
    mocks.rateLimited = new Response(null, { status: 429 });
    expect((await post({ email: "pat@example.test", plan: "standard" })).status).toBe(429);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });
});
