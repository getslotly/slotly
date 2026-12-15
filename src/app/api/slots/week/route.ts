// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { addDays, addMinutes, startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import { computeAvailableSlots, rankSlots, type Slot } from "@/lib/availability";
import { fetchHostBusyBlocks } from "@/lib/google-calendar";
import { fetchOutlookBusyBlocks } from "@/lib/outlook-calendar";
import { formatInTz } from "@/lib/timezone";

const QuerySchema = z.object({
  username: z.string(),
  slug: z.string(),
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ranked: z.enum(["1", "0"]).optional(),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    username: searchParams.get("username"),
    slug: searchParams.get("slug"),
    weekStart: searchParams.get("weekStart"),
    ranked: searchParams.get("ranked") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid params" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { username: parsed.data.username },
    include: { availability: true, dateOverrides: true },
  });
  if (!user) return NextResponse.json({ slotsByDay: {} });

  const eventType = await prisma.eventType.findFirst({
    where: { userId: user.id, slug: parsed.data.slug, active: true },
    include: { availability: true },
  });
  if (!eventType) return NextResponse.json({ slotsByDay: {} });

  const weekStartUtc = startOfDay(
    new Date(parsed.data.weekStart + "T12:00:00Z"),
  );
  const weekEndUtc = addDays(weekStartUtc, 7);

  const lookFrom = addDays(weekStartUtc, -1);
  const lookTo = addDays(weekEndUtc, 1);

  const [bookingRows, teamEventRows, googleBusy, outlookBusy] = await Promise.all([
    prisma.booking.findMany({
      where: {
        eventType: { userId: user.id },
        status: { in: ["CONFIRMED", "PENDING", "AWAITING_PAYMENT"] },
        startTime: { gte: lookFrom, lt: lookTo },
      },
      select: { eventTypeId: true, startTime: true, endTime: true },
    }),
    prisma.teamCalendarEvent.findMany({
      where: {
        userId: user.id,
        startTime: { gte: lookFrom, lt: lookTo },
      },
      select: { startTime: true, endTime: true },
    }),
    fetchHostBusyBlocks({ userId: user.id, from: lookFrom, to: lookTo }),
    fetchOutlookBusyBlocks({ userId: user.id, from: lookFrom, to: lookTo }),
  ]);

  const bookings = [
    ...capacityAwareBusyRanges({
      bookings: bookingRows,
      eventTypeId: eventType.id,
      capacity: eventType.capacity,
    }),
    ...teamEventRows,
    ...googleBusy.map((b) => ({ startTime: b.start, endTime: b.end })),
    ...outlookBusy.map((b) => ({ startTime: b.start, endTime: b.end })),
  ];

  const windows =
    eventType.useCustomAvailability && eventType.availability.length > 0
      ? eventType.availability.map((a) => ({
          dayOfWeek: a.dayOfWeek,
          startTime: a.startTime,
          endTime: a.endTime,
          priority: a.priority,
          activeFrom: null,
          activeUntil: null,
        }))
      : user.availability.map((a) => ({
          dayOfWeek: a.dayOfWeek,
          startTime: a.startTime,
          endTime: a.endTime,
          priority: a.priority,
          activeFrom: a.activeFrom,
          activeUntil: a.activeUntil,
        }));

  const slotsByDay: Record<string, Slot[]> = {};
  const allSlots: Slot[] = [];
  const minStart = addMinutes(new Date(), eventType.minNoticeMins);
  const maxStart = addDays(new Date(), eventType.bookingWindowDays);

  for (let i = 0; i < 7; i++) {
    const day = addDays(weekStartUtc, i);
    const key = day.toISOString().slice(0, 10);
    const dailyLimitReached = eventType.dailyBookingLimit
      ? bookingRows.filter(
          (booking) =>
            formatInTz(booking.startTime, user.timezone, "yyyy-MM-dd") === key,
        ).length >= eventType.dailyBookingLimit
      : false;
    if (dailyLimitReached) {
      slotsByDay[key] = [];
      continue;
    }
    const daySlots = computeAvailableSlots({
      // Noon UTC of the key's date: the same calendar date for any host from UTC-11 to UTC+11, unlike
      // midnight, which is the previous evening for hosts west of UTC (the days came out one off).
      date: new Date(`${key}T12:00:00Z`),
      hostTz: user.timezone,
      duration: eventType.duration,
      bufferMins: eventType.bufferMins,
      granularityMins: eventType.slotIntervalMins,
      availability: windows,
      dateOverrides: user.dateOverrides.map((override) => ({
        date: override.date,
        unavailable: override.unavailable,
        startTime: override.startTime,
        endTime: override.endTime,
        priority: override.priority,
      })),
      bookings,
    }).filter((slot) => slot.start >= minStart && slot.start <= maxStart);
    slotsByDay[key] = daySlots;
    allSlots.push(...daySlots);
  }

  const serialize = (s: Slot) => ({
    start: s.start.toISOString(),
    end: s.end.toISOString(),
    priority: s.priority,
    capacity: eventType.capacity,
    remainingSpots: Math.max(
      0,
      eventType.capacity -
        (bookedCountBySlot.get(slotKey(s.start, s.end)) ?? 0),
    ),
  });
  const bookedCountBySlot = sameEventBookedCountBySlot({
    bookings: bookingRows,
    eventTypeId: eventType.id,
  });

  const ranked =
    parsed.data.ranked === "1" ? rankSlots(allSlots).slice(0, 6) : [];

  return NextResponse.json({
    slotsByDay: Object.fromEntries(
      Object.entries(slotsByDay).map(([k, v]) => [k, v.map(serialize)]),
    ),
    rankedTop: ranked.map(serialize),
    duration: eventType.duration,
    slotIntervalMins: eventType.slotIntervalMins,
    hostTimezone: user.timezone,
    weeklyWindows: windows,
    dateOverrides: user.dateOverrides.map((override) => ({
      date: override.date.toISOString().slice(0, 10),
      unavailable: override.unavailable,
      startTime: override.startTime,
      endTime: override.endTime,
      priority: override.priority,
      note: override.note,
    })),
  });
}

function sameEventBookedCountBySlot({
  bookings,
  eventTypeId,
}: {
  bookings: Array<{ eventTypeId: string | null; startTime: Date; endTime: Date }>;
  eventTypeId: string;
}) {
  const counts = new Map<string, number>();
  for (const booking of bookings) {
    if (booking.eventTypeId !== eventTypeId) continue;
    const key = slotKey(booking.startTime, booking.endTime);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function slotKey(start: Date, end: Date) {
  return `${start.toISOString()}:${end.toISOString()}`;
}

function capacityAwareBusyRanges({
  bookings,
  eventTypeId,
  capacity,
}: {
  bookings: Array<{ eventTypeId: string | null; startTime: Date; endTime: Date }>;
  eventTypeId: string;
  capacity: number;
}) {
  const sameEventGroups = new Map<string, { startTime: Date; endTime: Date; count: number }>();
  const busy = bookings.filter((booking) => booking.eventTypeId !== eventTypeId);

  for (const booking of bookings) {
    if (booking.eventTypeId !== eventTypeId) continue;
    const key = `${booking.startTime.toISOString()}:${booking.endTime.toISOString()}`;
    const existing = sameEventGroups.get(key);
    if (existing) existing.count += 1;
    else sameEventGroups.set(key, { ...booking, count: 1 });
  }

  for (const group of sameEventGroups.values()) {
    if (group.count >= capacity) {
      busy.push({ eventTypeId, startTime: group.startTime, endTime: group.endTime });
    }
  }

  return busy;
}
