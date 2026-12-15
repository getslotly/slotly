// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findFirstAudit: vi.fn(),
  findUser: vi.fn(),
  send: vi.fn(),
  log: vi.fn(),
  preview: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    auditLog: { findFirst: mocks.findFirstAudit },
    user: { findUnique: mocks.findUser, findFirst: mocks.findUser },
  },
}));
vi.mock("@/lib/audit-log", () => ({ logAuditEvent: mocks.log }));
vi.mock("@/lib/email", () => ({ sendBillingEmail: mocks.send }));
vi.mock("@/lib/stripe", () => ({
  planForStripePrice: (id: string) => (id === "price_team" ? "TEAM" : id === "price_std" ? "PRO" : "FREE"),
  subscriptionCardLabel: vi.fn(async () => "Visa ending 4242"),
  previewNextSubscriptionCharge: mocks.preview,
}));

vi.stubEnv("NEXT_PUBLIC_MARKETING_URL", "https://getslotly.io");
// These emails are the hosted service's wording (its Terms link only exists on hosted).
vi.stubEnv("NEXT_PUBLIC_HOSTED", "true");
const { sendTrialStartedEmail, sendTrialReminderEmail, sendReceiptEmail, sendCancellationEmail } = await import(
  "@/lib/billing-emails"
);

const FOOTER = "AZR Tech-Solutions, LLC • 977 State Hwy 121 Ste. 170-468, Allen, TX 75013 • hello@getslotly.io";
const WHEN = "Monday, December 21, 2026 at 11:00 AM CST";
const trialEnd = Date.UTC(2026, 11, 21, 17) / 1000;
const trialing = {
  id: "sub_1",
  customer: "cus_1",
  status: "trialing",
  trial_end: trialEnd,
  metadata: { userId: "u1" },
  items: { data: [{ price: { id: "price_team" }, quantity: 3 }] },
};

describe("billing emails (checkout copy wording)", () => {
  beforeEach(() => {
    for (const m of Object.values(mocks)) m.mockReset();
    mocks.findUser.mockResolvedValue({ id: "u1", email: "buyer@example.test", name: "Ana Buyer", timezone: "America/Chicago" });
    mocks.send.mockResolvedValue({ ok: true });
    mocks.findFirstAudit.mockResolvedValue(null);
    mocks.preview.mockResolvedValue({ subtotalCents: 4500, taxCents: 281, totalCents: 4781 });
  });

  it("sends the enrollment email with the exact total, card, seats and tax, and logs it once", async () => {
    expect(await sendTrialStartedEmail(trialing)).toBe(true);
    const { subject, text } = mocks.send.mock.calls[0][0];
    expect(subject).toBe(`Your Slotly trial ends ${WHEN}`);
    expect(text).toBe(
      [
        `Your 7-day Team trial has started. Your first US $47.81 charge to Visa ending 4242 is scheduled for ${WHEN}. We will charge you monthly after that until you cancel. 3 seats × $15.00 = $45.00, plus $2.81 tax.`,
        ``,
        `Cancel before ${WHEN} to pay nothing.`,
        ``,
        `Cancel subscription: https://getslotly.io/api/billing/portal?flow=cancel`,
        `Terms and refund policy: https://getslotly.io/terms`,
        `Contact support: https://getslotly.io/contact`,
        ``,
        FOOTER,
      ].join("\n"),
    );
    expect(mocks.log.mock.calls[0][0]).toMatchObject({ action: "billing.email.sent", targetId: "trial-start:sub_1" });
  });

  it("never sends the same email twice", async () => {
    mocks.findFirstAudit.mockResolvedValue({ id: "already" });
    expect(await sendTrialStartedEmail(trialing)).toBe(false);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("sends the 3-day reminder", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-18T17:00:00Z"));
    await sendTrialReminderEmail({
      subscriptionId: "sub_1",
      customerId: "cus_1",
      userId: "u1",
      trialEnd: new Date(trialEnd * 1000),
      priceId: "price_team",
      quantity: 3,
    });
    vi.useRealTimers();
    const { subject, text } = mocks.send.mock.calls[0][0];
    expect(subject).toBe("Your Slotly trial ends in 3 days");
    expect(text.split("\n")[0]).toBe(
      `Your Team trial ends ${WHEN}. Unless you cancel before then, we will charge US $47.81 to Visa ending 4242 at that time and monthly thereafter.`,
    );
    expect(text).toContain("Manage billing: https://getslotly.io/api/billing/portal");
  });

  it("sends the receipt with plan, seats, tax and period", async () => {
    await sendReceiptEmail({
      id: "in_1",
      customer: "cus_1",
      amount_paid: 4781,
      subtotal: 4500,
      tax: 281,
      status_transitions: { paid_at: trialEnd + 60 },
      hosted_invoice_url: "https://invoice.stripe.com/i/x",
      lines: { data: [{ price: { id: "price_team" }, quantity: 3, period: { start: trialEnd, end: trialEnd + 31 * 86400 } }] },
    });
    const { text } = mocks.send.mock.calls[0][0];
    expect(text.split("\n")[0]).toBe(
      "We charged US $47.81 on December 21, 2026 for Slotly Team, 3 seats × $15.00 = $45.00, plus $2.81 tax, for December 21, 2026 to January 21, 2027. Your next renewal is January 21, 2027, estimated at US $47.81.",
    );
    expect(text).toContain("View invoice: https://invoice.stripe.com/i/x");
  });

  it("confirms a cancellation during the trial with no charge", async () => {
    await sendCancellationEmail({ ...trialing, cancel_at_period_end: true, canceled_at: Date.UTC(2026, 11, 16, 15, 30) / 1000 });
    const { subject, text } = mocks.send.mock.calls[0][0];
    expect(subject).toBe("We canceled renewal for Slotly Team");
    expect(text).toBe(
      [
        "We canceled renewal for Slotly Team on Wednesday, December 16, 2026 at 9:30 AM CST. No trial charge will apply. Access continues until December 21, 2026, then you return to Free.",
        ``,
        FOOTER,
      ].join("\n"),
    );
  });
});
