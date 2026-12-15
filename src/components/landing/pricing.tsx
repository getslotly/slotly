// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { Check, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { subscriptionBillingAvailable } from "@/lib/stripe";
import { pricingTrialNote } from "@/lib/billing-trial";
import type { WaitlistPlan } from "@/lib/waitlist";
import { WaitlistForm } from "@/components/landing/waitlist-form";
import { PaidPlanCta } from "@/components/landing/paid-plan-cta";

type Tier = {
  name: string;
  pricePrefix?: string;
  price: string;
  period: string;
  description: string;
  cta: string;
  href: string;
  features: string[];
  popular?: boolean;
  ghost?: boolean;
  /** Paid plan: shows a waitlist instead of checkout until Stripe billing is live. */
  waitlistPlan?: WaitlistPlan;
};

type ComparisonValue = boolean | string;

type ComparisonRow = {
  feature: string;
  free: ComparisonValue;
  standard: ComparisonValue;
  team: ComparisonValue;
  enterprise: ComparisonValue;
};

type ComparisonSection = {
  title: string;
  rows: ComparisonRow[];
};

const TIERS: Tier[] = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    description: "Test the waters with one event type.",
    cta: "Start free",
    href: "/login?mode=signup",
    features: [
      "1 event type",
      "Smart Overlay scheduling",
      "Time-zone aware booking",
      "People contacts and basic dashboard",
      "Up to 100 bookings / month",
      "Slotly branding on booking page",
    ],
    ghost: true,
  },
  {
    name: "Standard",
    price: "$10",
    period: "per month",
    description: "Everything you need to schedule like a power user.",
    cta: "Start 7-day free trial",
    href: "/api/billing/checkout?plan=standard",
    waitlistPlan: "standard",
    features: [
      "Unlimited event types",
      "Ranked Availability (Ideal vs Backup)",
      "One-off links and meeting polls",
      "Routing forms and custom questions",
      "Remove Slotly branding",
      "Google Calendar two-way sync",
      "Custom domain (coming soon after mobile app)",
      "SMS reminders and paid meetings (coming soon)",
    ],
    popular: true,
  },
  {
    name: "Team",
    price: "$15",
    period: "per seat / month",
    description: "For teams that schedule together.",
    cta: "Start 7-day free trial",
    href: "/api/billing/checkout?plan=team",
    waitlistPlan: "team",
    features: [
      "Everything in Standard",
      "Round-robin distribution",
      "Collective team availability",
      "Organizations and subteams",
      "Shared master calendar",
      "People CRM, API keys, and webhooks",
      "Admin & analytics dashboard",
      "Priority support",
    ],
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "pricing",
    description: "Security, governance, and rollout support for large companies.",
    cta: "Contact sales",
    href: "/contact?topic=enterprise",
    features: [
      "Everything in Team",
      "SAML SSO with enforced sign-in (coming soon)",
      "SCIM user and group provisioning",
      "Organization-wide managed event templates",
      "Audit logs and compliance exports",
      "Data retention, deletion, and account export controls",
      "Organization branding and assisted custom-domain setup",
      "Security review, DPA, and custom contract",
      "Dedicated onboarding and priority support",
    ],
  },
];

