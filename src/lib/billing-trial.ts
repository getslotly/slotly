// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

// The 7-day trial and the wording shown before checkout, in emails and on Stripe's page.
// Wording follows the checkout copy, version 2026-12-14. Keep the three places consistent
// by building every sentence here.

import { merchant } from "@/lib/merchant";

export const TRIAL_DAYS = 7;
/** Version of the Terms of Service and Privacy Policy the buyer agrees to at checkout. */
export const LEGAL_VERSION = "2026-12-14";
/** How long the disclosed trial deadline stays valid after the checkout page was shown. */
/** Audit-log action holding the buyer's checkout consent (kept as evidence). */
export const CONSENT_ACTION = "billing.checkout.consent";
export const CONSENT_WINDOW_MS = 30 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

export type PaidPlan = "standard" | "team";

/** Must match the live Stripe prices (slotly_standard_monthly, slotly_team_seat_monthly). */
const PLAN_RATES: Record<PaidPlan, { name: string; unitCents: number }> = {
  standard: { name: "Standard", unitCents: 1000 },
  team: { name: "Team", unitCents: 1500 },
};

export type PlanQuote = {
  plan: PaidPlan;
  name: string;
  seats: number;
  unitCents: number;
  monthlyCents: number;
};

export function planQuote(plan: PaidPlan, seats = 1): PlanQuote {
  const rate = PLAN_RATES[plan];
  const quantity = plan === "team" ? Math.max(1, Math.floor(seats)) : 1;
  return {
    plan,
    name: rate.name,
    seats: quantity,
    unitCents: rate.unitCents,
    monthlyCents: rate.unitCents * quantity,
  };
}

export function formatUsd(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

/** The trial deadline for a checkout shown at `now`, to the second. */
export function trialDeadlineFrom(now: Date) {
  return new Date(Math.floor((now.getTime() + TRIAL_DAYS * DAY_MS) / 1000) * 1000);
}

/**
 * The deadline the buyer saw, if it is still the one to use: shown at most CONSENT_WINDOW_MS ago.
 * Otherwise null, and the checkout page is shown again with fresh dates.
 */
export function acceptedTrialDeadline(deadlineSeconds: unknown, now: Date): Date | null {
  const seconds = Number(deadlineSeconds);
  if (!Number.isFinite(seconds)) return null;
  const deadline = new Date(seconds * 1000);
  const latest = trialDeadlineFrom(now).getTime() + 1000;
  const earliest = latest - CONSENT_WINDOW_MS - 1000;
  if (deadline.getTime() < earliest || deadline.getTime() > latest) return null;
  return deadline;
}

export function safeTimeZone(timeZone: string | null | undefined) {
  try {
    if (timeZone) {
      new Intl.DateTimeFormat("en-US", { timeZone }).format();
      return timeZone;
    }
  } catch {
    // Fall through to UTC.
  }
  return "UTC";
}

/** "Monday, December 21, 2026 at 11:32 AM CST". */
export function formatDeadline(date: Date, timeZone: string | null | undefined) {
  return date.toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: safeTimeZone(timeZone),
    timeZoneName: "short",
  });
}

export const CANCEL_PATH = "Settings → Billing → Manage billing → Cancel subscription";

/** Monthly charge with tax, as Stripe Tax previewed it for the buyer's billing address. */
export type Charge = { subtotalCents: number; taxCents: number; totalCents: number };

/** "US $47.81": the [total] in the checkout copy. */
export function formatTotal(cents: number) {
  return `US ${formatUsd(cents)}`;
}

/** "3 seats × $15.00 = $45.00, plus $2.81 tax" or "$10.00, plus $0.63 tax": seat breakdown and tax. */
export function seatsAndTax(quote: PlanQuote, charge: Charge) {
  const base =
    quote.plan === "team"
      ? `${quote.seats} ${quote.seats === 1 ? "seat" : "seats"} × ${formatUsd(quote.unitCents)} = ${formatUsd(charge.subtotalCents)}`
      : formatUsd(charge.subtotalCents);
  return `${base}, plus ${formatUsd(charge.taxCents)} tax`;
}

