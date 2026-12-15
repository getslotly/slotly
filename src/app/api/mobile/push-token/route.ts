// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";

const PushTokenSchema = z.object({
  token: z.string().trim().min(20).max(300),
  platform: z.enum(["ios", "android", "web"]).default("ios"),
  deviceName: z.string().trim().max(120).optional(),
  enabled: z.boolean().default(true),
});

export async function POST(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = PushTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid push token input." }, { status: 400 });
  }

  const token = await prisma.mobilePushToken.upsert({
    where: { token: parsed.data.token },
    create: {
      userId: user.id,
      token: parsed.data.token,
      platform: parsed.data.platform,
      deviceName: parsed.data.deviceName || null,
      enabled: parsed.data.enabled,
    },
    update: {
      userId: user.id,
      platform: parsed.data.platform,
      deviceName: parsed.data.deviceName || null,
      enabled: parsed.data.enabled,
      lastSeenAt: new Date(),
    },
    select: {
      id: true,
      enabled: true,
      platform: true,
      lastSeenAt: true,
    },
  });

  return NextResponse.json({
    data: {
      id: token.id,
      enabled: token.enabled,
      platform: token.platform,
      lastSeenAt: token.lastSeenAt.toISOString(),
    },
  });
}
