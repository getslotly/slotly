// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { UserPlan } from "@prisma/client";

const STRIPE_API = "https://api.stripe.com/v1";

type StripeSession = {
  id: string;
  url: string | null;
};

type StripeCustomer = {
  id: string;
};

type StripeAccount = {
  id: string;
  charges_enabled?: boolean;
  payouts_enabled?: boolean;
  details_submitted?: boolean;
};

type StripeAccountLink = {
  url: string;
};

export function hasStripeConfig() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

/** Paid plans can be bought only when Stripe and both subscription prices are configured. */
export function subscriptionBillingAvailable() {
  return Boolean(
    hasStripeConfig() &&
      process.env.STRIPE_PRO_PRICE_ID &&
      process.env.STRIPE_TEAM_PRICE_ID,
  );
}

export function planForStripePrice(priceId?: string | null): UserPlan {
  if (!priceId) return "FREE";
  if (priceId === process.env.STRIPE_TEAM_PRICE_ID) return "TEAM";
  if (priceId === process.env.STRIPE_PRO_PRICE_ID) return "PRO";
  return "FREE";
}

export async function createStripeCustomer({
  email,
  name,
}: {
  email: string;
  name?: string | null;
}): Promise<StripeCustomer> {
  const body = new URLSearchParams();
  body.set("email", email);
  if (name) body.set("name", name);

  return stripeRequest<StripeCustomer>("/customers", body);
}

/**
 * Subscription checkout adds tax with Stripe Tax unless STRIPE_AUTOMATIC_TAX is "false".
 * Self-hosted copies without Stripe Tax set up should set it to "false".
 */
export function automaticTaxEnabled() {
  return process.env.STRIPE_AUTOMATIC_TAX?.trim().toLowerCase() !== "false";
}

export async function createCheckoutSession({
  customerId,
  priceId,
  successUrl,
  cancelUrl,
  userId,
  seats,
  trialEnd,
  submitMessage,
  consentId,
}: {
  customerId: string;
  priceId: string;
  successUrl: string;
  cancelUrl: string;
  userId: string;
  /** Team plan: seats to buy, fixed at the number the buyer agreed to (seat changes go through the portal). */
  seats?: { quantity: number; maxSeats: number };
  /** Free trial ending at exactly this time, the deadline the buyer was shown. */
  trialEnd?: Date | null;
  /** Shown above Stripe's pay button. */
  submitMessage?: string;
  /** Audit log entry holding the buyer's consent. */
  consentId?: string;
}): Promise<StripeSession> {
  const body = new URLSearchParams();
  body.set("mode", "subscription");
  body.set("customer", customerId);
  body.set("line_items[0][price]", priceId);
  body.set(
    "line_items[0][quantity]",
    String(seats ? Math.min(Math.max(1, seats.quantity), seats.maxSeats) : 1),
  );
  // A card is always collected, so the first charge after the trial can go through.
  body.set("payment_method_collection", "always");
  if (trialEnd) {
    body.set("subscription_data[trial_end]", String(Math.floor(trialEnd.getTime() / 1000)));
    body.set("subscription_data[trial_settings][end_behavior][missing_payment_method]", "cancel");
    // The disclosed deadline is only valid for a short while; make the Stripe page expire too.
    body.set("expires_at", String(Math.floor(Date.now() / 1000) + 31 * 60));
  }
  if (submitMessage) body.set("custom_text[submit][message]", submitMessage);
  if (consentId) {
    body.set("metadata[consentId]", consentId);
    body.set("subscription_data[metadata][consentId]", consentId);
  }
  body.set("success_url", successUrl);
  body.set("cancel_url", cancelUrl);
  body.set("client_reference_id", userId);
  body.set("metadata[userId]", userId);
  body.set("subscription_data[metadata][userId]", userId);
  if (automaticTaxEnabled()) {
    // Stripe Tax adds tax on top of the price, from the billing address the buyer saved on our
    // checkout page. The address isn't changed on Stripe's page, so the tax charged is the tax we showed.
    body.set("automatic_tax[enabled]", "true");
    body.set("customer_update[address]", "never");
  }

  return stripeRequest<StripeSession>("/checkout/sessions", body);
}

