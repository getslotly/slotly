// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Sparkles,
  Globe2,
  Eye,
  ChevronRight,
  Check,
  Users,
  Building2,
  CalendarDays,
  Route,
  Vote,
  Link2,
  Code2,
  BarChart3,
  ShieldCheck,
  Workflow,
  Smartphone,
  Bell,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pricing } from "@/components/landing/pricing";
import { MarketingShell } from "@/components/landing/marketing-shell";
import { findVerifiedCustomDomainUser } from "@/lib/custom-domains";
import { IS_HOSTED } from "@/lib/hosted";

export default async function LandingPage() {
  const headerList = await headers();
  const customDomainUser = await findVerifiedCustomDomainUser(
    headerList.get("host"),
  );
  if (customDomainUser) {
    redirect(`/${customDomainUser.username}`);
  }
  // Self-hosted installs have no marketing site: send visitors to the app.
  if (!IS_HOSTED) redirect("/dashboard");

  return (
    <MarketingShell showGradientHeader={false}>
      <Hero />
      <ProofStrip />
      <FeatureCards />
      <SmartOverlayShowcase />
      <RankedAvailabilityShowcase />
      <TeamCommandCenterShowcase />
      <WorkflowSuite />
      <MobileCompanionShowcase />
      <PlatformShowcase />
      <Pricing />
      <CTAFooter />
    </MarketingShell>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="gradient-mesh pointer-events-none absolute inset-0 opacity-90" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-white/40 to-white" />

      <div className="relative mx-auto max-w-7xl px-6 pb-28 pt-24 sm:pt-32">
        <div className="mx-auto max-w-3xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-slate-900/10 bg-white/70 px-3 py-1 text-xs font-medium text-slate-600 backdrop-blur">
            <Sparkles className="h-3 w-3 text-[#315CF6]" />
            Slotly 1.0 · Web scheduling, team calendars, and mobile rollout
          </p>
          <h1 className="mt-6 text-balance text-5xl font-semibold tracking-tight sm:text-7xl">
            The scheduling workspace for{" "}
            <span className="text-gradient-stripe">people and teams</span>.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-balance text-lg leading-relaxed text-slate-600">
            Slotly brings booking links, shared team calendars, people,
            routing forms, meeting polls, one-off links, managed event
            templates, and mobile schedule management into one clean workspace.
          </p>
          <div className="mt-8 flex items-center justify-center gap-3">
            <Button
              asChild
              size="lg"
              className="h-11 bg-[#315CF6] px-6 hover:bg-[#2563EB]"
            >
              <Link href="/login?mode=signup">
                Start free <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-11 border-slate-300 px-6"
            >
              <Link href="#overlay">
                See what's inside <ChevronRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Free to start · Google sign-in · Public links on slotly.to · Android app on Google Play
          </p>
        </div>

        <HeroPreview />
      </div>
    </section>
  );
}

function HeroPreview() {
  return (
    <div className="mx-auto mt-20 max-w-5xl">
      <div className="relative rounded-2xl border border-slate-900/10 bg-white/70 p-3 shadow-[0_30px_60px_-25px_rgba(15,23,42,0.25),0_0_0_1px_rgba(255,255,255,0.7)_inset] backdrop-blur-xl">
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-[0_20px_45px_-30px_rgba(49,92,246,0.35)]">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-[#5B8CFF] to-[#315CF6] text-[10px] font-semibold text-white">
                S
              </span>
              <span className="font-medium text-slate-900">Slotly workspace</span>
              <span>· Shared team calendar</span>
            </div>
            <span className="rounded-md border border-[#315CF6]/25 bg-[#315CF6]/10 px-2 py-0.5 text-[10px] font-medium tracking-wide text-[#315CF6]">
              MASTER CALENDAR
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1 pt-5">
            {Array.from({ length: 7 }).map((_, i) => (
              <DayPreview key={i} day={i} />
            ))}
          </div>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-slate-500">
        Public bookings, team meetings, and internal calendar events share the same scheduling engine.
      </p>
    </div>
  );
}

