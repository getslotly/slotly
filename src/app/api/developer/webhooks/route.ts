// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit-log";
import { canUseDeveloperPlatform } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { webhookUrlError } from "@/lib/webhook-url";

const EventSchema = z.enum([
  "BOOKING_CREATED",
  "BOOKING_APPROVED",
  "BOOKING_DECLINED",
  "BOOKING_PAYMENT_REQUESTED",
  "BOOKING_PAID",
  "BOOKING_CANCELLED",
  "BOOKING_RESCHEDULED",
  "BOOKING_NO_SHOW",
]);

const CreateSchema = z.object({
  url: z.string().url().max(500),
  events: z.array(EventSchema).min(1).max(8),
});

export async function GET() {
  try {
    const user = await requireUser();
    if (!canUseDeveloperPlatform(user)) {
      return NextResponse.json(
        { error: "Developer webhooks require a Standard or Team plan." },
        { status: 402 },
      );
    }
    const endpoints = await prisma.webhookEndpoint.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        deliveries: {
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            eventType: true,
            success: true,
            statusCode: true,
            error: true,
            createdAt: true,
          },
        },
      },
    });
    return NextResponse.json({
      endpoints: endpoints.map((endpoint) => ({
        id: endpoint.id,
        url: endpoint.url,
        events: endpoint.events,
        active: endpoint.active,
        createdAt: endpoint.createdAt,
        deliveries: endpoint.deliveries,
      })),
    });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function POST(req: Request) {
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

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid webhook." },
      { status: 400 },
    );
  }

  const urlError = webhookUrlError(parsed.data.url);
  if (urlError) {
    return NextResponse.json({ error: urlError }, { status: 400 });
  }

  const secret = `whsec_${randomBytes(24).toString("base64url")}`;
  const endpoint = await prisma.webhookEndpoint.create({
    data: {
      userId: user.id,
      url: parsed.data.url,
      events: parsed.data.events,
      secret,
    },
    select: {
      id: true,
      url: true,
      events: true,
      active: true,
      createdAt: true,
    },
  });

  await logAuditEvent({
    action: "webhook.created",
    userId: user.id,
    actorId: user.id,
    targetType: "webhook",
    targetId: endpoint.id,
    metadata: { url: endpoint.url, events: endpoint.events },
  });

  return NextResponse.json(
    { endpoint: { ...endpoint, secret } },
    { status: 201 },
  );
}
