// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DeveloperPlatformManager } from "@/components/dashboard/developer/developer-platform-manager";
import { BOOKING_URL } from "@/lib/urls";

export const metadata = { title: "Developer" };

export default async function DeveloperPage() {
  const user = await requireUser();
  const usageSince = new Date(Date.now() - 30 * 24 * 60 * 60_000);
  const now = new Date();
  const [keys, endpoints, usageLogs, failedLast30Days, dueRetries, exhausted, recentFailures] =
    await Promise.all([
    prisma.apiKey.findMany({
      where: { userId: user.id, revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        createdAt: true,
      },
    }),
    prisma.webhookEndpoint.findMany({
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
            attempt: true,
            maxAttempts: true,
            nextAttemptAt: true,
            createdAt: true,
          },
        },
      },
    }),
    prisma.apiUsageLog.findMany({
      where: { userId: user.id, createdAt: { gte: usageSince } },
      orderBy: { createdAt: "desc" },
      take: 1000,
      select: {
        path: true,
        method: true,
        createdAt: true,
        apiKey: { select: { name: true, keyPrefix: true } },
      },
    }),
    prisma.webhookDelivery.count({
      where: {
        success: false,
        createdAt: { gte: usageSince },
        endpoint: { userId: user.id },
      },
    }),
    prisma.webhookDelivery.count({
      where: {
        success: false,
        nextAttemptAt: { lte: now },
        endpoint: { userId: user.id, active: true },
      },
    }),
    prisma.webhookDelivery.count({
      where: {
        success: false,
        nextAttemptAt: null,
        endpoint: { userId: user.id },
      },
    }),
    prisma.webhookDelivery.findMany({
      where: {
        success: false,
        endpoint: { userId: user.id },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        endpointId: true,
        eventType: true,
        statusCode: true,
        error: true,
        attempt: true,
        maxAttempts: true,
        nextAttemptAt: true,
        createdAt: true,
        endpoint: { select: { url: true } },
      },
    }),
  ]);
  const usageByPath = Array.from(
    usageLogs.reduce((map, log) => {
      const key = `${log.method} ${log.path}`;
      const current = map.get(key) ?? {
        path: log.path,
        method: log.method,
        count: 0,
        lastUsedAt: log.createdAt,
      };
      current.count += 1;
      if (log.createdAt > current.lastUsedAt) current.lastUsedAt = log.createdAt;
      map.set(key, current);
      return map;
    }, new Map<string, { path: string; method: string; count: number; lastUsedAt: Date }>()),
  )
    .map(([, value]) => value)
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Developer</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          API keys, webhook endpoints, and integration tools for Slotly.
        </p>
      </div>

      <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
        <h2 className="text-base font-semibold tracking-tight">API v1</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Send API keys as Bearer tokens. Responses are scoped to your Slotly
          account.
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <code className="block overflow-x-auto rounded-lg bg-[#F8FBFF] p-3 text-xs text-slate-700">
            GET {BOOKING_URL}/api/v1/bookings
          </code>
          <code className="block overflow-x-auto rounded-lg bg-[#F8FBFF] p-3 text-xs text-slate-700">
            GET {BOOKING_URL}/api/v1/event-types
          </code>
        </div>
      </section>

      <DeveloperPlatformManager
        initialKeys={keys}
        initialEndpoints={endpoints.map((endpoint) => ({
          id: endpoint.id,
          url: endpoint.url,
          events: endpoint.events,
          active: endpoint.active,
          createdAt: endpoint.createdAt,
          deliveries: endpoint.deliveries,
        }))}
        usageSummary={{
          totalRequests: usageLogs.length,
          since: usageSince,
          topEndpoints: usageByPath,
          rateLimitPerMinute: Number(process.env.API_RATE_LIMIT_PER_MINUTE ?? 120),
        }}
        webhookOps={{
          failedLast30Days,
          dueRetries,
          exhausted,
          recentFailures: recentFailures.map((delivery) => ({
            id: delivery.id,
            endpointId: delivery.endpointId,
            endpointUrl: delivery.endpoint.url,
            eventType: delivery.eventType,
            statusCode: delivery.statusCode,
            error: delivery.error,
            attempt: delivery.attempt,
            maxAttempts: delivery.maxAttempts,
            nextAttemptAt: delivery.nextAttemptAt,
            createdAt: delivery.createdAt,
          })),
        }}
      />
    </div>
  );
}