const DEMO = [
  { ideal: [[14, 4]], busy: [[16, 6]] },
  { ideal: [[3, 4], [16, 4]], busy: [[5, 4]] },
  { ideal: [[10, 6]], busy: [] },
  { ideal: [[2, 5], [20, 4]], busy: [[10, 4]] },
  { ideal: [[8, 6]], busy: [[22, 5]] },
  { backup: [[6, 6]], busy: [] },
  { backup: [[14, 4]], busy: [[6, 5]] },
] as Array<{
  ideal?: [number, number][];
  backup?: [number, number][];
  busy?: [number, number][];
}>;

function DayPreview({ day }: { day: number }) {
  const cfg = DEMO[day];
  const label = ["M", "T", "W", "T", "F", "S", "S"][day];
  return (
    <div className="relative h-44 overflow-hidden rounded-md border border-slate-200 bg-slate-50/80 text-[8px]">
      <div className="border-b border-slate-200 bg-white px-1.5 py-1 text-[9px] text-slate-500">
        {label}
      </div>
      <div className="relative h-full">
        {cfg.ideal?.map(([top, h], i) => (
          <div
            key={`i-${i}`}
            className="absolute left-1 right-1 rounded-sm border border-[#5B8CFF]/45 bg-[#315CF6]/15 shadow-[0_0_12px_-4px_rgba(91,140,255,0.55)]"
            style={{ top: `${top * 4}px`, height: `${h * 8}px` }}
          />
        ))}
        {cfg.backup?.map(([top, h], i) => (
          <div
            key={`b-${i}`}
            className="absolute left-1 right-1 rounded-sm border border-slate-300 bg-slate-200/70"
            style={{ top: `${top * 4}px`, height: `${h * 8}px` }}
          />
        ))}
        {cfg.busy?.map(([top, h], i) => (
          <div
            key={`x-${i}`}
            className="absolute left-0 right-0 rounded-sm border border-[#5B8CFF]/30 bg-[repeating-linear-gradient(135deg,rgba(91,140,255,0.22)_0px,rgba(91,140,255,0.22)_3px,transparent_3px,transparent_6px)]"
            style={{ top: `${top * 4}px`, height: `${h * 8}px` }}
          />
        ))}
      </div>
    </div>
  );
}

