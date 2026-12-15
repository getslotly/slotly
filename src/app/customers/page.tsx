// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarDays,
  GraduationCap,
  HeartHandshake,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  MarketingShell,
  PageHeader,
} from "@/components/landing/marketing-shell";
import { hostedOnly } from "@/lib/hosted";

export const metadata: Metadata = {
  title: "Customers",
  description:
    "See how teams, service providers, and community organizations use Slotly to manage scheduling without back-and-forth messages.",
};

const SEGMENTS = [
  {
    icon: Building2,
    title: "Service businesses",
    body: "Give clients one polished booking link, collect intake details, and keep team availability organized without a coordinator living in email.",
    stats: ["Paid bookings ready", "Client intake questions", "Calendar writeback"],
  },
  {
    icon: GraduationCap,
    title: "Education teams",
    body: "Run office hours, advising slots, parent meetings, and department calendars from one shared workspace.",
    stats: ["Shared master calendar", "Team visibility controls", "Recurring events"],
  },
  {
    icon: HeartHandshake,
    title: "Community organizations",
    body: "Coordinate volunteers, staff, and public appointments while keeping everyone on the same organization calendar.",
    stats: ["Org-wide access", "Subteam calendars", "Role-based controls"],
  },
];

const OUTCOMES = [
  "Guests see the right time zone automatically.",
  "Admins can track bookings, manual events, no-shows, and exports.",
  "Teams can decide whether calendars are shared organization-wide or private.",
  "Hosts can connect Google, Outlook, Zoom, and calendar feeds as needed.",
];

export default function CustomersPage() {
  hostedOnly();
  return (
    <MarketingShell>
      <PageHeader
        eyebrow="Customers"
        title="Built for teams whose calendars are already busy."
        subtitle="Slotly is designed for real scheduling operations: public booking links, team calendars, intake details, exports, and admin visibility in one clean workspace."
      />

      <section className="mx-auto grid max-w-6xl gap-5 px-6 pb-16 lg:grid-cols-3">
        {SEGMENTS.map((segment) => {
          const Icon = segment.icon;
          return (
            <article
              key={segment.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm shadow-blue-950/[0.03]"
            >
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#DCE8FF] bg-[#EEF4FF] text-[#315CF6]">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-5 text-lg font-semibold tracking-tight text-slate-950">
                {segment.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {segment.body}
              </p>
              <div className="mt-5 space-y-2">
                {segment.stats.map((stat) => (
                  <div
                    key={stat}
                    className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-slate-700"
                  >
                    {stat}
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="overflow-hidden rounded-3xl border border-[#DCE8FF] bg-white shadow-[0_30px_80px_-45px_rgba(49,92,246,0.45)]">
          <div className="grid gap-0 lg:grid-cols-[0.95fr_1.05fr]">
            <div className="border-b border-[#DCE8FF] bg-[#F8FBFF] p-8 lg:border-b-0 lg:border-r">
              <p className="text-sm font-semibold uppercase tracking-wider text-[#315CF6]">
                Operating view
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">
                One place to see what is booked, who owns it, and what is next.
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Slotly combines booked meetings and internal calendar events so
                teams can plan from the same source of truth instead of asking
                around for availability.
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {OUTCOMES.map((outcome) => (
                  <div
                    key={outcome}
                    className="rounded-xl border border-white bg-white px-4 py-3 text-sm text-slate-700 shadow-sm shadow-blue-950/[0.03]"
                  >
                    {outcome}
                  </div>
                ))}
              </div>
            </div>
            <div className="p-6 sm:p-8">
              <div className="rounded-2xl border border-[#DCE8FF] bg-gradient-to-br from-white via-[#F8FBFF] to-[#EEF4FF] p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      June workload
                    </p>
                    <p className="mt-1 text-xl font-semibold text-slate-950">
                      Team master calendar
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#315CF6] shadow-sm">
                    <CalendarDays className="h-3.5 w-3.5" />
                    Live
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500">
                  {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
                    <span key={`${day}-${index}`}>{day}</span>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-7 gap-2">
                  {Array.from({ length: 35 }, (_, index) => {
                    const day = index - 1;
                    const active = [2, 5, 9, 16, 18, 23, 29].includes(day);
                    const muted = day < 1 || day > 30;
                    return (
                      <div
                        key={index}
                        className={`aspect-square rounded-xl border text-xs font-semibold ${
                          active
                            ? "border-[#315CF6] bg-[#315CF6] text-white shadow-lg shadow-blue-900/20"
                            : muted
                              ? "border-slate-100 bg-white/60 text-slate-300"
                              : "border-white bg-white text-slate-600"
                        }`}
                      >
                        <span className="flex h-full items-center justify-center">
                          {muted ? "" : day}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  {[
                    [UsersRound, "18", "Owners"],
                    [BarChart3, "94%", "Show rate"],
                    [CalendarDays, "42", "Events"],
                  ].map(([Icon, value, label]) => {
                    const MetricIcon = Icon as typeof UsersRound;
                    return (
                      <div
                        key={String(label)}
                        className="rounded-xl border border-[#DCE8FF] bg-white p-3"
                      >
                        <MetricIcon className="h-4 w-4 text-[#315CF6]" />
                        <p className="mt-2 text-xl font-semibold text-slate-950">
                          {String(value)}
                        </p>
                        <p className="text-xs text-slate-500">{String(label)}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="rounded-3xl border border-slate-200 bg-slate-950 p-8 text-white shadow-[0_30px_80px_-40px_rgba(15,23,42,0.65)] sm:p-10">
          <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-blue-200">
                Early access
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight">
                Bring your scheduling workflow into Slotly.
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
                Start with a personal booking link, then add teams,
                organizations, connected calendars, routing forms, and master
                calendar events as your operation grows.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <Button asChild className="bg-white text-slate-950 hover:bg-blue-50">
                <Link href="/login?mode=signup">
                  Start free <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
              >
                <Link href="/contact">Talk to us</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
