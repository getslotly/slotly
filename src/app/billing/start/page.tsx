// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { MarketingShell, PageHeader } from "@/components/landing/marketing-shell";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";
import { legalHref } from "@/lib/hosted";
import { TEAM_MAX_SEATS, clampTeamSeats } from "@/lib/plans";
import { BILLING_INCLUDED_PATH, billingExempt } from "@/lib/billing-trial";
import {
  CANCEL_PATH,
  TRIAL_DAYS,
  cancelLink,
  chargeAuthorization,
  chargeDescription,
  checkoutButtonLabel,
  formatDeadline,
  formatTotal,
  planFromParam,
  planQuote,
  safeTimeZone,
  trialDeadlineFrom,
  type Charge,
} from "@/lib/billing-trial";
import {
  customerHasSubscriptionHistory,
  getCustomerAddress,
  previewNewSubscriptionCharge,
  subscriptionBillingAvailable,
  type BillingAddress,
} from "@/lib/stripe";

// Hosted: Slotly's pages. Self-hosted: LEGAL_TERMS_URL / LEGAL_PRIVACY_URL, else plain text.
const termsHref = legalHref("terms");
const privacyHref = legalHref("privacy");

export const metadata: Metadata = {
  title: "Review your plan",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

const NOTICES: Record<string, string> = {
  consent: "Tick both boxes to continue.",
  refreshed: "Your trial dates or total changed. Please review them again before you continue.",
  address: "We couldn't use that billing address to work out tax. Please check it and try again.",
};

const PRICE_IDS = {
  standard: process.env.STRIPE_PRO_PRICE_ID,
  team: process.env.STRIPE_TEAM_PRICE_ID,
};

// Shown before the Stripe card page: billing address, then the trial deadline, the exact charge with
// tax, and two unchecked consents (checkout copy, version 2026-12-14).
export default async function BillingStartPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; seats?: string; notice?: string; edit?: string }>;
}) {
  const params = await searchParams;
  const plan = planFromParam(params.plan);
  const priceId = PRICE_IDS[plan];
  if (!subscriptionBillingAvailable() || !priceId) redirect(`/billing/coming-soon?plan=${plan}`);

  let user;
  try {
    user = await requireUser();
  } catch {
    redirect(`/login?mode=signup&next=${encodeURIComponent(`/billing/start?plan=${plan}`)}`);
  }
  if (billingExempt(user)) redirect(BILLING_INCLUDED_PATH);

  let seats = 1;
  if (plan === "team") {
    if (params.seats) {
      seats = clampTeamSeats(params.seats);
    } else {
      const teams = await prisma.team.findMany({
        where: { ownerId: user.id },
        select: { _count: { select: { members: { where: { active: true } } } } },
      });
      seats = clampTeamSeats(Math.max(1, ...teams.map((t) => t._count.members)));
    }
  }
  const quote = planQuote(plan, seats);
  const timeZone = safeTimeZone(user.timezone);
  const notice = params.notice ? NOTICES[params.notice] : null;

  const customerId = user.stripeCustomerId;
  const address = customerId ? await getCustomerAddress(customerId).catch(() => null) : null;
  const charge: Charge | null =
    customerId && address && params.edit !== "address"
      ? await previewNewSubscriptionCharge({ customerId, priceId, quantity: quote.seats }).catch(() => null)
      : null;

  let hadSubscription = Boolean(
    await prisma.subscription.findUnique({ where: { userId: user.id }, select: { id: true } }),
  );
  if (!hadSubscription && customerId) {
    hadSubscription = await customerHasSubscriptionHistory(customerId).catch(() => false);
  }
  const deadline = hadSubscription ? null : trialDeadlineFrom(new Date());

  return (
    <MarketingShell>
      <PageHeader
        eyebrow="Billing"
        title={deadline ? `Start your ${TRIAL_DAYS}-day ${quote.name} trial` : `Subscribe to ${quote.name}`}
        subtitle={charge ? undefined : "First, your billing address. We use it to work out tax."}
      />
      <div className="mx-auto max-w-xl space-y-6 px-6 pb-24 text-slate-700">
        {notice ? (
          <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {notice}
          </p>
        ) : null}

        {plan === "team" ? (
          <form method="get" action="/billing/start" className="flex items-end gap-3">
            <input type="hidden" name="plan" value="team" />
            <label className="text-sm font-medium text-slate-900">
              Seats
              <input
                type="number"
                name="seats"
                min={1}
                max={TEAM_MAX_SEATS}
                defaultValue={quote.seats}
                className="mt-1 block w-28 rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <Button type="submit" variant="outline">
              Update seats
            </Button>
          </form>
        ) : null}

        {charge && address ? (
          <>
            <p className="text-sm text-slate-600">
              Billing address: {formatAddress(address)}.{" "}
              <Link
                href={`/billing/start?plan=${plan}${plan === "team" ? `&seats=${quote.seats}` : ""}&edit=address`}
                className="underline"
              >
                Change
              </Link>
            </p>
            <Disclosure quote={quote} charge={charge} deadline={deadline} timeZone={timeZone} />
            <form method="post" action="/api/billing/checkout" className="space-y-4">
              <input type="hidden" name="plan" value={plan} />
              <input type="hidden" name="seats" value={quote.seats} />
              <input type="hidden" name="trial" value={deadline ? "yes" : "no"} />
              <input type="hidden" name="totalCents" value={charge.totalCents} />
              {deadline ? (
                <input type="hidden" name="deadline" value={Math.floor(deadline.getTime() / 1000)} />
              ) : null}

              <label className="flex items-start gap-3 text-sm leading-6">
                <input type="checkbox" name="agreeTerms" required className="mt-1 h-4 w-4" />
                <span>
                  I agree to the{" "}
                  {termsHref ? (
                    <Link href={termsHref} target="_blank" className="underline">
                      Terms of Service
                    </Link>
                  ) : (
                    "Terms of Service"
                  )}{" "}
                  and acknowledge the{" "}
                  {privacyHref ? (
                    <Link href={privacyHref} target="_blank" className="underline">
                      Privacy Policy
                    </Link>
                  ) : (
                    "Privacy Policy"
                  )}
                  .
                </span>
              </label>
              <label className="flex items-start gap-3 text-sm leading-6">
                <input type="checkbox" name="authorizeCharge" required className="mt-1 h-4 w-4" />
                <span>{chargeAuthorization(charge, deadline, timeZone)}</span>
              </label>

              <Button type="submit" className="w-full bg-[#315CF6] hover:bg-[#2563EB]">
                {checkoutButtonLabel(charge, Boolean(deadline))}
              </Button>
              <p className="text-xs text-slate-500">
                Next you enter your card on Stripe&apos;s secure page. Times are shown in {timeZone}.
              </p>
            </form>
          </>
        ) : (
          <AddressForm plan={plan} seats={quote.seats} address={address} />
        )}
      </div>
    </MarketingShell>
  );
}

