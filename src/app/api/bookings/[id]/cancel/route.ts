// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import { manageableBookingWhere } from "@/lib/dashboard-schedule";
import { sendBookingCancellation } from "@/lib/email";
import { deleteGoogleCalendarEvent } from "@/lib/google-calendar";
import { deleteOutlookCalendarEvent } from "@/lib/outlook-calendar";
import { canUseBranding } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { createUserNotification } from "@/lib/user-notifications";
import { dispatchBookingWebhook } from "@/lib/webhooks";
import { deleteZoomMeeting } from "@/lib/zoom";

const CancelSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = CancelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cancellation reason." }, { status: 400 });
  }

  const { id } = await params;
  const booking = await prisma.booking.findFirst({
    where: { id, ...(await manageableBookingWhere(user.id)) },
    include: {
      eventType: { include: { user: true } },
      teamEventType: { include: { team: true } },
      assignedHost: true,
    },
  });

  if (!booking) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  if (booking.status === "CANCELLED") {
    return NextResponse.json({ ok: true, alreadyCancelled: true });
  }
  if (booking.startTime <= new Date()) {
    return NextResponse.json(
      { error: "Past meetings cannot be cancelled." },
      { status: 400 },
    );
  }
  if (!["PENDING", "AWAITING_PAYMENT", "CONFIRMED"].includes(booking.status)) {
    return NextResponse.json(
      { error: "This booking cannot be cancelled from the dashboard." },
      { status: 400 },
    );
  }

  const cancelled = await prisma.booking.update({
    where: { id: booking.id },
    data: {
      status: "CANCELLED",
      cancellationReason: parsed.data.reason || "Cancelled by host",
      cancelledAt: new Date(),
    },
    include: {
      eventType: { include: { user: true } },
      teamEventType: { include: { team: true } },
      assignedHost: true,
    },
  });

  const notificationHost = cancelled.eventType?.user ?? cancelled.assignedHost;
  if (booking.googleEventId && notificationHost) {
    const result = await deleteGoogleCalendarEvent({
      userId: notificationHost.id,
      googleEventId: booking.googleEventId,
    });
    if (!result.ok && !result.skipped) {
      console.error("[dashboard-booking-cancel] Google Calendar delete failed", {
        bookingId: booking.id,
        error: result.error,
      });
    }
  }
  if (booking.outlookEventId && notificationHost) {
    const result = await deleteOutlookCalendarEvent({
      userId: notificationHost.id,
      outlookEventId: booking.outlookEventId,
    });
    if (!result.ok && !result.skipped) {
      console.error("[dashboard-booking-cancel] Outlook Calendar delete failed", {
        bookingId: booking.id,
        error: result.error,
      });
    }
  }
  if (booking.zoomMeetingId && notificationHost) {
    const result = await deleteZoomMeeting({
      userId: notificationHost.id,
      zoomMeetingId: booking.zoomMeetingId,
    });
    if (!result.ok && !result.skipped) {
      console.error("[dashboard-booking-cancel] Zoom delete failed", {
        bookingId: booking.id,
        error: result.error,
      });
    }
  }

  const eventTitle =
    cancelled.eventType?.title ?? cancelled.teamEventType?.title ?? "Meeting";
  const hostName =
    cancelled.teamEventType?.team.name ??
    notificationHost?.name ??
    notificationHost?.username ??
    "Slotly";
  const duration =
    cancelled.eventType?.duration ?? cancelled.teamEventType?.duration ?? 30;

  if (notificationHost) {
    await Promise.all([
      sendBookingCancellation({
        recipientEmail: cancelled.guestEmail,
        recipientName: cancelled.guestName,
        guestName: cancelled.guestName,
        hostName,
        eventTitle,
        startTime: cancelled.startTime,
        duration,
        guestTz: cancelled.guestTz,
        reason: cancelled.cancellationReason,
        companyLogoUrl: canUseBranding(notificationHost)
          ? notificationHost.companyLogoUrl
          : null,
        emailSignature: canUseBranding(notificationHost)
          ? notificationHost.emailSignature
          : null,
      }),
      notificationHost.hostBookingEmailsEnabled
        ? sendBookingCancellation({
            recipientEmail: notificationHost.email,
            recipientName: notificationHost.name ?? notificationHost.username,
            guestName: cancelled.guestName,
            hostName,
            eventTitle,
            startTime: cancelled.startTime,
            duration,
            guestTz: cancelled.guestTz,
            reason: cancelled.cancellationReason,
            companyLogoUrl: canUseBranding(notificationHost)
              ? notificationHost.companyLogoUrl
              : null,
            emailSignature: canUseBranding(notificationHost)
              ? notificationHost.emailSignature
              : null,
          })
        : Promise.resolve(),
      createUserNotification({
        userId: notificationHost.id,
        type: "booking_cancelled",
        title: `${cancelled.guestName} cancelled`,
        body: `${eventTitle} on ${new Intl.DateTimeFormat("en", {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZone: notificationHost.timezone,
        }).format(cancelled.startTime)}`,
        href: "/dashboard/bookings",
        sourceType: "booking",
        sourceId: cancelled.id,
      }),
    ]);
  }

  if (cancelled.eventType) {
    await dispatchBookingWebhook("BOOKING_CANCELLED", {
      ...cancelled,
      eventType: cancelled.eventType,
    });
  }

  await logAuditEvent({
    action: "booking.cancelled",
    userId: notificationHost?.id ?? user.id,
    actorId: user.id,
    targetType: "booking",
    targetId: cancelled.id,
    metadata: {
      source: "dashboard",
      guestEmailDomain: emailDomain(cancelled.guestEmail),
      cancellationReason: cancelled.cancellationReason,
      startTime: cancelled.startTime.toISOString(),
    },
  });

  return NextResponse.json({
    ok: true,
    booking: {
      id: cancelled.id,
      status: cancelled.status,
      cancelledAt: cancelled.cancelledAt?.toISOString(),
    },
  });
}
