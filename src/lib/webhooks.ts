// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Booking, EventType, User, WebhookEventType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendWebhookDelivery } from "@/lib/webhook-delivery";

type BookingWithEvent = Booking & {
  eventType: EventType & { user: User };
};

export async function dispatchBookingWebhook(
  eventType: WebhookEventType,
  booking: BookingWithEvent,
) {
  const endpoints = await prisma.webhookEndpoint.findMany({
    where: {
      userId: booking.eventType.userId,
      active: true,
      events: { has: eventType },
    },
  });
  if (endpoints.length === 0) return;

  const payload = {
    id: `evt_${booking.id}_${eventType.toLowerCase()}`,
    type: eventType,
    createdAt: new Date().toISOString(),
    data: {
      booking: serializeBooking(booking),
      eventType: {
        id: booking.eventType.id,
        title: booking.eventType.title,
        slug: booking.eventType.slug,
        duration: booking.eventType.duration,
      },
      host: {
        id: booking.eventType.user.id,
        username: booking.eventType.user.username,
        email: booking.eventType.user.email,
        name: booking.eventType.user.name,
      },
    },
  };

  await Promise.all(
    endpoints.map(async (endpoint) => {
      await sendWebhookDelivery({
        endpointId: endpoint.id,
        endpointUrl: endpoint.url,
        endpointSecret: endpoint.secret,
        eventType,
        payload,
      });
    }),
  );
}

function serializeBooking(booking: Booking) {
  return {
    id: booking.id,
    guestName: booking.guestName,
    guestEmail: booking.guestEmail,
    additionalGuestEmails: booking.additionalGuestEmails,
    guestPhone: booking.guestPhone,
    guestTz: booking.guestTz,
    notes: booking.notes,
    location: booking.location,
    startTime: booking.startTime.toISOString(),
    endTime: booking.endTime.toISOString(),
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    stripeCheckoutSessionId: booking.stripeCheckoutSessionId,
    stripePaymentIntentId: booking.stripePaymentIntentId,
    amountPaidCents: booking.amountPaidCents,
    paymentCurrency: booking.paymentCurrency,
    cancelledAt: booking.cancelledAt?.toISOString() ?? null,
    createdAt: booking.createdAt.toISOString(),
  };
}
