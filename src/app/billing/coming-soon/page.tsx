// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { MarketingShell, PageHeader } from "@/components/landing/marketing-shell";
import { WaitlistForm } from "@/components/landing/waitlist-form";
import { getSessionUser } from "@/lib/auth";
import { waitlistPlan } from "@/lib/waitlist";

export const metadata: Metadata = {
  title: "Paid plans are coming soon",
  robots: { index: false },
};

// Where every billing link lands while Stripe billing is not live (or Stripe has a problem),
// so nobody sees a raw error page.
export default async function BillingComingSoonPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const plan = waitlistPlan(params.plan);
  const stripeError = params.reason === "error";
  const signedIn = Boolean(await getSessionUser().catch(() => null));

  return (
    <MarketingShell>
      <PageHeader
        eyebrow="Billing"
        title={stripeError ? "We couldn't open billing just now" : "Paid plans are coming soon"}
        subtitle={
          stripeError
            ? "Our payment provider didn't respond. Nothing was charged. Please try again in a few minutes."
            : "Standard and Team aren't open yet. Join the waitlist and we'll email you when they are. You can use Slotly on the Free plan in the meantime."
        }
      />
      <div className="mx-auto max-w-md px-6 pb-24">
        {stripeError ? null : <WaitlistForm plan={plan} startOpen />}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button asChild variant="outline">
            <Link href={signedIn ? "/dashboard" : "/login?mode=signup"}>
              {signedIn ? "Go to your dashboard" : "Start on the Free plan"}
            </Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/pricing">Back to pricing</Link>
          </Button>
        </div>
      </div>
    </MarketingShell>
  );
}
