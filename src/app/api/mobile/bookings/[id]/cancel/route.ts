// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { manageableBookingWhere } from "@/lib/dashboard-schedule";
import { prisma } from "@/lib/prisma";

const CancelSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => ({}));
  const parsed = CancelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cancellation reason." }, { status: 400 });
  }

  const { id } = await params;
  // Only bookings this user may manage: their own, ones assigned to them, and team
  // bookings of teams they own or administer. Plain members can't change teammates'.
  const booking = await prisma.booking.findFirst({
    where: { id, ...(await manageableBookingWhere(user.id)) },
    include: {
      eventType: { select: { title: true } },
      teamEventType: { select: { title: true, team: { select: { name: true } } } },
    },
  });

  if (!booking) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  if (booking.status === "CANCELLED") {
    return NextResponse.json({
      data: {
        id: booking.id,
        status: booking.status,
        cancelledAt: booking.cancelledAt?.toISOString() ?? null,
      },
    });
  }
  if (booking.startTime <= new Date()) {
    return NextResponse.json(
      { error: "Past meetings cannot be cancelled." },
      { status: 400 },
    );
  }
  if (!["PENDING", "AWAITING_PAYMENT", "CONFIRMED"].includes(booking.status)) {
    return NextResponse.json(
      { error: "This booking cannot be cancelled." },
      { status: 400 },
    );
  }

  const cancelled = await prisma.booking.update({
    where: { id: booking.id },
    data: {
      status: "CANCELLED",
      cancellationReason: parsed.data.reason || "Cancelled from mobile",
      cancelledAt: new Date(),
    },
  });

  await logAuditEvent({
    action: "booking.cancelled",
    userId: user.id,
    actorId: user.id,
    targetType: "booking",
    targetId: cancelled.id,
    metadata: {
      source: "mobile",
      eventTitle: booking.eventType?.title ?? booking.teamEventType?.title,
      guestEmailDomain: emailDomain(booking.guestEmail),
      cancellationReason: cancelled.cancellationReason,
      startTime: booking.startTime.toISOString(),
    },
  });

  return NextResponse.json({
    data: {
      id: cancelled.id,
      status: cancelled.status,
      cancelledAt: cancelled.cancelledAt?.toISOString() ?? null,
    },
  });
}
