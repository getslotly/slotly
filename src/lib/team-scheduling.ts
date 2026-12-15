// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { addDays, addMinutes, startOfDay } from "date-fns";
import type { Priority, TeamSchedulingMode, UserPlan, UserRole } from "@prisma/client";
import { computeAvailableSlots, type Slot } from "@/lib/availability";
import { fetchHostBusyBlocks } from "@/lib/google-calendar";
import { fetchOutlookBusyBlocks } from "@/lib/outlook-calendar";
import { prisma } from "@/lib/prisma";

type TeamHost = {
  userId: string;
  enabled: boolean;
  weight: number;
  user: {
    id: string;
    email: string;
    name: string | null;
    username: string;
    image: string | null;
    companyLogoUrl: string | null;
    emailSignature: string | null;
    confirmationEmailIntro: string | null;
    reminderEmailIntro: string | null;
    inviteeEmailNotificationsEnabled: boolean;
    inviteeSmsNotificationsEnabled: boolean;
    hostBookingEmailsEnabled: boolean;
    timezone: string;
    role: UserRole;
    plan: UserPlan;
    availability: Array<{
      dayOfWeek: number;
      startTime: number;
      endTime: number;
      priority: Priority;
      activeFrom: Date | null;
      activeUntil: Date | null;
    }>;
    dateOverrides: Array<{
      date: Date;
      unavailable: boolean;
      startTime: number | null;
      endTime: number | null;
      priority: Priority;
    }>;
  };
};

export type TeamEventForScheduling = {
  id: string;
  title: string;
  description: string | null;
  slug: string;
  duration: number;
  bufferMins: number;
  minNoticeMins: number;
  bookingWindowDays: number;
  capacity: number;
  slotIntervalMins: number;
  locationType: string;
  locationDetails: string | null;
  schedulingMode: TeamSchedulingMode;
  team: {
    id: string;
    name: string;
    slug: string;
  };
  hosts: TeamHost[];
};

export type TeamSlot = Slot & {
  hostIds: string[];
  capacity?: number;
  remainingSpots?: number;
};

export async function findPublicTeamEvent(
  teamSlug: string,
  eventSlug: string,
): Promise<TeamEventForScheduling | null> {
  return prisma.teamEventType.findFirst({
    where: {
      slug: eventSlug,
      active: true,
      team: { slug: teamSlug },
    },
    include: {
      team: { select: { id: true, name: true, slug: true } },
      hosts: {
        where: { enabled: true },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              name: true,
              username: true,
              image: true,
              companyLogoUrl: true,
              emailSignature: true,
              confirmationEmailIntro: true,
              reminderEmailIntro: true,
              inviteeEmailNotificationsEnabled: true,
              inviteeSmsNotificationsEnabled: true,
              hostBookingEmailsEnabled: true,
              timezone: true,
              role: true,
              plan: true,
              availability: true,
              dateOverrides: true,
            },
          },
        },
      },
    },
  });
}

export async function computeTeamWeekSlots({
  eventType,
  weekStart,
}: {
  eventType: TeamEventForScheduling;
  weekStart: string;
}) {
  const weekStartUtc = startOfDay(new Date(`${weekStart}T12:00:00Z`));
  const weekEndUtc = addDays(weekStartUtc, 7);
  const lookFrom = addDays(weekStartUtc, -1);
  const lookTo = addDays(weekEndUtc, 1);
  const hostSlots = await computeHostSlots({
    eventType,
    lookFrom,
    lookTo,
    // Noon UTC of each date, so a host's weekday matches the date (midnight UTC is the previous evening
    // for hosts west of UTC).
    days: Array.from({ length: 7 }, (_, index) => addDays(new Date(`${weekStart}T12:00:00Z`), index)),
  });
  const bookedCountBySlot = await bookedCountsBySlot({
    teamEventTypeId: eventType.id,
    from: lookFrom,
    to: lookTo,
  });

  const slotsByDay: Record<string, TeamSlot[]> = {};
  const allSlots: TeamSlot[] = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(weekStartUtc, i);
    const key = day.toISOString().slice(0, 10);
    const slots = mergeTeamSlots(
      hostSlots,
      eventType.schedulingMode,
      eventType.hosts.map((host) => host.userId),
      key,
    ).map((slot) => withCapacity(slot, eventType.capacity, bookedCountBySlot));
    slotsByDay[key] = slots;
    allSlots.push(...slots);
  }

  return {
    slotsByDay,
    rankedTop: rankTeamSlots(allSlots).slice(0, 6),
  };
}

