// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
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
  const original = await prisma.webhookDelivery.findFirst({
    where: { id, endpoint: { userId: user.id } },
    include: { endpoint: true },
  });
  if (!original) {
    return NextResponse.json({ error: "Delivery not found." }, { status: 404 });
  }
  if (!original.endpoint.active) {
    return NextResponse.json(
      { error: "Webhook endpoint is disabled." },
      { status: 400 },
    );
  }

  const delivery = await sendWebhookDelivery({
    endpointId: original.endpointId,
    endpointUrl: original.endpoint.url,
    endpointSecret: original.endpoint.secret,
    eventType: original.eventType,
    payload: original.payload as Prisma.InputJsonValue,
    attempt: original.attempt + 1,
    maxAttempts: original.maxAttempts,
    parentDeliveryId: original.parentDeliveryId ?? original.id,
  });
  await prisma.webhookDelivery.update({
    where: { id: original.id },
    data: { nextAttemptAt: null },
  });

  return NextResponse.json(
    { delivery },
    { status: delivery.success ? 200 : 502 },
  );
}
