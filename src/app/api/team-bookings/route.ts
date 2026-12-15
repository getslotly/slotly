// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { GUEST_EMAIL_ERROR, additionalGuestEmailsSchema } from "@/lib/guest-emails";
import { addDays, addMinutes } from "date-fns";
import { prisma } from "@/lib/prisma";
import { bookingTokens } from "@/lib/secure-token";
import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import {
  sendBookingConfirmation,
  sendBookingRescheduled,
  sendHostBookingNotification,
} from "@/lib/email";
import {
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
} from "@/lib/google-calendar";
import { canUseBranding } from "@/lib/plans";
import {
  normalizeReferrer,
  normalizeUtmAttribution,
} from "@/lib/booking-page-analytics";
import {
  createOutlookCalendarEvent,
  deleteOutlookCalendarEvent,
} from "@/lib/outlook-calendar";
import { createZoomMeeting, deleteZoomMeeting } from "@/lib/zoom";
import {
  findPublicTeamEvent,
  selectHostForTeamBooking,
} from "@/lib/team-scheduling";
import { upsertBookingContact } from "@/lib/contacts";
import { createUserNotification } from "@/lib/user-notifications";
import { rateLimitOrResponse } from "@/lib/route-rate-limit";
import { smsConsentRecord } from "@/lib/sms-consent";

