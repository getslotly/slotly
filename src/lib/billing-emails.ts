// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

// Trial, reminder, receipt and cancellation emails for Slotly subscriptions, worded as in the
// checkout copy (version 2026-12-14). Each email is sent at most once: a sent email is recorded in the
// audit log under a key, so repeated Stripe events and the backup reminder job never send it twice.

import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/audit-log";
import { sendBillingEmail } from "@/lib/email";
import { MARKETING_URL } from "@/lib/urls";
import { absoluteLegalHref } from "@/lib/hosted";
import { merchantFooterLine } from "@/lib/merchant";
import {
  planForStripePrice,
  previewNextSubscriptionCharge,
  subscriptionCardLabel,
} from "@/lib/stripe";
import {
  CONSENT_ACTION,
  TRIAL_DAYS,
  cancelLink,
  formatDate,
  formatDeadline,
  formatTotal,
  planQuote,
  safeTimeZone,
  seatsAndTax,
  type Charge,
  type PlanQuote,
} from "@/lib/billing-trial";

export const BILLING_EMAIL_ACTION = "billing.email.sent";

const MANAGE_URL = `${MARKETING_URL}/api/billing/portal`;
const HOUR_MS = 60 * 60 * 1000;
// Hosted: the company line. Self-hosted: the BILLING_COMPANY_* settings, or no footer.
function footer(): string[] {
  const line = merchantFooterLine();
  return line ? ["", line] : [];
}
// Hosted: Slotly's Terms. Self-hosted: LEGAL_TERMS_URL, or the line is left out.
const termsLink = absoluteLegalHref("terms");

export type BillingSubscription = {
  id: string;
  customer: string;
  status: string;
  trial_end?: number | null;
  current_period_end?: number | null;
  cancel_at_period_end?: boolean;
  cancel_at?: number | null;
  canceled_at?: number | null;
  metadata?: { userId?: string; consentId?: string };
  items?: { data?: Array<{ price?: { id?: string }; quantity?: number; current_period_end?: number }> };
};

export type BillingInvoice = {
  id: string;
  customer: string;
  subscription?: string | null;
  amount_paid?: number;
  subtotal?: number;
  tax?: number | null;
  /** Newer Stripe API versions list taxes here instead of `tax`. */
  total_taxes?: Array<{ amount?: number }> | null;
  total?: number;
  currency?: string;
  created?: number;
  status_transitions?: { paid_at?: number | null };
  hosted_invoice_url?: string | null;
  lines?: {
    data?: Array<{
      price?: { id?: string } | null;
      plan?: { id?: string } | null;
      /** Newer Stripe API versions put the price here. */
      pricing?: { price_details?: { price?: string } } | null;
      quantity?: number;
      period?: { start?: number; end?: number };
    }>;
  };
};

type Recipient = { id: string; email: string; name: string | null; timezone: string };

async function findRecipient(customerId: string, userId?: string | null): Promise<Recipient | null> {
  const select = { id: true, email: true, name: true, timezone: true } as const;
  if (userId) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select });
    if (user) return user;
  }
  return prisma.user.findFirst({ where: { stripeCustomerId: customerId }, select });
}

/** Sends once per key. Returns true if an email went out now. */
async function sendOnce(key: string, user: Recipient, subject: string, lines: string[]) {
  const already = await prisma.auditLog.findFirst({
    where: { action: BILLING_EMAIL_ACTION, targetId: key },
    select: { id: true },
  });
  if (already) return false;
  const result = await sendBillingEmail({ to: user.email, subject, text: [...lines, ...footer()].join("\n") });
  if (!result.ok) {
    console.error("[billing-email] send failed", { key, error: result.error });
    return false;
  }
  await logAuditEvent({
    action: BILLING_EMAIL_ACTION,
    userId: user.id,
    targetType: "billing_email",
    targetId: key,
    metadata: { subject },
  });
  return true;
}

function quoteFor(priceId: string | null | undefined, quantity: number | null | undefined): PlanQuote | null {
  const plan = planForStripePrice(priceId);
  if (plan === "PRO") return planQuote("standard");
  if (plan === "TEAM") return planQuote("team", quantity ?? 1);
  return null;
}

function fromUnix(seconds: number | null | undefined) {
  return seconds ? new Date(seconds * 1000) : null;
}

