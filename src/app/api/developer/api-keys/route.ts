// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  apiKeyPrefix,
  createApiKeyToken,
  hashApiKey,
} from "@/lib/api-keys";
import { logAuditEvent } from "@/lib/audit-log";
import { canUseDeveloperPlatform } from "@/lib/plans";

const CreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export async function GET() {
  try {
    const user = await requireUser();
    if (!canUseDeveloperPlatform(user)) {
      return NextResponse.json(
        { error: "Developer API access requires a Standard or Team plan." },
        { status: 402 },
      );
    }
    const keys = await prisma.apiKey.findMany({
      where: { userId: user.id, revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ keys });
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
      { error: "Developer API access requires a Standard or Team plan." },
      { status: 402 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid key name." }, { status: 400 });
  }

  const token = createApiKeyToken();
  const key = await prisma.apiKey.create({
    data: {
      userId: user.id,
      name: parsed.data.name,
      keyHash: hashApiKey(token),
      keyPrefix: apiKeyPrefix(token),
    },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      createdAt: true,
    },
  });

  await logAuditEvent({
    action: "api_key.created",
    userId: user.id,
    actorId: user.id,
    targetType: "api_key",
    targetId: key.id,
    metadata: { name: key.name, keyPrefix: key.keyPrefix },
  });

  return NextResponse.json({ key: { ...key, token } }, { status: 201 });
}
