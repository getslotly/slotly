// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse, type NextRequest } from "next/server";

type RateLimitRule = {
  key: string;
  pattern: RegExp;
  methods?: string[];
  limit: number;
  windowMs: number;
};

const RULES: RateLimitRule[] = [
  {
    key: "booking-write",
    pattern: /^\/api\/(?:bookings|team-bookings)\/?$/,
    methods: ["POST"],
    limit: 20,
    windowMs: 10 * 60_000,
  },
  {
    key: "booking-read",
    pattern: /^\/api\/(?:slots(?:\/week)?|team-slots\/week)\/?$/,
    methods: ["GET"],
    limit: 180,
    windowMs: 10 * 60_000,
  },
  {
    key: "data-export",
    pattern: /^\/api\/(?:account\/(?:export|audit-logs\/export)|bookings\/export|people\/export|teams\/[^/]+\/bookings\/export)\/?$/,
    methods: ["GET"],
    limit: 20,
    windowMs: 10 * 60_000,
  },
  {
    key: "attachment-upload",
    pattern: /^\/api\/booking-attachments\/?$/,
    methods: ["POST"],
    limit: 30,
    windowMs: 10 * 60_000,
  },
  {
    key: "api-v1",
    pattern: /^\/api\/v1(?:\/|$)/,
    limit: 300,
    windowMs: 10 * 60_000,
  },
  {
    key: "developer",
    pattern: /^\/api\/developer(?:\/|$)/,
    limit: 120,
    windowMs: 10 * 60_000,
  },
  {
    key: "account-write",
    pattern: /^\/api\/(?:account|users\/me|teams|people|routing-forms|meeting-polls|one-off-links|event-types|availability)(?:\/|$)/,
    methods: ["POST", "PUT", "PATCH", "DELETE"],
    limit: 90,
    windowMs: 10 * 60_000,
  },
];

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets =
  (globalThis as typeof globalThis & {
    __slotlyRateLimitBuckets?: Map<string, Bucket>;
  }).__slotlyRateLimitBuckets ?? new Map<string, Bucket>();

(globalThis as typeof globalThis & {
  __slotlyRateLimitBuckets?: Map<string, Bucket>;
}).__slotlyRateLimitBuckets = buckets;

export async function enforceRateLimit(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const method = request.method.toUpperCase();
  const rule = RULES.find(
    (item) =>
      item.pattern.test(pathname) &&
      (!item.methods || item.methods.includes(method)),
  );
  if (!rule) return null;

  const now = Date.now();
  const ip = getClientIp(request);
  const key = `${rule.key}:${ip}`;
  const durableBucket = await incrementDurableBucket({
    key,
    windowMs: rule.windowMs,
  });

  if (durableBucket) {
    const remaining = Math.max(rule.limit - durableBucket.count, 0);
    if (durableBucket.count > rule.limit) {
      return NextResponse.json(
        {
          error: "Too many requests. Please wait a moment and try again.",
        },
        {
          status: 429,
          headers: rateLimitHeaders(rule.limit, remaining, durableBucket.resetAt),
        },
      );
    }

    return {
      limit: rule.limit,
      remaining,
      resetAt: durableBucket.resetAt,
    };
  }

  sweepExpiredBuckets(now);
  const current = buckets.get(key);
  const bucket =
    current && current.resetAt > now
      ? current
      : { count: 0, resetAt: now + rule.windowMs };
  bucket.count += 1;
  buckets.set(key, bucket);

  const remaining = Math.max(rule.limit - bucket.count, 0);
  if (bucket.count > rule.limit) {
    return NextResponse.json(
      {
        error: "Too many requests. Please wait a moment and try again.",
      },
      {
        status: 429,
        headers: rateLimitHeaders(rule.limit, remaining, bucket.resetAt),
      },
    );
  }

  return {
    limit: rule.limit,
    remaining,
    resetAt: bucket.resetAt,
  };
}

// In-memory fallback (no Upstash): drop IP-keyed buckets once their window has passed,
// at most once a minute, so the map never keeps addresses longer than needed.
let lastSweep = 0;
function sweepExpiredBuckets(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [bucketKey, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(bucketKey);
  }
}

export function attachRateLimitHeaders(
  response: NextResponse,
  result: {
    limit: number;
    remaining: number;
    resetAt: number;
  },
) {
  for (const [key, value] of Object.entries(
    rateLimitHeaders(result.limit, result.remaining, result.resetAt),
  )) {
    response.headers.set(key, value);
  }
  return response;
}

function rateLimitHeaders(limit: number, remaining: number, resetAt: number) {
  return {
    "X-RateLimit-Limit": String(limit),
    "X-RateLimit-Remaining": String(remaining),
    "X-RateLimit-Reset": String(Math.ceil(resetAt / 1000)),
  };
}

function getClientIp(request: NextRequest) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  return (
    forwardedFor?.split(",")[0]?.trim() ||
    realIp?.trim() ||
    "unknown"
  );
}

async function incrementDurableBucket({
  key,
  windowMs,
}: {
  key: string;
  windowMs: number;
}) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const redisKey = `slotly:rate-limit:${key}`;
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["PEXPIRE", redisKey, String(windowMs)],
        ["PTTL", redisKey],
      ]),
      cache: "no-store",
    });
    if (!res.ok) return null;

    const data = (await res.json()) as Array<{ result?: unknown }>;
    const count = Number(data[0]?.result);
    const ttl = Number(data[2]?.result);
    if (!Number.isFinite(count) || !Number.isFinite(ttl) || ttl < 0) return null;

    return {
      count,
      resetAt: Date.now() + ttl,
    };
  } catch {
    return null;
  }
}
