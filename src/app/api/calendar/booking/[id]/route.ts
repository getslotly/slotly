// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { buildCalendarFeed } from "@/lib/ics";
import { prisma } from "@/lib/prisma";
import { BOOKING_HOSTNAME } from "@/lib/urls";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const token = new URL(req.url).searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }

  const booking = await prisma.booking.findFirst({
    where: { id, cancelToken: token },
    include: {
      eventType: { select: { title: true, user: { select: { name: true, username: true } } } },
      teamEventType: {
        select: { title: true, team: { select: { name: true } } },
      },
      assignedHost: { select: { name: true, username: true } },
    },
  });

  if (!booking || booking.status !== "CONFIRMED") {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  if (booking.paymentStatus === "PENDING") {
    return NextResponse.json(
      { error: "Payment is still pending." },
      { status: 409 },
    );
  }

  const title =
    booking.eventType?.title ?? booking.teamEventType?.title ?? "Slotly meeting";
  const hostName =
    booking.teamEventType?.team.name ??
    booking.eventType?.user.name ??
    booking.eventType?.user.username ??
    booking.assignedHost?.name ??
    booking.assignedHost?.username ??
    "Slotly";
  const feed = buildCalendarFeed({
    calendarName: title,
    events: [
      {
        uid: `slotly-booking-${booking.id}@${BOOKING_HOSTNAME}`,
        title,
        description: [
          `Host: ${hostName}`,
          `Guest: ${booking.guestName} <${booking.guestEmail}>`,
          booking.guestPhone ? `Phone: ${booking.guestPhone}` : null,
          booking.notes ? `Notes: ${booking.notes}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
        location: booking.location,
        startTime: booking.startTime,
        endTime: booking.endTime,
        updatedAt: booking.createdAt,
      },
    ],
  });

  return new NextResponse(feed, {
    headers: {
      "Cache-Control": "private, max-age=300",
      "Content-Disposition": `attachment; filename="slotly-${booking.id}.ics"`,
      "Content-Type": "text/calendar; charset=utf-8",
    },
  });
}