export async function selectHostForTeamBooking({
  eventType,
  start,
}: {
  eventType: TeamEventForScheduling;
  start: Date;
}) {
  const day = startOfDay(new Date(`${start.toISOString().slice(0, 10)}T12:00:00Z`));
  const lookFrom = addDays(day, -1);
  const lookTo = addDays(day, 2);
  const hostSlots = await computeHostSlots({
    eventType,
    lookFrom,
    lookTo,
    days: [day],
  });
  const dayKey = day.toISOString().slice(0, 10);
  const matchingSlot = mergeTeamSlots(
    hostSlots,
    eventType.schedulingMode,
    eventType.hosts.map((host) => host.userId),
    dayKey,
  ).find((slot) => slot.start.getTime() === start.getTime());
  if (!matchingSlot) return null;

  const candidates = eventType.hosts.filter((host) =>
    matchingSlot.hostIds.includes(host.userId),
  );
  if (candidates.length === 0) return null;

  const recentBookings = await prisma.booking.groupBy({
    by: ["assignedHostId"],
    where: {
      teamEventTypeId: eventType.id,
      assignedHostId: { in: candidates.map((host) => host.userId) },
      status: "CONFIRMED",
      startTime: { gte: addDays(new Date(), -30) },
    },
    _count: { _all: true },
  });
  const counts = new Map(
    recentBookings.map((row) => [row.assignedHostId, row._count._all]),
  );

  return [...candidates].sort((a, b) => {
    const aScore = (counts.get(a.userId) ?? 0) / Math.max(a.weight, 1);
    const bScore = (counts.get(b.userId) ?? 0) / Math.max(b.weight, 1);
    if (aScore !== bScore) return aScore - bScore;
    if (a.weight !== b.weight) return b.weight - a.weight;
    return a.userId.localeCompare(b.userId);
  })[0];
}

function rankTeamSlots(slots: TeamSlot[]) {
  return [...slots].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority === "IDEAL" ? -1 : 1;
    return a.start.getTime() - b.start.getTime();
  });
}

async function computeHostSlots({
  eventType,
  lookFrom,
  lookTo,
  days,
}: {
  eventType: TeamEventForScheduling;
  lookFrom: Date;
  lookTo: Date;
  days: Date[];
}) {
  const minStart = addMinutes(new Date(), eventType.minNoticeMins);
  const maxStart = addDays(new Date(), eventType.bookingWindowDays);
  const entries = await Promise.all(
    eventType.hosts.map(async (host) => {
      const [bookingRows, teamEventRows, googleBusy, outlookBusy] = await Promise.all([
        prisma.booking.findMany({
          where: {
            status: { in: ["CONFIRMED", "AWAITING_PAYMENT"] },
            startTime: { gte: lookFrom, lt: lookTo },
            OR: [
              { eventType: { userId: host.userId } },
              { assignedHostId: host.userId },
              {
                teamEventType: {
                  schedulingMode: "COLLECTIVE",
                  hosts: { some: { userId: host.userId, enabled: true } },
                },
              },
            ],
          },
          select: { teamEventTypeId: true, startTime: true, endTime: true },
        }),
        prisma.teamCalendarEvent.findMany({
          where: {
            userId: host.userId,
            startTime: { gte: lookFrom, lt: lookTo },
          },
          select: { startTime: true, endTime: true },
        }),
        fetchHostBusyBlocks({ userId: host.userId, from: lookFrom, to: lookTo }),
        fetchOutlookBusyBlocks({ userId: host.userId, from: lookFrom, to: lookTo }),
      ]);
      const busy = [
        ...capacityAwareTeamBusyRanges({
          bookings: bookingRows,
          teamEventTypeId: eventType.id,
          capacity: eventType.capacity,
        }),
        ...teamEventRows,
        ...googleBusy.map((block) => ({
          startTime: block.start,
          endTime: block.end,
        })),
        ...outlookBusy.map((block) => ({
          startTime: block.start,
          endTime: block.end,
        })),
      ];
      const slots = days.flatMap((day) =>
        computeAvailableSlots({
          date: day,
          hostTz: host.user.timezone,
          duration: eventType.duration,
          bufferMins: eventType.bufferMins,
          granularityMins: eventType.slotIntervalMins,
          availability: host.user.availability.map((availability) => ({
            dayOfWeek: availability.dayOfWeek,
            startTime: availability.startTime,
            endTime: availability.endTime,
            priority: availability.priority,
            activeFrom: availability.activeFrom,
            activeUntil: availability.activeUntil,
          })),
          dateOverrides: host.user.dateOverrides.map((override) => ({
            date: override.date,
            unavailable: override.unavailable,
            startTime: override.startTime,
            endTime: override.endTime,
            priority: override.priority,
          })),
          bookings: busy,
        }).filter((slot) => slot.start >= minStart && slot.start <= maxStart),
      );
      return [host.userId, slots] as const;
    }),
  );

  return new Map(entries);
}