/** The charge the buyer agreed to at checkout, from the consent record. */
async function consentedCharge(consentId: string | null | undefined): Promise<Charge | null> {
  if (!consentId) return null;
  const record = await prisma.auditLog.findFirst({
    where: { action: CONSENT_ACTION, targetId: consentId },
    select: { metadata: true },
  });
  const m = record?.metadata as Partial<Charge> | null | undefined;
  if (typeof m?.totalCents !== "number" || typeof m.subtotalCents !== "number" || typeof m.taxCents !== "number") {
    return null;
  }
  return { subtotalCents: m.subtotalCents, taxCents: m.taxCents, totalCents: m.totalCents };
}

/** The next charge with tax: Stripe's preview of the upcoming invoice, else what the buyer agreed to. */
async function nextCharge(subscriptionId: string, consentId?: string | null) {
  return (await previewNextSubscriptionCharge(subscriptionId)) ?? (await consentedCharge(consentId));
}

/** Enrollment email, when a subscription starts in its trial. */
export async function sendTrialStartedEmail(sub: BillingSubscription) {
  const trialEnd = fromUnix(sub.trial_end);
  const item = sub.items?.data?.[0];
  const quote = quoteFor(item?.price?.id, item?.quantity);
  if (sub.status !== "trialing" || !trialEnd || !quote) return false;
  const user = await findRecipient(sub.customer, sub.metadata?.userId);
  if (!user) return false;
  const charge = (await consentedCharge(sub.metadata?.consentId)) ?? (await nextCharge(sub.id));
  if (!charge) {
    console.error("[billing-email] no charge amount for the trial email", { subscription: sub.id });
    return false;
  }

  const when = formatDeadline(trialEnd, safeTimeZone(user.timezone));
  const card = (await subscriptionCardLabel(sub.id)) ?? "your card on file";
  return sendOnce(`trial-start:${sub.id}`, user, `Your Slotly trial ends ${when}`, [
    `Your ${TRIAL_DAYS}-day ${quote.name} trial has started. Your first ${formatTotal(charge.totalCents)} charge to ${card} is scheduled for ${when}. We will charge you monthly after that until you cancel. ${seatsAndTax(quote, charge)}.`,
    ``,
    `Cancel before ${when} to pay nothing.`,
    ``,
    `Cancel subscription: ${cancelLink(MARKETING_URL)}`,
    ...(termsLink ? [`Terms and refund policy: ${termsLink}`] : []),
    `Contact support: ${MARKETING_URL}/contact`,
  ]);
}

/** Reminder 3 days before the trial ends: from Stripe's trial_will_end event, with an hourly backup job. */
export async function sendTrialReminderEmail(input: {
  subscriptionId: string;
  customerId: string;
  userId?: string | null;
  consentId?: string | null;
  trialEnd: Date;
  priceId: string | null | undefined;
  quantity: number | null | undefined;
}) {
  const quote = quoteFor(input.priceId, input.quantity);
  if (!quote || input.trialEnd.getTime() <= Date.now()) return false;
  const user = await findRecipient(input.customerId, input.userId);
  if (!user) return false;
  const charge = await nextCharge(input.subscriptionId, input.consentId);
  if (!charge) {
    console.error("[billing-email] no charge amount for the trial reminder", { subscription: input.subscriptionId });
    return false;
  }

  const when = formatDeadline(input.trialEnd, safeTimeZone(user.timezone));
  const card = (await subscriptionCardLabel(input.subscriptionId)) ?? "your card on file";
  const key = `trial-reminder:${input.subscriptionId}:${Math.floor(input.trialEnd.getTime() / 1000)}`;
  return sendOnce(key, user, "Your Slotly trial ends in 3 days", [
    `Your ${quote.name} trial ends ${when}. Unless you cancel before then, we will charge ${formatTotal(charge.totalCents)} to ${card} at that time and monthly thereafter.`,
    ``,
    `Cancel subscription: ${cancelLink(MARKETING_URL)}`,
    `Manage billing: ${MANAGE_URL}`,
  ]);
}

