// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import Link from "next/link";
import {
  BookOpen,
  Clock,
  CalendarCheck,
  Eye,
  Sparkles,
  Globe2,
  Code2,
  Zap,
} from "lucide-react";
import {
  MarketingShell,
  PageHeader,
} from "@/components/landing/marketing-shell";
import { MARKETING_HOST } from "@/lib/urls";

export const metadata: Metadata = {
  title: "Docs",
  description:
    "Learn how to set up Slotly: event types, availability, Smart Overlay, ranked windows, and time zone handling.",
};

const GUIDES = [
  {
    icon: BookOpen,
    title: "Getting started",
    body: "Sign up, set your time zone, create your first event type, share the link.",
    href: "#getting-started",
  },
  {
    icon: Clock,
    title: "Availability",
    body: "Define weekly working hours. Mark windows Ideal or Backup to control ranking.",
    href: "#availability",
  },
  {
    icon: CalendarCheck,
    title: "Event types",
    body: "Create booking links: title, duration, buffer time, description, custom slug.",
    href: "#event-types",
  },
  {
    icon: Eye,
    title: "Smart Overlay",
    body: "How guests overlay their busy blocks on your calendar to find mutual openings.",
    href: "#smart-overlay",
  },
  {
    icon: Sparkles,
    title: "Ranked Availability",
    body: "Why marking some windows Backup helps you protect the hours you really want.",
    href: "#ranked",
  },
  {
    icon: Globe2,
    title: "Time zones",
    body: "How Slotly handles DST, ambiguous times, and guest-side TZ detection.",
    href: "#time-zones",
  },
  {
    icon: Code2,
    title: "API reference",
    body: "REST endpoints for slots and bookings. Coming Q3 2026.",
    href: "/docs/api",
  },
  {
    icon: Zap,
    title: "Zapier and Make",
    body: "No-code recipes for webhooks, sheets, CRMs, Slack, and API actions.",
    href: "/docs/zapier-make",
  },
];

export default function DocsPage() {
  return (
    <MarketingShell>
      <PageHeader
        eyebrow="Documentation"
        title="Docs for humans, not lawyers."
        subtitle="Slotly is small enough that the docs fit on one page. Pick a topic."
      />
      <section className="mx-auto max-w-5xl px-6 pb-12">
        <div className="grid gap-4 sm:grid-cols-2">
          {GUIDES.map((g) => {
            const Icon = g.icon;
            return (
              <Link
                key={g.title}
                href={g.href}
                className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_20px_50px_-25px_rgba(15,23,42,0.2)]"
              >
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-4 text-base font-semibold tracking-tight">
                  {g.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {g.body}
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-24">
        <article id="getting-started" className="scroll-mt-20 space-y-3">
          <h2 className="text-2xl font-semibold tracking-tight">
            Getting started
          </h2>
          <ol className="list-decimal space-y-2 pl-6 text-sm text-slate-700">
            <li>Sign up at <Link href="/login?mode=signup" className="underline">{MARKETING_HOST}</Link>.</li>
            <li>Confirm your email when the message lands.</li>
            <li>You'll land on the dashboard. Set your time zone under <strong>Availability</strong>.</li>
            <li>Mark which days you're <strong>Ideal</strong> vs <strong>Backup</strong>.</li>
            <li>Create your first event type — a 30-minute sync is a good starter.</li>
            <li>Copy the share link and send it.</li>
          </ol>
        </article>

        <article id="availability" className="mt-12 scroll-mt-20 space-y-3">
          <h2 className="text-2xl font-semibold tracking-tight">Availability</h2>
          <p className="text-sm leading-relaxed text-slate-700">
            Set weekly working hours per day. You can disable any day entirely.
            Each enabled day has a single window for now (e.g. 9am–5pm) plus a
            priority toggle: <strong>Ideal</strong> for hours you want
            front-of-line, <strong>Backup</strong> for "I'd rather not, but
            I'll take it if I have to."
          </p>
        </article>

        <article id="smart-overlay" className="mt-12 scroll-mt-20 space-y-3">
          <h2 className="text-2xl font-semibold tracking-tight">Smart Overlay</h2>
          <p className="text-sm leading-relaxed text-slate-700">
            On the public booking page, guests can toggle <strong>Overlay my
            calendar</strong> to compare the host's availability against their
            own busy blocks. Guests can import an exported <strong>.ics</strong>
            calendar file directly in the browser; Slotly uses those events to
            hide conflicting times and highlight slots that work for both
            sides. If no file is imported, the page can still show sample busy
            blocks for a quick demo.
          </p>
        </article>

        <article id="time-zones" className="mt-12 scroll-mt-20 space-y-3">
          <h2 className="text-2xl font-semibold tracking-tight">Time zones</h2>
          <p className="text-sm leading-relaxed text-slate-700">
            Slotly stores all bookings in UTC. The slot engine converts your
            host-local availability windows to UTC for storage, then back to
            guest-local time for display via <code>date-fns-tz</code>.
            Daylight saving transitions are handled correctly — the engine
            re-evaluates the offset for the actual calendar date being
            requested, not the offset at server start.
          </p>
        </article>
      </section>
    </MarketingShell>
  );
}
