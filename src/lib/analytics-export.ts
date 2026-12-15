// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { getHostAnalytics } from "@/lib/api-analytics";
import { serializeCsv } from "@/lib/csv";

type HostAnalytics = Awaited<ReturnType<typeof getHostAnalytics>>;

export function buildAnalyticsCsvReport({
  analytics,
  identity,
}: {
  analytics: HostAnalytics;
  identity: string;
}) {
  const rows = [
    ["Slotly Analytics Report"],
    ["user", identity],
    ["windowDays", String(analytics.window.days)],
    ["windowStart", analytics.window.start],
    ["windowEnd", analytics.window.end],
    [],
    ["Summary"],
    ["metric", "value"],
    ["bookings", String(analytics.totals.bookings)],
    ["pageViews", String(analytics.totals.pageViews)],
    ["confirmed", String(analytics.totals.confirmed)],
    ["canceled", String(analytics.totals.canceled)],
    ["rescheduled", String(analytics.totals.rescheduled)],
    ["noShows", String(analytics.totals.noShows)],
    ["activeEventTypes", String(analytics.totals.activeEventTypes)],
    ["conversionRate", `${analytics.totals.conversionRate}%`],
    ["cancellationRate", `${analytics.totals.cancellationRate}%`],
    ["noShowRate", `${analytics.totals.noShowRate}%`],
    ["paidBookings", String(analytics.totals.paidBookings)],
    ["paidConversionRate", `${analytics.totals.paidConversionRate}%`],
    ["revenueCents", String(analytics.totals.revenueCents)],
    ["revenueCurrency", analytics.totals.revenueCurrency],
    ["averagePaidValueCents", String(analytics.totals.averagePaidValueCents)],
    [],
    ["Event Type Performance"],
    [
      "id",
      "title",
      "slug",
      "active",
      "pageViews",
      "bookings",
      "confirmed",
      "canceled",
      "noShows",
      "conversionRate",
      "revenueCents",
    ],
    ...analytics.eventTypes.map((eventType) => [
      eventType.id,
      eventType.title,
      eventType.slug,
      eventType.active ? "yes" : "no",
      String(eventType.pageViews),
      String(eventType.bookings),
      String(eventType.confirmed),
      String(eventType.canceled),
      String(eventType.noShows),
      `${eventType.conversionRate}%`,
      String(eventType.revenueCents),
    ]),
    [],
    ["Traffic Sources"],
    ["source", "pageViews", "bookings", "conversionRate", "share"],
    ...analytics.sources.map((source) => [
      source.label,
      String(source.pageViews),
      String(source.bookings),
      `${source.conversionRate}%`,
      `${source.share}%`,
    ]),
    [],
    ["UTM Campaigns"],
    ["campaign", "source", "medium", "pageViews", "bookings", "conversionRate"],
    ...analytics.campaigns.map((campaign) => [
      campaign.campaign,
      campaign.source,
      campaign.medium,
      String(campaign.pageViews),
      String(campaign.bookings),
      `${campaign.conversionRate}%`,
    ]),
    [],
    ["Daily Trend"],
    ["date", "pageViews", "confirmed"],
    ...analytics.daily.map((bucket) => [
      bucket.date,
      String(bucket.pageViews),
      String(bucket.confirmed),
    ]),
    [],
    ["Routing Performance"],
    [
      "formTitle",
      "formSlug",
      "targetTitle",
      "targetSlug",
      "responses",
      "ruleMatched",
      "share",
    ],
    ...analytics.routing.map((item) => [
      item.formTitle,
      item.formSlug,
      item.targetTitle,
      item.targetSlug,
      String(item.responses),
      String(item.ruleMatched),
      `${item.share}%`,
    ]),
    [],
    ["Team Utilization"],
    ["teamName", "teamSlug", "total", "confirmed", "canceled", "rescheduled", "noShows"],
    ...analytics.teamUtilization.map((team) => [
      team.teamName,
      team.teamSlug,
      String(team.total),
      String(team.confirmed),
      String(team.canceled),
      String(team.rescheduled),
      String(team.noShows),
    ]),
    [],
    ["Upcoming Meetings"],
    ["id", "eventType", "guestName", "guestEmail", "startTimeUtc", "endTimeUtc"],
    ...analytics.upcoming.map((booking) => [
      booking.id,
      booking.eventType?.title ?? "Meeting",
      booking.guestName,
      booking.guestEmail,
      booking.startTime,
      booking.endTime,
    ]),
  ];

  return serializeCsv(rows);
}

export function analyticsExportFilename(username: string, days: number) {
  return `slotly-analytics-${username}-${days}d.csv`;
}
