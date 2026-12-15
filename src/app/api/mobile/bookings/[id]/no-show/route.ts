// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { manageableBookingWhere } from "@/lib/dashboard-schedule";
import { prisma } from "@/lib/prisma";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireMobileUser(_req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const { id } = await params;
  // Only bookings this user may manage: their own, ones assigned to them, and team
  // bookings of teams they own or administer. Plain members can't change teammates'.
  const booking = await prisma.booking.findFirst({
    where: { id, ...(await manageableBookingWhere(user.id)) },
    include: {
      eventType: { select: { title: true } },
      teamEventType: { select: { title: true } },
    },
  });

  if (!booking) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  if (booking.status !== "CONFIRMED") {
    return NextResponse.json(
      { error: "Only confirmed bookings can be marked no-show." },
      { status: 400 },
    );
  }
  if (booking.startTime > new Date()) {
    return NextResponse.json(
      { error: "Future bookings cannot be marked no-show." },
      { status: 400 },
    );
  }

  const updated = await prisma.booking.update({
    where: { id: booking.id },
    data: { status: "NO_SHOW" },
  });

  await logAuditEvent({
    action: "booking.no_show",
    userId: user.id,
    actorId: user.id,
    targetType: "booking",
    targetId: booking.id,
    metadata: {
      source: "mobile",
      eventTitle: booking.eventType?.title ?? booking.teamEventType?.title,
      guestEmailDomain: emailDomain(booking.guestEmail),
      startTime: booking.startTime.toISOString(),
    },
  });

  return NextResponse.json({
    data: {
      id: updated.id,
      status: updated.status,
    },
  });
}
