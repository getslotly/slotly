// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import type { ComponentType } from "react";
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Download,
  Eye,
  Link2,
  MinusCircle,
  ReceiptText,
  Route,
  Users,
  XCircle,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getHostAnalytics } from "@/lib/api-analytics";
import { parseHostDateParam } from "@/lib/date-params";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; from?: string; to?: string }>;
}) {
  const [query, user] = await Promise.all([searchParams, requireUser()]);
  const rawDays = Number(query.days ?? 30);
  const selectedDays =
    Number.isInteger(rawDays) && rawDays >= 1 && rawDays <= 365 ? rawDays : 30;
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
  const analytics = await getHostAnalytics(user.id, selectedDays, {
    from: analyticsFrom,
    to: analyticsTo,
  });
  const exportParams = new URLSearchParams({ days: String(selectedDays) });
  if (fromInput && !dateRangeError) exportParams.set("from", fromInput);
  if (toInput && !dateRangeError) exportParams.set("to", toInput);
  const exportHref = `/api/analytics/export?${exportParams.toString()}`;
  const topEventTypes = analytics.eventTypes.slice(0, 5);
  const sourceBreakdown = analytics.sources.slice(0, 8);
  const campaignBreakdown = analytics.campaigns.slice(0, 6);
  const routingBreakdown = analytics.routing.slice(0, 6);
  const teamUtilization = analytics.teamUtilization.slice(0, 6);
  const topSource = sourceBreakdown[0];
  const ruleRouted = analytics.routing.reduce(
    (total, item) => total + item.ruleMatched,
    0,
  );
  const teamConfirmed = analytics.teamUtilization.reduce(
    (total, team) => total + team.confirmed,
    0,
  );
  const teamBookingsTotal = analytics.teamUtilization.reduce(
    (total, team) => total + team.total,
    0,
  );
  const statusBreakdown = [
    { label: "Confirmed", value: analytics.totals.confirmed, color: "#315CF6" },
    { label: "Canceled", value: analytics.totals.canceled, color: "#F97316" },
    { label: "Rescheduled", value: analytics.totals.rescheduled, color: "#72A3FF" },
    { label: "No-show", value: analytics.totals.noShows, color: "#64748B" },
  ];
  const maxStatus = Math.max(1, ...statusBreakdown.map((item) => item.value));

  const chartDays = Math.min(analytics.window.days, 14);
  const dayBuckets = analytics.daily.slice(-chartDays).map((bucket) => ({
    label: formatDayLabel(bucket.date, chartDays),
    count: bucket.confirmed,
    views: bucket.pageViews,
  }));
  const maxBucket = Math.max(
    1,
    ...dayBuckets.flatMap((bucket) => [bucket.count, bucket.views]),
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Booking performance for{" "}
            {analytics.window.customRange
              ? "your selected date range"
              : `the last ${analytics.window.days} days`}
            .
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <div className="flex rounded-lg border border-[#DCE8FF] bg-white p-1 shadow-sm shadow-blue-950/[0.03]">
            {[7, 30, 90, 365].map((option) => (
              <Link
                key={option}
                href={`/dashboard/analytics?days=${option}`}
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
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_190px_190px_auto] md:items-end">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Reporting period
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Use a quick range above or choose exact start and end dates.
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
          helper="Created in the reporting period"
        />
        <MetricCard
          icon={Eye}
          label="Page views"
          value={analytics.totals.pageViews}
          helper="Public booking pages"
        />
        <MetricCard
          icon={CheckCircle2}
          label="Confirmed"
          value={analytics.totals.confirmed}
          helper={`${analytics.totals.activeEventTypes} active event types`}
        />
        <MetricCard
          icon={XCircle}
          label="Canceled"
          value={analytics.totals.canceled}
          helper={`${analytics.totals.cancellationRate}% cancellation rate`}
        />
        <MetricCard
          icon={MinusCircle}
          label="No-show"
          value={analytics.totals.noShowRate}
          helper={`${analytics.totals.noShows} marked no-show`}
          suffix="%"
        />
        <MetricCard
          icon={ReceiptText}
          label="Revenue"
          value={analytics.totals.revenueCents / 100}
          helper={`${analytics.totals.paidBookings} paid · ${analytics.totals.paidConversionRate}% paid conversion`}
          prefix={formatCurrencyPrefix(analytics.totals.revenueCurrency)}
        />
        <MetricCard
          icon={BarChart3}
          label="Conversion"
          value={analytics.totals.conversionRate}
          helper={`${analytics.totals.rescheduled} rescheduled · ${analytics.totals.cancellationRate}% cancel rate`}
          suffix="%"
        />
        <MetricCard
          icon={Link2}
          label="Top source"
          value={topSource?.pageViews ?? 0}
          helper={topSource ? topSource.label : "No source data yet"}
        />
        <MetricCard
          icon={Route}
          label="Routing submits"
          value={analytics.routing.reduce((total, item) => total + item.responses, 0)}
          helper={`${ruleRouted} matched conditional rules`}
        />
        <MetricCard
          icon={Users}
          label="Team bookings"
          value={teamBookingsTotal}
          helper={`${teamConfirmed} confirmed as assigned host`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_0.9fr]">
        <Card>
          <CardHeader>
            <CardTitle>Views and Confirmed Meetings</CardTitle>
            <CardDescription>
              Last {chartDays} days by page view and meeting start date.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-52 items-end gap-3">
              {dayBuckets.map((bucket) => (
                <div key={bucket.label} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-40 w-full items-end rounded-md bg-[#F4F7FF]">
                    <div
                      className="w-1/2 rounded-l-md bg-[#AFC7FF]"
                      style={{
                        height: `${Math.max(8, (bucket.views / maxBucket) * 100)}%`,
                      }}
                      title={`${bucket.views} views`}
                    />
                    <div
                      className="w-1/2 rounded-r-md bg-gradient-to-t from-[#315CF6] to-[#72A3FF]"
                      style={{
                        height: `${Math.max(8, (bucket.count / maxBucket) * 100)}%`,
                      }}
                      title={`${bucket.count} confirmed meetings`}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-500">
                    {bucket.label}
                  </span>
                  <span className="text-xs text-slate-400">
                    {bucket.views}/{bucket.count}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Booking Pages</CardTitle>
            <CardDescription>Ranked by page views, then bookings.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {topEventTypes.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-6 text-center text-sm text-muted-foreground">
                No event types yet.
              </p>
            ) : (
              topEventTypes.map((eventType) => (
                <div
                  key={eventType.id}
                  className="flex items-center justify-between rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-3"
                >
                  <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                      {eventType.title}
                    </p>
                  <p className="text-xs text-muted-foreground">
                      {eventType.pageViews} views · {eventType.confirmed} confirmed ·{" "}
                      {eventType.canceled} canceled · {eventType.noShows} no-show
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#315CF6]">
                      {eventType.conversionRate}%
                    </span>
                    {eventType.revenueCents ? (
                      <span className="text-xs font-medium text-slate-500">
                        {formatMoney(
                          eventType.revenueCents,
                          analytics.totals.revenueCurrency,
                        )}
                      </span>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[0.95fr_1.35fr]">
        <Card>
          <CardHeader>
            <CardTitle>Traffic Sources</CardTitle>
            <CardDescription>
              UTM source values first, then referrers when campaigns are not tagged.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {sourceBreakdown.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-6 text-center text-sm text-muted-foreground">
                No source data recorded yet.
              </p>
            ) : (
              sourceBreakdown.map((source) => (
                <div key={source.label} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-slate-900">
                      {source.label}
                    </span>
                    <span className="shrink-0 text-xs text-slate-500">
                      {source.pageViews} view{source.pageViews === 1 ? "" : "s"} ·{" "}
                      {source.bookings} booking
                      {source.bookings === 1 ? "" : "s"} · {source.conversionRate}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#EEF4FF]">
                    <div
                      className="h-full rounded-full bg-[#315CF6]"
                      style={{ width: `${source.share}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>UTM Campaigns</CardTitle>
            <CardDescription>
              Tagged campaign performance across booking pages and confirmed meetings.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {campaignBreakdown.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-6 text-center text-sm text-muted-foreground">
                No UTM campaign data recorded yet.
              </p>
            ) : (
              campaignBreakdown.map((campaign) => (
                <div
                  key={`${campaign.campaign}-${campaign.source}-${campaign.medium}`}
                  className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {campaign.campaign}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        {[campaign.source, campaign.medium].filter(Boolean).join(" · ") ||
                          "Campaign tagged"}
                      </p>
                    </div>
                    <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#315CF6]">
                      {campaign.conversionRate}%
                    </span>
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    {campaign.pageViews} views · {campaign.bookings} confirmed bookings
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[0.95fr_1.35fr]">
        <Card>
          <CardHeader>
            <CardTitle>Status and Revenue</CardTitle>
            <CardDescription>
              Booking health signals from the selected reporting window.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {statusBreakdown.map((status) => (
                <div key={status.label} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-900">
                      {status.label}
                    </span>
                    <span className="text-xs text-slate-500">
                      {status.value}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#EEF4FF]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, (status.value / maxStatus) * 100)}%`,
                        backgroundColor: status.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <InsightTile
                label="Revenue"
                value={formatMoney(
                  analytics.totals.revenueCents,
                  analytics.totals.revenueCurrency,
                )}
                helper="Paid bookings"
              />
              <InsightTile
                label="Paid conversion"
                value={`${analytics.totals.paidConversionRate}%`}
                helper={`${analytics.totals.paidBookings} paid bookings`}
              />
              <InsightTile
                label="Avg. paid value"
                value={formatMoney(
                  analytics.totals.averagePaidValueCents,
                  analytics.totals.revenueCurrency,
                )}
                helper="Per paid booking"
              />
            </div>
            <p className="mt-4 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3 text-xs leading-5 text-slate-600">
              Source conversion uses booking attribution when it is available;
              revenue reflects bookings marked paid through Slotly.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Routing Performance</CardTitle>
            <CardDescription>
              Intake forms, destination mix, and rule-matched submissions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {routingBreakdown.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-6 text-center text-sm text-muted-foreground">
                No routing responses yet.
              </p>
            ) : (
              routingBreakdown.map((item) => (
                <div
                  key={`${item.formTitle}-${item.targetTitle}`}
                  className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.formTitle}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        Top destination: {item.targetTitle}
                      </p>
                    </div>
                    <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#315CF6]">
                      {item.responses}
                    </span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-[#315CF6]"
                      style={{ width: `${item.share}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {item.ruleMatched} rule-matched · {item.share}% of routing
                    responses
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Team Utilization</CardTitle>
            <CardDescription>
              Meetings assigned to you from team scheduling pages.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {teamUtilization.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-6 text-center text-sm text-muted-foreground">
                No team bookings assigned in this window.
              </p>
            ) : (
              teamUtilization.map((team) => (
                <div
                  key={team.teamName}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {team.teamName}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {team.confirmed} confirmed · {team.canceled} canceled ·{" "}
                      {team.noShows} no-show
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-lg font-semibold text-slate-950">
                      {team.total}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      assigned
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upcoming Confirmed Meetings</CardTitle>
          <CardDescription>Next meetings on your calendar.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {analytics.upcoming.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-6 text-center text-sm text-muted-foreground">
              No upcoming confirmed meetings.
            </p>
          ) : (
            analytics.upcoming.map((booking) => (
              <div
                key={booking.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DCE8FF] bg-white px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {booking.eventType?.title ?? "Meeting"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    with {booking.guestName}
                  </p>
                </div>
                <p className="text-sm text-slate-600">
                  {new Date(booking.startTime).toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                    timeZone: displayTimeZone,
                  })}
                </p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function formatDayLabel(value: string, visibleDays: number) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    day: visibleDays > 7 ? "numeric" : undefined,
    month: visibleDays > 7 ? "numeric" : undefined,
    weekday: visibleDays <= 7 ? "short" : undefined,
  });
}

function InsightTile({
  label,
  value,
  helper,
}: {
  label: string;
  value: number | string;
  helper: string;
}) {
  return (
    <div className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4">
      <p className="text-2xl font-semibold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-1 text-sm font-medium text-slate-700">{label}</p>
      <p className="mt-1 text-xs text-muted-foreground">{helper}</p>
    </div>
  );
}

function formatMoney(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

function formatCurrencyPrefix(currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
    .format(0)
    .replace(/\d/g, "")
    .trim();
}

function MetricCard({
  icon: Icon,
  label,
  value,
  helper,
  prefix = "",
  suffix = "",
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: number;
  helper: string;
  prefix?: string;
  suffix?: string;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardDescription>{label}</CardDescription>
        <Icon className="h-4 w-4 text-[#315CF6]" />
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-semibold tracking-tight text-slate-900">
          {prefix}{Number.isInteger(value) ? value : value.toFixed(2)}{suffix}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{helper}</p>
      </CardContent>
    </Card>
  );
}
