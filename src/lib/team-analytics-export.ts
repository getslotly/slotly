// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { getTeamAnalytics } from "@/lib/team-analytics";
import { serializeCsv } from "@/lib/csv";

type TeamAnalytics = NonNullable<Awaited<ReturnType<typeof getTeamAnalytics>>>;

export function buildTeamAnalyticsCsvReport({
  analytics,
  identity,
}: {
  analytics: TeamAnalytics;
  identity: string;
}) {
  return serializeCsv([
    ["Slotly Team Analytics Report"],
    ["user", identity],
    ["team", analytics.team.name],
    ["teamSlug", analytics.team.slug],
    ["windowDays", String(analytics.window.days)],
    ["windowStart", analytics.window.start],
    ["windowEnd", analytics.window.end],
    [],
    ["Summary"],
    ["metric", "value"],
    ["bookings", String(analytics.totals.bookings)],
    ["confirmed", String(analytics.totals.confirmed)],
    ["canceled", String(analytics.totals.canceled)],
    ["rescheduled", String(analytics.totals.rescheduled)],
    ["noShows", String(analytics.totals.noShows)],
    ["pending", String(analytics.totals.pending)],
    ["manualEvents", String(analytics.totals.manualEvents)],
    ["upcoming", String(analytics.totals.upcoming)],
    ["activeMembers", String(analytics.totals.activeMembers)],
    ["activeTeamEventTypes", String(analytics.totals.activeTeamEventTypes)],
    ["cancellationRate", `${analytics.totals.cancellationRate}%`],
    ["noShowRate", `${analytics.totals.noShowRate}%`],
    ["revenueCents", String(analytics.totals.revenueCents)],
    ["revenueCurrency", analytics.totals.revenueCurrency],
    [],
    ["Member Utilization"],
    [
      "id",
      "name",
      "role",
      "schedulingEnabled",
      "bookingWeight",
      "bookings",
      "confirmed",
      "canceled",
      "noShows",
      "manualEvents",
      "upcoming",
      "minutesBooked",
    ],
    ...analytics.members.map((member) => [
      member.id,
      member.name,
      member.role,
      member.schedulingEnabled ? "yes" : "no",
      String(member.bookingWeight),
      String(member.bookings),
      String(member.confirmed),
      String(member.canceled),
      String(member.noShows),
      String(member.manualEvents),
      String(member.upcoming),
      String(member.minutesBooked),
    ]),
    [],
    ["Team Link Performance"],
    [
      "id",
      "title",
      "slug",
      "active",
      "schedulingMode",
      "hosts",
      "bookings",
      "confirmed",
      "canceled",
      "noShows",
      "revenueCents",
    ],
    ...analytics.eventTypes.map((eventType) => [
      eventType.id,
      eventType.title,
      eventType.slug,
      eventType.active ? "yes" : "no",
      eventType.schedulingMode,
      String(eventType.hosts),
      String(eventType.bookings),
      String(eventType.confirmed),
      String(eventType.canceled),
      String(eventType.noShows),
      String(eventType.revenueCents),
    ]),
    [],
    ["Daily Trend"],
    ["date", "confirmedBookings", "manualEvents"],
    ...analytics.daily.map((bucket) => [
      bucket.date,
      String(bucket.bookings),
      String(bucket.manualEvents),
    ]),
    [],
    ["Upcoming"],
    ["id", "type", "title", "hostName", "guestName", "startTimeUtc", "endTimeUtc"],
    ...analytics.upcoming.map((item) => [
      item.id,
      item.type,
      item.title,
      item.hostName,
      item.guestName,
      item.startTime,
      item.endTime,
    ]),
  ]);
}

export function teamAnalyticsExportFilename(teamSlug: string, days: number) {
  return `slotly-team-analytics-${teamSlug}-${days}d.csv`;
}
