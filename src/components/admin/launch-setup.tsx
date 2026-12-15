// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { User } from "@prisma/client";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  MailCheck,
  ShieldCheck,
} from "lucide-react";
import { EmailTestCard } from "@/components/dashboard/settings/email-test-card";
import { LaunchQaChecklistCard } from "@/components/dashboard/settings/launch-qa-checklist-card";
import { getEmailDeliveryReadiness } from "@/lib/email";
import { MARKETING_URL } from "@/lib/urls";

/**
 * Operator-only launch and provider setup cards. These describe the Slotly
 * deployment itself (env vars, provider consoles, redirect URLs), so they are
 * shown only to super admins on /admin/setup, never in a user's Settings.
 */
export function LaunchSetupSection({ admin }: { admin: User }) {
  const user = admin;
  const emailReadiness = getEmailDeliveryReadiness();
  const productionChecks: ProductionReadinessCheck[] = [
    {
      label: "Production email",
      category: "core",
      owner: "Slotly admin",
      status: emailReadiness.configured ? "ready" : "action",
      detail: emailReadiness.configured
        ? `Resend is configured with ${emailReadiness.sender}.`
        : "Add RESEND_API_KEY and a verified RESEND_FROM sender before relying on booking emails.",
      setupCommand: "npm run email:delivery",
    },
    {
      label: "SMS reminders",
      category: "owner",
      owner: "Twilio account owner",
      status:
        process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_FROM_NUMBER
          ? "ready"
          : "deferred",
      detail:
        process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_FROM_NUMBER
          ? "Twilio is configured for SMS reminders."
          : "Optional. Add Twilio credentials to send SMS reminders.",
      setupCommand: "npm run twilio:sms",
    },
    {
      label: "Google guest overlay",
      category: "owner",
      owner: "Google Cloud owner",
      status:
        process.env.GOOGLE_OAUTH_CLIENT_ID &&
        process.env.GOOGLE_OAUTH_CLIENT_SECRET &&
        process.env.GUEST_CALENDAR_COOKIE_SECRET
          ? "ready"
          : "deferred",
      detail:
        process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET && process.env.GUEST_CALENDAR_COOKIE_SECRET
          ? "Google OAuth is configured for calendar sync and the guest overlay."
          : "Optional. Add Google OAuth credentials and GUEST_CALENDAR_COOKIE_SECRET to enable Google calendar sync and the guest overlay.",
      setupCommand: "npm run oauth:redirects",
    },
    {
      label: "Outlook guest overlay",
      category: "owner",
      owner: "Azure app owner",
      status:
        process.env.MICROSOFT_CLIENT_ID &&
        process.env.MICROSOFT_CLIENT_SECRET &&
        process.env.GUEST_CALENDAR_COOKIE_SECRET
          ? "ready"
          : "deferred",
      detail:
        process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET && process.env.GUEST_CALENDAR_COOKIE_SECRET
          ? "Microsoft OAuth is configured for Outlook sync and the guest overlay."
          : "Optional. Add Microsoft OAuth credentials to enable Outlook calendar sync and the guest overlay.",
      setupCommand: "npm run oauth:providers",
    },
    {
      label: "Custom domains",
      category: "owner",
      owner: "Vercel account owner",
      status:
        user.customDomainStatus === "VERIFIED"
          ? "ready"
          : "deferred",
      detail:
        user.customDomainStatus === "VERIFIED"
          ? `${user.customDomain} is verified.`
          : "Optional. Custom booking domains need DNS set up for each domain.",
    },
    {
      label: "Payments",
      category: "owner",
      owner: "Stripe account owner",
      status:
        process.env.STRIPE_SECRET_KEY &&
        process.env.STRIPE_WEBHOOK_SECRET &&
        user.stripeChargesEnabled &&
        user.stripePayoutsEnabled
          ? "ready"
          : "deferred",
      detail:
        user.stripeChargesEnabled && user.stripePayoutsEnabled
          ? "Stripe Connect is ready for paid bookings."
          : "Optional. Add Stripe keys to enable subscription billing and paid bookings.",
      setupCommand: "npm run stripe:billing",
    },
    {
      label: "Durable rate limiting",
      category: "owner",
      owner: "Infrastructure owner",
      status:
        process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
          ? "ready"
          : "deferred",
      detail:
        process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
          ? "Upstash Redis is configured for multi-instance rate limiting."
          : "Optional. Without Upstash Redis, rate limits are kept per instance.",
      setupCommand: "npm run upstash:rate-limit",
    },
    {
      label: "Vercel build guardrail",
      category: "core",
      owner: "Slotly repo",
      status: "ready",
      detail:
        "vercel.json uses an ignoreCommand to skip builds when only non-runtime files change.",
    },
  ];
  return (
    <div className="space-y-10">
      <ProductionReadinessCard checks={productionChecks} />
      <ExternalSetupProcessCard />
      <LaunchQaChecklistCard />
      <OAuthRedirectChecklist />
      <EmailTestCard
        recipient={user.email}
        configured={emailReadiness.configured}
      />
      <EmailDeliveryReadinessCard readiness={emailReadiness} />
    </div>
  );
}