function ProofStrip() {
  const proof = [
    { value: "Web", label: "booking pages and dashboards" },
    { value: "Mobile", label: "Android app available, iOS next" },
    { value: "Teams", label: "round-robin, collective, and master calendars" },
    { value: "Enterprise", label: "SSO, SCIM, audit logs, APIs" },
  ];
  return (
    <section className="border-y border-slate-200/60 bg-slate-50/50">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <p className="text-center text-xs font-medium uppercase tracking-wider text-slate-500">
          One scheduling system from public link to team operations
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {proof.map((item) => (
            <div
              key={item.value}
              className="rounded-xl border border-slate-200 bg-white px-4 py-4 text-center shadow-sm shadow-blue-950/[0.02]"
            >
              <p className="text-lg font-semibold tracking-tight text-slate-950">
                {item.value}
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                {item.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FeatureCards() {
  const features = [
    {
      icon: <Eye className="h-5 w-5" />,
      label: "Smart Overlay",
      title: "See mutual openings instantly.",
      body: "Guests toggle their calendar on top of yours. Conflicts dim, mutual openings glow.",
      tint: "from-[#5B8CFF]/30 via-[#315CF6]/20 to-[#EEF4FF]",
    },
    {
      icon: <Users className="h-5 w-5" />,
      label: "Team Scheduling",
      title: "Round-robin and collective links.",
      body: "Create team event types, assign hosts, rotate meetings, or require everyone for collective availability.",
      tint: "from-[#5B8CFF]/20 via-white to-[#315CF6]/20",
    },
    {
      icon: <Building2 className="h-5 w-5" />,
      label: "Organizations",
      title: "Subteams, one shared operating view.",
      body: "Group teams under organizations and decide which team calendars are shared with the org master calendar.",
      tint: "from-[#EEF4FF] via-[#5B8CFF]/20 to-white",
    },
    {
      icon: <CalendarDays className="h-5 w-5" />,
      label: "Master Calendar",
      title: "Bookings and internal events together.",
      body: "Team calendar events, public bookings, owner labels, recurring options, and delete permissions live in one calendar.",
      tint: "from-white via-[#315CF6]/15 to-[#EEF4FF]",
    },
    {
      icon: <Sparkles className="h-5 w-5" />,
      label: "Ranked Availability",
      title: "Push your best hours first.",
      body: "Mark windows as Ideal or Backup. Slotly leads with the times you actually want.",
      tint: "from-[#5B8CFF]/25 via-[#EEF4FF] to-[#315CF6]/20",
    },
    {
      icon: <Globe2 className="h-5 w-5" />,
      label: "Calendar sync",
      title: "Google, Outlook, and invite-ready flows.",
      body: "Calendar sync, .ics downloads, invite placeholders, timezone conversion, and double-book prevention are built into the engine.",
      tint: "from-[#315CF6]/20 via-[#5B8CFF]/25 to-[#EEF4FF]",
    },
  ];

  return (
    <section id="product" className="mx-auto max-w-7xl px-6 py-24 sm:py-32">
      <div className="mx-auto max-w-2xl text-center">
        <SectionLabel>What makes Slotly different</SectionLabel>
        <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
          More than a booking link.
        </h2>
        <p className="mt-4 text-balance text-lg leading-relaxed text-slate-600">
          Slotly now covers the whole scheduling loop: availability, teams,
          people, internal events, analytics, and developer workflows.
        </p>
      </div>

      <div className="mt-16 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {features.map((f) => (
          <div
            key={f.label}
            className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_20px_50px_-25px_rgba(15,23,42,0.25)]"
          >
            <div
              className={`pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-gradient-to-br ${f.tint} opacity-50 blur-2xl transition-opacity group-hover:opacity-80`}
            />
            <div className="relative">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm">
                {f.icon}
              </div>
              <p className="mt-5 text-xs font-medium uppercase tracking-wider text-slate-500">
                {f.label}
              </p>
              <h3 className="mt-1 text-lg font-semibold tracking-tight">
                {f.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {f.body}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function SmartOverlayShowcase() {
  return (
    <section id="overlay" className="relative overflow-hidden bg-slate-50/60">
      <div className="bg-dotted absolute inset-0 opacity-100" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-6 py-24 sm:py-32 lg:grid-cols-2">
        <div>
          <SectionLabel>Smart Overlay</SectionLabel>
          <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            Less negotiation. More confirmation.
          </h2>
          <p className="mt-5 text-balance text-lg leading-relaxed text-slate-600">
            Calendly shows a list of times. Slotly shows the whole week — and
            lets your guest paste their calendar on top. The slots that glow
            work for both of you. No second round of email.
          </p>
          <ul className="mt-8 space-y-3">
            {[
              "Side-by-side weekly grid in the guest's time zone",
              "Import an .ics calendar to overlay real guest busy blocks",
              "Mutual-free slots ringed in blue so they're impossible to miss",
              "Conflicts dim out and disable — never an accidental double-book",
            ].map((line) => (
              <li
                key={line}
                className="flex items-start gap-3 text-sm text-slate-700"
              >
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#315CF6]/10 text-[#315CF6]">
                  <Check className="h-3 w-3" />
                </span>
                {line}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex gap-3">
            <Button asChild className="bg-[#315CF6] hover:bg-[#2563EB]">
              <Link href="/login?mode=signup">
                Try it free <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href="#ranked">
                Read about ranking <ChevronRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>

        <OverlayCallout />
      </div>
    </section>
  );
}

function OverlayCallout() {
  return (
    <div className="relative">
      <div className="absolute -inset-6 rounded-3xl bg-gradient-to-br from-[#5B8CFF]/45 via-[#315CF6]/25 to-[#EEF4FF] blur-2xl" />
      <div className="relative rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-[0_24px_60px_-35px_rgba(49,92,246,0.45)]">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">Mon, Jun 8 - Fri, Jun 12</span>
          <span className="rounded-md border border-[#315CF6]/25 bg-[#315CF6]/10 px-2 py-0.5 font-medium text-[#315CF6]">
            12 mutual slots
          </span>
        </div>
        <div className="mt-5 grid grid-cols-5 gap-2">
          {Array.from({ length: 5 }).map((_, day) => (
            <div
              key={day}
              className="relative h-48 overflow-hidden rounded-md border border-slate-200 bg-slate-50/80"
            >
              <div className="border-b border-slate-200 bg-white px-1.5 py-1 text-[10px] text-slate-500">
                {["Mon", "Tue", "Wed", "Thu", "Fri"][day]}
              </div>
              {day !== 2 && (
                <div
                  className="absolute left-1 right-1 rounded-sm border border-[#5B8CFF]/40 bg-[#315CF6]/15 shadow-[0_0_14px_-4px_rgba(91,140,255,0.6)]"
                  style={{ top: 22 + day * 4, height: 32 }}
                />
              )}
              {(day === 1 || day === 3) && (
                <div
                  className="absolute left-0 right-0 rounded-sm border border-[#5B8CFF]/30 bg-[repeating-linear-gradient(135deg,rgba(91,140,255,0.22)_0px,rgba(91,140,255,0.22)_3px,transparent_3px,transparent_6px)]"
                  style={{ top: 60, height: 36 }}
                />
              )}
              {day === 4 && (
                <div
                  className="absolute left-1 right-1 rounded-sm border border-slate-300 bg-slate-200/70"
                  style={{ top: 110, height: 28 }}
                />
              )}
              {day === 0 && (
                <div
                  className="absolute left-1 right-1 rounded-md border-2 border-[#5B8CFF] bg-[#315CF6]/35 shadow-[0_0_18px_-2px_rgba(91,140,255,0.85)]"
                  style={{ top: 130, height: 32 }}
                />
              )}
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[10px] text-slate-500">
          <Dot className="border-[#5B8CFF]/60 bg-[#315CF6]/40" label="Ideal" />
          <Dot className="border-slate-300 bg-slate-200" label="Backup" />
          <Dot
            label="Your busy"
            stripe="bg-[repeating-linear-gradient(135deg,rgba(91,140,255,0.55)_0px,rgba(91,140,255,0.55)_3px,transparent_3px,transparent_6px)] border-[#5B8CFF]/40"
          />
          <Dot
            className="border-[#5B8CFF] bg-[#315CF6]/40 shadow-[0_0_8px_-2px_rgba(91,140,255,0.7)]"
            label="Works for both"
          />
        </div>
      </div>
    </div>
  );
}

function Dot({
  className,
  stripe,
  label,
}: {
  className?: string;
  stripe?: string;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-block h-3 w-5 rounded-sm border ${className ?? ""} ${stripe ?? ""}`}
      />
      {label}
    </span>
  );
}

function RankedAvailabilityShowcase() {
  return (
    <section id="ranked" className="mx-auto max-w-7xl px-6 py-24 sm:py-32">
      <div className="grid items-center gap-16 lg:grid-cols-2">
        <div className="order-2 lg:order-1">
          <div className="relative">
            <div className="absolute -inset-6 rounded-3xl bg-gradient-to-br from-[#5B8CFF]/35 via-[#EEF4FF] to-[#315CF6]/25 blur-2xl" />
            <div className="relative space-y-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_20px_50px_-25px_rgba(15,23,42,0.25)]">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-[#315CF6]" />
                Top picks
              </div>
              {[
                { day: "Tue, Jun 9", time: "9:30 AM", tag: "Ideal" },
                { day: "Wed, Jun 10", time: "10:00 AM", tag: "Ideal" },
                { day: "Thu, Jun 11", time: "11:00 AM", tag: "Ideal" },
                { day: "Fri, Jun 12", time: "2:30 PM", tag: "Backup" },
              ].map((row) => (
                <div
                  key={row.day + row.time}
                  className="flex items-center justify-between rounded-lg border border-slate-200/80 px-3 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium tabular-nums text-slate-900">
                      {row.day} · {row.time}
                    </p>
                    <p className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-500">
                      {row.tag === "Ideal" ? "Ideal window" : "Backup window"}
                    </p>
                  </div>
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      row.tag === "Ideal" ? "bg-[#315CF6]" : "bg-slate-400"
                    }`}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="order-1 lg:order-2">
          <SectionLabel>Ranked Availability</SectionLabel>
          <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            Not all hours are equal. Slotly knows.
          </h2>
          <p className="mt-5 text-balance text-lg leading-relaxed text-slate-600">
            Mark mornings Ideal, late Fridays Backup, anything in between. Your
            booking page leads with the hours you actually want — guests still
            see the rest, just not first.
          </p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <Stat label="Window ranking" value="Ideal" caption="lead with preferred hours" />
            <Stat label="Fallback coverage" value="Backup" caption="show options without losing control" />
          </div>
        </div>
      </div>
    </section>
  );
}

function TeamCommandCenterShowcase() {
  const rows = [
    {
      team: "Customer success",
      mode: "Shared with organization",
      events: "Onboarding calls, expansion reviews, account holds",
      color: "bg-[#315CF6]",
    },
    {
      team: "Operations",
      mode: "Private to team",
      events: "Vendor windows, internal blocks, planning holds",
      color: "bg-[#5B8CFF]",
    },
    {
      team: "Leadership",
      mode: "Shared with organization",
      events: "Collective links, candidate interviews, board sessions",
      color: "bg-slate-400",
    },
  ];

  return (
    <section id="teams" className="relative overflow-hidden bg-slate-50/70">
      <div className="bg-slotly-grid pointer-events-none absolute inset-0 opacity-70" />
      <div className="relative mx-auto max-w-7xl px-6 py-24 sm:py-32">
        <div className="grid gap-16 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
          <div>
            <SectionLabel>Teams and organizations</SectionLabel>
            <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
              A master calendar for the whole organization.
            </h2>
            <p className="mt-5 text-balance text-lg leading-relaxed text-slate-600">
              Create organizations, add subteams, invite members, assign roles,
              and decide whether each team shares its calendar with the broader
              organization. Shared events roll up into the master calendar so
              everyone can see what is happening.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                "Owner, admin, and member roles",
                "Easy team invites and member management",
                "Round-robin and collective event types",
                "Shared or private team calendar toggle",
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700"
                >
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#315CF6]/10 text-[#315CF6]">
                    <Check className="h-3 w-3" />
                  </span>
                  {item}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_24px_60px_-35px_rgba(49,92,246,0.45)]">
            <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
                  Organization
                </p>
                <h3 className="mt-1 text-lg font-semibold tracking-tight">
                  Organization master calendar
                </h3>
              </div>
              <span className="inline-flex items-center gap-2 rounded-lg border border-[#AFC7FF] bg-[#F8FBFF] px-3 py-2 text-xs font-semibold text-[#315CF6]">
                <CalendarDays className="h-4 w-4" />
                3 teams visible
              </span>
            </div>

            <div className="mt-5 grid gap-3">
              {rows.map((row) => (
                <div
                  key={row.team}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className={`mt-1 h-3 w-3 rounded-full ${row.color}`} />
                      <div>
                        <p className="font-semibold tracking-tight text-slate-950">
                          {row.team}
                        </p>
                        <p className="mt-1 text-sm leading-6 text-slate-600">
                          {row.events}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
                      {row.mode}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
                Upcoming
              </p>
              <p className="mt-2 text-sm font-medium text-slate-950">
                Jun 18 · 8:30 PM · Customer onboarding session
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Owner highlighted, synced to Dashboard and Bookings views.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function WorkflowSuite() {
  const workflows = [
    {
      icon: Route,
      title: "Routing forms",
      body: "Ask intake questions and route guests to the right event type based on their answers.",
    },
    {
      icon: Vote,
      title: "Meeting polls",
      body: "Share candidate times, collect votes, and finalize the winning slot into a confirmed booking.",
    },
    {
      icon: Link2,
      title: "One-off links",
      body: "Send a limited-use link for a specific scheduling moment without creating a permanent event type.",
    },
    {
      icon: Workflow,
      title: "Managed events",
      body: "Create reusable event templates for repeatable team scheduling workflows.",
    },
    {
      icon: Bell,
      title: "Notifications",
      body: "Confirmation, cancellation, reschedule, reminder, and webhook delivery foundations are built in.",
    },
    {
      icon: Smartphone,
      title: "Native mobile companion",
      body: "Android is available on Google Play with iOS next, so hosts can manage schedules away from the desk.",
    },
  ];

  return (
    <section id="workflows" className="mx-auto max-w-7xl px-6 py-24 sm:py-32">
      <div className="mx-auto max-w-3xl text-center">
        <SectionLabel>Advanced scheduling workflows</SectionLabel>
        <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
          Built for the messy ways meetings actually happen.
        </h2>
        <p className="mt-4 text-balance text-lg leading-relaxed text-slate-600">
          Some meetings need a simple link. Others need intake, voting,
          approvals, file uploads, or a one-time scheduling window. Slotly
          handles those flows without leaving the product.
        </p>
      </div>

      <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {workflows.map((workflow) => {
          const Icon = workflow.icon;
          return (
            <div
              key={workflow.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm shadow-blue-950/[0.02] transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_20px_50px_-25px_rgba(15,23,42,0.2)]"
            >
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] text-[#315CF6]">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-lg font-semibold tracking-tight">
                {workflow.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {workflow.body}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function MobileCompanionShowcase() {
  return (
    <section id="mobile" className="relative overflow-hidden bg-slate-50/70">
      <div className="bg-slotly-grid pointer-events-none absolute inset-0 opacity-70" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-6 py-24 sm:py-32 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <SectionLabel>Mobile companion</SectionLabel>
          <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            Your schedule should travel with you.
          </h2>
          <p className="mt-5 text-balance text-lg leading-relaxed text-slate-600">
            Slotly's mobile app focuses on the daily host workflow: a compact
            monthly calendar, your Slotly handle, today's meetings, upcoming
            events, sign-in controls, and clean access to team scheduling.
          </p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {[
              "Android app available on Google Play",
              "iOS build path is prepared next",
              "Live account data only",
              "Safe-area spacing and larger mobile typography",
            ].map((item) => (
              <div
                key={item}
                className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700"
              >
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#315CF6]/10 text-[#315CF6]">
                  <Check className="h-3 w-3" />
                </span>
                {item}
              </div>
            ))}
          </div>
        </div>

        <div className="mx-auto w-full max-w-sm">
          <div className="rounded-[2rem] border border-slate-200 bg-white p-3 shadow-[0_28px_70px_-35px_rgba(49,92,246,0.55)]">
            <div className="rounded-[1.55rem] border border-[#DCE8FF] bg-[#F8FBFF] p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
                    Today
                  </p>
                  <h3 className="mt-1 text-xl font-semibold tracking-tight">
                    June 2026
                  </h3>
                </div>
                <span className="rounded-full border border-[#F97316]/25 bg-[#FFF7ED] px-3 py-1 text-xs font-semibold text-[#C2410C]">
                  @your-handle
                </span>
              </div>
              <div className="mt-5 grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-slate-500">
                {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
                  <span key={`${day}-${index}`}>{day}</span>
                ))}
                {Array.from({ length: 35 }).map((_, i) => {
                  const day = i - 1;
                  const active = day === 16;
                  const hasEvent = [5, 10, 17, 23].includes(day);
                  return (
                    <span
                      key={i}
                      className={`relative grid h-8 place-items-center rounded-lg text-xs ${
                        active
                          ? "bg-[#315CF6] font-semibold text-white shadow-[0_10px_20px_-12px_rgba(49,92,246,0.9)]"
                          : "text-slate-700"
                      }`}
                    >
                      {day > 0 && day <= 30 ? day : ""}
                      {hasEvent && !active && (
                        <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#F97316]" />
                      )}
                    </span>
                  );
                })}
              </div>
              <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Next meeting
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-950">
                  8:30 PM · Customer onboarding
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Owner, team, location, and notes stay synced with the web dashboard.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function PlatformShowcase() {
  const items = [
    {
      icon: BarChart3,
      title: "Analytics and exports",
      body: "Track page views, bookings, conversion, sources, routing performance, team utilization, and CSV exports.",
    },
    {
      icon: Users,
      title: "People CRM",
      body: "Keep contacts, notes, CSV import, and CSV export close to the meetings they came from.",
    },
    {
      icon: Code2,
      title: "Developer platform",
      body: "API keys, REST endpoints, signed webhooks, delivery logs, retries, OpenAPI docs, and Zapier/Make recipes.",
    },
    {
      icon: ShieldCheck,
      title: "Admin and readiness",
      body: "Audit logs, privacy controls, launch QA, email readiness, SSO/SCIM foundations, and production status checks.",
    },
  ];

  return (
    <section id="platform" className="relative overflow-hidden border-y border-slate-200 bg-[#F8FBFF] text-slate-950">
      <div className="bg-slotly-grid pointer-events-none absolute inset-0 opacity-70" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(91,140,255,0.18),transparent_32rem)]" />
      <div className="relative mx-auto max-w-7xl px-6 py-24 sm:py-32">
        <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-slate-900/10 bg-white px-3 py-1 text-xs font-medium uppercase tracking-wider text-slate-600 shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-[#5B8CFF] to-[#315CF6]" />
              Platform depth
            </p>
            <h2 className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
              The operational layer behind every booking.
            </h2>
            <p className="mt-5 text-balance text-lg leading-relaxed text-slate-600">
              Slotly is not just a pretty public booking page. It includes the
              product surfaces teams need after the meeting is booked: records,
              reporting, automation, admin controls, and API access.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#DCE8FF] bg-white p-5 shadow-[0_20px_60px_-35px_rgba(49,92,246,0.35)]"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DCE8FF] bg-[#EEF4FF] text-[#315CF6]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 text-lg font-semibold tracking-tight">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {item.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function Stat({
  label,
  value,
  caption,
}: {
  label: string;
  value: string;
  caption: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <p className="text-3xl font-semibold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-1 text-sm font-medium text-slate-700">{label}</p>
      <p className="text-xs text-slate-500">{caption}</p>
    </div>
  );
}

function CTAFooter() {
  return (
    <section className="relative overflow-hidden border-t border-slate-200 bg-[#F8FBFF]">
      <div className="bg-slotly-grid pointer-events-none absolute inset-0 opacity-80" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(91,140,255,0.2),transparent_34rem)]" />
      <div className="relative mx-auto max-w-4xl px-6 py-20 text-center sm:py-28">
        <h2 className="text-balance text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
          Start scheduling in two minutes.
        </h2>
        <p className="mt-4 text-balance text-lg text-slate-600">
          Free for hosts. Google sign-in. Public links on slotly.to. Upgrade
          when your team needs shared calendars, routing, and governance.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button
            asChild
            size="lg"
            className="h-11 bg-[#F97316] px-6 text-white hover:bg-[#EA580C]"
          >
            <Link href="/login?mode=signup">
              Get Slotly free <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="h-11 border-slate-300 bg-white px-6 text-slate-800 hover:bg-slate-50"
          >
            <Link href="/docs">Read the docs</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-slate-900/10 bg-white px-3 py-1 text-xs font-medium uppercase tracking-wider text-slate-600 shadow-sm">
      <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-[#5B8CFF] to-[#315CF6]" />
      {children}
    </p>
  );
}
