// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { verifyStripeSignature } from "@/lib/stripe-signature";
import { fulfillSoloBooking } from "@/lib/booking-fulfillment";
import { prisma } from "@/lib/prisma";
import { planForStripePrice } from "@/lib/stripe";
import { clampTeamSeats } from "@/lib/plans";
import {
  sendCancellationEmail,
  sendReceiptEmail,
  sendTrialReminderEmail,
  sendTrialStartedEmail,
  type BillingInvoice,
} from "@/lib/billing-emails";

type StripeSubscription = {
  id: string;
  customer: string;
  status: string;
  current_period_end?: number;
  trial_end?: number | null;
  cancel_at_period_end?: boolean;
  cancel_at?: number | null;
  canceled_at?: number | null;
  metadata?: { userId?: string; consentId?: string };
  items?: {
    data?: Array<{
      price?: { id?: string };
      quantity?: number;
      /** Newer Stripe API versions put the period end on the item instead of the subscription. */
      current_period_end?: number;
    }>;
  };
};

type StripeEvent = {
  type: string;
  data: { object: unknown };
};

type StripeCheckoutSession = {
  id: string;
  payment_status?: string;
  payment_intent?: string;
  amount_total?: number;
  currency?: string;
  metadata?: { bookingId?: string; userId?: string };
};

type StripeAccount = {
  id: string;
  charges_enabled?: boolean;
  payouts_enabled?: boolean;
  details_submitted?: boolean;
  metadata?: { userId?: string };
};

export async function POST(req: Request) {
  const raw = await req.text();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  // Fail closed: without the secret, nothing proves an event came from Stripe.
  if (!webhookSecret) {
    return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  }
  const signature = req.headers.get("stripe-signature");
  if (!signature || !verifyStripeSignature(raw, signature, webhookSecret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const event = JSON.parse(raw) as StripeEvent;
  if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    const subscription = event.data.object as StripeSubscription;
    await syncSubscription(subscription);
    await sendSubscriptionEmails(event.type, subscription);
  }
  if (event.type === "customer.subscription.trial_will_end") {
    const subscription = event.data.object as StripeSubscription;
    if (subscription.trial_end && subscription.status === "trialing" && !subscription.cancel_at_period_end) {
      await sendTrialReminderEmail({
        subscriptionId: subscription.id,
        customerId: subscription.customer,
        userId: subscription.metadata?.userId,
        consentId: subscription.metadata?.consentId,
        trialEnd: new Date(subscription.trial_end * 1000),
        priceId: subscription.items?.data?.[0]?.price?.id,
        quantity: subscription.items?.data?.[0]?.quantity,
      }).catch((error) => console.error("[billing-webhook] reminder failed", error));
    }
  }
  if (event.type === "invoice.paid") {
    await sendReceiptEmail(event.data.object as BillingInvoice).catch((error) =>
      console.error("[billing-webhook] receipt failed", error),
    );
  }
  if (event.type === "checkout.session.completed") {
    await syncPaidBooking(event.data.object as StripeCheckoutSession);
  }
  if (event.type === "checkout.session.expired") {
    await expirePaidBooking(event.data.object as StripeCheckoutSession);
  }
  if (event.type === "account.updated") {
    await syncConnectedAccount(event.data.object as StripeAccount);
  }

  return NextResponse.json({ received: true });
}

async function syncConnectedAccount(account: StripeAccount) {
  const where = account.metadata?.userId
    ? { id: account.metadata.userId }
    : { stripeConnectAccountId: account.id };

  await prisma.user.updateMany({
    where,
    data: {
      stripeConnectAccountId: account.id,
      stripeChargesEnabled: Boolean(account.charges_enabled),
      stripePayoutsEnabled: Boolean(account.payouts_enabled),
      stripeConnectOnboardedAt:
        account.details_submitted &&
        account.charges_enabled &&
        account.payouts_enabled
          ? new Date()
          : undefined,
    },
  });
}

async function syncPaidBooking(session: StripeCheckoutSession) {
  const bookingId = session.metadata?.bookingId;
  if (!bookingId) return;

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, paymentStatus: true, status: true },
  });
  if (!booking || booking.paymentStatus === "PAID") return;

  const paid = session.payment_status === "paid";
  await prisma.booking.update({
    where: { id: bookingId },
    data: {
      paymentStatus: paid ? "PAID" : "PENDING",
      status: paid && booking.status === "AWAITING_PAYMENT" ? "CONFIRMED" : undefined,
      stripeCheckoutSessionId: session.id,
      stripePaymentIntentId:
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : undefined,
      amountPaidCents: session.amount_total ?? undefined,
      paymentCurrency: session.currency ?? undefined,
    },
  });

  if (paid) {
    await fulfillSoloBooking(bookingId);
  }
}

async function expirePaidBooking(session: StripeCheckoutSession) {
  const bookingId = session.metadata?.bookingId;
  if (!bookingId) return;
  await prisma.booking.updateMany({
    where: { id: bookingId, paymentStatus: "PENDING", status: "AWAITING_PAYMENT" },
    data: {
      status: "PENDING",
      stripeCheckoutSessionId: session.id,
    },
  });
  await prisma.booking.updateMany({
    where: {
      id: bookingId,
      paymentStatus: "PENDING",
      status: { not: "PENDING" },
    },
    data: {
      paymentStatus: "FAILED",
      stripeCheckoutSessionId: session.id,
    },
  });
}

/** Emails never block the webhook: a failure is logged and Stripe still gets a 200. */
async function sendSubscriptionEmails(type: string, subscription: StripeSubscription) {
  try {
    if (type === "customer.subscription.created") await sendTrialStartedEmail(subscription);
    if (type === "customer.subscription.updated") await sendCancellationEmail(subscription);
  } catch (error) {
    console.error("[billing-webhook] subscription email failed", error);
  }
}

async function syncSubscription(subscription: StripeSubscription) {
  const priceId = subscription.items?.data?.[0]?.price?.id;
  const user = subscription.metadata?.userId
    ? await prisma.user.findUnique({ where: { id: subscription.metadata.userId } })
    : await prisma.user.findFirst({
        where: { stripeCustomerId: subscription.customer },
      });
  if (!user) return;

  const active = ["active", "trialing"].includes(subscription.status);
  const periodEnd = subscription.current_period_end ?? subscription.items?.data?.[0]?.current_period_end;
  const plan = active ? planForStripePrice(priceId) : "FREE";
  const teamSeats = plan === "TEAM" ? clampTeamSeats(subscription.items?.data?.[0]?.quantity ?? 1) : null;

  await prisma.$transaction([
    prisma.subscription.upsert({
      where: { stripeSubscriptionId: subscription.id },
      update: {
        userId: user.id,
        stripePriceId: priceId ?? "",
        status: subscription.status,
        currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
        cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
        trialEndsAt: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
      },
      create: {
        userId: user.id,
        stripeSubscriptionId: subscription.id,
        stripePriceId: priceId ?? "",
        status: subscription.status,
        currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
        cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
        trialEndsAt: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
      },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { plan, teamSeats },
    }),
  ]);
}
