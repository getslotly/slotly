// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { addDays, addMinutes, startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import { computeAvailableSlots, rankSlots } from "@/lib/availability";
import { fetchHostBusyBlocks } from "@/lib/google-calendar";
import { fetchOutlookBusyBlocks } from "@/lib/outlook-calendar";
import { formatInTz } from "@/lib/timezone";

const QuerySchema = z.object({
  username: z.string(),
  slug: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ranked: z.enum(["1", "0"]).optional(),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    username: searchParams.get("username"),
    slug: searchParams.get("slug"),
    date: searchParams.get("date"),
    ranked: searchParams.get("ranked") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid params" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { username: parsed.data.username },
    include: { availability: true, dateOverrides: true },
  });
  if (!user) return NextResponse.json({ slots: [] });

  const eventType = await prisma.eventType.findFirst({
    where: { userId: user.id, slug: parsed.data.slug, active: true },
    include: { availability: true },
  });
  if (!eventType) return NextResponse.json({ slots: [] });

  const dayStart = startOfDay(new Date(parsed.data.date + "T12:00:00Z"));
  const lookFrom = addDays(dayStart, -1);
  const lookTo = addDays(dayStart, 2);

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

  const availabilityWindows =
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

  const slots = computeAvailableSlots({
    date: new Date(parsed.data.date + "T12:00:00Z"),
    hostTz: user.timezone,
    duration: eventType.duration,
    bufferMins: eventType.bufferMins,
    granularityMins: eventType.slotIntervalMins,
    availability: availabilityWindows,
    dateOverrides: user.dateOverrides.map((override) => ({
      date: override.date,
      unavailable: override.unavailable,
      startTime: override.startTime,
      endTime: override.endTime,
      priority: override.priority,
    })),
    bookings,
  });

  const targetDateKey = parsed.data.date;
  const dailyLimitReached = eventType.dailyBookingLimit
    ? bookingRows.filter(
        (booking) =>
          formatInTz(booking.startTime, user.timezone, "yyyy-MM-dd") ===
          targetDateKey,
      ).length >= eventType.dailyBookingLimit
    : false;
  if (dailyLimitReached) {
    return NextResponse.json({
      slots: [],
      duration: eventType.duration,
      slotIntervalMins: eventType.slotIntervalMins,
      hostTimezone: user.timezone,
      dailyLimitReached: true,
    });
  }

  const minStart = addMinutes(new Date(), eventType.minNoticeMins);
  const maxStart = addDays(new Date(), eventType.bookingWindowDays);
  const validSlots = slots.filter(
    (slot) => slot.start >= minStart && slot.start <= maxStart,
  );
  const out = parsed.data.ranked === "1" ? rankSlots(validSlots) : validSlots;
  const bookedCountBySlot = sameEventBookedCountBySlot({
    bookings: bookingRows,
    eventTypeId: eventType.id,
  });

  return NextResponse.json({
    slots: out.map((s) => ({
      start: s.start.toISOString(),
      end: s.end.toISOString(),
      priority: s.priority,
      capacity: eventType.capacity,
      remainingSpots: Math.max(
        0,
        eventType.capacity -
          (bookedCountBySlot.get(slotKey(s.start, s.end)) ?? 0),
      ),
    })),
    duration: eventType.duration,
    slotIntervalMins: eventType.slotIntervalMins,
    hostTimezone: user.timezone,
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
