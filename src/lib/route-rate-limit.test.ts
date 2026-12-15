// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { beforeEach, describe, expect, it, vi } from "vitest";

const counters = vi.hoisted(
  () =>
    new Map<
      string,
      {
        id: string;
        key: string;
        count: number;
        resetAt: Date;
      }
    >(),
);

vi.mock("@/lib/prisma", () => ({
  prisma: {
    rateLimitCounter: {
      deleteMany: vi.fn(({ where }: { where: { resetAt: { lt: Date } } }) => {
        let count = 0;
        for (const [key, counter] of counters) {
          if (counter.resetAt < where.resetAt.lt) {
            counters.delete(key);
            count += 1;
          }
        }
        return { count };
      }),
      findUnique: vi.fn(({ where }: { where: { key: string } }) => {
        return counters.get(where.key) ?? null;
      }),
      upsert: vi.fn(
        ({
          where,
          create,
          update,
        }: {
          where: { key: string };
          create: { key: string; count: number; resetAt: Date };
          update: { count: number; resetAt: Date };
        }) => {
          const existing = counters.get(where.key);
          const next = {
            id: existing?.id ?? "counter_1",
            key: where.key,
            count: existing ? update.count : create.count,
            resetAt: existing ? update.resetAt : create.resetAt,
          };
          counters.set(where.key, next);
          return next;
        },
      ),
      update: vi.fn(
        ({
          where,
          data,
        }: {
          where: { key: string };
          data: { count: { increment: number } };
        }) => {
          const existing = counters.get(where.key);
          if (!existing) throw new Error("Missing counter");
          const next = {
            ...existing,
            count: existing.count + data.count.increment,
          };
          counters.set(where.key, next);
          return { count: next.count, resetAt: next.resetAt };
        },
      ),
    },
  },
}));

import { rateLimitOrResponse } from "./route-rate-limit";

function request(ip = "203.0.113.10") {
  return new Request("https://slotly.to/api/bookings", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
  });
}

describe("route rate limiting", () => {
  beforeEach(() => {
    counters.clear();
  });

  it("allows requests until the configured limit and then returns 429", async () => {
    const options = {
      scope: "test-public-write",
      identifier: "owner:event",
      limit: 2,
      windowSeconds: 60,
    };

    await expect(rateLimitOrResponse(request(), options)).resolves.toBeNull();
    await expect(rateLimitOrResponse(request(), options)).resolves.toBeNull();

    const blocked = await rateLimitOrResponse(request(), options);
    expect(blocked?.status).toBe(429);
    expect(blocked?.headers.get("Retry-After")).toBe("60");
    expect(blocked?.headers.get("X-RateLimit-Remaining")).toBe("0");
  });

  it("tracks separate IP addresses independently", async () => {
    const options = {
      scope: "test-public-write",
      identifier: "owner:event",
      limit: 1,
      windowSeconds: 60,
    };

    await expect(rateLimitOrResponse(request("203.0.113.10"), options)).resolves.toBeNull();
    await expect(rateLimitOrResponse(request("203.0.113.11"), options)).resolves.toBeNull();
    expect(await rateLimitOrResponse(request("203.0.113.10"), options)).toHaveProperty(
      "status",
      429,
    );
  });

  it("opens a new window after the counter expires", async () => {
    const options = {
      scope: "test-public-write",
      identifier: "owner:event",
      limit: 1,
      windowSeconds: 60,
    };

    await rateLimitOrResponse(request(), options);
    const [key] = counters.keys();
    counters.set(key, {
      ...counters.get(key)!,
      count: 10,
      resetAt: new Date(Date.now() - 1000),
    });

    await expect(rateLimitOrResponse(request(), options)).resolves.toBeNull();
    expect(counters.get(key)?.count).toBe(1);
  });
});

describe("pruneExpiredRateLimitCounters", () => {
  it("deletes counters whose window ended more than 24 hours ago and keeps the rest", async () => {
    const { pruneExpiredRateLimitCounters } = await import("@/lib/route-rate-limit");
    const now = new Date("2026-12-13T12:00:00Z");
    counters.clear();
    counters.set("old", { id: "1", key: "old", count: 3, resetAt: new Date("2026-12-12T11:00:00Z") });
    counters.set("recent", { id: "2", key: "recent", count: 3, resetAt: new Date("2026-12-12T13:00:00Z") });

    expect(await pruneExpiredRateLimitCounters(now)).toEqual({ deleted: 1 });
    expect([...counters.keys()]).toEqual(["recent"]);
  });
});
