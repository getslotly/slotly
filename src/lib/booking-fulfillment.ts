// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import { sendBookingConfirmation } from "@/lib/email";
import {
  createGoogleCalendarEvent,
} from "@/lib/google-calendar";
import { createOutlookCalendarEvent } from "@/lib/outlook-calendar";
import { createZoomMeeting } from "@/lib/zoom";
import { canUseBranding } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { bookingLink } from "@/lib/urls";
import { dispatchBookingWebhook } from "@/lib/webhooks";

export async function fulfillSoloBooking(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      eventType: {
        include: {
          user: true,
          customQuestions: { orderBy: { position: "asc" } },
        },
      },
    },
  });
  if (!booking?.eventType) return;

  const eventType = booking.eventType;
  const host = eventType.user;
  const customAnswers = normalizeAnswers(booking.customAnswers);
  const location = booking.location;
  let bookingLocation = booking.location;

  const calendarResult = await createGoogleCalendarEvent({
    userId: host.id,
    title: `${eventType.title} with ${booking.guestName}`,
    description: buildDescription({
      booking,
      hostUsername: host.username,
      eventSlug: eventType.slug,
      questions: eventType.customQuestions,
      customAnswers,
    }),
    location,
    conferenceProvider:
      eventType.locationType === "GOOGLE_MEET" ? "GOOGLE_MEET" : undefined,
    startTime: booking.startTime,
    endTime: booking.endTime,
    timeZone: host.timezone,
    attendeeEmail: booking.guestEmail,
    attendeeName: booking.guestName,
  });

  if (calendarResult.ok && calendarResult.id) {
    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        googleEventId: calendarResult.id,
        ...(calendarResult.hangoutLink
          ? { location: calendarResult.hangoutLink }
          : {}),
      },
    });
    bookingLocation = calendarResult.hangoutLink ?? bookingLocation;
  } else if (!calendarResult.ok && !calendarResult.skipped) {
    console.error("[booking-fulfillment] Google Calendar write failed", {
      bookingId: booking.id,
      error: calendarResult.error,
    });
  }

  const outlookResult = await createOutlookCalendarEvent({
    userId: host.id,
    title: `${eventType.title} with ${booking.guestName}`,
    description: buildDescription({
      booking,
      hostUsername: host.username,
      eventSlug: eventType.slug,
      questions: eventType.customQuestions,
      customAnswers,
    }),
    location,
    startTime: booking.startTime,
    endTime: booking.endTime,
    timeZone: host.timezone,
    attendeeEmail: booking.guestEmail,
    attendeeName: booking.guestName,
  });
  if (outlookResult.ok && outlookResult.id) {
    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        outlookEventId: outlookResult.id,
        ...(outlookResult.onlineMeetingUrl && !bookingLocation
          ? { location: outlookResult.onlineMeetingUrl }
          : {}),
      },
    });
    bookingLocation = bookingLocation ?? outlookResult.onlineMeetingUrl ?? null;
  } else if (!outlookResult.ok && !outlookResult.skipped) {
    console.error("[booking-fulfillment] Outlook Calendar write failed", {
      bookingId: booking.id,
      error: outlookResult.error,
    });
  }

  if (eventType.locationType === "ZOOM") {
    const zoomResult = await createZoomMeeting({
      userId: host.id,
      title: `${eventType.title} with ${booking.guestName}`,
      agenda: buildDescription({
        booking,
        hostUsername: host.username,
        eventSlug: eventType.slug,
        questions: eventType.customQuestions,
        customAnswers,
      }),
      startTime: booking.startTime,
      durationMinutes: eventType.duration,
      timeZone: host.timezone,
    });
    if (zoomResult.ok) {
      await prisma.booking.update({
        where: { id: booking.id },
        data: {
          zoomMeetingId: zoomResult.id,
          location: zoomResult.joinUrl,
        },
      });
      bookingLocation = zoomResult.joinUrl;
    } else if (!zoomResult.skipped) {
      console.error("[booking-fulfillment] Zoom meeting create failed", {
        bookingId: booking.id,
        error: zoomResult.error,
      });
    }
  }

  await sendBookingConfirmation({
    bookingId: booking.id,
    cancelToken: booking.cancelToken,
    rescheduleToken: booking.rescheduleToken,
    guestEmail: booking.guestEmail,
    guestName: booking.guestName,
    hostName: host.name ?? host.username,
    eventTitle: eventType.title,
    companyLogoUrl: canUseBranding(host) ? host.companyLogoUrl : null,
    emailSignature: canUseBranding(host) ? host.emailSignature : null,
    confirmationEmailIntro: canUseBranding(host)
      ? eventType.confirmationEmailIntro ?? host.confirmationEmailIntro
      : null,
    location: bookingLocation,
    startTime: booking.startTime,
    duration: eventType.duration,
    guestTz: booking.guestTz,
  });

  await dispatchBookingWebhook("BOOKING_CREATED", {
    ...booking,
    eventType,
  });
  if (booking.paymentStatus === "PAID") {
    await dispatchBookingWebhook("BOOKING_PAID", {
      ...booking,
      eventType,
    });
  }

  await logAuditEvent({
    action: "booking.created",
    userId: host.id,
    actorId: host.id,
    targetType: "booking",
    targetId: booking.id,
    metadata: {
      eventTypeId: eventType.id,
      eventTitle: eventType.title,
      guestEmailDomain: emailDomain(booking.guestEmail),
      startTime: booking.startTime.toISOString(),
      paymentStatus: booking.paymentStatus,
    },
  });
}

function buildDescription({
  booking,
  hostUsername,
  eventSlug,
  questions,
  customAnswers,
}: {
  booking: {
    guestName: string;
    guestEmail: string;
    notes: string | null;
  };
  hostUsername: string;
  eventSlug: string;
  questions: Array<{ id: string; label: string }>;
  customAnswers: Record<string, string>;
}) {
  return [
    `Booked through Slotly.`,
    ``,
    `Invitee: ${booking.guestName} <${booking.guestEmail}>`,
    booking.notes ? `Notes: ${booking.notes}` : null,
    ...formatCustomAnswers(questions, customAnswers),
    ``,
    `Booking page: ${bookingLink(hostUsername, eventSlug)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function normalizeAnswers(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

function formatCustomAnswers(
  questions: Array<{ id: string; label: string }>,
  answers: Record<string, string>,
) {
  const lines = questions
    .map((question) => {
      const answer = answers[question.id]?.trim();
      return answer ? `${question.label}: ${answer}` : null;
    })
    .filter((line): line is string => Boolean(line));
  return lines.length ? ["", "Custom answers:", ...lines] : [];
}
