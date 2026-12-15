// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";
import {
  createBillingPortalSession,
  hasStripeConfig,
} from "@/lib/stripe";

/** Opens Stripe's billing portal. `?flow=cancel` (the link in billing emails) opens the cancel screen directly. */
export async function GET(req: Request) {
  const wantsCancel = new URL(req.url).searchParams.get("flow") === "cancel";
  let user;
  try {
    user = await requireUser();
  } catch {
    const next = wantsCancel ? "/api/billing/portal?flow=cancel" : "/dashboard/billing";
    return NextResponse.redirect(`${MARKETING_URL}/login?next=${encodeURIComponent(next)}`);
  }

  if (!hasStripeConfig()) {
    return NextResponse.redirect(`${MARKETING_URL}/billing/coming-soon`);
  }
  if (!user.stripeCustomerId) {
    return NextResponse.redirect(`${MARKETING_URL}/pricing`);
  }

  let cancelSubscriptionId: string | null = null;
  if (wantsCancel) {
    const subscription = await prisma.subscription.findUnique({
      where: { userId: user.id },
      select: { stripeSubscriptionId: true, status: true, cancelAtPeriodEnd: true },
    });
    if (subscription && ["trialing", "active", "past_due"].includes(subscription.status) && !subscription.cancelAtPeriodEnd) {
      cancelSubscriptionId = subscription.stripeSubscriptionId;
    }
  }

  try {
    const session = await createBillingPortalSession({
      customerId: user.stripeCustomerId,
      returnUrl: `${MARKETING_URL}/dashboard/billing`,
      cancelSubscriptionId,
    });
    if (session.url) return NextResponse.redirect(session.url);
  } catch (error) {
    console.error("[billing] portal session failed", error);
  }
  return NextResponse.redirect(`${MARKETING_URL}/billing/coming-soon?reason=error`);
}