export async function createPaymentCheckoutSession({
  amountCents,
  currency,
  productName,
  customerEmail,
  successUrl,
  cancelUrl,
  bookingId,
  userId,
  connectedAccountId,
  applicationFeeAmountCents,
}: {
  amountCents: number;
  currency: string;
  productName: string;
  customerEmail: string;
  successUrl: string;
  cancelUrl: string;
  bookingId: string;
  userId: string;
  connectedAccountId?: string | null;
  applicationFeeAmountCents?: number | null;
}): Promise<StripeSession> {
  const body = new URLSearchParams();
  body.set("mode", "payment");
  body.set("customer_email", customerEmail);
  body.set("line_items[0][price_data][currency]", currency.toLowerCase());
  body.set("line_items[0][price_data][unit_amount]", String(amountCents));
  body.set("line_items[0][price_data][product_data][name]", productName);
  body.set("line_items[0][quantity]", "1");
  body.set("success_url", successUrl);
  body.set("cancel_url", cancelUrl);
  body.set("client_reference_id", bookingId);
  body.set("metadata[bookingId]", bookingId);
  body.set("metadata[userId]", userId);
  body.set("payment_intent_data[metadata][bookingId]", bookingId);
  body.set("payment_intent_data[metadata][userId]", userId);
  if (connectedAccountId) {
    body.set("payment_intent_data[transfer_data][destination]", connectedAccountId);
    if (applicationFeeAmountCents && applicationFeeAmountCents > 0) {
      body.set(
        "payment_intent_data[application_fee_amount]",
        String(applicationFeeAmountCents),
      );
    }
  }

  return stripeRequest<StripeSession>("/checkout/sessions", body);
}

export async function createStripeConnectAccount({
  email,
  userId,
}: {
  email: string;
  userId: string;
}): Promise<StripeAccount> {
  const body = new URLSearchParams();
  body.set("type", "express");
  body.set("email", email);
  body.set("capabilities[card_payments][requested]", "true");
  body.set("capabilities[transfers][requested]", "true");
  body.set("business_type", "individual");
  body.set("metadata[userId]", userId);

  return stripeRequest<StripeAccount>("/accounts", body);
}

export async function createStripeAccountLink({
  accountId,
  refreshUrl,
  returnUrl,
}: {
  accountId: string;
  refreshUrl: string;
  returnUrl: string;
}): Promise<StripeAccountLink> {
  const body = new URLSearchParams();
  body.set("account", accountId);
  body.set("refresh_url", refreshUrl);
  body.set("return_url", returnUrl);
  body.set("type", "account_onboarding");

  return stripeRequest<StripeAccountLink>("/account_links", body);
}

export async function retrieveStripeAccount(
  accountId: string,
): Promise<StripeAccount> {
  return stripeGetRequest<StripeAccount>(`/accounts/${accountId}`);
}

/** Where the cancel flow returns to once the cancellation is confirmed. */
export function afterCancelUrl(returnUrl: string) {
  const url = new URL(returnUrl);
  url.searchParams.set("billing", "canceled");
  return url.toString();
}

export async function createBillingPortalSession({
  customerId,
  returnUrl,
  cancelSubscriptionId,
}: {
  customerId: string;
  returnUrl: string;
  /** Open straight on the "cancel subscription" screen for this subscription. */
  cancelSubscriptionId?: string | null;
}): Promise<StripeSession> {
  const body = new URLSearchParams();
  body.set("customer", customerId);
  body.set("return_url", returnUrl);
  if (cancelSubscriptionId) {
    body.set("flow_data[type]", "subscription_cancel");
    body.set("flow_data[subscription_cancel][subscription]", cancelSubscriptionId);
    // After the person confirms, Stripe sends them straight back to Slotly.
    body.set("flow_data[after_completion][type]", "redirect");
    body.set("flow_data[after_completion][redirect][return_url]", afterCancelUrl(returnUrl));
  }

  return stripeRequest<StripeSession>("/billing_portal/sessions", body);
}

/** True if this Stripe customer has ever had a subscription (trial or paid): one trial per customer. */
export async function customerHasSubscriptionHistory(customerId: string) {
  const list = await stripeGetRequest<{ data: unknown[] }>(
    `/subscriptions?customer=${encodeURIComponent(customerId)}&status=all&limit=1`,
  );
  return list.data.length > 0;
}

type StripeCard = { brand?: string; last4?: string };
type StripePaymentMethod = { card?: StripeCard } | string | null;