/** Receipt for each paid invoice. */
export async function sendReceiptEmail(invoice: BillingInvoice) {
  if (!invoice.amount_paid || invoice.amount_paid <= 0) return false;
  const line = invoice.lines?.data?.[0];
  const quote = quoteFor(line?.price?.id ?? line?.plan?.id ?? line?.pricing?.price_details?.price, line?.quantity);
  if (!quote) return false;
  const user = await findRecipient(invoice.customer);
  if (!user) return false;

  const tz = safeTimeZone(user.timezone);
  const taxCents =
    invoice.tax ?? (invoice.total_taxes ?? []).reduce((sum, t) => sum + (t.amount ?? 0), 0);
  const charge: Charge = {
    subtotalCents: invoice.subtotal ?? invoice.amount_paid - taxCents,
    taxCents,
    totalCents: invoice.amount_paid,
  };
  const paidAt = fromUnix(invoice.status_transitions?.paid_at ?? invoice.created) ?? new Date();
  const periodStart = fromUnix(line?.period?.start);
  const periodEnd = fromUnix(line?.period?.end);
  const period = periodStart && periodEnd ? `, for ${formatDate(periodStart, tz)} to ${formatDate(periodEnd, tz)}` : "";
  const renewal = periodEnd
    ? ` Your next renewal is ${formatDate(periodEnd, tz)}, estimated at ${formatTotal(charge.totalCents)}.`
    : "";
  const lines = [
    `We charged ${formatTotal(charge.totalCents)} on ${formatDate(paidAt, tz)} for Slotly ${quote.name}, ${seatsAndTax(quote, charge)}${period}.${renewal}`,
    ``,
    `Cancel subscription: ${cancelLink(MARKETING_URL)}`,
    invoice.hosted_invoice_url ? `View invoice: ${invoice.hosted_invoice_url}` : `View invoice: ${MANAGE_URL}`,
  ];
  return sendOnce(`receipt:${invoice.id}`, user, `Your Slotly receipt for ${formatTotal(charge.totalCents)}`, lines);
}

/** Cancellation confirmation, when the buyer cancels renewal. */
export async function sendCancellationEmail(sub: BillingSubscription) {
  if (!sub.cancel_at_period_end) return false;
  const item = sub.items?.data?.[0];
  const quote = quoteFor(item?.price?.id, item?.quantity);
  if (!quote) return false;
  const user = await findRecipient(sub.customer, sub.metadata?.userId);
  if (!user) return false;

  const tz = safeTimeZone(user.timezone);
  const duringTrial = sub.status === "trialing";
  const accessUntil = fromUnix(
    duringTrial ? sub.trial_end : (sub.cancel_at ?? sub.current_period_end ?? item?.current_period_end),
  );
  const canceledAt = fromUnix(sub.canceled_at) ?? new Date();
  const planName = `Slotly ${quote.name}`;
  return sendOnce(`cancel:${sub.id}:${sub.canceled_at ?? sub.cancel_at ?? "set"}`, user, `We canceled renewal for ${planName}`, [
    `We canceled renewal for ${planName} on ${formatDeadline(canceledAt, tz)}. ${duringTrial ? "No trial charge will apply." : "No further renewal charge will apply."} Access continues until ${accessUntil ? formatDate(accessUntil, tz) : "the end of the current period"}, then you return to Free.`,
  ]);
}

/**
 * Backup for the trial reminder: trials ending 48 to 72 hours from now with no reminder yet,
 * so "ends in 3 days" stays true when this job sends it.
 */
export async function processTrialReminders(now = new Date()) {
  const due = await prisma.subscription.findMany({
    where: {
      status: "trialing",
      cancelAtPeriodEnd: false,
      trialEndsAt: { gt: new Date(now.getTime() + 48 * HOUR_MS), lte: new Date(now.getTime() + 72 * HOUR_MS) },
    },
    select: {
      stripeSubscriptionId: true,
      stripePriceId: true,
      trialEndsAt: true,
      user: { select: { id: true, stripeCustomerId: true, teamSeats: true } },
    },
  });
  let sent = 0;
  for (const sub of due) {
    if (!sub.trialEndsAt || !sub.user.stripeCustomerId) continue;
    const ok = await sendTrialReminderEmail({
      subscriptionId: sub.stripeSubscriptionId,
      customerId: sub.user.stripeCustomerId,
      userId: sub.user.id,
      trialEnd: sub.trialEndsAt,
      priceId: sub.stripePriceId,
      quantity: sub.user.teamSeats,
    });
    if (ok) sent += 1;
  }
  return { checked: due.length, sent };
}
