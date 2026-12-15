// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { addDays, differenceInCalendarDays, startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";

export type AnalyticsWindow = {
  customRange: boolean;
  days: number;
  start: Date;
  end: Date;
};

export function analyticsWindow(
  days: number,
  range?: { from?: Date | null; to?: Date | null },
): AnalyticsWindow {
  const boundedDays = Math.min(365, Math.max(1, days));
  const end = range?.to ?? new Date();
  const start = range?.from ?? addDays(startOfDay(end), -boundedDays);
  const visibleDays = Math.min(
    365,
    Math.max(1, differenceInCalendarDays(end, start) + 1),
  );

  return {
    customRange: Boolean(range?.from || range?.to),
    days: visibleDays,
    end,
    start,
  };
}

export async function getHostAnalytics(
  userId: string,
  days = 30,
  range?: { from?: Date | null; to?: Date | null },
) {
  const window = analyticsWindow(days, range);
  const upcomingStart = new Date();
  const [
    bookings,
    pageViews,
    eventTypes,
    upcoming,
    routingResponses,
    teamBookings,
  ] = await Promise.all([
    prisma.booking.findMany({
      where: {
        eventType: { userId },
        createdAt: { gte: window.start, lte: window.end },
      },
      select: {
        id: true,
        status: true,
        startTime: true,
        createdAt: true,
        eventTypeId: true,
        referrer: true,
        utmSource: true,
        utmMedium: true,
        utmCampaign: true,
        utmTerm: true,
        utmContent: true,
        paymentStatus: true,
        amountPaidCents: true,
        paymentCurrency: true,
        eventType: { select: { title: true, slug: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.bookingPageView.findMany({
      where: { userId, createdAt: { gte: window.start, lte: window.end } },
      select: {
        id: true,
        eventTypeId: true,
        createdAt: true,
        referrer: true,
        utmSource: true,
        utmMedium: true,
        utmCampaign: true,
        utmTerm: true,
        utmContent: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.eventType.findMany({
      where: { userId },
      select: { id: true, title: true, slug: true, active: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.booking.findMany({
      where: {
        eventType: { userId },
        status: "CONFIRMED",
        startTime: { gte: upcomingStart },
      },
      select: {
        id: true,
        guestName: true,
        guestEmail: true,
        startTime: true,
        endTime: true,
        eventType: { select: { title: true, slug: true } },
      },
      orderBy: { startTime: "asc" },
      take: 10,
    }),
    prisma.routingFormResponse.findMany({
      where: { userId, createdAt: { gte: window.start, lte: window.end } },
      select: {
        id: true,
        matchedRuleIndex: true,
        targetEventTypeId: true,
        createdAt: true,
        routingForm: { select: { title: true, slug: true } },
        targetEventType: { select: { title: true, slug: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.booking.findMany({
      where: {
        assignedHostId: userId,
        createdAt: { gte: window.start, lte: window.end },
      },
      select: {
        id: true,
        status: true,
        startTime: true,
        createdAt: true,
        teamEventType: {
          select: { title: true, slug: true, team: { select: { name: true, slug: true } } },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const confirmed = bookings.filter((booking) => booking.status === "CONFIRMED");
  const canceled = bookings.filter((booking) => booking.status === "CANCELLED");
  const noShows = bookings.filter((booking) => booking.status === "NO_SHOW");
  const rescheduled = bookings.filter(
    (booking) => booking.status === "RESCHEDULED",
  );
  const paidBookings = bookings.filter(
    (booking) => booking.paymentStatus === "PAID",
  );
  const revenueCents = paidBookings.reduce(
    (total, booking) => total + (booking.amountPaidCents ?? 0),
    0,
  );
  const revenueCurrency = paidBookings[0]?.paymentCurrency ?? "usd";

  return {
    window: {
      customRange: window.customRange,
      days: window.days,
      start: window.start.toISOString(),
      end: window.end.toISOString(),
    },
    totals: {
      bookings: bookings.length,
      pageViews: pageViews.length,
      confirmed: confirmed.length,
      canceled: canceled.length,
      rescheduled: rescheduled.length,
      noShows: noShows.length,
      activeEventTypes: eventTypes.filter((eventType) => eventType.active).length,
      conversionRate: pageViews.length
        ? Math.round((confirmed.length / pageViews.length) * 100)
        : 0,
      cancellationRate: bookings.length
        ? Math.round((canceled.length / bookings.length) * 100)
        : 0,
      noShowRate: bookings.length
        ? Math.round((noShows.length / bookings.length) * 100)
        : 0,
      paidBookings: paidBookings.length,
      paidConversionRate: bookings.length
        ? Math.round((paidBookings.length / bookings.length) * 100)
        : 0,
      revenueCents,
      revenueCurrency,
      averagePaidValueCents: paidBookings.length
        ? Math.round(revenueCents / paidBookings.length)
        : 0,
    },
    eventTypes: eventTypes
      .map((eventType) => {
        const eventBookings = bookings.filter(
          (booking) => booking.eventTypeId === eventType.id,
        );
        const eventViews = pageViews.filter(
          (view) => view.eventTypeId === eventType.id,
        );
        const eventConfirmed = eventBookings.filter(
          (booking) => booking.status === "CONFIRMED",
        );
        return {
          id: eventType.id,
          title: eventType.title,
          slug: eventType.slug,
          active: eventType.active,
          pageViews: eventViews.length,
          bookings: eventBookings.length,
          confirmed: eventConfirmed.length,
          canceled: eventBookings.filter((booking) => booking.status === "CANCELLED")
            .length,
          noShows: eventBookings.filter((booking) => booking.status === "NO_SHOW")
            .length,
          conversionRate: eventViews.length
            ? Math.round((eventConfirmed.length / eventViews.length) * 100)
            : 0,
          revenueCents: eventBookings.reduce(
            (total, booking) => total + (booking.amountPaidCents ?? 0),
            0,
          ),
        };
      })
      .sort((a, b) => b.pageViews - a.pageViews || b.bookings - a.bookings),
    sources: getSourceBreakdown(pageViews, confirmed),
    campaigns: getCampaignBreakdown(pageViews, confirmed),
    daily: getDailyBuckets(window.start, window.end, pageViews, confirmed),
    routing: getRoutingBreakdown(routingResponses),
    teamUtilization: getTeamUtilization(teamBookings),
    upcoming: upcoming.map((booking) => ({
      id: booking.id,
      guestName: booking.guestName,
      guestEmail: booking.guestEmail,
      startTime: booking.startTime.toISOString(),
      endTime: booking.endTime.toISOString(),
      eventType: booking.eventType,
    })),
  };
}

function getSourceBreakdown(
  pageViews: { referrer: string | null; utmSource?: string | null }[],
  confirmedBookings: { referrer: string | null; utmSource?: string | null }[],
) {
  const total = pageViews.length || 1;
  const counts = new Map<string, { bookings: number; pageViews: number }>();

  for (const view of pageViews) {
    const label = view.utmSource?.trim() || view.referrer?.trim() || "Direct";
    const current = counts.get(label) ?? { bookings: 0, pageViews: 0 };
    counts.set(label, { ...current, pageViews: current.pageViews + 1 });
  }

  for (const booking of confirmedBookings) {
    const label =
      booking.utmSource?.trim() || booking.referrer?.trim() || "Direct";
    const current = counts.get(label) ?? { bookings: 0, pageViews: 0 };
    counts.set(label, { ...current, bookings: current.bookings + 1 });
  }

  return [...counts.entries()]
    .map(([label, count]) => ({
      label,
      pageViews: count.pageViews,
      bookings: count.bookings,
      conversionRate: count.pageViews
        ? Math.round((count.bookings / count.pageViews) * 100)
        : 0,
      share: Math.round((count.pageViews / total) * 100),
    }))
    .sort((a, b) => b.pageViews - a.pageViews || a.label.localeCompare(b.label))
    .slice(0, 20);
}

function getCampaignBreakdown(
  pageViews: {
    utmCampaign: string | null;
    utmSource: string | null;
    utmMedium: string | null;
  }[],
  confirmedBookings: {
    utmCampaign: string | null;
    utmSource: string | null;
    utmMedium: string | null;
  }[],
) {
  const counts = new Map<
    string,
    {
      campaign: string;
      source: string;
      medium: string;
      pageViews: number;
      bookings: number;
    }
  >();

  for (const view of pageViews) {
    const campaign = view.utmCampaign?.trim();
    if (!campaign) continue;
    const source = view.utmSource?.trim() || "";
    const medium = view.utmMedium?.trim() || "";
    const key = `${campaign}::${source}::${medium}`;
    const current = counts.get(key) ?? {
      campaign,
      source,
      medium,
      pageViews: 0,
      bookings: 0,
    };
    counts.set(key, { ...current, pageViews: current.pageViews + 1 });
  }

  for (const booking of confirmedBookings) {
    const campaign = booking.utmCampaign?.trim();
    if (!campaign) continue;
    const source = booking.utmSource?.trim() || "";
    const medium = booking.utmMedium?.trim() || "";
    const key = `${campaign}::${source}::${medium}`;
    const current = counts.get(key) ?? {
      campaign,
      source,
      medium,
      pageViews: 0,
      bookings: 0,
    };
    counts.set(key, { ...current, bookings: current.bookings + 1 });
  }

  return [...counts.values()]
    .map((item) => ({
      ...item,
      conversionRate: item.pageViews
        ? Math.round((item.bookings / item.pageViews) * 100)
        : 0,
    }))
    .sort((a, b) => b.bookings - a.bookings || b.pageViews - a.pageViews);
}

function getDailyBuckets(
  start: Date,
  end: Date,
  pageViews: { createdAt: Date }[],
  confirmedBookings: { startTime: Date }[],
) {
  const buckets = [];
  for (let day = startOfDay(start); day <= end; day = addDays(day, 1)) {
    const nextDay = addDays(day, 1);
    buckets.push({
      date: day.toISOString().slice(0, 10),
      pageViews: pageViews.filter(
        (view) => view.createdAt >= day && view.createdAt < nextDay,
      ).length,
      confirmed: confirmedBookings.filter(
        (booking) => booking.startTime >= day && booking.startTime < nextDay,
      ).length,
    });
  }
  return buckets;
}

function getRoutingBreakdown(
  responses: {
    matchedRuleIndex: number | null;
    routingForm: { title: string; slug: string };
    targetEventType: { title: string; slug: string };
  }[],
) {
  const total = responses.length || 1;
  const counts = new Map<
    string,
    {
      formTitle: string;
      formSlug: string;
      targetTitle: string;
      targetSlug: string;
      responses: number;
      ruleMatched: number;
    }
  >();

  for (const response of responses) {
    const key = `${response.routingForm.slug}::${response.targetEventType.slug}`;
    const current = counts.get(key) ?? {
      formTitle: response.routingForm.title,
      formSlug: response.routingForm.slug,
      targetTitle: response.targetEventType.title,
      targetSlug: response.targetEventType.slug,
      responses: 0,
      ruleMatched: 0,
    };
    counts.set(key, {
      ...current,
      responses: current.responses + 1,
      ruleMatched:
        current.ruleMatched + (response.matchedRuleIndex !== null ? 1 : 0),
    });
  }

  return [...counts.values()]
    .map((item) => ({
      ...item,
      share: Math.round((item.responses / total) * 100),
    }))
    .sort((a, b) => b.responses - a.responses || a.formTitle.localeCompare(b.formTitle));
}

function getTeamUtilization(
  bookings: {
    status: string;
    teamEventType: { title: string; slug: string; team: { name: string; slug: string } } | null;
  }[],
) {
  const counts = new Map<
    string,
    {
      teamName: string;
      teamSlug: string;
      total: number;
      confirmed: number;
      canceled: number;
      noShows: number;
      rescheduled: number;
    }
  >();

  for (const booking of bookings) {
    const teamName = booking.teamEventType?.team.name ?? "Team booking";
    const teamSlug = booking.teamEventType?.team.slug ?? "";
    const key = teamSlug || teamName;
    const current = counts.get(key) ?? {
      teamName,
      teamSlug,
      total: 0,
      confirmed: 0,
      canceled: 0,
      noShows: 0,
      rescheduled: 0,
    };
    counts.set(key, {
      ...current,
      total: current.total + 1,
      confirmed: current.confirmed + (booking.status === "CONFIRMED" ? 1 : 0),
      canceled: current.canceled + (booking.status === "CANCELLED" ? 1 : 0),
      noShows: current.noShows + (booking.status === "NO_SHOW" ? 1 : 0),
      rescheduled: current.rescheduled + (booking.status === "RESCHEDULED" ? 1 : 0),
    });
  }

  return [...counts.values()].sort(
    (a, b) => b.total - a.total || a.teamName.localeCompare(b.teamName),
  );
}