const TeamBookingSchema = z.object({
  teamSlug: z.string().min(1),
  eventSlug: z.string().min(1),
  startTime: z.string().datetime(),
  guestName: z.string().min(1).max(120),
  guestEmail: z.string().email(GUEST_EMAIL_ERROR),
  additionalGuestEmails: additionalGuestEmailsSchema.optional(),
  guestPhone: z.string().max(40).optional(),
  smsConsent: z.boolean().optional(),
  guestTz: z.string().min(1),
  notes: z.string().max(1000).optional(),
  rescheduleToken: z.string().min(10).optional(),
  rescheduleReason: z.string().max(500).optional(),
  referrer: z.string().max(500).optional(),
  utmSource: z.string().max(120).optional(),
  utmMedium: z.string().max(120).optional(),
  utmCampaign: z.string().max(120).optional(),
  utmTerm: z.string().max(120).optional(),
  utmContent: z.string().max(120).optional(),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = TeamBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const rateLimited = await rateLimitOrResponse(req, {
    scope: "team-booking",
    identifier: `${data.teamSlug}:${data.eventSlug}`,
    limit: 12,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const start = new Date(data.startTime);
  const additionalGuestEmails = normalizeAdditionalGuestEmails(
    data.additionalGuestEmails,
    data.guestEmail,
  );
  const referrer = normalizeReferrer(data.referrer);
  const utm = normalizeUtmAttribution(data);
  const eventType = await findPublicTeamEvent(data.teamSlug, data.eventSlug);
  if (!eventType || eventType.hosts.length === 0) {
    return NextResponse.json({ error: "Team event not found." }, { status: 404 });
  }

  const validationReplacement = data.rescheduleToken
    ? await prisma.booking.findUnique({
        where: { rescheduleToken: data.rescheduleToken },
        select: {
          id: true,
          teamEventTypeId: true,
          status: true,
          startTime: true,
        },
      })
    : null;
  if (data.rescheduleToken && !validationReplacement) {
    return NextResponse.json(
      { error: "This reschedule link is no longer valid." },
      { status: 404 },
    );
  }
  if (
    validationReplacement &&
    (validationReplacement.teamEventTypeId !== eventType.id ||
      validationReplacement.status === "CANCELLED" ||
      validationReplacement.status === "RESCHEDULED")
  ) {
    return NextResponse.json(
      { error: "This reschedule link is no longer valid." },
      { status: 400 },
    );
  }

  const minStart = addMinutes(new Date(), eventType.minNoticeMins);
  const maxStart = addDays(new Date(), eventType.bookingWindowDays);
  if (start.getTime() <= Date.now()) {
    return NextResponse.json(
      { error: "That time has already passed." },
      { status: 400 },
    );
  }
  if (start < minStart) {
    return NextResponse.json(
      { error: "That time is too soon to book." },
      { status: 400 },
    );
  }
  if (start > maxStart) {
    return NextResponse.json(
      { error: "That time is outside the booking window." },
      { status: 400 },
    );
  }

  const selectedHost = await selectHostForTeamBooking({ eventType, start });
  if (!selectedHost) {
    return NextResponse.json(
      { error: "That time is no longer available." },
      { status: 409 },
    );
  }

  const host = selectedHost.user;
  const end = addMinutes(start, eventType.duration);
  const location = resolveEventLocation(
    eventType.locationType,
    eventType.locationDetails,
  );

  try {
    const {
      booking,
      replacedGoogleEventId,
      replacedOutlookEventId,
      replacedZoomMeetingId,
      replacedStartTime,
    } = await prisma.$transaction(
      async (tx) => {
        const replacedBooking = data.rescheduleToken
          ? await tx.booking.findUnique({
              where: { rescheduleToken: data.rescheduleToken },
              select: {
                id: true,
                teamEventTypeId: true,
                googleEventId: true,
                outlookEventId: true,
                zoomMeetingId: true,
                startTime: true,
                status: true,
              },
            })
          : null;

        if (data.rescheduleToken && !replacedBooking) {
          throw new Error("RESCHEDULE_NOT_FOUND");
        }
        if (replacedBooking && replacedBooking.teamEventTypeId !== eventType.id) {
          throw new Error("RESCHEDULE_EVENT_MISMATCH");
        }
        if (replacedBooking?.status === "CANCELLED" || replacedBooking?.status === "RESCHEDULED") {
          throw new Error("RESCHEDULE_INACTIVE");
        }
        if (replacedBooking && replacedBooking.startTime <= new Date()) {
          throw new Error("RESCHEDULE_PAST");
        }

        const hostIdsToProtect =
          eventType.schedulingMode === "COLLECTIVE"
            ? eventType.hosts.map((teamHost) => teamHost.userId)
            : [selectedHost.userId];

        const overlappingBookings = await tx.booking.findMany({
          where: {
            status: "CONFIRMED",
            ...(replacedBooking ? { id: { not: replacedBooking.id } } : {}),
            startTime: { lt: end },
            endTime: { gt: start },
            OR: [
              { assignedHostId: { in: hostIdsToProtect } },
              { eventType: { userId: { in: hostIdsToProtect } } },
              {
                teamEventType: {
                  schedulingMode: "COLLECTIVE",
                  hosts: { some: { userId: { in: hostIdsToProtect } } },
                },
              },
            ],
          },
          select: {
            id: true,
            teamEventTypeId: true,
            startTime: true,
            endTime: true,
          },
        });
        const conflictsWithOtherEvents = overlappingBookings.some(
          (booking) => booking.teamEventTypeId !== eventType.id,
        );
        const sameEventDifferentSlot = overlappingBookings.some(
          (booking) =>
            booking.teamEventTypeId === eventType.id &&
            (booking.startTime.getTime() !== start.getTime() ||
              booking.endTime.getTime() !== end.getTime()),
        );
        const sameSlotCount = overlappingBookings.filter(
          (booking) =>
            booking.teamEventTypeId === eventType.id &&
            booking.startTime.getTime() === start.getTime() &&
            booking.endTime.getTime() === end.getTime(),
        ).length;
        if (
          conflictsWithOtherEvents ||
          sameEventDifferentSlot ||
          sameSlotCount >= eventType.capacity
        ) {
          throw new Error("CONFLICT");
        }

        const booking = await tx.booking.create({
          data: {
            ...bookingTokens(),
            teamEventTypeId: eventType.id,
            assignedHostId: selectedHost.userId,
            guestName: data.guestName,
            guestEmail: data.guestEmail,
            additionalGuestEmails,
            guestPhone: data.guestPhone?.trim() || null,
            ...smsConsentRecord(data.smsConsent, data.guestPhone),
            guestTz: data.guestTz,
            notes: data.notes ?? null,
            location,
            referrer,
            ...utm,
            startTime: start,
            endTime: end,
          },
          include: {
            teamEventType: { include: { team: true } },
            assignedHost: true,
          },
        });

        if (replacedBooking) {
          await tx.booking.update({
            where: { id: replacedBooking.id },
            data: {
              status: "RESCHEDULED",
              rescheduleReason: data.rescheduleReason?.trim() || null,
              cancelledAt: new Date(),
            },
          });
        }

        return {
          booking,
          replacedGoogleEventId: replacedBooking?.googleEventId ?? null,
          replacedOutlookEventId: replacedBooking?.outlookEventId ?? null,
          replacedZoomMeetingId: replacedBooking?.zoomMeetingId ?? null,
          replacedStartTime: replacedBooking?.startTime ?? null,
        };
      },
      { isolationLevel: "Serializable" },
    );

    const calendarResult = await createGoogleCalendarEvent({
      userId: host.id,
      title: `${eventType.title} with ${booking.guestName}`,
      description: [
        `Booked through Slotly team scheduling.`,
        ``,
        `Team: ${eventType.team.name}`,
        `Invitee: ${booking.guestName} <${booking.guestEmail}>`,
        ...formatAdditionalGuests(booking.additionalGuestEmails),
        booking.notes ? `Notes: ${booking.notes}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      location,
      conferenceProvider:
        eventType.locationType === "GOOGLE_MEET" ? "GOOGLE_MEET" : undefined,
      startTime: booking.startTime,
      endTime: booking.endTime,
      timeZone: host.timezone,
      attendeeEmail: booking.guestEmail,
      attendeeName: booking.guestName,
      additionalAttendeeEmails: booking.additionalGuestEmails,
    });

    let bookingLocation = booking.location;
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
      console.error("[team-booking] Google Calendar write failed", {
        bookingId: booking.id,
        error: calendarResult.error,
      });
    }

    const outlookResult = await createOutlookCalendarEvent({
      userId: host.id,
      title: `${eventType.title} with ${booking.guestName}`,
      description: [
        `Booked through Slotly team scheduling.`,
        ``,
        `Team: ${eventType.team.name}`,
        `Invitee: ${booking.guestName} <${booking.guestEmail}>`,
        ...formatAdditionalGuests(booking.additionalGuestEmails),
        booking.notes ? `Notes: ${booking.notes}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      location,
      startTime: booking.startTime,
      endTime: booking.endTime,
      timeZone: host.timezone,
      attendeeEmail: booking.guestEmail,
      attendeeName: booking.guestName,
      additionalAttendeeEmails: booking.additionalGuestEmails,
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
      console.error("[team-booking] Outlook Calendar write failed", {
        bookingId: booking.id,
        error: outlookResult.error,
      });
    }

    if (eventType.locationType === "ZOOM") {
      const zoomResult = await createZoomMeeting({
        userId: host.id,
        title: `${eventType.title} with ${booking.guestName}`,
        agenda: [
          `Booked through Slotly team scheduling.`,
          ``,
          `Team: ${eventType.team.name}`,
          `Invitee: ${booking.guestName} <${booking.guestEmail}>`,
          ...formatAdditionalGuests(booking.additionalGuestEmails),
          booking.notes ? `Notes: ${booking.notes}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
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
        console.error("[team-booking] Zoom meeting create failed", {
          bookingId: booking.id,
          error: zoomResult.error,
        });
      }
    }

    if (replacedGoogleEventId) {
      const deleteResult = await deleteGoogleCalendarEvent({
        userId: host.id,
        googleEventId: replacedGoogleEventId,
      });
      if (!deleteResult.ok) {
        console.error("[team-booking] Google Calendar reschedule cleanup failed", {
          bookingId: booking.id,
          googleEventId: replacedGoogleEventId,
          error: deleteResult.error,
        });
      }
    }
    if (replacedOutlookEventId) {
      const deleteResult = await deleteOutlookCalendarEvent({
        userId: host.id,
        outlookEventId: replacedOutlookEventId,
      });
      if (!deleteResult.ok) {
        console.error("[team-booking] Outlook Calendar reschedule cleanup failed", {
          bookingId: booking.id,
          outlookEventId: replacedOutlookEventId,
          error: deleteResult.error,
        });
      }
    }
    if (replacedZoomMeetingId) {
      const deleteResult = await deleteZoomMeeting({
        userId: host.id,
        zoomMeetingId: replacedZoomMeetingId,
      });
      if (!deleteResult.ok && !deleteResult.skipped) {
        console.error("[team-booking] Zoom reschedule cleanup failed", {
          bookingId: booking.id,
          zoomMeetingId: replacedZoomMeetingId,
          error: deleteResult.error,
        });
      }
    }

    await sendBookingConfirmation({
      bookingId: booking.id,
      cancelToken: booking.cancelToken,
      rescheduleToken: booking.rescheduleToken,
      guestEmail: booking.guestEmail,
      guestName: booking.guestName,
      hostName: eventType.team.name,
      eventTitle: eventType.title,
      companyLogoUrl: canUseBranding(host) ? host.companyLogoUrl : null,
      emailSignature: canUseBranding(host) ? host.emailSignature : null,
      confirmationEmailIntro: canUseBranding(host)
        ? host.confirmationEmailIntro
        : null,
      location: bookingLocation,
      startTime: booking.startTime,
      duration: eventType.duration,
      guestTz: booking.guestTz,
    });
    if (host.hostBookingEmailsEnabled) {
      await sendHostBookingNotification({
        hostEmail: host.email,
        hostName: host.name ?? host.username,
        guestName: booking.guestName,
        guestEmail: booking.guestEmail,
        additionalGuestEmails: booking.additionalGuestEmails,
        guestPhone: booking.guestPhone,
        eventTitle: eventType.title,
        location: bookingLocation,
        notes: booking.notes,
        startTime: booking.startTime,
        duration: eventType.duration,
        hostTz: host.timezone,
        companyLogoUrl: canUseBranding(host) ? host.companyLogoUrl : null,
        emailSignature: canUseBranding(host) ? host.emailSignature : null,
      });
    }
    await upsertBookingContact({
      userId: host.id,
      guestName: booking.guestName,
      guestEmail: booking.guestEmail,
      guestPhone: booking.guestPhone,
      eventTitle: eventType.title,
    });
    await createUserNotification({
      userId: host.id,
      type: data.rescheduleToken ? "booking_rescheduled" : "team_booking_created",
      title: data.rescheduleToken
        ? `${booking.guestName} rescheduled`
        : `New team booking from ${booking.guestName}`,
      body: `${eventType.title} on ${new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: host.timezone,
      }).format(booking.startTime)}`,
      href: `/dashboard/teams/${eventType.team.id}`,
      sourceType: "booking",
      sourceId: booking.id,
    });

    if (data.rescheduleToken && replacedStartTime && host.hostBookingEmailsEnabled) {
      await sendBookingRescheduled({
        recipientEmail: host.email,
        recipientName: host.name ?? host.username,
        guestName: booking.guestName,
        eventTitle: eventType.title,
        oldStartTime: replacedStartTime,
        newStartTime: booking.startTime,
        duration: eventType.duration,
        guestTz: booking.guestTz,
        reason: data.rescheduleReason?.trim() || null,
        companyLogoUrl: canUseBranding(host) ? host.companyLogoUrl : null,
        emailSignature: canUseBranding(host) ? host.emailSignature : null,
      });
    }

    await logAuditEvent({
      action: data.rescheduleToken ? "team_booking.rescheduled" : "team_booking.created",
      userId: host.id,
      actorId: host.id,
      teamId: eventType.team.id,
      targetType: "booking",
      targetId: booking.id,
      metadata: {
        teamEventTypeId: eventType.id,
        eventTitle: eventType.title,
        schedulingMode: eventType.schedulingMode,
        guestEmailDomain: emailDomain(booking.guestEmail),
        rescheduleReason: data.rescheduleToken
          ? data.rescheduleReason?.trim() || null
          : undefined,
        startTime: booking.startTime.toISOString(),
      },
    });

    return NextResponse.json({
      booking: {
        id: booking.id,
        accessToken: booking.cancelToken,
        startTime: booking.startTime.toISOString(),
        endTime: booking.endTime.toISOString(),
        eventTitle: eventType.title,
        hostName: eventType.team.name,
        assignedHostName: host.name ?? host.username,
        additionalGuestEmails: booking.additionalGuestEmails,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "CONFLICT") {
      return NextResponse.json(
        { error: "Sorry, that slot was just taken. Please pick another." },
        { status: 409 },
      );
    }
    if (error instanceof Error && error.message.startsWith("RESCHEDULE_")) {
      return NextResponse.json(
        { error: "This reschedule link is no longer valid." },
        { status: 400 },
      );
    }
    return NextResponse.json({ error: "Booking failed." }, { status: 500 });
  }
}

function resolveEventLocation(type: string, details: string | null) {
  const cleanDetails = details?.trim();
  if (type === "NONE") return null;
  if (type === "GOOGLE_MEET") return cleanDetails || "Google Meet";
  if (type === "ZOOM") return cleanDetails || "Zoom";
  if (type === "PHONE") return cleanDetails || "Phone call";
  return cleanDetails || "Custom location";
}

function normalizeAdditionalGuestEmails(
  emails: string[] | undefined,
  primaryEmail: string,
) {
  const primary = primaryEmail.trim().toLowerCase();
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const email of emails ?? []) {
    const clean = email.trim().toLowerCase();
    if (!clean || clean === primary || seen.has(clean)) continue;
    seen.add(clean);
    normalized.push(clean);
  }
  return normalized.slice(0, 10);
}

function formatAdditionalGuests(emails: string[]) {
  return emails.length ? [`Additional guests: ${emails.join(", ")}`] : [];
}
