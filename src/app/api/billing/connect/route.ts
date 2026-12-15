// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  createStripeAccountLink,
  createStripeConnectAccount,
  hasStripeConfig,
  retrieveStripeAccount,
} from "@/lib/stripe";
import { MARKETING_URL } from "@/lib/urls";

export async function GET() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.redirect(
      `${MARKETING_URL}/login?next=${encodeURIComponent("/dashboard/billing")}`,
    );
  }

  if (!hasStripeConfig()) {
    return NextResponse.redirect(`${MARKETING_URL}/billing/coming-soon`);
  }

  const accountId =
    user.stripeConnectAccountId ??
    (
      await createStripeConnectAccount({
        email: user.email,
        userId: user.id,
      })
    ).id;

  const account = await retrieveStripeAccount(accountId);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      stripeConnectAccountId: account.id,
      stripeChargesEnabled: Boolean(account.charges_enabled),
      stripePayoutsEnabled: Boolean(account.payouts_enabled),
      stripeConnectOnboardedAt:
        account.details_submitted &&
        account.charges_enabled &&
        account.payouts_enabled
          ? new Date()
          : user.stripeConnectOnboardedAt,
    },
  });

  const link = await createStripeAccountLink({
    accountId: account.id,
    refreshUrl: `${MARKETING_URL}/api/billing/connect`,
    returnUrl: `${MARKETING_URL}/dashboard/billing?payments=connected`,
  });

  return NextResponse.redirect(link.url);
}
