// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";
import { TEAM_MAX_SEATS, clampTeamSeats } from "@/lib/plans";
import { logAuditEvent } from "@/lib/audit-log";
import {
  CONSENT_ACTION,
  LEGAL_VERSION,
  TERMS_CONSENT,
  BILLING_INCLUDED_PATH,
  acceptedTrialDeadline,
  billingExempt,
  chargeAuthorization,
  checkoutDisclosure,
  planFromParam,
  planQuote,
  safeTimeZone,
  stripeSubmitMessage,
  type PaidPlan,
} from "@/lib/billing-trial";
import {
  createCheckoutSession,
  customerHasSubscriptionHistory,
  previewNewSubscriptionCharge,
  subscriptionBillingAvailable,
} from "@/lib/stripe";

const PRICE_IDS: Record<PaidPlan, string | undefined> = {
  standard: process.env.STRIPE_PRO_PRICE_ID,
  team: process.env.STRIPE_TEAM_PRICE_ID,
};

function startUrl(plan: PaidPlan, seats?: string | number | null, notice?: string) {
  const params = new URLSearchParams({ plan });
  if (seats) params.set("seats", String(seats));
  if (notice) params.set("notice", notice);
  return `${MARKETING_URL}/billing/start?${params.toString()}`;
}

/** Pricing-page links land here: waitlist while billing is off, else sign-in, else the checkout page. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const plan = planFromParam(url.searchParams.get("plan"));
  const seats = url.searchParams.get("seats");

  if (!subscriptionBillingAvailable() || !PRICE_IDS[plan]) {
    return NextResponse.redirect(`${MARKETING_URL}/billing/coming-soon?plan=${plan}`);
  }

  let user;
  try {
    user = await requireUser();
  } catch {
    const next = `/billing/start?plan=${plan}${seats ? `&seats=${encodeURIComponent(seats)}` : ""}`;
    return NextResponse.redirect(`${MARKETING_URL}/login?mode=signup&next=${encodeURIComponent(next)}`);
  }
  if (billingExempt(user)) return NextResponse.redirect(`${MARKETING_URL}${BILLING_INCLUDED_PATH}`);
  return NextResponse.redirect(startUrl(plan, seats));
}

/** The checkout page's form: checks both consents, records them, then opens Stripe Checkout. */
export async function POST(req: Request) {
  const form = await req.formData();
  const plan = planFromParam(String(form.get("plan") ?? ""));
  const priceId = PRICE_IDS[plan];

  if (!subscriptionBillingAvailable() || !priceId) {
    return NextResponse.redirect(`${MARKETING_URL}/billing/coming-soon?plan=${plan}`, 303);
  }

  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.redirect(
      `${MARKETING_URL}/login?mode=signup&next=${encodeURIComponent(`/billing/start?plan=${plan}`)}`,
      303,
    );
  }

  if (billingExempt(user)) return NextResponse.redirect(`${MARKETING_URL}${BILLING_INCLUDED_PATH}`, 303);

  const seats = plan === "team" ? clampTeamSeats(form.get("seats")) : 1;
  if (form.get("agreeTerms") !== "on" || form.get("authorizeCharge") !== "on") {
    return NextResponse.redirect(startUrl(plan, seats, "consent"), 303);
  }

  try {
    // The billing address step creates the Stripe customer; without it there is no exact tax to show.
    const customerId = user.stripeCustomerId;
    if (!customerId) return NextResponse.redirect(startUrl(plan, seats, "address"), 303);

    const hadSubscription =
      Boolean(await prisma.subscription.findUnique({ where: { userId: user.id }, select: { id: true } })) ||
      (await customerHasSubscriptionHistory(customerId));

    const now = new Date();
    const sawTrial = form.get("trial") === "yes";
    let trialEnd: Date | null = null;
    if (!hadSubscription) {
      trialEnd = acceptedTrialDeadline(form.get("deadline"), now);
      // The buyer saw dates (or a no-trial offer) that no longer hold: show the page again.
      if (!trialEnd || !sawTrial) return NextResponse.redirect(startUrl(plan, seats, "refreshed"), 303);
    } else if (sawTrial) {
      return NextResponse.redirect(startUrl(plan, seats, "refreshed"), 303);
    }

    const timeZone = safeTimeZone(user.timezone);
    const quote = planQuote(plan, seats);
    // The exact monthly charge with tax must still be the one the buyer saw and authorized.
    const charge = await previewNewSubscriptionCharge({ customerId, priceId, quantity: quote.seats });
    if (!charge) return NextResponse.redirect(startUrl(plan, seats, "address"), 303);
    if (String(charge.totalCents) !== String(form.get("totalCents"))) {
      return NextResponse.redirect(startUrl(plan, seats, "refreshed"), 303);
    }
    const consentId = crypto.randomUUID();
    await logAuditEvent({
      action: CONSENT_ACTION,
      userId: user.id,
      actorId: user.id,
      targetType: "checkout_consent",
      targetId: consentId,
      metadata: {
        consentId,
        at: now.toISOString(),
        email: user.email,
        plan,
        seats: quote.seats,
        unitCents: quote.unitCents,
        monthlyCents: quote.monthlyCents,
        subtotalCents: charge.subtotalCents,
        taxCents: charge.taxCents,
        totalCents: charge.totalCents,
        currency: "usd",
        stripePriceId: priceId,
        trialEndsAt: trialEnd?.toISOString() ?? null,
        timeZone,
        legalVersion: LEGAL_VERSION,
        disclosure: checkoutDisclosure(quote, charge, trialEnd, timeZone, MARKETING_URL),
        termsConsent: TERMS_CONSENT,
        chargeAuthorization: chargeAuthorization(charge, trialEnd, timeZone),
        userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
      },
    });

    const session = await createCheckoutSession({
      customerId,
      priceId,
      userId: user.id,
      seats: plan === "team" ? { quantity: quote.seats, maxSeats: TEAM_MAX_SEATS } : undefined,
      trialEnd,
      submitMessage: stripeSubmitMessage(quote, charge, trialEnd, timeZone, MARKETING_URL),
      consentId,
      successUrl: `${MARKETING_URL}/dashboard/billing?billing=success`,
      cancelUrl: `${MARKETING_URL}/pricing?billing=cancelled`,
    });
    if (session.url) return NextResponse.redirect(session.url, 303);
  } catch (error) {
    console.error("[billing] checkout failed", error);
  }
  return NextResponse.redirect(`${MARKETING_URL}/billing/coming-soon?plan=${plan}&reason=error`, 303);
}
