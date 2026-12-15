// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, KeyRound, Mail, Table2, Webhook, Zap } from "lucide-react";
import {
  MarketingShell,
  PageHeader,
} from "@/components/landing/marketing-shell";
import { BOOKING_URL } from "@/lib/urls";

export const metadata: Metadata = {
  title: "Zapier and Make",
  description:
    "Connect Slotly booking webhooks and API actions to Zapier, Make, Airtable, HubSpot, Slack, and Google Sheets.",
};

const baseUrl = BOOKING_URL;

const templates = [
  {
    title: "New booking to Google Sheets",
    trigger: "Slotly BOOKING_CREATED webhook",
    action: "Create Spreadsheet Row",
    fields: ["guestName", "guestEmail", "eventType.title", "booking.startTime"],
  },
  {
    title: "Paid booking to CRM deal",
    trigger: "Slotly BOOKING_PAID webhook",
    action: "Create HubSpot deal or Airtable record",
    fields: ["amountPaidCents", "paymentCurrency", "guestEmail", "eventType.title"],
  },
  {
    title: "Cancellation to Slack",
    trigger: "Slotly BOOKING_CANCELLED webhook",
    action: "Send channel message",
    fields: ["guestName", "eventType.title", "cancelledAt", "cancellationReason"],
  },
  {
    title: "No-show follow-up",
    trigger: "Slotly BOOKING_NO_SHOW webhook",
    action: "Create task or send email",
    fields: ["guestEmail", "booking.startTime", "eventType.title"],
  },
];