const COMPARISON_SECTIONS: ComparisonSection[] = [
  {
    title: "Booking basics",
    rows: [
      {
        feature: "Event types",
        free: "1",
        standard: "Unlimited",
        team: "Unlimited",
        enterprise: "Unlimited + managed templates",
      },
      {
        feature: "Booking page branding",
        free: "Slotly branding",
        standard: "Remove Slotly branding",
        team: "Remove Slotly branding",
        enterprise: "Organization branding",
      },
      {
        feature: "Monthly bookings",
        free: "100",
        standard: "Unlimited",
        team: "Unlimited",
        enterprise: "Unlimited",
      },
      {
        feature: "Double-book prevention",
        free: true,
        standard: true,
        team: true,
        enterprise: true,
      },
      {
        feature: "Public booking pages",
        free: "Slotly branded",
        standard: "Unbranded",
        team: "Team and personal links",
        enterprise: "Custom rollout support",
      },
      {
        feature: "Public booking page on slotly.to",
        free: true,
        standard: true,
        team: true,
        enterprise: true,
      },
      {
        feature: "Smart Overlay scheduling",
        free: true,
        standard: true,
        team: true,
        enterprise: true,
      },
      {
        feature: "Time-zone aware booking",
        free: true,
        standard: true,
        team: true,
        enterprise: true,
      },
      {
        feature: "Ranked Availability",
        free: false,
        standard: true,
        team: true,
        enterprise: true,
      },
    ],
  },
  {
    title: "Scheduling workflows",
    rows: [
      {
        feature: "One-off links",
        free: false,
        standard: true,
        team: true,
        enterprise: true,
      },
      {
        feature: "Meeting polls",
        free: false,
        standard: true,
        team: true,
        enterprise: true,
      },
      {
        feature: "Custom questions",
        free: false,
        standard: true,
        team: true,
        enterprise: "Advanced question governance",
      },
      {
        feature: "Routing forms and custom questions",
        free: false,
        standard: true,
        team: true,
        enterprise: "Advanced routing controls",
      },
      {
        feature: "Recurring calendar events",
        free: false,
        standard: false,
        team: "Team calendar events",
        enterprise: "Governed org events",
      },
      {
        feature: "SMS reminders and paid meetings",
        free: false,
        standard: "Coming soon",
        team: "Coming soon",
        enterprise: "Roadmap planning",
      },
    ],
  },
  {
    title: "Contacts, dashboard, and reporting",
    rows: [
      {
        feature: "People contacts",
        free: "Basic contacts",
        standard: "Standard contacts",
        team: "People CRM",
        enterprise: "People CRM + governance",
      },
      {
        feature: "Dashboard",
        free: "Basic dashboard",
        standard: "Personal scheduling dashboard",
        team: "Admin dashboard",
        enterprise: "Admin dashboard + rollout reporting",
      },
      {
        feature: "Analytics",
        free: "Personal analytics",
        standard: "Personal analytics",
        team: "Personal and team analytics",
        enterprise: "Personal and team analytics",
      },
      {
        feature: "Compliance exports",
        free: false,
        standard: false,
        team: false,
        enterprise: true,
      },
      {
        feature: "Account export controls",
        free: false,
        standard: false,
        team: false,
        enterprise: true,
      },
    ],
  },
  {
    title: "Teams and administration",
    rows: [
      {
        feature: "Team collaboration",
        free: false,
        standard: false,
        team: "Schedule together",
        enterprise: "Schedule across large organizations",
      },
      {
        feature: "Organizations and subteams",
        free: false,
        standard: false,
        team: true,
        enterprise: true,
      },
      {
        feature: "Round-robin and collective availability",
        free: false,
        standard: false,
        team: true,
        enterprise: true,
      },
      {
        feature: "Shared master calendar",
        free: false,
        standard: false,
        team: true,
        enterprise: true,
      },
      {
        feature: "Organization-wide managed event templates",
        free: false,
        standard: false,
        team: false,
        enterprise: true,
      },
    ],
  },
  {
    title: "Security, integrations, and rollout",
    rows: [
      {
        feature: "Google Calendar sync",
        free: false,
        standard: true,
        team: true,
        enterprise: true,
      },
      {
        feature: "Calendar two-way sync",
        free: false,
        standard: "Google Calendar",
        team: "Google Calendar",
        enterprise: "Google Calendar + assisted rollout",
      },
      {
        feature: "API keys and webhooks",
        free: false,
        standard: false,
        team: true,
        enterprise: true,
      },
      {
        feature: "Custom domain",
        free: false,
        standard: "Coming soon",
        team: "Coming soon",
        enterprise: "Assisted setup",
      },
      {
        feature: "SAML SSO and SCIM",
        free: false,
        standard: false,
        team: false,
        enterprise: "SCIM (SAML SSO soon)",
      },
      {
        feature: "Enforced sign-in",
        free: false,
        standard: false,
        team: false,
        enterprise: "Coming soon",
      },
      {
        feature: "Audit logs",
        free: false,
        standard: false,
        team: false,
        enterprise: true,
      },
      {
        feature: "Data retention controls",
        free: false,
        standard: false,
        team: false,
        enterprise: true,
      },
      {
        feature: "Account deletion controls",
        free: false,
        standard: false,
        team: false,
        enterprise: true,
      },
      {
        feature: "Security review",
        free: false,
        standard: false,
        team: false,
        enterprise: true,
      },
      {
        feature: "DPA and custom contract",
        free: false,
        standard: false,
        team: false,
        enterprise: true,
      },
      {
        feature: "Dedicated onboarding",
        free: false,
        standard: false,
        team: false,
        enterprise: true,
      },
      {
        feature: "Support level",
        free: "Self-serve",
        standard: "Standard support",
        team: "Priority support",
        enterprise: "Dedicated onboarding + priority support",
      },
    ],
  },
];

