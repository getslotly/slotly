// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import { deleteGoogleCalendarEvent } from "@/lib/google-calendar";
import { deleteOutlookCalendarEvent } from "@/lib/outlook-calendar";
import { deleteZoomMeeting } from "@/lib/zoom";
import { dispatchBookingWebhook } from "@/lib/webhooks";
import { sendBookingCancellation } from "@/lib/email";
import { canUseBranding } from "@/lib/plans";
import { createUserNotification } from "@/lib/user-notifications";
import { rateLimitOrResponse } from "@/lib/route-rate-limit";

const CancelSchema = z.object({
  token: z.string().min(10),
  reason: z.string().max(500).optional(),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = CancelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cancellation link." }, { status: 400 });
  }

  const rateLimited = await rateLimitOrResponse(req, {
    scope: "booking-cancel",
    identifier: parsed.data.token,
    limit: 10,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const booking = await prisma.booking.findUnique({
    where: { cancelToken: parsed.data.token },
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
  const cancellationBlocked = cancellationCutoffReached({
    startTime: booking.startTime,
    cancelNoticeMins: booking.eventType?.cancelNoticeMins ?? 0,
  });
  if (cancellationBlocked) {
    return NextResponse.json(
      { error: "This booking is inside the host's cancellation cutoff." },
      { status: 400 },
    );
  }

  const cancelled = await prisma.booking.update({
    where: { id: booking.id },
    data: {
      status: "CANCELLED",
      cancellationReason: parsed.data.reason?.trim() || null,
      cancelledAt: new Date(),
    },
    include: {
      eventType: { include: { user: true } },
      teamEventType: { include: { team: true } },
      assignedHost: true,
    },
  });

  if (booking.googleEventId && (booking.eventType?.user ?? booking.assignedHost)) {
    const result = await deleteGoogleCalendarEvent({
      userId: (booking.eventType?.user ?? booking.assignedHost)!.id,
      googleEventId: booking.googleEventId,
    });
    if (!result.ok && !result.skipped) {
      console.error("[booking-cancel] Google Calendar delete failed", {
        bookingId: booking.id,
        error: result.error,
      });
    }
  }
  if (booking.outlookEventId && (booking.eventType?.user ?? booking.assignedHost)) {
    const result = await deleteOutlookCalendarEvent({
      userId: (booking.eventType?.user ?? booking.assignedHost)!.id,
      outlookEventId: booking.outlookEventId,
    });
    if (!result.ok && !result.skipped) {
      console.error("[booking-cancel] Outlook Calendar delete failed", {
        bookingId: booking.id,
        error: result.error,
      });
    }
  }
  if (booking.zoomMeetingId && (booking.eventType?.user ?? booking.assignedHost)) {
    const result = await deleteZoomMeeting({
      userId: (booking.eventType?.user ?? booking.assignedHost)!.id,
      zoomMeetingId: booking.zoomMeetingId,
    });
    if (!result.ok && !result.skipped) {
      console.error("[booking-cancel] Zoom meeting delete failed", {
        bookingId: booking.id,
        error: result.error,
      });
    }
  }

  const notificationHost = cancelled.eventType?.user ?? cancelled.assignedHost;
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
    const cancellationEmails = [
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
    ];
    if (notificationHost.hostBookingEmailsEnabled) {
      cancellationEmails.push(
        sendBookingCancellation({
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
        }),
      );
    }
    await Promise.all(cancellationEmails);
    await createUserNotification({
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
    });
  }

  if (cancelled.eventType) {
    await dispatchBookingWebhook("BOOKING_CANCELLED", {
      ...cancelled,
      eventType: cancelled.eventType,
    });
  }

  const auditHost = booking.eventType?.user ?? booking.assignedHost;
  if (auditHost) {
    await logAuditEvent({
      action: "booking.cancelled",
      userId: auditHost.id,
      actorId: auditHost.id,
      targetType: "booking",
      targetId: cancelled.id,
      metadata: {
        source: "public_cancel_link",
        guestEmailDomain: emailDomain(cancelled.guestEmail),
        cancellationReason: cancelled.cancellationReason,
        startTime: cancelled.startTime.toISOString(),
      },
    });
  }

  return NextResponse.json({
    ok: true,
    booking: {
      id: cancelled.id,
      status: cancelled.status,
      cancelledAt: cancelled.cancelledAt?.toISOString(),
    },
  });
}

function cancellationCutoffReached({
  startTime,
  cancelNoticeMins,
}: {
  startTime: Date;
  cancelNoticeMins: number;
}) {
  if (cancelNoticeMins <= 0) return false;
  return startTime.getTime() - Date.now() < cancelNoticeMins * 60_000;
}