type ProductionReadinessCheck = {
  label: string;
  status: "ready" | "action" | "optional" | "deferred";
  detail: string;
  category: "core" | "owner";
  owner: string;
  setupCommand?: string;
};

const oauthRedirectGroups = [
  {
    provider: "Google",
    consoleName: "Google Cloud OAuth consent/client",
    redirects: [
      { label: "Supabase Google login", path: "/auth/callback" },
      { label: "Host Google Calendar", path: "/api/integrations/google/callback" },
      { label: "Guest Google busy overlay", path: "/api/guest-calendar/google/callback" },
    ],
  },
  {
    provider: "Microsoft",
    consoleName: "Azure app registration",
    redirects: [
      { label: "Host Outlook Calendar", path: "/api/integrations/outlook/callback" },
      { label: "Guest Outlook busy overlay", path: "/api/guest-calendar/outlook/callback" },
    ],
  },
  {
    provider: "Zoom",
    consoleName: "Zoom OAuth app",
    redirects: [{ label: "Zoom meeting creation", path: "/api/integrations/zoom/callback" }],
  },
];

const externalSetupProcesses = [
  {
    title: "Microsoft Outlook OAuth",
    owner: "Azure app owner",
    priority: "Optional",
    command: "npm run oauth:providers",
    outcome:
      "Enables Outlook host calendar connection and guest Outlook busy overlays.",
  },
  {
    title: "Zoom OAuth",
    owner: "Zoom account owner",
    priority: "Optional",
    command: "npm run oauth:providers",
    outcome:
      "Enables hosts to connect Zoom and generate Zoom meeting links.",
  },


  {
    title: "Paid bookings",
    owner: "Stripe account owner",
    priority: "Optional",
    command: "npm run stripe:billing",
    outcome:
      "Enables subscription billing, paid booking checkout, and Stripe Connect payouts.",
  },
  {
    title: "SMS reminders",
    owner: "Twilio account owner",
    priority: "Optional",
    command: "npm run twilio:sms",
    outcome:
      "Enables SMS reminder workflows for bookings with phone numbers.",
  },
  {
    title: "Durable rate limiting",
    owner: "Infrastructure owner",
    priority: "Optional",
    command: "npm run upstash:rate-limit",
    outcome:
      "Moves rate limits from per-instance memory to shared Redis for multi-instance deployments.",
  },
] as const;

