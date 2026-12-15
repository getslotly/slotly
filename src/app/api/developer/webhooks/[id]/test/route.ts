// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { canUseDeveloperPlatform } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { sendWebhookDelivery } from "@/lib/webhook-delivery";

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
  if (!canUseDeveloperPlatform(user)) {
    return NextResponse.json(
      { error: "Developer webhooks require a Standard or Team plan." },
      { status: 402 },
    );
  }

  const { id } = await params;
  const endpoint = await prisma.webhookEndpoint.findFirst({
    where: { id, userId: user.id, active: true },
  });
  if (!endpoint) {
    return NextResponse.json({ error: "Active webhook not found" }, { status: 404 });
  }

  const eventType = endpoint.events[0] ?? "BOOKING_CREATED";
  const isPaymentEvent =
    eventType === "BOOKING_PAID" || eventType === "BOOKING_PAYMENT_REQUESTED";
  const payload = {
    id: `evt_test_${Date.now()}`,
    type: eventType,
    test: true,
    createdAt: new Date().toISOString(),
    data: {
      booking: {
        id: "booking_test",
        guestName: "Test Invitee",
        guestEmail: "test@example.com",
        guestPhone: "+15555550100",
        guestTz: user.timezone,
        notes: "Synthetic webhook test from Slotly.",
        location: "Google Meet",
        startTime: new Date(Date.now() + 60 * 60_000).toISOString(),
        endTime: new Date(Date.now() + 90 * 60_000).toISOString(),
        status:
          eventType === "BOOKING_NO_SHOW"
            ? "NO_SHOW"
            : eventType === "BOOKING_DECLINED"
              ? "CANCELLED"
              : eventType === "BOOKING_PAYMENT_REQUESTED"
                ? "AWAITING_PAYMENT"
                : "CONFIRMED",
        paymentStatus:
          eventType === "BOOKING_PAID"
            ? "PAID"
            : eventType === "BOOKING_PAYMENT_REQUESTED"
              ? "PENDING"
              : "NOT_REQUIRED",
        stripeCheckoutSessionId:
          isPaymentEvent ? "cs_test_slotly" : null,
        stripePaymentIntentId:
          eventType === "BOOKING_PAID" ? "pi_test_slotly" : null,
        amountPaidCents: isPaymentEvent ? 15000 : null,
        paymentCurrency: isPaymentEvent ? "usd" : null,
        cancelledAt:
          eventType === "BOOKING_DECLINED" ? new Date().toISOString() : null,
        createdAt: new Date().toISOString(),
      },
      eventType: {
        id: "event_type_test",
        title: "Test Meeting",
        slug: "test-meeting",
        duration: 30,
      },
      host: {
        id: user.id,
        username: user.username,
        email: user.email,
        name: user.name,
      },
    },
  };

  const delivery = await sendWebhookDelivery({
    endpointId: endpoint.id,
    endpointUrl: endpoint.url,
    endpointSecret: endpoint.secret,
    eventType,
    payload,
  });
  return NextResponse.json(
    { delivery },
    { status: delivery.success ? 200 : 502 },
  );
}