async function bookedCountsBySlot({
  teamEventTypeId,
  from,
  to,
}: {
  teamEventTypeId: string;
  from: Date;
  to: Date;
}) {
  const bookings = await prisma.booking.findMany({
    where: {
      teamEventTypeId,
      status: "CONFIRMED",
      startTime: { gte: from, lt: to },
    },
    select: { startTime: true, endTime: true },
  });
  const counts = new Map<string, number>();
  for (const booking of bookings) {
    const key = slotKey(booking.startTime, booking.endTime);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function withCapacity(
  slot: TeamSlot,
  capacity: number,
  counts: Map<string, number>,
) {
  const remainingSpots = Math.max(
    0,
    capacity - (counts.get(slotKey(slot.start, slot.end)) ?? 0),
  );
  return {
    ...slot,
    capacity,
    remainingSpots,
  };
}

function capacityAwareTeamBusyRanges({
  bookings,
  teamEventTypeId,
  capacity,
}: {
  bookings: Array<{
    teamEventTypeId: string | null;
    startTime: Date;
    endTime: Date;
  }>;
  teamEventTypeId: string;
  capacity: number;
}) {
  const sameEventGroups = new Map<
    string,
    { startTime: Date; endTime: Date; count: number }
  >();
  const busy = bookings
    .filter((booking) => booking.teamEventTypeId !== teamEventTypeId)
    .map((booking) => ({
      startTime: booking.startTime,
      endTime: booking.endTime,
    }));

  for (const booking of bookings) {
    if (booking.teamEventTypeId !== teamEventTypeId) continue;
    const key = slotKey(booking.startTime, booking.endTime);
    const existing = sameEventGroups.get(key);
    if (existing) existing.count += 1;
    else {
      sameEventGroups.set(key, {
        startTime: booking.startTime,
        endTime: booking.endTime,
        count: 1,
      });
    }
  }

  for (const group of sameEventGroups.values()) {
    if (group.count >= capacity) {
      busy.push({ startTime: group.startTime, endTime: group.endTime });
    }
  }

  return busy;
}

function slotKey(start: Date, end: Date) {
  return `${start.toISOString()}:${end.toISOString()}`;
}

function mergeTeamSlots(
  hostSlots: Map<string, Slot[]>,
  mode: TeamSchedulingMode,
  expectedHostIds: string[],
  dayKey: string,
) {
  const grouped = new Map<
    number,
    { start: Date; end: Date; priority: Priority; hostIds: string[] }
  >();
  for (const [hostId, slots] of hostSlots.entries()) {
    for (const slot of slots) {
      if (slot.start.toISOString().slice(0, 10) !== dayKey) continue;
      const key = slot.start.getTime();
      const existing = grouped.get(key);
      if (existing) {
        existing.hostIds.push(hostId);
        if (existing.priority === "IDEAL" && slot.priority === "BACKUP") {
          existing.priority = "BACKUP";
        }
      } else {
        grouped.set(key, {
          start: slot.start,
          end: slot.end,
          priority: slot.priority,
          hostIds: [hostId],
        });
      }
    }
  }

  return Array.from(grouped.values())
    .filter((slot) =>
      mode === "COLLECTIVE"
        ? expectedHostIds.every((hostId) => slot.hostIds.includes(hostId))
        : slot.hostIds.length > 0,
    )
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}
