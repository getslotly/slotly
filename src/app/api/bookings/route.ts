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
  sendBookingRequestReceived,
  sendBookingRescheduled,
  sendHostBookingApprovalRequest,
  sendHostBookingNotification,
} from "@/lib/email";
import { canUseBranding } from "@/lib/plans";
import {
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  fetchHostBusyBlocks,
} from "@/lib/google-calendar";
import {
  createOutlookCalendarEvent,
  deleteOutlookCalendarEvent,
  fetchOutlookBusyBlocks,
} from "@/lib/outlook-calendar";
import { createZoomMeeting, deleteZoomMeeting } from "@/lib/zoom";
import { computeAvailableSlots } from "@/lib/availability";
import { bookingLink, MARKETING_URL } from "@/lib/urls";
import { ensureDefaultWorkflowRules } from "@/lib/workflows";
import { dispatchBookingWebhook } from "@/lib/webhooks";
import { formatInTz } from "@/lib/timezone";
import {
  normalizeReferrer,
  normalizeUtmAttribution,
} from "@/lib/booking-page-analytics";
import {
  createPaymentCheckoutSession,
  hasStripeConfig,
} from "@/lib/stripe";
import { upsertBookingContact } from "@/lib/contacts";
import { createUserNotification } from "@/lib/user-notifications";
import { rateLimitOrResponse } from "@/lib/route-rate-limit";
import { smsConsentRecord } from "@/lib/sms-consent";