/** "Visa ending 4242" for the card on a subscription (or the customer's default), or null. */
export async function subscriptionCardLabel(subscriptionId: string): Promise<string | null> {
  try {
    const sub = await stripeGetRequest<{
      default_payment_method?: StripePaymentMethod;
      customer?: { invoice_settings?: { default_payment_method?: StripePaymentMethod } } | string;
    }>(
      `/subscriptions/${encodeURIComponent(subscriptionId)}?expand[]=default_payment_method&expand[]=customer.invoice_settings.default_payment_method`,
    );
    const customerDefault =
      typeof sub.customer === "object" ? sub.customer?.invoice_settings?.default_payment_method : null;
    for (const pm of [sub.default_payment_method, customerDefault]) {
      if (pm && typeof pm === "object" && pm.card?.last4) {
        const brand = pm.card.brand ? pm.card.brand[0].toUpperCase() + pm.card.brand.slice(1) : "Card";
        return `${brand} ending ${pm.card.last4}`;
      }
    }
  } catch (error) {
    console.error("[stripe] could not read the subscription's card", error);
  }
  return null;
}

export type BillingAddress = {
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
};

/** The billing address saved on the Stripe customer, or null. */
export async function getCustomerAddress(customerId: string): Promise<BillingAddress | null> {
  const customer = await stripeGetRequest<{ address?: Partial<BillingAddress> | null }>(
    `/customers/${encodeURIComponent(customerId)}`,
  );
  const a = customer.address;
  if (!a?.line1 || !a.postal_code || !a.country) return null;
  return {
    line1: a.line1,
    line2: a.line2 ?? null,
    city: a.city ?? "",
    state: a.state ?? "",
    postal_code: a.postal_code,
    country: a.country,
  };
}

/** Saves the billing address. Returns false if Stripe Tax can't place it (bad or unknown address). */
export async function saveCustomerAddress(customerId: string, address: BillingAddress) {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(address)) {
    if (value) body.set(`address[${key}]`, value);
  }
  body.append("expand[]", "tax");
  const customer = await stripeRequest<{ tax?: { automatic_tax?: string } }>(
    `/customers/${encodeURIComponent(customerId)}`,
    body,
  );
  const status = customer.tax?.automatic_tax;
  return !automaticTaxEnabled() || status === "supported" || status === "not_collecting";
}

export type ChargePreview = { subtotalCents: number; taxCents: number; totalCents: number };

type StripeInvoicePreview = {
  subtotal?: number;
  total?: number;
  tax?: number | null;
  total_taxes?: Array<{ amount?: number }> | null;
  automatic_tax?: { status?: string | null } | null;
};

function toChargePreview(invoice: StripeInvoicePreview): ChargePreview | null {
  if (automaticTaxEnabled() && invoice.automatic_tax?.status && invoice.automatic_tax.status !== "complete") {
    return null;
  }
  const taxCents =
    invoice.tax ?? (invoice.total_taxes ?? []).reduce((sum, t) => sum + (t.amount ?? 0), 0);
  const totalCents = invoice.total ?? 0;
  return { subtotalCents: invoice.subtotal ?? totalCents - taxCents, taxCents, totalCents };
}

/** The monthly charge, with tax, for a new subscription to this price at the customer's saved address. */
export async function previewNewSubscriptionCharge({
  customerId,
  priceId,
  quantity,
}: {
  customerId: string;
  priceId: string;
  quantity: number;
}): Promise<ChargePreview | null> {
  const body = new URLSearchParams();
  body.set("customer", customerId);
  body.set("subscription_details[items][0][price]", priceId);
  body.set("subscription_details[items][0][quantity]", String(quantity));
  if (automaticTaxEnabled()) body.set("automatic_tax[enabled]", "true");
  return toChargePreview(await stripeRequest<StripeInvoicePreview>("/invoices/create_preview", body));
}

/** The next charge, with tax, of an existing subscription (for a trial: the first charge). */
export async function previewNextSubscriptionCharge(subscriptionId: string): Promise<ChargePreview | null> {
  const body = new URLSearchParams();
  body.set("subscription", subscriptionId);
  try {
    return toChargePreview(await stripeRequest<StripeInvoicePreview>("/invoices/create_preview", body));
  } catch (error) {
    console.error("[stripe] could not preview the next charge", error);
    return null;
  }
}

async function stripeRequest<T>(path: string, body: URLSearchParams): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_NOT_CONFIGURED");
  }

  const res = await fetch(`${STRIPE_API}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data?.error?.message ?? `Stripe request failed with ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

async function stripeGetRequest<T>(path: string): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_NOT_CONFIGURED");
  }

  const res = await fetch(`${STRIPE_API}${path}`, {
    headers: {
      Authorization: `Bearer ${key}`,
    },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data?.error?.message ?? `Stripe request failed with ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}