/** "[seat count × rate, tax and total in USD]". */
export function chargeDescription(quote: PlanQuote, charge: Charge) {
  return `${seatsAndTax(quote, charge)}, for a total of ${formatTotal(charge.totalCents)}`;
}

/** The direct cancellation link, as printed in the disclosure and emails. */
export function cancelLink(baseUrl: string) {
  return `${baseUrl}/api/billing/portal?flow=cancel`;
}

/**
 * The pre-checkout disclosure. `deadline` is null when the buyer has already had a trial.
 */
export function checkoutDisclosure(
  quote: PlanQuote,
  charge: Charge,
  deadline: Date | null,
  timeZone: string,
  baseUrl: string,
) {
  const link = cancelLink(baseUrl);
  if (!deadline) {
    return [
      `You have already used your free trial, so you pay ${formatTotal(charge.totalCents)} today.`,
      `We will charge ${chargeDescription(quote, charge)} today and renew monthly until you cancel.`,
      `Use ${link} or ${CANCEL_PATH} to cancel.`,
    ].join(" ");
  }
  const when = formatDeadline(deadline, timeZone);
  return [
    `You pay nothing today. Your ${TRIAL_DAYS}-day trial of ${quote.name} ends ${when}.`,
    `We will then charge ${chargeDescription(quote, charge)} and renew monthly until you cancel.`,
    `Cancel before ${when} to avoid the first charge.`,
    `Use ${link} or ${CANCEL_PATH}.`,
  ].join(" ");
}

export const TERMS_CONSENT = "I agree to the Terms of Service and acknowledge the Privacy Policy.";

export function chargeAuthorization(charge: Charge, deadline: Date | null, timeZone: string) {
  const start = deadline ? `starting ${formatDeadline(deadline, timeZone)}` : "starting today";
  const payee = merchant().name ?? "the operator of this site";
  return `I authorize ${payee} to charge ${formatTotal(charge.totalCents)} ${start} and monthly until I cancel, as described above.`;
}

export function checkoutButtonLabel(charge: Charge, hasTrial: boolean) {
  const monthly = `${formatTotal(charge.totalCents)}/month`;
  return hasTrial ? `Start ${TRIAL_DAYS}-day free trial, then ${monthly}` : `Subscribe for ${monthly}`;
}

/** Short reminder printed above Stripe's pay button (Stripe allows 1,200 characters). */
export function stripeSubmitMessage(
  quote: PlanQuote,
  charge: Charge,
  deadline: Date | null,
  timeZone: string,
  baseUrl: string,
) {
  return checkoutDisclosure(quote, charge, deadline, timeZone, baseUrl).slice(0, 1200);
}

/** Pricing-card line: "Card required. Free for 7 days, then US $10 per month plus applicable taxes until canceled." */
export function pricingTrialNote(plan: PaidPlan) {
  const rate = PLAN_RATES[plan];
  const dollars = `US $${rate.unitCents / 100}`;
  const price = plan === "team" ? `${dollars} per seat` : dollars;
  return `Card required. Free for ${TRIAL_DAYS} days, then ${price} per month plus applicable taxes until canceled. One trial per customer.`;
}

/** "December 21, 2026": a [date] in the checkout copy. */
export function formatDate(date: Date, timeZone: string | null | undefined) {
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: safeTimeZone(timeZone),
  });
}

export function planFromParam(value: string | null | undefined): PaidPlan {
  return value === "team" ? "team" : "standard";
}

/** Super admins have every feature without a subscription: never offer them a trial or checkout. */
export function billingExempt(user: { role?: string | null } | null | undefined): boolean {
  return user?.role === "SUPER_ADMIN";
}

/** Where a billing-exempt account lands instead of checkout. */
export const BILLING_INCLUDED_PATH = "/dashboard/billing";
