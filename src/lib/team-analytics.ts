// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { addDays, differenceInCalendarDays, startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";

export type TeamAnalyticsAccess = "NONE" | "MEMBER" | "MANAGER";

export function analyticsWindow(
  days: number,
  range?: { from?: Date | null; to?: Date | null },
) {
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

export async function getTeamAnalytics({
  days = 30,
  from,
  teamId,
  to,
  userId,
}: {
  days?: number;
  from?: Date | null;
  teamId: string;
  to?: Date | null;
  userId: string;
}) {
  const window = analyticsWindow(days, { from, to });
  const upcomingStart = new Date();
  const membership = await prisma.teamMembership.findFirst({
    where: { teamId, userId, active: true },
    include: {
      team: {
        include: {
          members: {
            where: { active: true },
            include: {
              user: {
                select: {
                  id: true,
                  email: true,
                  name: true,
                  username: true,
                },
              },
            },
            orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
          },
          eventTypes: {
            include: {
              hosts: {
                include: {
                  user: {
                    select: { id: true, name: true, username: true, email: true },
                  },
                },
              },
            },
            orderBy: { createdAt: "desc" },
          },
        },
      },
    },
  });

  if (!membership) {
    return null;
  }

  const memberIds = membership.team.members.map((member) => member.userId);
  const [bookings, manualEvents, upcomingBookings, upcomingManualEvents] =
    await Promise.all([
      prisma.booking.findMany({
        where: {
          OR: [
            { teamEventType: { teamId } },
            { assignedHostId: { in: memberIds } },
            { eventType: { userId: { in: memberIds } } },
          ],
          createdAt: { gte: window.start, lte: window.end },
        },
        include: {
          assignedHost: {
            select: { id: true, email: true, name: true, username: true },
          },
          eventType: {
            select: {
              id: true,
              slug: true,
              title: true,
              user: {
                select: { id: true, email: true, name: true, username: true },
              },
            },
          },
          teamEventType: {
            select: {
              id: true,
              slug: true,
              title: true,
              schedulingMode: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
        take: 10000,
      }),
      prisma.teamCalendarEvent.findMany({
        where: {
          teamId,
          startTime: { gte: window.start, lte: window.end },
        },
        include: {
          user: { select: { id: true, email: true, name: true, username: true } },
        },
        orderBy: { startTime: "asc" },
        take: 10000,
      }),
      prisma.booking.findMany({
        where: {
          OR: [
            { teamEventType: { teamId } },
            { assignedHostId: { in: memberIds } },
            { eventType: { userId: { in: memberIds } } },
          ],
          status: { in: ["CONFIRMED", "PENDING", "AWAITING_PAYMENT"] },
          startTime: { gte: upcomingStart },
        },
        include: {
          assignedHost: {
            select: { id: true, email: true, name: true, username: true },
          },
          eventType: {
            select: {
              title: true,
              user: {
                select: { id: true, email: true, name: true, username: true },
              },
            },
          },
          teamEventType: { select: { title: true } },
        },
        orderBy: { startTime: "asc" },
        take: 12,
      }),
      prisma.teamCalendarEvent.findMany({
        where: { teamId, startTime: { gte: upcomingStart } },
        include: {
          user: { select: { id: true, email: true, name: true, username: true } },
        },
        orderBy: { startTime: "asc" },
        take: 12,
      }),
    ]);

  const confirmed = bookings.filter((booking) => booking.status === "CONFIRMED");
  const canceled = bookings.filter((booking) => booking.status === "CANCELLED");
  const noShows = bookings.filter((booking) => booking.status === "NO_SHOW");
  const rescheduled = bookings.filter(
    (booking) => booking.status === "RESCHEDULED",
  );
  const pending = bookings.filter((booking) =>
    ["PENDING", "AWAITING_PAYMENT"].includes(booking.status),
  );
  const paidBookings = bookings.filter(
    (booking) => booking.paymentStatus === "PAID",
  );
  const revenueCents = paidBookings.reduce(
    (total, booking) => total + (booking.amountPaidCents ?? 0),
    0,
  );

  return {
    access:
      membership.role === "OWNER" || membership.role === "ADMIN"
        ? ("MANAGER" as const)
        : ("MEMBER" as const),
    team: {
      id: membership.team.id,
      name: membership.team.name,
      slug: membership.team.slug,
    },
    window: {
      days: window.days,
      customRange: window.customRange,
      start: window.start.toISOString(),
      end: window.end.toISOString(),
    },
    totals: {
      bookings: bookings.length,
      confirmed: confirmed.length,
      canceled: canceled.length,
      rescheduled: rescheduled.length,
      noShows: noShows.length,
      pending: pending.length,
      manualEvents: manualEvents.length,
      upcoming:
        upcomingBookings.length +
        upcomingManualEvents.filter((event) => event.startTime >= upcomingStart)
          .length,
      activeMembers: membership.team.members.length,
      activeTeamEventTypes: membership.team.eventTypes.filter(
        (eventType) => eventType.active,
      ).length,
      cancellationRate: bookings.length
        ? Math.round((canceled.length / bookings.length) * 100)
        : 0,
      noShowRate: bookings.length
        ? Math.round((noShows.length / bookings.length) * 100)
        : 0,
      revenueCents,
      revenueCurrency: paidBookings[0]?.paymentCurrency ?? "usd",
    },
    members: membership.team.members
      .map((member) => {
        const memberBookings = bookings.filter((booking) => {
          const hostId =
            booking.assignedHostId ?? booking.eventType?.user.id ?? null;
          return hostId === member.userId;
        });
        const memberManualEvents = manualEvents.filter(
          (event) => event.userId === member.userId,
        );
        const memberUpcoming = upcomingBookings.filter((booking) => {
          const hostId =
            booking.assignedHostId ?? booking.eventType?.user.id ?? null;
          return hostId === member.userId;
        });

        return {
          id: member.userId,
          role: member.role,
          name:
            member.user.name ??
            (member.user.username ? `@${member.user.username}` : member.user.email),
          schedulingEnabled: member.schedulingEnabled,
          bookingWeight: member.bookingWeight,
          bookings: memberBookings.length,
          confirmed: memberBookings.filter(
            (booking) => booking.status === "CONFIRMED",
          ).length,
          canceled: memberBookings.filter(
            (booking) => booking.status === "CANCELLED",
          ).length,
          noShows: memberBookings.filter((booking) => booking.status === "NO_SHOW")
            .length,
          manualEvents: memberManualEvents.length,
          upcoming: memberUpcoming.length,
          minutesBooked: memberBookings.reduce(
            (total, booking) => total + minutesBetween(booking.startTime, booking.endTime),
            0,
          ),
        };
      })
      .sort((a, b) => b.confirmed - a.confirmed || b.manualEvents - a.manualEvents),
    eventTypes: membership.team.eventTypes
      .map((eventType) => {
        const eventBookings = bookings.filter(
          (booking) => booking.teamEventTypeId === eventType.id,
        );
        const eventConfirmed = eventBookings.filter(
          (booking) => booking.status === "CONFIRMED",
        );
        return {
          id: eventType.id,
          title: eventType.title,
          slug: eventType.slug,
          active: eventType.active,
          schedulingMode: eventType.schedulingMode,
          hosts: eventType.hosts.filter((host) => host.enabled).length,
          bookings: eventBookings.length,
          confirmed: eventConfirmed.length,
          canceled: eventBookings.filter(
            (booking) => booking.status === "CANCELLED",
          ).length,
          noShows: eventBookings.filter((booking) => booking.status === "NO_SHOW")
            .length,
          revenueCents: eventBookings.reduce(
            (total, booking) => total + (booking.amountPaidCents ?? 0),
            0,
          ),
        };
      })
      .sort((a, b) => b.confirmed - a.confirmed || b.bookings - a.bookings),
    daily: getDailyBuckets(window.start, window.end, bookings, manualEvents),
    upcoming: [
      ...upcomingBookings.map((booking) => ({
        id: booking.id,
        title: booking.teamEventType?.title ?? booking.eventType?.title ?? "Meeting",
        hostName: displayUser(booking.assignedHost ?? booking.eventType?.user),
        guestName: booking.guestName,
        startTime: booking.startTime.toISOString(),
        endTime: booking.endTime.toISOString(),
        type: "booking" as const,
      })),
      ...upcomingManualEvents.map((event) => ({
        id: event.id,
        title: event.title,
        hostName: displayUser(event.user),
        guestName: "",
        startTime: event.startTime.toISOString(),
        endTime: event.endTime.toISOString(),
        type: "manual_event" as const,
      })),
    ]
      .sort(
        (a, b) =>
          new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
      )
      .slice(0, 12),
  };
}

function getDailyBuckets(
  start: Date,
  end: Date,
  bookings: { startTime: Date; status: string }[],
  manualEvents: { startTime: Date }[],
) {
  const buckets = [];
  for (let day = startOfDay(start); day <= end; day = addDays(day, 1)) {
    const nextDay = addDays(day, 1);
    buckets.push({
      date: day.toISOString().slice(0, 10),
      bookings: bookings.filter(
        (booking) =>
          booking.status === "CONFIRMED" &&
          booking.startTime >= day &&
          booking.startTime < nextDay,
      ).length,
      manualEvents: manualEvents.filter(
        (event) => event.startTime >= day && event.startTime < nextDay,
      ).length,
    });
  }
  return buckets;
}

function minutesBetween(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / 60000);
}

function displayUser(
  user?: { email?: string | null; name?: string | null; username?: string | null } | null,
) {
  if (!user) return "Team";
  return user.name ?? (user.username ? `@${user.username}` : user.email ?? "Team");
}
