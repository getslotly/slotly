// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acceptedTrialDeadline,
  chargeAuthorization,
  checkoutDisclosure,
  formatDeadline,
  checkoutButtonLabel,
  planQuote,
  pricingTrialNote,
  trialDeadlineFrom,
} from "@/lib/billing-trial";

const NOW = new Date("2026-12-14T17:00:00Z");

describe("trial wording and dates", () => {
  it("prices Team per seat and Standard flat, with the pricing-card line", () => {
    expect(planQuote("standard", 5).monthlyCents).toBe(1000);
    expect(planQuote("team", 3).monthlyCents).toBe(4500);
    expect(pricingTrialNote("standard")).toBe(
      "Card required. Free for 7 days, then US $10 per month plus applicable taxes until canceled. One trial per customer.",
    );
    expect(pricingTrialNote("team")).toBe(
      "Card required. Free for 7 days, then US $15 per seat per month plus applicable taxes until canceled. One trial per customer.",
    );
  });

  it("ends the trial exactly 7 days later and shows it in the buyer's time zone", () => {
    const deadline = trialDeadlineFrom(NOW);
    expect(deadline.toISOString()).toBe("2026-12-21T17:00:00.000Z");
    expect(formatDeadline(deadline, "America/Chicago")).toBe("Monday, December 21, 2026 at 11:00 AM CST");
    expect(formatDeadline(deadline, "Not/AZone")).toContain("UTC");
  });

  it("accepts the shown deadline for 30 minutes only", () => {
    const shown = Math.floor(trialDeadlineFrom(NOW).getTime() / 1000);
    expect(acceptedTrialDeadline(shown, new Date(NOW.getTime() + 29 * 60 * 1000))?.toISOString()).toBe(
      "2026-12-21T17:00:00.000Z",
    );
    expect(acceptedTrialDeadline(shown, new Date(NOW.getTime() + 31 * 60 * 1000))).toBeNull();
    expect(acceptedTrialDeadline(shown + 3600, NOW)).toBeNull();
    expect(acceptedTrialDeadline("nope", NOW)).toBeNull();
  });

  it("uses the checkout disclosure, authorization and button, with the exact tax and total", () => {
    vi.stubEnv("NEXT_PUBLIC_HOSTED", "true");
    const quote = planQuote("team", 2);
    const charge = { subtotalCents: 3000, taxCents: 188, totalCents: 3188 };
    const deadline = trialDeadlineFrom(NOW);
    const when = "Monday, December 21, 2026 at 11:00 AM CST";
    expect(checkoutDisclosure(quote, charge, deadline, "America/Chicago", "https://getslotly.io")).toBe(
      `You pay nothing today. Your 7-day trial of Team ends ${when}. We will then charge 2 seats × $15.00 = $30.00, plus $1.88 tax, for a total of US $31.88 and renew monthly until you cancel. Cancel before ${when} to avoid the first charge. Use https://getslotly.io/api/billing/portal?flow=cancel or Settings → Billing → Manage billing → Cancel subscription.`,
    );
    expect(chargeAuthorization(charge, deadline, "America/Chicago")).toBe(
      `I authorize AZR Tech-Solutions, LLC to charge US $31.88 starting ${when} and monthly until I cancel, as described above.`,
    );
    expect(checkoutButtonLabel(charge, true)).toBe("Start 7-day free trial, then US $31.88/month");
    expect(checkoutDisclosure(quote, charge, null, "UTC", "https://getslotly.io")).toContain(
      "already used your free trial, so you pay US $31.88 today",
    );
    expect(chargeAuthorization(charge, null, "UTC")).toContain("starting today and monthly");
  });
});

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  subscriptionFind: vi.fn(),
  userUpdate: vi.fn(),
  logAuditEvent: vi.fn(),
  createCheckoutSession: vi.fn(),
  customerHasSubscriptionHistory: vi.fn(),
  preview: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    subscription: { findUnique: mocks.subscriptionFind },
    user: { update: mocks.userUpdate },
  },
}));
vi.mock("@/lib/audit-log", () => ({ logAuditEvent: mocks.logAuditEvent }));
vi.mock("@/lib/stripe", () => ({
  subscriptionBillingAvailable: () => true,
  createCheckoutSession: mocks.createCheckoutSession,
  previewNewSubscriptionCharge: mocks.preview,
  customerHasSubscriptionHistory: mocks.customerHasSubscriptionHistory,
}));