const BookingSchema = z.object({
  username: z.string().min(1),
  slug: z.string().min(1),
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
  oneOffToken: z.string().min(20).optional(),
  discountCode: z.string().trim().max(40).optional(),
  customAnswers: z.record(z.string(), z.string().max(1000)).optional(),
  referrer: z.string().max(500).optional(),
  utmSource: z.string().max(120).optional(),
  utmMedium: z.string().max(120).optional(),
  utmCampaign: z.string().max(120).optional(),
  utmTerm: z.string().max(120).optional(),
  utmContent: z.string().max(120).optional(),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = BookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const rateLimited = await rateLimitOrResponse(req, {
    scope: "public-booking",
    identifier: `${data.username}:${data.slug}`,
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

  const host = await prisma.user.findUnique({
    where: { username: data.username },
    include: { availability: true, dateOverrides: true },
  });
  if (!host) {
    return NextResponse.json({ error: "Host not found" }, { status: 404 });
  }
  await ensureDefaultWorkflowRules(host.id);

  const eventType = await prisma.eventType.findFirst({
    where: { userId: host.id, slug: data.slug, active: true },
    include: {
      customQuestions: { orderBy: { position: "asc" } },
      availability: true,
    },
  });
  if (!eventType) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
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

  const end = addMinutes(start, eventType.duration);
  const incomingCustomAnswers = data.customAnswers ?? {};
  const customAnswers: Record<string, string> = {};
  const location = resolveEventLocation(
    eventType.locationType,
    eventType.locationDetails,
  );
  const requiresPayment = Boolean(
    !data.rescheduleToken &&
      eventType.collectPayment &&
      eventType.paymentAmountCents,
  );
  const requiresApproval = Boolean(
    !data.rescheduleToken && eventType.requiresApproval,
  );
  const discount = resolveDiscount({
    code: data.discountCode,
    amountCents: eventType.paymentAmountCents ?? 0,
    eventType,
  });
  if (discount.error) {
    return NextResponse.json({ error: discount.error }, { status: 400 });
  }
  const amountDueCents = requiresPayment
    ? Math.max(0, (eventType.paymentAmountCents ?? 0) - discount.amountCents)
    : null;
  if (amountDueCents != null && amountDueCents > 0 && amountDueCents < 50) {
    return NextResponse.json(
      { error: "That promo code leaves an amount below the payment minimum." },
      { status: 400 },
    );
  }
  const needsStripePayment = Boolean(
    requiresPayment && amountDueCents && amountDueCents > 0,
  );
  const requiresCheckout = Boolean(needsStripePayment && !requiresApproval);
  if (needsStripePayment && !hasStripeConfig()) {
    return NextResponse.json(
      { error: "Payments are not configured for this booking page yet." },
      { status: 503 },
    );
  }
  if (
    needsStripePayment &&
    process.env.STRIPE_CONNECT_REQUIRED === "true" &&
    !canReceiveStripeTransfers(host)
  ) {
    return NextResponse.json(
      { error: "This host has not finished payment setup yet." },
      { status: 503 },
    );
  }
  for (const question of eventType.customQuestions) {
    if (!isQuestionVisible(question, eventType.customQuestions, incomingCustomAnswers)) {
      continue;
    }
    const answer = incomingCustomAnswers[question.id]?.trim() ?? "";
    if (question.required && !answer) {
      return NextResponse.json(
        { error: `Please answer: ${question.label}` },
        { status: 400 },
      );
    }
    if (answer && question.type === "SELECT") {
      const options = Array.isArray(question.options)
        ? question.options.filter((option): option is string => typeof option === "string")
        : [];
      if (!options.includes(answer)) {
        return NextResponse.json(
          { error: `Pick a valid option for: ${question.label}` },
          { status: 400 },
        );
      }
    }
    if (answer && question.type === "URL" && !isValidHttpUrl(answer)) {
      return NextResponse.json(
        { error: `Enter a valid URL for: ${question.label}` },
        { status: 400 },
      );
    }
    if (answer && question.type === "FILE" && !isSlotlyAttachmentUrl(answer)) {
      return NextResponse.json(
        { error: `Upload a valid attachment for: ${question.label}` },
        { status: 400 },
      );
    }
    if (answer) customAnswers[question.id] = answer;
  }

  const validationReplacement = data.rescheduleToken
    ? await prisma.booking.findUnique({
        where: { rescheduleToken: data.rescheduleToken },
        select: { id: true, eventTypeId: true, status: true, startTime: true },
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
    (validationReplacement.eventTypeId !== eventType.id ||
      validationReplacement.status === "CANCELLED" ||
      validationReplacement.status === "RESCHEDULED")
  ) {
    return NextResponse.json(
      { error: "This reschedule link is no longer valid." },
      { status: 400 },
    );
  }
  if (
    validationReplacement &&
    eventType.rescheduleNoticeMins > 0 &&
    validationReplacement.status === "CONFIRMED"
  ) {
    if (
      validationReplacement.startTime.getTime() - Date.now() <
        eventType.rescheduleNoticeMins * 60_000
    ) {
      return NextResponse.json(
        { error: "This booking is inside the host's reschedule cutoff." },
        { status: 400 },
      );
    }
  }

  const hostDateKey = formatInTz(start, host.timezone, "yyyy-MM-dd");
  const hostDate = new Date(`${hostDateKey}T12:00:00Z`);
  const lookFrom = addDays(hostDate, -1);
  const lookTo = addDays(hostDate, 2);
  const [bookingRows, teamEventRows, googleBusy, outlookBusy] = await Promise.all([
    prisma.booking.findMany({
      where: {
        eventType: { userId: host.id },
        status: { in: ["CONFIRMED", "PENDING", "AWAITING_PAYMENT"] },
        ...(validationReplacement ? { id: { not: validationReplacement.id } } : {}),
        startTime: { gte: lookFrom, lt: lookTo },
      },
      select: { startTime: true, endTime: true },
    }),
    prisma.teamCalendarEvent.findMany({
      where: {
        userId: host.id,
        startTime: { gte: lookFrom, lt: lookTo },
      },
      select: { startTime: true, endTime: true },
    }),
    fetchHostBusyBlocks({ userId: host.id, from: lookFrom, to: lookTo }),
    fetchOutlookBusyBlocks({ userId: host.id, from: lookFrom, to: lookTo }),
  ]);

  const availabilityWindows =
    eventType.useCustomAvailability && eventType.availability.length > 0
      ? eventType.availability.map((availability) => ({
          dayOfWeek: availability.dayOfWeek,
          startTime: availability.startTime,
          endTime: availability.endTime,
          priority: availability.priority,
          activeFrom: null,
          activeUntil: null,
        }))
      : host.availability.map((availability) => ({
          dayOfWeek: availability.dayOfWeek,
          startTime: availability.startTime,
          endTime: availability.endTime,
          priority: availability.priority,
          activeFrom: availability.activeFrom,
          activeUntil: availability.activeUntil,
        }));

  const offeredSlots = computeAvailableSlots({
    date: hostDate,
    hostTz: host.timezone,
    duration: eventType.duration,
    bufferMins: eventType.bufferMins,
    granularityMins: eventType.slotIntervalMins,
    availability: availabilityWindows,
    dateOverrides: host.dateOverrides.map((override) => ({
      date: override.date,
      unavailable: override.unavailable,
      startTime: override.startTime,
      endTime: override.endTime,
      priority: override.priority,
    })),
    bookings: [
      ...bookingRows,
      ...teamEventRows,
      ...googleBusy.map((busy) => ({
        startTime: busy.start,
        endTime: busy.end,
      })),
      ...outlookBusy.map((busy) => ({
        startTime: busy.start,
        endTime: busy.end,
      })),
    ],
  });
  const isOfferedSlot = offeredSlots.some(
    (slot) => slot.start.getTime() === start.getTime(),
  );
  if (!isOfferedSlot) {
    return NextResponse.json(
      { error: "That time is no longer available." },
      { status: 409 },
    );
  }

  try {
    const {
      booking,
      replacedGoogleEventId,
      replacedOutlookEventId,
      replacedZoomMeetingId,
      replacedStartTime,
    } =
      await prisma.$transaction(
      async (tx) => {
        const oneOffLink = data.oneOffToken
          ? await tx.oneOffLink.findUnique({
              where: { token: data.oneOffToken },
              select: {
                id: true,
                eventTypeId: true,
                status: true,
                maxUses: true,
                usedCount: true,
                expiresAt: true,
              },
            })
          : null;

        if (data.oneOffToken && !oneOffLink) {
          throw new Error("ONE_OFF_NOT_FOUND");
        }
        // Only validate the one-off link when one was supplied. (Optional chaining here
        // made `undefined !== id` true and rejected every normal booking.)
        if (oneOffLink && oneOffLink.eventTypeId !== eventType.id) {
          throw new Error("ONE_OFF_EVENT_MISMATCH");
        }
        if (oneOffLink && oneOffLink.status !== "ACTIVE") {
          throw new Error("ONE_OFF_INACTIVE");
        }
        if (oneOffLink?.expiresAt && oneOffLink.expiresAt <= new Date()) {
          throw new Error("ONE_OFF_EXPIRED");
        }
        if (oneOffLink && oneOffLink.usedCount >= oneOffLink.maxUses) {
          throw new Error("ONE_OFF_EXHAUSTED");
        }

        const replacedBooking = data.rescheduleToken
          ? await tx.booking.findUnique({
              where: { rescheduleToken: data.rescheduleToken },
              select: {
                id: true,
                eventTypeId: true,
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
        if (replacedBooking?.eventTypeId !== undefined && replacedBooking.eventTypeId !== eventType.id) {
          throw new Error("RESCHEDULE_EVENT_MISMATCH");
        }
        if (replacedBooking?.status === "CANCELLED" || replacedBooking?.status === "RESCHEDULED") {
          throw new Error("RESCHEDULE_INACTIVE");
        }
        if (replacedBooking && replacedBooking.startTime <= new Date()) {
          throw new Error("RESCHEDULE_PAST");
        }

        const overlappingBookings = await tx.booking.findMany({
          where: {
            eventType: { userId: host.id },
            status: { in: ["CONFIRMED", "PENDING", "AWAITING_PAYMENT"] },
            ...(replacedBooking ? { id: { not: replacedBooking.id } } : {}),
            startTime: { lt: end },
            endTime: { gt: start },
          },
          select: { id: true, eventTypeId: true, startTime: true, endTime: true },
        });
        const conflictsWithOtherEvents = overlappingBookings.some(
          (booking) => booking.eventTypeId !== eventType.id,
        );
        const sameEventDifferentSlot = overlappingBookings.some(
          (booking) =>
            booking.eventTypeId === eventType.id &&
            (booking.startTime.getTime() !== start.getTime() ||
              booking.endTime.getTime() !== end.getTime()),
        );
        const sameSlotCount = overlappingBookings.filter(
          (booking) =>
            booking.eventTypeId === eventType.id &&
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
        if (eventType.dailyBookingLimit) {
          const dayStart = new Date(start);
          dayStart.setUTCHours(0, 0, 0, 0);
          const dayEnd = addDays(dayStart, 2);
          const sameEventDayBookings = await tx.booking.findMany({
            where: {
              eventTypeId: eventType.id,
              status: { in: ["CONFIRMED", "PENDING", "AWAITING_PAYMENT"] },
              startTime: { gte: dayStart, lt: dayEnd },
            },
            select: { startTime: true },
          });
          const targetDateKey = formatInTz(start, host.timezone, "yyyy-MM-dd");
          const dayCount = sameEventDayBookings.filter(
            (booking) =>
              formatInTz(booking.startTime, host.timezone, "yyyy-MM-dd") ===
              targetDateKey,
          ).length;
          if (dayCount >= eventType.dailyBookingLimit) {
            throw new Error("DAILY_LIMIT");
          }
        }
        const booking = await tx.booking.create({
          data: {
            ...bookingTokens(),
            eventTypeId: eventType.id,
            status: requiresApproval ? "PENDING" : "CONFIRMED",
            guestName: data.guestName,
            guestEmail: data.guestEmail,
            additionalGuestEmails,
            guestPhone: data.guestPhone?.trim() || null,
            ...smsConsentRecord(data.smsConsent, data.guestPhone),
            guestTz: data.guestTz,
            notes: data.notes ?? null,
            customAnswers,
            location,
            paymentStatus: needsStripePayment ? "PENDING" : "NOT_REQUIRED",
            amountPaidCents: requiresPayment ? amountDueCents : null,
            paymentCurrency: requiresPayment
              ? eventType.paymentCurrency
              : null,
            discountCode: discount.code,
            discountAmountCents: discount.amountCents || null,
            referrer,
            ...utm,
            startTime: start,
            endTime: end,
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

        if (oneOffLink) {
          const nextUsedCount = oneOffLink.usedCount + 1;
          await tx.oneOffLink.update({
            where: { id: oneOffLink.id },
            data: {
              usedCount: { increment: 1 },
              status:
                nextUsedCount >= oneOffLink.maxUses ? "EXHAUSTED" : "ACTIVE",
            },
          });
        }

        const webhookBooking = await tx.booking.findUniqueOrThrow({
          where: { id: booking.id },
          include: { eventType: { include: { user: true } } },
        });

        return {
          booking: webhookBooking,
          replacedGoogleEventId: replacedBooking?.googleEventId ?? null,
          replacedOutlookEventId: replacedBooking?.outlookEventId ?? null,
          replacedZoomMeetingId: replacedBooking?.zoomMeetingId ?? null,
          replacedStartTime: replacedBooking?.startTime ?? null,
        };
      },
      { isolationLevel: "Serializable" },
    );

    if (requiresCheckout && amountDueCents) {
      const session = await createPaymentCheckoutSession({
        amountCents: amountDueCents,
        currency: eventType.paymentCurrency,
        productName: eventType.title,
        customerEmail: booking.guestEmail,
        successUrl: `${MARKETING_URL}/booking/success?id=${booking.id}&token=${booking.cancelToken}`,
        cancelUrl: bookingLink(host.username, eventType.slug),
        bookingId: booking.id,
        userId: host.id,
        connectedAccountId: canReceiveStripeTransfers(host)
          ? host.stripeConnectAccountId
          : null,
        applicationFeeAmountCents: calculateApplicationFee(amountDueCents),
      });
      if (!session.url) {
        return NextResponse.json(
          { error: "Stripe did not return a payment URL." },
          { status: 502 },
        );
      }
      await prisma.booking.update({
        where: { id: booking.id },
        data: { stripeCheckoutSessionId: session.id },
      });
      return NextResponse.json({
        booking: {
          id: booking.id,
          startTime: booking.startTime.toISOString(),
          endTime: booking.endTime.toISOString(),
          eventTitle: eventType.title,
          hostName: host.name ?? host.username,
          paymentStatus: "PENDING",
        },
        paymentUrl: session.url,
      });
    }

    if (requiresApproval) {
      await sendBookingRequestReceived({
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
        location: booking.location,
        startTime: booking.startTime,
        duration: eventType.duration,
        guestTz: booking.guestTz,
      });

      if (host.hostBookingEmailsEnabled) {
        await sendHostBookingApprovalRequest({
          bookingId: booking.id,
          approvalToken: booking.approvalToken,
          hostEmail: host.email,
          hostName: host.name ?? host.username,
          guestName: booking.guestName,
          guestEmail: booking.guestEmail,
          additionalGuestEmails: booking.additionalGuestEmails,
          guestPhone: booking.guestPhone,
          eventTitle: eventType.title,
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

      await logAuditEvent({
        action: "booking.pending_approval",
        userId: host.id,
        actorId: host.id,
        targetType: "booking",
        targetId: booking.id,
        metadata: {
          eventTypeId: eventType.id,
          eventTitle: eventType.title,
          guestEmailDomain: emailDomain(booking.guestEmail),
          startTime: booking.startTime.toISOString(),
        },
      });

      return NextResponse.json({
        booking: {
          id: booking.id,
          status: booking.status,
          startTime: booking.startTime.toISOString(),
          endTime: booking.endTime.toISOString(),
          eventTitle: eventType.title,
          hostName: host.name ?? host.username,
        },
      });
    }

    const calendarResult = await createGoogleCalendarEvent({
      userId: host.id,
      title: `${eventType.title} with ${booking.guestName}`,
      description: [
        `Booked through Slotly.`,
        ``,
        `Invitee: ${booking.guestName} <${booking.guestEmail}>`,
        ...formatAdditionalGuests(booking.additionalGuestEmails),
        booking.notes ? `Notes: ${booking.notes}` : null,
        ...formatCustomAnswers(eventType.customQuestions, customAnswers),
        ``,
        `Booking page: ${bookingLink(host.username, eventType.slug)}`,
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

    if (!calendarResult.ok && !calendarResult.skipped) {
      console.error("[booking] Google Calendar write failed", {
        bookingId: booking.id,
        error: calendarResult.error,
      });
    }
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
    }

    const outlookResult = await createOutlookCalendarEvent({
      userId: host.id,
      title: `${eventType.title} with ${booking.guestName}`,
      description: [
        `Booked through Slotly.`,
        ``,
        `Invitee: ${booking.guestName} <${booking.guestEmail}>`,
        ...formatAdditionalGuests(booking.additionalGuestEmails),
        booking.notes ? `Notes: ${booking.notes}` : null,
        ...formatCustomAnswers(eventType.customQuestions, customAnswers),
        ``,
        `Booking page: ${bookingLink(host.username, eventType.slug)}`,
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
      console.error("[booking] Outlook Calendar write failed", {
        bookingId: booking.id,
        error: outlookResult.error,
      });
    }

    if (eventType.locationType === "ZOOM") {
      const zoomResult = await createZoomMeeting({
        userId: host.id,
        title: `${eventType.title} with ${booking.guestName}`,
        agenda: [
          `Booked through Slotly.`,
          ``,
          `Invitee: ${booking.guestName} <${booking.guestEmail}>`,
          ...formatAdditionalGuests(booking.additionalGuestEmails),
          booking.notes ? `Notes: ${booking.notes}` : null,
          ...formatCustomAnswers(eventType.customQuestions, customAnswers),
          ``,
          `Booking page: ${bookingLink(host.username, eventType.slug)}`,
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
        console.error("[booking] Zoom meeting create failed", {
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
        console.error("[booking] Google Calendar reschedule cleanup failed", {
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
        console.error("[booking] Outlook Calendar reschedule cleanup failed", {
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
        console.error("[booking] Zoom reschedule cleanup failed", {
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
      type: data.rescheduleToken ? "booking_rescheduled" : "booking_created",
      title: data.rescheduleToken
        ? `${booking.guestName} rescheduled`
        : `New booking from ${booking.guestName}`,
      body: `${eventType.title} on ${new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: host.timezone,
      }).format(booking.startTime)}`,
      href: "/dashboard/bookings",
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

    if (booking.eventType) {
      await dispatchBookingWebhook(
        data.rescheduleToken ? "BOOKING_RESCHEDULED" : "BOOKING_CREATED",
        { ...booking, eventType: booking.eventType },
      );
    }

    await logAuditEvent({
      action: data.rescheduleToken ? "booking.rescheduled" : "booking.created",
      userId: host.id,
      actorId: host.id,
      targetType: "booking",
      targetId: booking.id,
      metadata: {
        eventTypeId: eventType.id,
        eventTitle: eventType.title,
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
        hostName: host.name ?? host.username,
      },
      redirectUrl: eventType.redirectAfterBookingUrl ?? null,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "CONFLICT") {
      return NextResponse.json(
        { error: "Sorry, that slot was just taken. Please pick another." },
        { status: 409 },
      );
    }
    if (err instanceof Error && err.message === "DAILY_LIMIT") {
      return NextResponse.json(
        { error: "This event has reached its booking limit for that day." },
        { status: 409 },
      );
    }
    if (err instanceof Error && err.message.startsWith("RESCHEDULE_")) {
      return NextResponse.json(
        { error: "This reschedule link is no longer valid." },
        { status: 400 },
      );
    }
    if (err instanceof Error && err.message.startsWith("ONE_OFF_")) {
      return NextResponse.json(
        { error: "This one-off booking link is no longer available." },
        { status: 400 },
      );
    }
    return NextResponse.json({ error: "Booking failed" }, { status: 500 });
  }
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

function isQuestionVisible(
  question: {
    showWhenQuestionPosition: number | null;
    showWhenAnswer: string | null;
  },
  questions: Array<{ id: string }>,
  answers: Record<string, string>,
) {
  if (question.showWhenQuestionPosition === null || !question.showWhenAnswer) {
    return true;
  }
  const dependency = questions[question.showWhenQuestionPosition];
  return Boolean(
    dependency &&
      answers[dependency.id]?.trim() === question.showWhenAnswer,
  );
}

function resolveDiscount({
  code,
  amountCents,
  eventType,
}: {
  code?: string;
  amountCents: number;
  eventType: {
    promoCode: string | null;
    promoPercentOff: number | null;
    promoAmountOffCents: number | null;
  };
}): { code: string | null; amountCents: number; error?: string } {
  const normalized = code?.trim().toUpperCase() || null;
  if (!normalized) return { code: null, amountCents: 0 };
  if (!eventType.promoCode || normalized !== eventType.promoCode.toUpperCase()) {
    return { code: null, amountCents: 0, error: "That promo code is not valid." };
  }
  if (eventType.promoPercentOff != null) {
    return {
      code: normalized,
      amountCents: Math.min(
        amountCents,
        Math.round((amountCents * eventType.promoPercentOff) / 100),
      ),
    };
  }
  if (eventType.promoAmountOffCents != null) {
    return {
      code: normalized,
      amountCents: Math.min(amountCents, eventType.promoAmountOffCents),
    };
  }
  return { code: null, amountCents: 0, error: "That promo code is not active." };
}

function resolveEventLocation(type: string, details: string | null) {
  const cleanDetails = details?.trim();
  if (type === "NONE") return null;
  if (type === "GOOGLE_MEET") return cleanDetails || "Google Meet";
  if (type === "ZOOM") return cleanDetails || "Zoom";
  if (type === "PHONE") return cleanDetails || "Phone call";
  return cleanDetails || "Custom location";
}

function canReceiveStripeTransfers(host: {
  stripeConnectAccountId?: string | null;
  stripeChargesEnabled?: boolean;
  stripePayoutsEnabled?: boolean;
}) {
  return Boolean(
    host.stripeConnectAccountId &&
      host.stripeChargesEnabled &&
      host.stripePayoutsEnabled,
  );
}

function calculateApplicationFee(amountCents: number) {
  const percent = Number(process.env.STRIPE_APPLICATION_FEE_PERCENT ?? "0");
  if (!Number.isFinite(percent) || percent <= 0) return null;
  return Math.max(0, Math.round(amountCents * (percent / 100)));
}

function isValidHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isSlotlyAttachmentUrl(value: string) {
  try {
    const url = new URL(value);
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl) return false;
    const supabaseHost = new URL(supabaseUrl).host;
    return (
      url.protocol === "https:" &&
      url.host === supabaseHost &&
      url.pathname.includes("/storage/v1/object/public/booking-attachments/")
    );
  } catch {
    return false;
  }
}
