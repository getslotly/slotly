// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import { deleteGoogleCalendarEvent } from "@/lib/google-calendar";
import { deleteOutlookCalendarEvent } from "@/lib/outlook-calendar";
import { deleteZoomMeeting } from "@/lib/zoom";
import { prisma } from "@/lib/prisma";
import { dispatchBookingWebhook } from "@/lib/webhooks";
import { createUserNotification } from "@/lib/user-notifications";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const { id } = await params;
  const booking = await prisma.booking.findFirst({
    where: { id, eventType: { userId: user.id } },
    include: { eventType: { include: { user: true } } },
  });
  if (!booking) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  if (!booking.eventType) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  if (booking.status === "CANCELLED") {
    return NextResponse.json({
      data: serializeBooking(booking),
      alreadyCancelled: true,
    });
  }
  if (booking.startTime <= new Date()) {
    return NextResponse.json(
      { error: "Past meetings cannot be cancelled." },
      { status: 400 },
    );
  }

  const cancelled = await prisma.booking.update({
    where: { id: booking.id },
    data: { status: "CANCELLED", cancelledAt: new Date() },
    include: { eventType: { include: { user: true } } },
  });

  if (booking.googleEventId) {
    const result = await deleteGoogleCalendarEvent({
      userId: booking.eventType.user.id,
      googleEventId: booking.googleEventId,
    });
    if (!result.ok && !result.skipped) {
      console.error("[api-v1-booking-cancel] Google Calendar delete failed", {
        bookingId: booking.id,
        error: result.error,
      });
    }
  }
  if (booking.outlookEventId) {
    const result = await deleteOutlookCalendarEvent({
      userId: booking.eventType.user.id,
      outlookEventId: booking.outlookEventId,
    });
    if (!result.ok && !result.skipped) {
      console.error("[api-v1-booking-cancel] Outlook Calendar delete failed", {
        bookingId: booking.id,
        error: result.error,
      });
    }
  }
  if (booking.zoomMeetingId) {
    const result = await deleteZoomMeeting({
      userId: booking.eventType.user.id,
      zoomMeetingId: booking.zoomMeetingId,
    });
    if (!result.ok && !result.skipped) {
      console.error("[api-v1-booking-cancel] Zoom meeting delete failed", {
        bookingId: booking.id,
        error: result.error,
      });
    }
  }

  if (cancelled.eventType) {
    await dispatchBookingWebhook("BOOKING_CANCELLED", {
      ...cancelled,
      eventType: cancelled.eventType,
    });
  }

  await logAuditEvent({
    action: "booking.cancelled",
    userId: user.id,
    actorId: user.id,
    targetType: "booking",
    targetId: cancelled.id,
    metadata: {
      source: "api_v1",
      guestEmailDomain: emailDomain(cancelled.guestEmail),
      startTime: cancelled.startTime.toISOString(),
    },
  });

  if (cancelled.eventType) {
    await createUserNotification({
      userId: user.id,
      type: "booking_cancelled",
      title: `${cancelled.guestName} cancelled`,
      body: `${cancelled.eventType.title} on ${new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: cancelled.eventType.user.timezone,
      }).format(cancelled.startTime)}`,
      href: "/dashboard/bookings",
      sourceType: "booking",
      sourceId: cancelled.id,
    });
  }

  return NextResponse.json({ data: serializeBooking(cancelled) });
}

function serializeBooking(booking: {
  id: string;
  guestName: string;
  guestEmail: string;
  additionalGuestEmails: string[];
  guestTz: string;
  location: string | null;
  startTime: Date;
  endTime: Date;
  status: string;
  cancelledAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: booking.id,
    guestName: booking.guestName,
    guestEmail: booking.guestEmail,
    additionalGuestEmails: booking.additionalGuestEmails,
    guestTz: booking.guestTz,
    location: booking.location,
    startTime: booking.startTime.toISOString(),
    endTime: booking.endTime.toISOString(),
    status: booking.status,
    cancelledAt: booking.cancelledAt?.toISOString() ?? null,
    createdAt: booking.createdAt.toISOString(),
  };
}
