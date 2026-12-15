// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { addDays } from "date-fns";
import { NextResponse } from "next/server";
import { buildCalendarFeed } from "@/lib/ics";
import { prisma } from "@/lib/prisma";
import { BOOKING_HOSTNAME } from "@/lib/urls";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const user = await prisma.user.findUnique({
    where: { calendarFeedToken: token },
    select: {
      id: true,
      name: true,
      username: true,
    },
  });

  if (!user) {
    return NextResponse.json({ error: "Calendar feed not found." }, { status: 404 });
  }

  const now = new Date();
  const start = addDays(now, -90);
  const end = addDays(now, 365);

  const [bookings, teamEvents] = await Promise.all([
    prisma.booking.findMany({
      where: {
        status: "CONFIRMED",
        startTime: { gte: start, lte: end },
        OR: [{ eventType: { userId: user.id } }, { assignedHostId: user.id }],
      },
      include: {
        eventType: { select: { title: true } },
        teamEventType: {
          select: { title: true, team: { select: { name: true } } },
        },
      },
      orderBy: { startTime: "asc" },
      take: 500,
    }),
    prisma.teamCalendarEvent.findMany({
      where: {
        userId: user.id,
        startTime: { gte: start, lte: end },
      },
      orderBy: { startTime: "asc" },
      take: 500,
      include: { team: { select: { name: true } } },
    }),
  ]);

  const feed = buildCalendarFeed({
    calendarName: `${user.name ?? user.username} - Slotly`,
    events: [
      ...bookings.map((booking) => ({
        uid: `slotly-booking-${booking.id}@${BOOKING_HOSTNAME}`,
        title:
          booking.eventType?.title ??
          booking.teamEventType?.title ??
          "Slotly meeting",
        description: [
          `Guest: ${booking.guestName} <${booking.guestEmail}>`,
          booking.teamEventType?.team.name
            ? `Team: ${booking.teamEventType.team.name}`
            : null,
          booking.notes ? `Notes: ${booking.notes}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
        location: booking.location,
        startTime: booking.startTime,
        endTime: booking.endTime,
        updatedAt: booking.createdAt,
      })),
      ...teamEvents.map((event) => ({
        uid: `slotly-team-event-${event.id}@${BOOKING_HOSTNAME}`,
        title: event.title,
        description: [
          event.team.name ? `Team: ${event.team.name}` : null,
          event.description,
        ]
          .filter(Boolean)
          .join("\n"),
        location: event.location,
        startTime: event.startTime,
        endTime: event.endTime,
        updatedAt: event.updatedAt,
      })),
    ],
  });

  return new NextResponse(feed, {
    headers: {
      "Cache-Control": "private, max-age=300",
      "Content-Disposition": 'inline; filename="slotly-calendar.ics"',
      "Content-Type": "text/calendar; charset=utf-8",
    },
  });
}
