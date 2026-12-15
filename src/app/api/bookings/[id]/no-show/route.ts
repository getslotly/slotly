// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";
import { dispatchBookingWebhook } from "@/lib/webhooks";
import { createUserNotification } from "@/lib/user-notifications";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const booking = await prisma.booking.findFirst({
    where: {
      id,
      OR: [{ eventType: { userId: user.id } }, { assignedHostId: user.id }],
    },
    include: { eventType: { include: { user: true } }, teamEventType: true },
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

  if (booking.eventType) {
    await dispatchBookingWebhook("BOOKING_NO_SHOW", {
      ...updated,
      eventType: booking.eventType,
    });
  }

  await logAuditEvent({
    action: "booking.no_show",
    userId: user.id,
    actorId: user.id,
    targetType: "booking",
    targetId: booking.id,
    metadata: {
      eventTitle: booking.eventType?.title ?? booking.teamEventType?.title,
      guestEmailDomain: emailDomain(booking.guestEmail),
      startTime: booking.startTime.toISOString(),
    },
  });

  await createUserNotification({
    userId: user.id,
    type: "booking_no_show",
    title: `${booking.guestName} marked no-show`,
    body: booking.eventType?.title ?? booking.teamEventType?.title ?? "Meeting",
    href: "/dashboard/bookings",
    sourceType: "booking",
    sourceId: booking.id,
  });

  return NextResponse.json({
    ok: true,
    booking: { id: updated.id, status: updated.status },
  });
}
