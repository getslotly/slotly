// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type RateLimitOptions = {
  scope: string;
  identifier?: string | null;
  limit: number;
  windowSeconds: number;
};

type RateLimitResult =
  | {
      ok: true;
      limit: number;
      remaining: number;
      resetAt: Date;
    }
  | {
      ok: false;
      limit: number;
      remaining: 0;
      resetAt: Date;
      retryAfter: number;
    };

export async function rateLimitOrResponse(
  req: Request,
  options: RateLimitOptions,
) {
  const result = await checkRateLimit({
    ...options,
    identifier: [options.identifier ?? "global", getClientIp(req)].join(":"),
  });

  if (result.ok) return null;

  return NextResponse.json(
    { error: "Too many requests. Please wait a moment and try again." },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfter),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": result.resetAt.toISOString(),
      },
    },
  );
}

async function checkRateLimit(
  options: RateLimitOptions,
  retryOnConflict = true,
): Promise<RateLimitResult> {
  const now = new Date();
  const key = buildRateLimitKey(options.scope, options.identifier ?? "global");
  const existing = await prisma.rateLimitCounter.findUnique({ where: { key } });
  const nextResetAt = new Date(now.getTime() + options.windowSeconds * 1000);

  if (!existing || existing.resetAt <= now) {
    try {
      await prisma.rateLimitCounter.upsert({
        where: { key },
        create: { key, count: 1, resetAt: nextResetAt },
        update: { count: 1, resetAt: nextResetAt },
      });
      return {
        ok: true,
        limit: options.limit,
        remaining: Math.max(0, options.limit - 1),
        resetAt: nextResetAt,
      };
    } catch (error) {
      if (retryOnConflict && isUniqueConflict(error)) {
        return checkRateLimit(options, false);
      }
      throw error;
    }
  }

  if (existing.count >= options.limit) {
    return {
      ok: false,
      limit: options.limit,
      remaining: 0,
      resetAt: existing.resetAt,
      retryAfter: secondsUntil(existing.resetAt),
    };
  }

  const updated = await prisma.rateLimitCounter.update({
    where: { key },
    data: { count: { increment: 1 } },
    select: { count: true, resetAt: true },
  });

  return {
    ok: true,
    limit: options.limit,
    remaining: Math.max(0, options.limit - updated.count),
    resetAt: updated.resetAt,
  };
}

function getClientIp(req: Request) {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0]?.trim() || "unknown";

  return (
    req.headers.get("x-real-ip") ??
    req.headers.get("cf-connecting-ip") ??
    "unknown"
  );
}

function buildRateLimitKey(scope: string, identifier: string) {
  const hash = createHash("sha256").update(identifier).digest("hex");
  return `${scope}:${hash}`;
}

function secondsUntil(resetAt: Date) {
  return Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000));
}

function isUniqueConflict(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/**
 * Rate-limit counters are keyed by IP address (or user ID). They are needed only for their
 * window (10 minutes at most), so the daily retention job deletes any whose window ended
 * more than RATE_LIMIT_RETENTION_HOURS ago.
 */
export const RATE_LIMIT_RETENTION_HOURS = 24;

export async function pruneExpiredRateLimitCounters(now = new Date()) {
  const cutoff = new Date(now.getTime() - RATE_LIMIT_RETENTION_HOURS * 60 * 60 * 1000);
  const result = await prisma.rateLimitCounter.deleteMany({ where: { resetAt: { lt: cutoff } } });
  return { deleted: result.count };
}
