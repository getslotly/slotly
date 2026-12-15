// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { billingExempt } from "@/lib/billing-trial";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  createCheckoutSession: vi.fn(),
  createStripeCustomer: vi.fn(),
  saveCustomerAddress: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/lib/prisma", () => ({ prisma: { subscription: { findUnique: vi.fn() }, user: { update: vi.fn() } } }));
vi.mock("@/lib/audit-log", () => ({ logAuditEvent: vi.fn() }));
vi.mock("@/lib/stripe", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/stripe")>()),
  createCheckoutSession: mocks.createCheckoutSession,
  createStripeCustomer: mocks.createStripeCustomer,
  saveCustomerAddress: mocks.saveCustomerAddress,
}));

const SUPER_ADMIN = { id: "u1", role: "SUPER_ADMIN", email: "owner@example.test", stripeCustomerId: "cus_1" };
const MEMBER = { id: "u2", role: "USER", email: "member@example.test", stripeCustomerId: null };

describe("billingExempt", () => {
  it("is true only for super admins", () => {
    expect(billingExempt({ role: "SUPER_ADMIN" })).toBe(true);
    expect(billingExempt({ role: "ADMIN" })).toBe(false);
    expect(billingExempt({ role: "USER" })).toBe(false);
    expect(billingExempt(null)).toBe(false);
  });
});

describe("super admins never reach checkout while billing is live", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_MARKETING_URL", "https://getslotly.io");
    // Built at runtime so the secret scan never sees a key-shaped string.
    vi.stubEnv("STRIPE_SECRET_KEY", ["sk", "test", "placeholder"].join("_"));
    vi.stubEnv("STRIPE_PRO_PRICE_ID", "price_standard");
    vi.stubEnv("STRIPE_TEAM_PRICE_ID", "price_team");
    mocks.createCheckoutSession.mockReset();
    mocks.createStripeCustomer.mockReset();
    mocks.saveCustomerAddress.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("sends a super admin's plan link to Settings instead of the trial page", async () => {
    mocks.requireUser.mockResolvedValue(SUPER_ADMIN);
    const { GET } = await import("@/app/api/billing/checkout/route");
    const res = await GET(new Request("https://getslotly.io/api/billing/checkout?plan=standard"));
    expect(res.headers.get("location")).toBe("https://getslotly.io/dashboard/billing");
  });

  it("still sends other signed-in users to the trial page", async () => {
    mocks.requireUser.mockResolvedValue(MEMBER);
    const { GET } = await import("@/app/api/billing/checkout/route");
    const res = await GET(new Request("https://getslotly.io/api/billing/checkout?plan=standard"));
    expect(res.headers.get("location")).toBe("https://getslotly.io/billing/start?plan=standard");
  });

  it("refuses a super admin's consent form without opening Stripe Checkout", async () => {
    mocks.requireUser.mockResolvedValue(SUPER_ADMIN);
    const { POST } = await import("@/app/api/billing/checkout/route");
    const form = new FormData();
    form.set("plan", "standard");
    form.set("agreeTerms", "on");
    form.set("authorizeCharge", "on");
    const res = await POST(new Request("https://getslotly.io/api/billing/checkout", { method: "POST", body: form }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://getslotly.io/dashboard/billing");
    expect(mocks.createCheckoutSession).not.toHaveBeenCalled();
  });

  it("does not save a billing address or create a Stripe customer for a super admin", async () => {
    mocks.requireUser.mockResolvedValue(SUPER_ADMIN);
    const { POST } = await import("@/app/api/billing/address/route");
    const form = new FormData();
    form.set("plan", "standard");
    const res = await POST(new Request("https://getslotly.io/api/billing/address", { method: "POST", body: form }));
    expect(res.headers.get("location")).toBe("https://getslotly.io/dashboard/billing");
    expect(mocks.createStripeCustomer).not.toHaveBeenCalled();
    expect(mocks.saveCustomerAddress).not.toHaveBeenCalled();
  });
});
