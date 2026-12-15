// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import { fulfillSoloBooking } from "@/lib/booking-fulfillment";
import {
  sendBookingPaymentRequest,
  sendBookingRequestDeclined,
} from "@/lib/email";
import { canUseBranding } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import {
  createPaymentCheckoutSession,
  hasStripeConfig,
} from "@/lib/stripe";
import { bookingLink, MARKETING_URL } from "@/lib/urls";
import { createUserNotification } from "@/lib/user-notifications";
import { dispatchBookingWebhook } from "@/lib/webhooks";

export class BookingApprovalError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

type ApprovalAction = "approve" | "decline";
type ApprovalSource = "dashboard" | "api_v1" | "email_token";

export async function resolvePendingBookingApproval({
  bookingId,
  userId,
  actorId,
  action,
  reason,
  source,
}: {
  bookingId: string;
  userId: string;
  actorId: string;
  action: ApprovalAction;
  reason?: string | null;
  source: ApprovalSource;
}) {
  const booking = await prisma.booking.findFirst({
    where: {
      id: bookingId,
      eventType: { userId },
    },
    include: { eventType: { include: { user: true } } },
  });
  if (!booking?.eventType) {
    throw new BookingApprovalError("Booking not found.", 404);
  }
  if (booking.status !== "PENDING") {
    throw new BookingApprovalError(
      "Only pending bookings can be approved or declined.",
      400,
    );
  }

  if (action === "decline") {
    const declineReason = reason?.trim() || "Declined by host";
    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        cancellationReason: declineReason,
        cancelledAt: new Date(),
      },
      include: { eventType: { include: { user: true } } },
    });
    const host = booking.eventType.user;

    await Promise.all([
      sendBookingRequestDeclined({
        guestEmail: booking.guestEmail,
        guestName: booking.guestName,
        hostName: host.name ?? host.username,
        eventTitle: booking.eventType.title,
        startTime: booking.startTime,
        duration: booking.eventType.duration,
        guestTz: booking.guestTz,
        reason: declineReason,
        companyLogoUrl: canUseBranding(host) ? host.companyLogoUrl : null,
        emailSignature: canUseBranding(host) ? host.emailSignature : null,
      }),
      dispatchBookingWebhook("BOOKING_CANCELLED", {
        ...updated,
        eventType: booking.eventType,
      }),
      dispatchBookingWebhook("BOOKING_DECLINED", {
        ...updated,
        eventType: booking.eventType,
      }),
    ]);

    await logAuditEvent({
      action: "booking.declined",
      userId,
      actorId,
      targetType: "booking",
      targetId: booking.id,
      metadata: {
        source,
        eventTypeId: booking.eventType.id,
        eventTitle: booking.eventType.title,
        guestEmailDomain: emailDomain(booking.guestEmail),
        startTime: booking.startTime.toISOString(),
      },
    });

    await createUserNotification({
      userId,
      type: "booking_declined",
      title: `${booking.guestName} request declined`,
      body: `${booking.eventType.title} on ${formatNotificationDate(
        booking.startTime,
        booking.eventType.user.timezone,
      )}`,
      href: "/dashboard/bookings",
      sourceType: "booking",
      sourceId: booking.id,
    });

    return updated;
  }

  const overlappingBookings = await prisma.booking.findMany({
    where: {
      id: { not: booking.id },
      eventType: { userId },
      status: { in: ["CONFIRMED", "AWAITING_PAYMENT"] },
      startTime: { lt: booking.endTime },
      endTime: { gt: booking.startTime },
    },
    select: { eventTypeId: true, startTime: true, endTime: true },
  });
  const conflictsWithOtherEvents = overlappingBookings.some(
    (row) => row.eventTypeId !== booking.eventTypeId,
  );
  const sameEventDifferentSlot = overlappingBookings.some(
    (row) =>
      row.eventTypeId === booking.eventTypeId &&
      (row.startTime.getTime() !== booking.startTime.getTime() ||
        row.endTime.getTime() !== booking.endTime.getTime()),
  );
  const sameSlotCount = overlappingBookings.filter(
    (row) =>
      row.eventTypeId === booking.eventTypeId &&
      row.startTime.getTime() === booking.startTime.getTime() &&
      row.endTime.getTime() === booking.endTime.getTime(),
  ).length;
  if (
    conflictsWithOtherEvents ||
    sameEventDifferentSlot ||
    sameSlotCount >= booking.eventType.capacity
  ) {
    throw new BookingApprovalError("That time is no longer available.", 409);
  }

  const needsPayment =
    booking.paymentStatus === "PENDING" &&
    booking.amountPaidCents != null &&
    booking.amountPaidCents > 0;
  if (needsPayment) {
    if (!hasStripeConfig()) {
      throw new BookingApprovalError("Payments are not configured yet.", 503);
    }
    const host = booking.eventType.user;
    const session = await createPaymentCheckoutSession({
      amountCents: booking.amountPaidCents ?? 0,
      currency: booking.paymentCurrency ?? booking.eventType.paymentCurrency,
      productName: booking.eventType.title,
      customerEmail: booking.guestEmail,
      successUrl: `${MARKETING_URL}/booking/success?id=${booking.id}&token=${booking.cancelToken}`,
      cancelUrl: bookingLink(host.username, booking.eventType.slug),
      bookingId: booking.id,
      userId: host.id,
      connectedAccountId: canReceiveStripeTransfers(host)
        ? host.stripeConnectAccountId
        : null,
      applicationFeeAmountCents: calculateApplicationFee(
        booking.amountPaidCents ?? 0,
      ),
    });
    if (!session.url) {
      throw new BookingApprovalError("Stripe did not return a payment URL.", 502);
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: "AWAITING_PAYMENT",
        stripeCheckoutSessionId: session.id,
      },
      include: { eventType: { include: { user: true } } },
    });
    if (!updated.eventType) {
      throw new BookingApprovalError("Booking event type not found.", 404);
    }

    await Promise.all([
      sendBookingPaymentRequest({
        guestEmail: booking.guestEmail,
        guestName: booking.guestName,
        hostName: host.name ?? host.username,
        eventTitle: booking.eventType.title,
        startTime: booking.startTime,
        duration: booking.eventType.duration,
        guestTz: booking.guestTz,
        amountCents: booking.amountPaidCents ?? 0,
        currency: booking.paymentCurrency ?? booking.eventType.paymentCurrency,
        checkoutUrl: session.url,
        companyLogoUrl: canUseBranding(host) ? host.companyLogoUrl : null,
        emailSignature: canUseBranding(host) ? host.emailSignature : null,
      }),
      dispatchBookingWebhook("BOOKING_APPROVED", {
        ...updated,
        eventType: updated.eventType,
      }),
      dispatchBookingWebhook("BOOKING_PAYMENT_REQUESTED", {
        ...updated,
        eventType: updated.eventType,
      }),
      logAuditEvent({
        action: "booking.approved_payment_requested",
        userId,
        actorId,
        targetType: "booking",
        targetId: booking.id,
        metadata: {
          source,
          eventTypeId: booking.eventType.id,
          eventTitle: booking.eventType.title,
          guestEmailDomain: emailDomain(booking.guestEmail),
          startTime: booking.startTime.toISOString(),
          amountCents: booking.amountPaidCents,
        },
      }),
    ]);

    await createUserNotification({
      userId,
      type: "booking_payment_requested",
      title: `Payment requested from ${booking.guestName}`,
      body: `${booking.eventType.title} on ${formatNotificationDate(
        booking.startTime,
        host.timezone,
      )}`,
      href: "/dashboard/bookings",
      sourceType: "booking",
      sourceId: booking.id,
    });

    return updated;
  }

  const updated = await prisma.booking.update({
    where: { id: booking.id },
    data: { status: "CONFIRMED" },
    include: { eventType: { include: { user: true } } },
  });
  if (!updated.eventType) {
    throw new BookingApprovalError("Booking event type not found.", 404);
  }
  await dispatchBookingWebhook("BOOKING_APPROVED", {
    ...updated,
    eventType: updated.eventType,
  });
  await fulfillSoloBooking(updated.id);
  await logAuditEvent({
    action: "booking.approved",
    userId,
    actorId,
    targetType: "booking",
    targetId: booking.id,
    metadata: {
      source,
      eventTypeId: booking.eventType.id,
      eventTitle: booking.eventType.title,
      guestEmailDomain: emailDomain(booking.guestEmail),
      startTime: booking.startTime.toISOString(),
    },
  });

  await createUserNotification({
    userId,
    type: "booking_approved",
    title: `${booking.guestName} request approved`,
    body: `${booking.eventType.title} on ${formatNotificationDate(
      booking.startTime,
      booking.eventType.user.timezone,
    )}`,
    href: "/dashboard/bookings",
    sourceType: "booking",
    sourceId: booking.id,
  });

  return updated;
}

function formatNotificationDate(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(date);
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

export async function resolvePendingBookingApprovalByToken({
  token,
  action,
  reason,
}: {
  token: string;
  action: ApprovalAction;
  reason?: string | null;
}) {
  const booking = await prisma.booking.findUnique({
    where: { approvalToken: token },
    include: { eventType: { select: { userId: true } } },
  });
  if (!booking?.eventType) {
    throw new BookingApprovalError("Booking request not found.", 404);
  }

  return resolvePendingBookingApproval({
    bookingId: booking.id,
    userId: booking.eventType.userId,
    actorId: booking.eventType.userId,
    action,
    reason,
    source: "email_token",
  });
}
