// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { CreditCard, Wallet } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { billingExempt } from "@/lib/billing-trial";
import { isStripeConnectConfigured } from "@/lib/integrations";
import { canUsePaidBookings } from "@/lib/plans";
import { Button } from "@/components/ui/button";
import { IS_HOSTED } from "@/lib/hosted";

export const metadata = { title: "Billing" };

const PLAN_LABELS: Record<string, string> = {
  FREE: "Free",
  PRO: "Standard",
  TEAM: "Team",
};

const STATUS_LABELS: Record<string, string> = {
  trialing: "Free trial",
  active: "Active",
  past_due: "Payment past due",
  canceled: "Canceled",
  unpaid: "Unpaid",
  incomplete: "Incomplete",
  incomplete_expired: "Expired",
  paused: "Paused",
};

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ billing?: string; payments?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const subscription = await prisma.subscription.findUnique({
    where: { userId: user.id },
    select: {
      status: true,
      currentPeriodEnd: true,
      trialEndsAt: true,
      cancelAtPeriodEnd: true,
    },
  });

  const exempt = billingExempt(user);
  const timeZone = user.timezone || "UTC";
  const formatDate = (date: Date) =>
    date.toLocaleDateString("en-US", { dateStyle: "medium", timeZone });
  const liveSubscription =
    subscription &&
    ["trialing", "active", "past_due"].includes(subscription.status);
  const notice =
    params.billing === "success"
      ? "Thanks! Your subscription is set up. It can take a few seconds to show here."
      : params.billing === "canceled"
        ? "Your subscription is canceled. You keep access until the end of the current period."
        : params.payments === "connected"
          ? "Back from Stripe. Payment setup status is shown below."
          : null;

  let renewalLine: string | null = null;
  if (subscription?.cancelAtPeriodEnd) {
    const end = subscription.trialEndsAt ?? subscription.currentPeriodEnd;
    renewalLine = end
      ? `Cancels on ${formatDate(end)}. You won't be charged again.`
      : "Set to cancel at the end of the current period.";
  } else if (subscription?.status === "trialing" && subscription.trialEndsAt) {
    renewalLine = `Trial ends ${formatDate(subscription.trialEndsAt)}. Your card is charged then unless you cancel.`;
  } else if (liveSubscription && subscription?.currentPeriodEnd) {
    renewalLine = `Renews ${formatDate(subscription.currentPeriodEnd)}.`;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Billing</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your Slotly plan, payment method and invoices.
        </p>
      </div>

      {notice ? (
        <p
          role="status"
          className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] px-4 py-3 text-sm text-slate-700"
        >
          {notice}
        </p>
      ) : null}

      <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <CreditCard className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold tracking-tight">Your plan</h2>
            {exempt ? (
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                <span className="font-medium text-slate-900">Super admin</span>{" "}
                · every plan feature is included. No subscription and no
                billing.
              </p>
            ) : (
              <>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  <span className="text-lg font-semibold text-slate-950">
                    {PLAN_LABELS[user.plan] ?? user.plan}
                  </span>
                  {subscription?.status ? (
                    <span className="ml-2 rounded-full bg-[#EEF4FF] px-2 py-0.5 text-xs font-semibold text-[#315CF6]">
                      {STATUS_LABELS[subscription.status] ?? subscription.status}
                    </span>
                  ) : null}
                </p>
                {renewalLine ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {renewalLine}
                  </p>
                ) : null}
              </>
            )}
          </div>
        </div>
        {exempt ? null : (
          <div className="mt-5 flex flex-wrap gap-2">
            {subscription ? (
              <Button asChild>
                <Link href="/api/billing/portal">
                  Manage payment method and invoices
                </Link>
              </Button>
            ) : null}
            {IS_HOSTED ? (
              <Button asChild variant={subscription ? "outline" : "default"}>
                <Link href="/pricing">
                  {user.plan === "FREE" ? "See plans" : "Change plan"}
                </Link>
              </Button>
            ) : null}
            {liveSubscription && !subscription?.cancelAtPeriodEnd ? (
              <Button asChild variant="outline">
                <Link href="/api/billing/portal?flow=cancel">
                  Cancel subscription
                </Link>
              </Button>
            ) : null}
          </div>
        )}
        {!IS_HOSTED ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Plans are managed by your administrator.
          </p>
        ) : null}
      </section>

      {canUsePaidBookings(user) &&
      (isStripeConnectConfigured() || user.stripeConnectAccountId) ? (
        <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
              <Wallet className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold tracking-tight">
                Get paid for bookings
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Connect a Stripe account to charge invitees when they book a
                paid event type. Payouts go to your own Stripe account.
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Status:{" "}
                <span className="font-medium text-slate-900">
                  {user.stripeChargesEnabled && user.stripePayoutsEnabled
                    ? "Ready to collect payments"
                    : user.stripeConnectAccountId
                      ? "Stripe setup not finished"
                      : "Not connected"}
                </span>
              </p>
            </div>
          </div>
          <div className="mt-5">
            <Button asChild variant="outline">
              <Link href="/api/billing/connect">
                {user.stripeChargesEnabled && user.stripePayoutsEnabled
                  ? "Open Stripe payment settings"
                  : user.stripeConnectAccountId
                    ? "Finish Stripe setup"
                    : "Set up Stripe payments"}
              </Link>
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
