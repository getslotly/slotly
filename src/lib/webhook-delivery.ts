// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { createHmac } from "crypto";
import type { Prisma, WebhookEventType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertPublicWebhookTarget } from "@/lib/webhook-url";

export async function sendWebhookDelivery({
  endpointId,
  endpointUrl,
  endpointSecret,
  eventType,
  payload,
  attempt = 1,
  maxAttempts = 3,
  parentDeliveryId,
  scheduleRetries = true,
}: {
  endpointId: string;
  endpointUrl: string;
  endpointSecret: string;
  eventType: WebhookEventType;
  payload: Prisma.InputJsonValue;
  attempt?: number;
  maxAttempts?: number;
  parentDeliveryId?: string | null;
  scheduleRetries?: boolean;
}) {
  const body = JSON.stringify(payload);
  const signature = createHmac("sha256", endpointSecret)
    .update(body)
    .digest("hex");

  try {
    await assertPublicWebhookTarget(endpointUrl);
    const res = await fetch(endpointUrl, {
      method: "POST",
      // Redirects are not followed: a public URL could otherwise bounce the
      // request to an internal address.
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        "Slotly-Event": eventType,
        "Slotly-Signature": `sha256=${signature}`,
      },
      body,
      signal: AbortSignal.timeout(8000),
    });
    const responseBody = (await res.text()).slice(0, 1000);
    return prisma.webhookDelivery.create({
      data: {
        endpointId,
        eventType,
        payload,
        success: res.ok,
        statusCode: res.status,
        responseBody,
        attempt,
        maxAttempts,
        parentDeliveryId,
        nextAttemptAt: nextRetryAt(res.ok, attempt, maxAttempts, scheduleRetries),
      },
      select: deliverySelect,
    });
  } catch (error) {
    return prisma.webhookDelivery.create({
      data: {
        endpointId,
        eventType,
        payload,
        success: false,
        error: error instanceof Error ? error.message : "Webhook failed",
        attempt,
        maxAttempts,
        parentDeliveryId,
        nextAttemptAt: nextRetryAt(false, attempt, maxAttempts, scheduleRetries),
      },
      select: deliverySelect,
    });
  }
}

export const deliverySelect = {
  id: true,
  eventType: true,
  success: true,
  statusCode: true,
  error: true,
  attempt: true,
  maxAttempts: true,
  nextAttemptAt: true,
  createdAt: true,
} as const;

export async function processWebhookRetries({
  now = new Date(),
  limit = 25,
}: {
  now?: Date;
  limit?: number;
} = {}) {
  const dueDeliveries = await prisma.webhookDelivery.findMany({
    where: {
      success: false,
      nextAttemptAt: { lte: now },
      attempt: { lt: prisma.webhookDelivery.fields.maxAttempts },
      endpoint: { active: true },
    },
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
    include: { endpoint: true },
  });

  let retried = 0;
  let delivered = 0;
  let failed = 0;
  for (const original of dueDeliveries) {
    const locked = await prisma.webhookDelivery.updateMany({
      where: { id: original.id, nextAttemptAt: original.nextAttemptAt },
      data: { nextAttemptAt: null },
    });
    if (locked.count === 0) continue;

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
    retried += 1;
    if (delivery.success) delivered += 1;
    else failed += 1;
  }

  return { scanned: dueDeliveries.length, retried, delivered, failed };
}

function nextRetryAt(
  success: boolean,
  attempt: number,
  maxAttempts: number,
  scheduleRetries: boolean,
) {
  if (success || !scheduleRetries || attempt >= maxAttempts) return null;
  const delayMinutes = [1, 5, 15][Math.max(0, attempt - 1)] ?? 30;
  return new Date(Date.now() + delayMinutes * 60_000);
}