export function Pricing({
  showHeader = true,
}: {
  showHeader?: boolean;
}) {
  const billingLive = subscriptionBillingAvailable();
  return (
    <section id="pricing" className="mx-auto max-w-7xl px-6 py-24 sm:py-32">
      {showHeader && (
        <div className="mx-auto max-w-2xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-slate-900/10 bg-white px-3 py-1 text-xs font-medium uppercase tracking-wider text-slate-600 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-[#5B8CFF] to-[#315CF6]" />
            Pricing
          </p>
          <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            Simple, honest, per-seat.
          </h2>
          <p className="mt-4 text-balance text-lg leading-relaxed text-slate-600">
            Free for personal scheduling. Standard removes friction. Team adds
            collaboration. Enterprise adds governance and rollout support.
          </p>
        </div>
      )}

      <div className="mt-16 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {TIERS.map((tier) => (
          <TierCard key={tier.name} tier={tier} billingLive={billingLive} />
        ))}
      </div>

      <PricingComparison />

      <p className="mt-10 text-center text-sm text-slate-500">
        Paid plans include unlimited bookings, time-zone math, double-book
        prevention, and a public booking page on{" "}
        <span className="font-medium text-slate-700">slotly.to</span>.
      </p>
    </section>
  );
}

function PricingComparison() {
  return (
    <div className="mt-16 overflow-hidden rounded-3xl border border-[#DCE8FF] bg-white shadow-[0_30px_80px_-45px_rgba(49,92,246,0.35)]">
      <div className="flex flex-col gap-4 border-b border-[#E4ECFF] bg-[#F8FBFF] p-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
            Plan comparison
          </p>
          <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            Compare Slotly plans side by side.
          </h3>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Start with the scheduling basics, then unlock team calendars,
            routing, analytics, and enterprise-grade governance as your
            organization grows.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#BFD0FF] bg-white px-3 py-1.5 text-xs font-semibold text-[#315CF6] shadow-sm">
          <Sparkles className="h-3.5 w-3.5" />
          Standard is most popular
        </span>
      </div>

      <div className="divide-y divide-[#E4ECFF] lg:hidden">
        {COMPARISON_SECTIONS.map((section) => (
          <div key={section.title} className="p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              {section.title}
            </p>
            <div className="mt-4 space-y-3">
              {section.rows.map((row) => (
                <div
                  key={`${section.title}-${row.feature}`}
                  className="rounded-2xl border border-[#E4ECFF] bg-white p-4 shadow-[0_16px_40px_-32px_rgba(49,92,246,0.35)]"
                >
                  <h4 className="text-sm font-semibold text-slate-900">
                    {row.feature}
                  </h4>
                  <div className="mt-3 grid gap-2">
                    <MobileComparisonValue label="Free" value={row.free} />
                    <MobileComparisonValue
                      label="Standard"
                      value={row.standard}
                      featured
                    />
                    <MobileComparisonValue label="Team" value={row.team} />
                    <MobileComparisonValue
                      label="Enterprise"
                      value={row.enterprise}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="hidden overflow-x-auto lg:block">
        <table
          className="w-full min-w-[920px] border-collapse text-left text-sm"
          aria-label="Slotly pricing plan comparison"
        >
          <thead>
            <tr className="border-b border-[#E4ECFF] bg-white">
              <th
                scope="col"
                className="w-[30%] px-6 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500"
              >
                Feature
              </th>
              {TIERS.map((tier) => (
                <th
                  key={tier.name}
                  scope="col"
                  className={cn(
                    "px-5 py-4 text-sm font-semibold text-slate-950",
                    tier.popular && "bg-[#F4F7FF] text-[#315CF6]",
                  )}
                >
                  {tier.name}
                </th>
              ))}
            </tr>
          </thead>

          {COMPARISON_SECTIONS.map((section) => (
            <tbody key={section.title}>
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={5}
                  className="border-y border-[#E4ECFF] bg-[#FBFDFF] px-6 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500"
                >
                  {section.title}
                </th>
              </tr>
              {section.rows.map((row) => (
                <tr
                  key={`${section.title}-${row.feature}`}
                  className="border-b border-slate-100 last:border-b-0"
                >
                  <th
                    scope="row"
                    className="px-6 py-4 font-medium text-slate-800"
                  >
                    {row.feature}
                  </th>
                  <ComparisonCell value={row.free} />
                  <ComparisonCell value={row.standard} featured />
                  <ComparisonCell value={row.team} />
                  <ComparisonCell value={row.enterprise} />
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}

function MobileComparisonValue({
  label,
  value,
  featured = false,
}: {
  label: string;
  value: ComparisonValue;
  featured?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 rounded-xl px-3 py-2",
        featured ? "bg-[#F4F7FF]" : "bg-slate-50",
      )}
    >
      <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
        {label}
      </span>
      <ComparisonValueLabel value={value} />
    </div>
  );
}

function ComparisonValueLabel({ value }: { value: ComparisonValue }) {
  const isComingSoon = typeof value === "string" && /coming soon/i.test(value);

  if (value === true) {
    return (
      <span className="inline-flex items-center gap-1.5 text-right text-sm font-medium text-slate-800">
        <span className="grid h-5 w-5 place-items-center rounded-full bg-[#EAF1FF] text-[#315CF6]">
          <Check className="h-3 w-3" strokeWidth={3} />
        </span>
        Included
      </span>
    );
  }

  if (value === false) {
    return <span className="text-right text-sm text-slate-400">Not included</span>;
  }

  return (
    <span
      className={cn(
        "text-right text-sm font-medium",
        isComingSoon ? "text-[#C45B1C]" : "text-slate-700",
      )}
    >
      {value}
    </span>
  );
}

function ComparisonCell({
  value,
  featured = false,
}: {
  value: ComparisonValue;
  featured?: boolean;
}) {
  if (value === true) {
    return (
      <td
        className={cn(
          "px-5 py-4 align-top text-slate-700",
          featured && "bg-[#F4F7FF]",
        )}
      >
        <ComparisonValueLabel value={value} />
      </td>
    );
  }

  if (value === false) {
    return (
      <td
        className={cn(
          "px-5 py-4 align-top text-slate-400",
          featured && "bg-[#F4F7FF]",
        )}
      >
        <ComparisonValueLabel value={value} />
      </td>
    );
  }

  return (
    <td
      className={cn(
        "px-5 py-4 align-top font-medium",
        featured && "bg-[#F4F7FF]",
      )}
    >
      <ComparisonValueLabel value={value} />
    </td>
  );
}

function TierCard({ tier, billingLive }: { tier: Tier; billingLive: boolean }) {
  const isPopular = !!tier.popular;
  return (
    <div className="relative">
      {isPopular && (
        <div className="pointer-events-none absolute -inset-1 rounded-3xl bg-gradient-to-br from-[#5B8CFF]/55 via-[#315CF6]/35 to-[#EEF4FF] blur-xl" />
      )}
      <div
        className={cn(
          "relative flex h-full flex-col rounded-2xl border bg-white p-8 transition-all",
          isPopular
            ? "border-slate-900/15 shadow-[0_30px_60px_-30px_rgba(15,23,42,0.35)]"
            : "border-slate-200 hover:border-slate-300 hover:shadow-[0_20px_50px_-25px_rgba(15,23,42,0.2)]",
        )}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold tracking-tight">{tier.name}</h3>
          {isPopular && (
            <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#5B8CFF] via-[#315CF6] to-[#1D4ED8] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white">
              <Sparkles className="h-3 w-3" />
              Most popular
            </span>
          )}
        </div>
        <p className="mt-2 text-sm text-slate-600">{tier.description}</p>

        <div className="mt-6">
          {tier.pricePrefix && (
            <p className="mb-1 text-xs font-medium uppercase tracking-wider text-slate-500">
              {tier.pricePrefix}
            </p>
          )}
          <div className="flex items-baseline gap-1.5">
            <span className="text-4xl font-semibold tracking-tight text-slate-900">
              {tier.price}
            </span>
            <span className="text-sm text-slate-500">{tier.period}</span>
          </div>
        </div>

        {tier.waitlistPlan && !billingLive ? (
          <WaitlistForm
            plan={tier.waitlistPlan}
            className="mt-6"
            buttonClassName="bg-[#315CF6] hover:bg-[#2563EB]"
          />
        ) : tier.waitlistPlan ? (
          // Paid plans: super admins see "included" instead of a trial button.
          <PaidPlanCta>
            <Button
              asChild
              className={cn(
                "mt-6 w-full",
                isPopular
                  ? "bg-[#315CF6] hover:bg-[#2563EB]"
                  : tier.ghost
                    ? "bg-white text-slate-900 hover:bg-slate-50"
                    : "bg-[#315CF6] hover:bg-[#2563EB]",
              )}
              variant={tier.ghost ? "outline" : "default"}
            >
              <Link href={tier.href}>{tier.cta}</Link>
            </Button>
            <p className="mt-3 text-xs leading-5 text-slate-500">{pricingTrialNote(tier.waitlistPlan)}</p>
          </PaidPlanCta>
        ) : (
          <Button
            asChild
            className={cn(
              "mt-6 w-full",
              isPopular
                ? "bg-[#315CF6] hover:bg-[#2563EB]"
                : tier.ghost
                  ? "bg-white text-slate-900 hover:bg-slate-50"
                  : "bg-[#315CF6] hover:bg-[#2563EB]",
            )}
            variant={tier.ghost ? "outline" : "default"}
          >
            <Link href={tier.href}>{tier.cta}</Link>
          </Button>
        )}

        <ul className="mt-8 space-y-3">
          {tier.features.map((feature) => (
            <li
              key={feature}
              className="flex items-start gap-3 text-sm text-slate-700"
            >
              <span
                className={cn(
                  "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full",
                  isPopular
                    ? "bg-gradient-to-br from-[#315CF6] to-[#5B8CFF] text-white"
                    : "bg-slate-100 text-slate-700",
                )}
              >
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
              {feature}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