export default function ZapierMakeDocsPage() {
  return (
    <MarketingShell>
      <PageHeader
        eyebrow="Integrations"
        title="Zapier and Make"
        subtitle="Use Slotly webhooks as no-code triggers, then call the API when you want a workflow to create or update scheduling data."
      />

      <section className="mx-auto grid max-w-6xl gap-8 px-6 pb-24 lg:grid-cols-[240px_1fr]">
        <aside className="hidden lg:block">
          <nav className="sticky top-24 space-y-1 text-sm">
            <DocAnchor href="#overview">Overview</DocAnchor>
            <DocAnchor href="#webhook-trigger">Webhook trigger</DocAnchor>
            <DocAnchor href="#api-actions">API actions</DocAnchor>
            <DocAnchor href="#templates">Templates</DocAnchor>
            <DocAnchor href="#payload-map">Payload map</DocAnchor>
          </nav>
        </aside>

        <div className="space-y-10">
          <article
            id="overview"
            className="scroll-mt-24 rounded-2xl border border-[#DCE8FF] bg-white p-6 shadow-sm shadow-blue-950/[0.03]"
          >
            <div className="flex items-center gap-2 text-sm font-medium uppercase tracking-wider text-[#315CF6]">
              <Zap className="h-4 w-4" />
              No-code setup
            </div>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">
              Two ways to connect Slotly
            </h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <InfoCard
                icon={<Webhook className="h-4 w-4" />}
                title="Use webhooks as triggers"
                text="Best for pushing booking events into CRMs, spreadsheets, Slack, email tools, and task systems."
              />
              <InfoCard
                icon={<KeyRound className="h-4 w-4" />}
                title="Use API keys as actions"
                text="Best when Zapier or Make should create bookings, contacts, one-off links, meeting polls, or team calendar events."
              />
            </div>
          </article>

          <article id="webhook-trigger" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-semibold tracking-tight">
              Webhook trigger recipe
            </h2>
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
              <li>Create a Catch Hook in Zapier or a Custom Webhook in Make.</li>
              <li>Copy the generated webhook URL.</li>
              <li>Open Slotly Dashboard - Developer - Webhooks.</li>
              <li>Paste the URL, select booking events, and save.</li>
              <li>Click Test in Slotly so Zapier or Make can learn the sample payload.</li>
            </ol>
            <CodeBlock
              code={`{
  "id": "evt_booking_123_booking_created",
  "type": "BOOKING_CREATED",
  "createdAt": "2026-06-18T20:30:00.000Z",
  "data": {
    "booking": {
      "id": "booking_123",
      "guestName": "Aisha Khan",
      "guestEmail": "aisha@example.com",
      "guestTz": "America/Chicago",
      "startTime": "2026-06-18T20:30:00.000Z",
      "endTime": "2026-06-18T21:00:00.000Z",
      "status": "CONFIRMED"
    },
    "eventType": {
      "id": "evt_123",
      "title": "Intro Call",
      "slug": "intro-call"
    }
  }
}`}
            />
          </article>

          <article id="api-actions" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-semibold tracking-tight">
              API action recipe
            </h2>
            <p className="text-sm leading-6 text-slate-700">
              In Zapier use Webhooks by Zapier - Custom Request. In Make use
              HTTP - Make a request. Keep API keys server-side inside Zapier or
              Make, never in public forms.
            </p>
            <CodeBlock
              code={`POST ${baseUrl}/api/v1/people
Authorization: Bearer sk_slotly_live_xxx
Content-Type: application/json

{
  "name": "{{Guest Name}}",
  "email": "{{Guest Email}}",
  "company": "{{Company}}",
  "notes": "Created from Zapier after a Slotly booking."
}`}
            />
            <CodeBlock
              code={`POST ${baseUrl}/api/v1/one-off-links
Authorization: Bearer sk_slotly_live_xxx
Content-Type: application/json

{
  "eventTypeId": "evt_123",
  "label": "Private follow-up for {{Guest Name}}",
  "maxUses": 1,
  "expiresAt": "2026-07-01T00:00:00.000Z"
}`}
            />
          </article>

          <article id="templates" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-semibold tracking-tight">
              Starter templates
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {templates.map((template) => (
                <div
                  key={template.title}
                  className="rounded-2xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]"
                >
                  <h3 className="text-base font-semibold tracking-tight">
                    {template.title}
                  </h3>
                  <div className="mt-4 flex items-center gap-2 text-sm text-slate-600">
                    <span className="rounded-lg bg-[#EEF4FF] px-2 py-1 font-medium text-[#315CF6]">
                      {template.trigger}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                    <span>{template.action}</span>
                  </div>
                  <p className="mt-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                    Suggested fields
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {template.fields.map((field) => (
                      <code
                        key={field}
                        className="rounded-md border border-[#DCE8FF] bg-[#F8FBFF] px-2 py-1 text-xs text-slate-700"
                      >
                        {field}
                      </code>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </article>

          <article id="payload-map" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-semibold tracking-tight">
              Common field map
            </h2>
            <div className="overflow-hidden rounded-2xl border border-[#DCE8FF] bg-white">
              <FieldRow icon={<Mail className="h-4 w-4" />} label="Guest email" value="data.booking.guestEmail" />
              <FieldRow icon={<Table2 className="h-4 w-4" />} label="Meeting title" value="data.eventType.title" />
              <FieldRow icon={<Table2 className="h-4 w-4" />} label="Start time" value="data.booking.startTime" />
              <FieldRow icon={<Table2 className="h-4 w-4" />} label="Payment status" value="data.booking.paymentStatus" />
            </div>
            <Link
              href="/docs/api#webhooks"
              className="inline-flex items-center gap-2 rounded-lg bg-[#315CF6] px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-900/15 transition hover:bg-[#264BD8]"
            >
              Read full webhook docs
              <ArrowRight className="h-4 w-4" />
            </Link>
          </article>
        </div>
      </section>
    </MarketingShell>
  );
}

function DocAnchor({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="block rounded-md px-3 py-2 text-slate-600 transition hover:bg-[#EEF4FF] hover:text-[#315CF6]"
    >
      {children}
    </Link>
  );
}

function InfoCard({
  icon,
  title,
  text,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4">
      <div className="flex items-center gap-2 text-[#315CF6]">
        {icon}
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      </div>
      <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
    </div>
  );
}

function FieldRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="grid gap-2 border-b border-[#DCE8FF] px-4 py-3 last:border-b-0 sm:grid-cols-[180px_1fr] sm:items-center">
      <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
        <span className="text-[#315CF6]">{icon}</span>
        {label}
      </div>
      <code className="rounded-lg bg-[#F8FBFF] px-2 py-1 text-xs text-slate-700">
        {value}
      </code>
    </div>
  );
}

function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="mt-5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs leading-6 text-slate-100">
      <code>{code}</code>
    </pre>
  );
}