function post(fields: Record<string, string>) {
  const body = new URLSearchParams(fields);
  return new Request("https://getslotly.io/api/billing/checkout", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
}

describe("POST /api/billing/checkout (consent step)", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.stubEnv("NEXT_PUBLIC_MARKETING_URL", "https://getslotly.io");
    vi.stubEnv("STRIPE_PRO_PRICE_ID", "price_std");
    vi.stubEnv("STRIPE_TEAM_PRICE_ID", "price_team");
    for (const m of Object.values(mocks)) m.mockReset();
    mocks.requireUser.mockResolvedValue({
      id: "u1",
      email: "buyer@example.test",
      name: "Buyer",
      username: "buyer",
      timezone: "America/Chicago",
      stripeCustomerId: "cus_1",
    });
    mocks.subscriptionFind.mockResolvedValue(null);
    mocks.customerHasSubscriptionHistory.mockResolvedValue(false);
    mocks.createCheckoutSession.mockResolvedValue({ id: "cs_1", url: "https://checkout.stripe.com/c/1" });
    mocks.preview.mockResolvedValue({ subtotalCents: 4500, taxCents: 281, totalCents: 4781 });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const deadline = String(Math.floor(trialDeadlineFrom(NOW).getTime() / 1000));

  it("sends the buyer back when either box is unticked, and records nothing", async () => {
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(post({ plan: "team", seats: "3", trial: "yes", deadline, agreeTerms: "on" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://getslotly.io/billing/start?plan=team&seats=3&notice=consent");
    expect(mocks.logAuditEvent).not.toHaveBeenCalled();
    expect(mocks.createCheckoutSession).not.toHaveBeenCalled();
  });

  it("records consent and opens Stripe with the exact trial end that was shown", async () => {
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(
      post({ plan: "team", seats: "3", trial: "yes", deadline, totalCents: "4781", agreeTerms: "on", authorizeCharge: "on" }),
    );
    expect(res.headers.get("location")).toBe("https://checkout.stripe.com/c/1");
    const audit = mocks.logAuditEvent.mock.calls[0][0];
    expect(audit.action).toBe("billing.checkout.consent");
    expect(audit.metadata).toMatchObject({
      plan: "team",
      seats: 3,
      monthlyCents: 4500,
      taxCents: 281,
      totalCents: 4781,
      trialEndsAt: "2026-12-21T17:00:00.000Z",
      legalVersion: "2026-12-14",
    });
    const args = mocks.createCheckoutSession.mock.calls[0][0];
    expect(args.trialEnd.toISOString()).toBe("2026-12-21T17:00:00.000Z");
    expect(args.priceId).toBe("price_team");
    expect(args.seats.quantity).toBe(3);
    expect(args.consentId).toBe(audit.metadata.consentId);
  });

  it("shows the page again if the total with tax changed since the buyer saw it", async () => {
    mocks.preview.mockResolvedValue({ subtotalCents: 4500, taxCents: 300, totalCents: 4800 });
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(
      post({ plan: "team", seats: "3", trial: "yes", deadline, totalCents: "4781", agreeTerms: "on", authorizeCharge: "on" }),
    );
    expect(res.headers.get("location")).toContain("notice=refreshed");
    expect(mocks.createCheckoutSession).not.toHaveBeenCalled();
  });

  it("gives no second trial: a returning customer who saw a trial is shown the page again", async () => {
    mocks.customerHasSubscriptionHistory.mockResolvedValue(true);
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(
      post({ plan: "standard", trial: "yes", deadline, totalCents: "4781", agreeTerms: "on", authorizeCharge: "on" }),
    );
    expect(res.headers.get("location")).toContain("notice=refreshed");
    expect(mocks.createCheckoutSession).not.toHaveBeenCalled();
  });

  it("shows fresh dates when the page was left open too long", async () => {
    vi.setSystemTime(new Date(NOW.getTime() + 45 * 60 * 1000));
    const { POST } = await import("@/app/api/billing/checkout/route");
    const res = await POST(
      post({ plan: "standard", trial: "yes", deadline, totalCents: "4781", agreeTerms: "on", authorizeCharge: "on" }),
    );
    expect(res.headers.get("location")).toContain("notice=refreshed");
    expect(mocks.createCheckoutSession).not.toHaveBeenCalled();
  });
});
