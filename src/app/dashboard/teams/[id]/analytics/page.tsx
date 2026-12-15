// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { notFound } from "next/navigation";
import type { ComponentType } from "react";
import {
  Activity,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  Clock3,
  Download,
  DollarSign,
  ListChecks,
  Search,
  Users,
  XCircle,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { parseHostDateParam } from "@/lib/date-params";
import { getTeamAnalytics } from "@/lib/team-analytics";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export const metadata = { title: "Team Analytics" };

type TeamUpcomingTypeFilter = "all" | "booking" | "manual_event";

export default async function TeamAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    days?: string;
    from?: string;
    to?: string;
    upcomingQ?: string;
    upcomingType?: string;
  }>;
}) {
  const [{ id }, query, user] = await Promise.all([
    params,
    searchParams,
    requireUser(),
  ]);
  const days = Number(query.days ?? 30);
  const selectedDays = Number.isInteger(days) && days >= 1 && days <= 365 ? days : 30;
  const fromInput = (query.from ?? "").trim();
  const toInput = (query.to ?? "").trim();
  const displayTimeZone = user.timezone || "America/Chicago";
  const parsedFrom = parseHostDateParam(fromInput, "start", displayTimeZone);
  const parsedTo = parseHostDateParam(toInput, "end", displayTimeZone);
  const dateRangeError =
    parsedFrom === "invalid"
      ? "Start date is invalid."
      : parsedTo === "invalid"
        ? "End date is invalid."
        : parsedFrom && parsedTo && parsedFrom > parsedTo
          ? "Start date must be before end date."
          : null;
  const analyticsFrom = dateRangeError || parsedFrom === "invalid" ? null : parsedFrom;
  const analyticsTo = dateRangeError || parsedTo === "invalid" ? null : parsedTo;
  const upcomingQuery = (query.upcomingQ ?? "").trim();
  const normalizedUpcomingQuery = upcomingQuery.toLowerCase();
  const upcomingType = normalizeTeamUpcomingType(query.upcomingType);
  const analytics = await getTeamAnalytics({
    days: selectedDays,
    from: analyticsFrom,
    teamId: id,
    to: analyticsTo,
    userId: user.id,
  });

  if (!analytics) notFound();

  const maxDaily = Math.max(
    1,
    ...analytics.daily.flatMap((bucket) => [
      bucket.bookings,
      bucket.manualEvents,
    ]),
  );
  const topMemberMax = Math.max(
    1,
    ...analytics.members.map(
      (member) => member.confirmed + member.manualEvents,
    ),
  );
  const revenue = analytics.totals.revenueCents / 100;
  const exportParams = new URLSearchParams({
    days: String(selectedDays),
  });
  if (fromInput && !dateRangeError) exportParams.set("from", fromInput);
  if (toInput && !dateRangeError) exportParams.set("to", toInput);
  const exportHref = `/api/teams/${analytics.team.id}/analytics/export?${exportParams.toString()}`;
  const filteredUpcoming = analytics.upcoming
    .filter((item) => {
      if (upcomingType !== "all" && item.type !== upcomingType) return false;
      if (!normalizedUpcomingQuery) return true;

      return [
        item.title,
        item.hostName,
        item.guestName,
        item.type === "booking" ? "booking" : "event",
        formatDateTime(item.startTime, user.timezone),
      ].some((value) => value.toLowerCase().includes(normalizedUpcomingQuery));
    })
    .slice(0, 7);

  return (
    <div className="space-y-8">
      <Link
        href={`/dashboard/teams/${analytics.team.id}`}
        className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-[#315CF6]"
      >
        <ChevronLeft className="h-4 w-4" /> {analytics.team.name}
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
            Team analytics
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            {analytics.team.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Bookings, manual events, workload, and host performance for the last{" "}
            {analytics.window.customRange
              ? "custom date range"
              : `${analytics.window.days} days`}
            .
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <div className="flex rounded-lg border border-[#DCE8FF] bg-white p-1 shadow-sm shadow-blue-950/[0.03]">
            {[7, 30, 90, 365].map((option) => (
              <Link
                key={option}
                href={teamAnalyticsHref({
                  days: option,
                  from: "",
                  query: upcomingQuery,
                  teamId: analytics.team.id,
                  to: "",
                  type: upcomingType,
                })}
                className={
                  !analytics.window.customRange && option === selectedDays
                    ? "rounded-md bg-[#315CF6] px-3 py-2 text-sm font-semibold text-white"
                    : "rounded-md px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-[#EEF4FF] hover:text-[#315CF6]"
                }
              >
                {option}d
              </Link>
            ))}
          </div>
          <Link
            href={exportHref}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#AFC7FF] bg-white px-3 py-2 text-sm font-semibold text-[#315CF6] shadow-sm shadow-blue-950/[0.03] transition hover:border-[#315CF6] hover:bg-[#F8FBFF]"
          >
            <Download className="h-4 w-4" />
            Export report
          </Link>
        </div>
      </div>

      <form className="rounded-lg border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03]">
        <input type="hidden" name="days" value={selectedDays} />
        <input type="hidden" name="upcomingQ" value={upcomingQuery} />
        <input type="hidden" name="upcomingType" value={upcomingType} />
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_190px_190px_auto] md:items-end">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Reporting period
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Use the quick range buttons or choose exact start and end dates.
            </p>
          </div>
          <label className="block">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Start date
            </span>
            <Input
              className="mt-1.5"
              defaultValue={fromInput}
              name="from"
              type="date"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              End date
            </span>
            <Input
              className="mt-1.5"
              defaultValue={toInput}
              name="to"
              type="date"
            />
          </label>
          <button className="inline-flex h-10 items-center justify-center rounded-lg bg-[#315CF6] px-4 text-sm font-semibold text-white shadow-sm shadow-blue-900/20 transition hover:bg-[#1D4ED8]">
            Apply
          </button>
        </div>
        {dateRangeError ? (
          <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {dateRangeError}
          </p>
        ) : null}
      </form>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={CalendarClock}
          label="Total bookings"
          value={analytics.totals.bookings}
          helper={`${analytics.totals.confirmed} confirmed`}
        />
        <MetricCard
          icon={CheckCircle2}
          label="Upcoming workload"
          value={analytics.totals.upcoming}
          helper="Bookings and manual team events"
        />
        <MetricCard
          icon={ListChecks}
          label="Manual events"
          value={analytics.totals.manualEvents}
          helper="Added to the master calendar"
        />
        <MetricCard
          icon={Users}
          label="Active members"
          value={analytics.totals.activeMembers}
          helper={`${analytics.totals.activeTeamEventTypes} active team links`}
        />
        <MetricCard
          icon={XCircle}
          label="Cancellation rate"
          value={analytics.totals.cancellationRate}
          helper={`${analytics.totals.canceled} canceled`}
          suffix="%"
        />
        <MetricCard
          icon={Activity}
          label="No-show rate"
          value={analytics.totals.noShowRate}
          helper={`${analytics.totals.noShows} no-shows`}
          suffix="%"
        />
        <MetricCard
          icon={Clock3}
          label="Pending"
          value={analytics.totals.pending}
          helper={`${analytics.totals.rescheduled} rescheduled`}
        />
        <MetricCard
          icon={DollarSign}
          label="Revenue"
          value={revenue}
          helper={analytics.totals.revenueCurrency.toUpperCase()}
          prefix="$"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.85fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Team Activity Trend</CardTitle>
            <CardDescription>
              Confirmed bookings and manual calendar events by day.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-56 items-end gap-2">
              {analytics.daily.slice(-30).map((bucket) => (
                <div key={bucket.date} className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex h-44 items-end overflow-hidden rounded-md bg-[#F4F7FF]">
                    <div
                      className="w-1/2 rounded-tl-md bg-gradient-to-t from-[#315CF6] to-[#72A3FF]"
                      style={{
                        height: `${Math.max(7, (bucket.bookings / maxDaily) * 100)}%`,
                      }}
                      title={`${bucket.bookings} bookings`}
                    />
                    <div
                      className="w-1/2 rounded-tr-md bg-[#F97316]"
                      style={{
                        height: `${Math.max(7, (bucket.manualEvents / maxDaily) * 100)}%`,
                      }}
                      title={`${bucket.manualEvents} manual events`}
                    />
                  </div>
                  <span className="truncate text-center text-[10px] font-medium text-slate-400">
                    {formatDay(bucket.date)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#315CF6]" />
                Confirmed bookings
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#F97316]" />
                Manual calendar events
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming</CardTitle>
            <CardDescription>Next team bookings and calendar events.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form className="space-y-3">
              <input type="hidden" name="days" value={analytics.window.days} />
              {fromInput && !dateRangeError ? (
                <input type="hidden" name="from" value={fromInput} />
              ) : null}
              {toInput && !dateRangeError ? (
                <input type="hidden" name="to" value={toInput} />
              ) : null}
              <input type="hidden" name="upcomingType" value={upcomingType} />
              <label className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  className="h-10 rounded-lg border-[#DCE8FF] bg-white pl-9"
                  name="upcomingQ"
                  placeholder="Search title, host, guest..."
                  defaultValue={upcomingQuery}
                />
              </label>
            </form>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["all", "All"],
                  ["booking", "Bookings"],
                  ["manual_event", "Events"],
                ] as const
              ).map(([type, label]) => (
                <Link
                  key={type}
                  href={teamAnalyticsHref({
                    days: analytics.window.days,
                    from: fromInput,
                    query: upcomingQuery,
                    teamId: analytics.team.id,
                    to: toInput,
                    type,
                  })}
                  className={
                    upcomingType === type
                      ? "rounded-full bg-[#315CF6] px-3 py-1.5 text-xs font-semibold text-white"
                      : "rounded-full border border-[#DCE8FF] bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-[#AFC7FF] hover:bg-[#F8FBFF] hover:text-[#315CF6]"
                  }
                >
                  {label}
                </Link>
              ))}
            </div>
            {analytics.upcoming.length === 0 ? (
              <p className="rounded-md border border-dashed border-[#DCE8FF] bg-[#F8FBFF] p-4 text-sm text-slate-500">
                Nothing upcoming yet.
              </p>
            ) : filteredUpcoming.length === 0 ? (
              <p className="rounded-md border border-dashed border-[#DCE8FF] bg-[#F8FBFF] p-4 text-sm text-slate-500">
                No upcoming items match those filters.
              </p>
            ) : (
              <div className="space-y-3">
                {filteredUpcoming.map((item) => (
                  <div
                    key={`${item.type}-${item.id}`}
                    className="rounded-md border border-[#DCE8FF] bg-[#F8FBFF] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#315CF6]">
                        {item.type === "booking" ? "Booking" : "Event"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDateTime(item.startTime, user.timezone)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.type === "booking"
                        ? `${item.guestName} with ${item.hostName}`
                        : item.hostName}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Host Utilization</CardTitle>
            <CardDescription>
              Bookings, manual events, and minutes booked by member.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {analytics.members.map((member) => (
              <div key={member.id} className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {member.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {member.role.toLowerCase()} · {member.minutesBooked} min booked
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-[#315CF6]">
                    {member.confirmed + member.manualEvents}
                  </p>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#EEF4FF]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#315CF6] to-[#72A3FF]"
                    style={{
                      width: `${Math.max(
                        4,
                        ((member.confirmed + member.manualEvents) / topMemberMax) * 100,
                      )}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-slate-500">
                  {member.confirmed} confirmed · {member.manualEvents} events ·{" "}
                  {member.upcoming} upcoming
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Team Link Performance</CardTitle>
            <CardDescription>
              Booking volume by round-robin and collective links.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {analytics.eventTypes.length === 0 ? (
              <p className="rounded-md border border-dashed border-[#DCE8FF] bg-[#F8FBFF] p-4 text-sm text-slate-500">
                No team scheduling links yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#DCE8FF]">
                <table className="w-full min-w-[38rem] text-left text-sm">
                  <thead className="bg-[#F8FBFF] text-xs uppercase tracking-[0.14em] text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Link</th>
                      <th className="px-4 py-3 font-semibold">Mode</th>
                      <th className="px-4 py-3 text-right font-semibold">Bookings</th>
                      <th className="px-4 py-3 text-right font-semibold">Hosts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE8FF]">
                    {analytics.eventTypes.map((eventType) => (
                      <tr key={eventType.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">
                            {eventType.title}
                          </p>
                          <p className="text-xs text-slate-500">
                            {eventType.active ? "Active" : "Inactive"} ·{" "}
                            {eventType.confirmed} confirmed
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {eventType.schedulingMode === "ROUND_ROBIN"
                            ? "Round-robin"
                            : "Collective"}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900">
                          {eventType.bookings}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600">
                          {eventType.hosts}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MetricCard({
  helper,
  icon: Icon,
  label,
  prefix = "",
  suffix = "",
  value,
}: {
  helper: string;
  icon: ComponentType<{ className?: string }>;
  label: string;
  prefix?: string;
  suffix?: string;
  value: number;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardDescription>{label}</CardDescription>
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
          <Icon className="h-4 w-4" />
        </span>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-semibold tracking-tight text-slate-950">
          {prefix}
          {Number.isInteger(value) ? value.toLocaleString() : value.toFixed(2)}
          {suffix}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{helper}</p>
      </CardContent>
    </Card>
  );
}

function formatDay(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

function formatDateTime(value: string, timeZone?: string | null) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    timeZone: timeZone || "America/Chicago",
    weekday: "short",
  });
}

function normalizeTeamUpcomingType(
  value?: string,
): TeamUpcomingTypeFilter {
  return value === "booking" || value === "manual_event" ? value : "all";
}

function teamAnalyticsHref({
  days,
  from,
  query,
  teamId,
  to,
  type,
}: {
  days: number;
  from: string;
  query: string;
  teamId: string;
  to: string;
  type: TeamUpcomingTypeFilter;
}) {
  const params = new URLSearchParams({ days: String(days) });
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (query) params.set("upcomingQ", query);
  if (type !== "all") params.set("upcomingType", type);

  return `/dashboard/teams/${teamId}/analytics?${params.toString()}`;
}
