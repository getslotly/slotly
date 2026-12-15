// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";
import { clampTeamSeats } from "@/lib/plans";
import { BILLING_INCLUDED_PATH, billingExempt, planFromParam } from "@/lib/billing-trial";
import {
  createStripeCustomer,
  saveCustomerAddress,
  subscriptionBillingAvailable,
} from "@/lib/stripe";

function field(form: FormData, name: string, max = 120) {
  return String(form.get(name) ?? "").trim().slice(0, max);
}

/**
 * Saves the buyer's billing address on their Stripe customer before checkout, so the checkout
 * page can show the exact tax and total, and Stripe charges tax on that same address.
 */
export async function POST(req: Request) {
  const form = await req.formData();
  const plan = planFromParam(field(form, "plan"));
  const seats = plan === "team" ? clampTeamSeats(form.get("seats")) : 1;
  const back = (notice?: string) => {
    const params = new URLSearchParams({ plan });
    if (plan === "team") params.set("seats", String(seats));
    if (notice) params.set("notice", notice);
    return NextResponse.redirect(`${MARKETING_URL}/billing/start?${params.toString()}`, 303);
  };

  if (!subscriptionBillingAvailable()) {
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

  const address = {
    line1: field(form, "line1"),
    line2: field(form, "line2") || null,
    city: field(form, "city"),
    state: field(form, "state", 40).toUpperCase(),
    postal_code: field(form, "postal_code", 20),
    country: field(form, "country", 2).toUpperCase(),
  };
  if (!address.line1 || !address.city || !address.postal_code || !/^[A-Z]{2}$/.test(address.country)) {
    return back("address");
  }

  try {
    const customerId =
      user.stripeCustomerId ??
      (await createStripeCustomer({ email: user.email, name: user.name ?? user.username })).id;
    if (!user.stripeCustomerId) {
      await prisma.user.update({ where: { id: user.id }, data: { stripeCustomerId: customerId } });
    }
    const placed = await saveCustomerAddress(customerId, address);
    return back(placed ? undefined : "address");
  } catch (error) {
    console.error("[billing] saving the billing address failed", error);
    return back("address");
  }
}
