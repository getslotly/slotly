// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasStripeConfig, retrieveStripeAccount } from "@/lib/stripe";

export async function POST() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasStripeConfig()) {
    return NextResponse.json(
      { error: "Stripe is not configured yet." },
      { status: 503 },
    );
  }
  if (!user.stripeConnectAccountId) {
    return NextResponse.json(
      { error: "No payment account is connected yet." },
      { status: 400 },
    );
  }

  const account = await retrieveStripeAccount(user.stripeConnectAccountId);
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      stripeChargesEnabled: Boolean(account.charges_enabled),
      stripePayoutsEnabled: Boolean(account.payouts_enabled),
      stripeConnectOnboardedAt:
        account.details_submitted &&
        account.charges_enabled &&
        account.payouts_enabled
          ? new Date()
          : user.stripeConnectOnboardedAt,
    },
    select: {
      stripeChargesEnabled: true,
      stripePayoutsEnabled: true,
      stripeConnectOnboardedAt: true,
    },
  });

  return NextResponse.json({ account: updated });
}