function formatAddress(a: BillingAddress) {
  return [a.line1, a.line2, a.city, [a.state, a.postal_code].filter(Boolean).join(" "), a.country]
    .filter(Boolean)
    .join(", ");
}

/** The checkout disclosure, with the direct cancellation link clickable. Same words as checkoutDisclosure(). */
function Disclosure({
  quote,
  charge,
  deadline,
  timeZone,
}: {
  quote: ReturnType<typeof planQuote>;
  charge: Charge;
  deadline: Date | null;
  timeZone: string;
}) {
  const link = cancelLink(MARKETING_URL);
  const anchor = (
    <a href={link} className="underline">
      {link}
    </a>
  );
  const box = "rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-5 text-sm leading-6";
  if (!deadline) {
    return (
      <p className={box}>
        You have already used your free trial, so you pay {formatTotal(charge.totalCents)} today. We will charge{" "}
        {chargeDescription(quote, charge)} today and renew monthly until you cancel. Use {anchor} or {CANCEL_PATH} to
        cancel.
      </p>
    );
  }
  const when = formatDeadline(deadline, timeZone);
  return (
    <p className={box}>
      You pay nothing today. Your {TRIAL_DAYS}-day trial of {quote.name} ends {when}. We will then charge{" "}
      {chargeDescription(quote, charge)} and renew monthly until you cancel. Cancel before {when} to avoid the first
      charge. Use {anchor} or {CANCEL_PATH}.
    </p>
  );
}

function AddressForm({
  plan,
  seats,
  address,
}: {
  plan: string;
  seats: number;
  address: BillingAddress | null;
}) {
  const input = "mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm";
  return (
    <form method="post" action="/api/billing/address" className="space-y-4">
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="seats" value={seats} />
      <label className="block text-sm font-medium text-slate-900">
        Address
        <input name="line1" required autoComplete="address-line1" defaultValue={address?.line1} className={input} />
      </label>
      <label className="block text-sm font-medium text-slate-900">
        Apartment, suite (optional)
        <input name="line2" autoComplete="address-line2" defaultValue={address?.line2 ?? ""} className={input} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium text-slate-900">
          City
          <input name="city" required autoComplete="address-level2" defaultValue={address?.city} className={input} />
        </label>
        <label className="block text-sm font-medium text-slate-900">
          State / region
          <input name="state" autoComplete="address-level1" defaultValue={address?.state} className={input} />
        </label>
        <label className="block text-sm font-medium text-slate-900">
          ZIP / postal code
          <input
            name="postal_code"
            required
            autoComplete="postal-code"
            defaultValue={address?.postal_code}
            className={input}
          />
        </label>
        <label className="block text-sm font-medium text-slate-900">
          Country (2 letters)
          <input
            name="country"
            required
            maxLength={2}
            autoComplete="country"
            defaultValue={address?.country ?? "US"}
            className={input}
          />
        </label>
      </div>
      <Button type="submit" className="w-full bg-[#315CF6] hover:bg-[#2563EB]">
        Continue
      </Button>
      <p className="text-xs text-slate-500">
        We save this address with our payment provider, Stripe, to work out tax.
        {privacyHref && (
          <>
            {" "}See the{" "}
            <Link href={privacyHref} target="_blank" className="underline">
              Privacy Policy
            </Link>
            .
          </>
        )}
      </p>
    </form>
  );
}
