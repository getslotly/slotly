// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { createHash, randomBytes } from "crypto";
import { canUseDeveloperPlatform } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

const KEY_PREFIX = "sk_slotly_";

export function createApiKeyToken() {
  return `${KEY_PREFIX}${randomBytes(24).toString("base64url")}`;
}

export function hashApiKey(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function apiKeyPrefix(token: string) {
  return token.slice(0, 18);
}

export async function requireApiUser(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error("UNAUTHORIZED");

  const keyHash = hashApiKey(match[1]);
  const apiKey = await prisma.apiKey.findUnique({
    where: { keyHash },
    include: { user: true },
  });
  if (!apiKey || apiKey.revokedAt) throw new Error("UNAUTHORIZED");
  if (!canUseDeveloperPlatform(apiKey.user)) throw new Error("PLAN_REQUIRED");

  const limit = Number(process.env.API_RATE_LIMIT_PER_MINUTE ?? 120);
  const windowStart = new Date(Date.now() - 60_000);
  const recentRequests = await prisma.apiUsageLog.count({
    where: { apiKeyId: apiKey.id, createdAt: { gte: windowStart } },
  });
  if (Number.isFinite(limit) && limit > 0 && recentRequests >= limit) {
    throw new Error("RATE_LIMITED");
  }

  const path = new URL(req.url).pathname;
  await prisma.$transaction([
    prisma.apiKey.update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() },
    }),
    prisma.apiUsageLog.create({
      data: {
        apiKeyId: apiKey.id,
        userId: apiKey.userId,
        method: req.method,
        path,
      },
    }),
  ]);

  return apiKey.user;
}

export function apiAuthErrorResponse(error: unknown) {
  if (error instanceof Error && error.message === "RATE_LIMITED") {
    return Response.json(
      { error: "API rate limit exceeded. Try again in a minute." },
      {
        status: 429,
        headers: { "Retry-After": "60" },
      },
    );
  }
  if (error instanceof Error && error.message === "PLAN_REQUIRED") {
    return Response.json(
      { error: "API access requires a Standard or Team plan." },
      { status: 402 },
    );
  }
  return Response.json({ error: "Unauthorized" }, { status: 401 });
}