function ProductionReadinessCard({
  checks,
}: {
  checks: ProductionReadinessCheck[];
}) {
  const actionCount = checks.filter((check) => check.status === "action").length;
  const readyCount = checks.filter((check) => check.status === "ready").length;
  const groupedChecks = [
    {
      key: "core",
      title: "Core launch checks",
      description: "Owned inside Slotly setup and production operations.",
      checks: checks.filter((check) => check.category === "core"),
    },
    {
      key: "owner",
      title: "Owner setup processes",
      description:
        "Configured in customer-owned provider consoles when those features are ready.",
      checks: checks.filter((check) => check.category === "owner"),
    },
  ];

  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Production readiness
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              Launch-critical configuration checks for email, calendar overlays,
              domains, payments, and traffic protection. Provider-owned items
              are setup processes and can stay optional until the feature is
              ready to launch.
            </p>
          </div>
        </div>
        <span className={actionCount ? readinessBadgeClass("action") : readinessBadgeClass("ready")}>
          {readyCount}/{checks.length} ready
        </span>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {groupedChecks.map((group) => (
          <div key={group.key} className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-950">
                {group.title}
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {group.description}
              </p>
            </div>
            {group.checks.map((check) => (
              <div
                key={check.label}
                className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    {readinessIcon(check.status)}
                    <p className="truncate text-sm font-medium text-slate-950">
                      {check.label}
                    </p>
                  </div>
                  <span className={readinessBadgeClass(check.status)}>
                    {readinessLabel(check.status)}
                  </span>
                </div>
                <p className="mt-2 text-xs font-medium uppercase tracking-[0.14em] text-[#315CF6]">
                  Owner: {check.owner}
                </p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {check.detail}
                </p>
                {check.setupCommand ? (
                  <code className="mt-3 block overflow-x-auto rounded-md border border-[#DCE8FF] bg-white px-2 py-1.5 text-xs text-slate-700">
                    {check.setupCommand}
                  </code>
                ) : null}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function ExternalSetupProcessCard() {
  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <ExternalLink className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              External setup process
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              Optional integrations, each set up in the provider&apos;s own
              console. Slotly works without them.
            </p>
          </div>
        </div>
      </div>
      <div className="mt-5 grid gap-3 lg:grid-cols-2">
        {externalSetupProcesses.map((process) => (
          <div
            key={process.title}
            className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-950">
                  {process.title}
                </h3>
                <p className="mt-1 text-xs font-medium uppercase tracking-[0.14em] text-[#315CF6]">
                  Owner: {process.owner}
                </p>
              </div>
              <span className={readinessBadgeClass("optional")}>
                {process.priority}
              </span>
            </div>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              {process.outcome}
            </p>
            <code className="mt-3 block overflow-x-auto rounded-md border border-[#DCE8FF] bg-white px-2 py-1.5 text-xs text-slate-700">
              {process.command}
            </code>
          </div>
        ))}
      </div>
      <p className="mt-4 rounded-lg border border-[#DCE8FF] bg-white px-3 py-2 text-xs leading-5 text-muted-foreground">
        Setup details for each provider are in the README under Optional integrations.
      </p>
    </section>
  );
}

function OAuthRedirectChecklist() {
  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <ExternalLink className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              OAuth redirect checklist
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              Add these exact redirect URLs to each provider console before
              testing calendar and meeting integrations in production.
            </p>
          </div>
        </div>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {oauthRedirectGroups.map((group) => (
          <div
            key={group.provider}
            className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-950">
                {group.provider}
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {group.consoleName}
              </p>
            </div>
            <ul className="mt-4 space-y-3">
              {group.redirects.map((redirect) => {
                const href = `${MARKETING_URL}${redirect.path}`;
                return (
                  <li key={redirect.path}>
                    <p className="text-xs font-medium text-slate-700">
                      {redirect.label}
                    </p>
                    <code className="mt-1 block overflow-x-auto rounded-md border border-[#DCE8FF] bg-white px-2 py-1.5 text-xs text-slate-700">
                      {href}
                    </code>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function EmailDeliveryReadinessCard({
  readiness,
}: {
  readiness: ReturnType<typeof getEmailDeliveryReadiness>;
}) {
  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <MailCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Email delivery readiness
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              Confirm the sender path before sending booking confirmations,
              reminders, cancellations, and launch test messages.
            </p>
          </div>
        </div>
        <span
          className={
            readiness.configured
              ? readinessBadgeClass("ready")
              : readinessBadgeClass("action")
          }
        >
          {readiness.configured ? "Ready" : "Action"}
        </span>
      </div>
      <dl className="mt-5 grid gap-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4 sm:grid-cols-3">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            Sender
          </dt>
          <dd className="mt-1 break-words text-sm font-medium text-slate-950">
            {readiness.sender}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            Domain
          </dt>
          <dd className="mt-1 break-words text-sm font-medium text-slate-950">
            {readiness.senderDomain ?? "Not set"}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            Reply-to
          </dt>
          <dd className="mt-1 break-words text-sm font-medium text-slate-950">
            {readiness.replyTo ?? "Not set"}
          </dd>
        </div>
      </dl>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {readiness.checks.map((check) => (
          <div
            key={check.label}
            className="rounded-lg border border-[#DCE8FF] bg-white p-3"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-slate-950">
                {check.label}
              </p>
              <span className={readinessBadgeClass(check.status)}>
                {readinessLabel(check.status)}
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {check.detail}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function readinessIcon(status: ProductionReadinessCheck["status"]) {
  if (status === "ready") {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />;
  }
  if (status === "action") {
    return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />;
  }
  return <Clock3 className="h-4 w-4 shrink-0 text-[#315CF6]" />;
}

function readinessLabel(status: ProductionReadinessCheck["status"]) {
  if (status === "ready") return "Ready";
  if (status === "action") return "Action";
  if (status === "deferred") return "Deferred";
  return "Optional";
}

function readinessBadgeClass(status: ProductionReadinessCheck["status"]) {
  if (status === "ready") {
    return "shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700";
  }
  if (status === "action") {
    return "shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700";
  }
  if (status === "deferred") {
    return "shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600";
  }
  return "shrink-0 rounded-full bg-[#EEF4FF] px-2.5 py-1 text-[11px] font-semibold text-[#315CF6]";
}

