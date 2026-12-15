// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { serializeOneOffLink } from "@/lib/api-one-off-links";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

const CreateSchema = z.object({
  eventTypeId: z.string().min(1),
  label: z.string().trim().min(1).max(120),
  maxUses: z.number().int().min(1).max(20).default(1),
  expiresAt: z.string().datetime().nullable().optional(),
});

const includeEventType = {
  eventType: { select: { id: true, title: true, slug: true, duration: true } },
};

export async function GET(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const links = await prisma.oneOffLink.findMany({
    where: { userId: user.id },
    include: includeEventType,
    orderBy: { updatedAt: "desc" },
    take: 50,
  });

  return NextResponse.json({
    data: links.map(serializeOneOffLink),
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }
  if (!canUseAdvancedScheduling(user)) {
    return NextResponse.json(
      { error: "One-off links require a Standard or Team plan." },
      { status: 402 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const eventType = await prisma.eventType.findFirst({
    where: { id: parsed.data.eventTypeId, userId: user.id, active: true },
    select: { id: true },
  });
  if (!eventType) {
    return NextResponse.json(
      { error: "Pick one of your active event types." },
      { status: 400 },
    );
  }

  const link = await prisma.oneOffLink.create({
    data: {
      userId: user.id,
      eventTypeId: eventType.id,
      token: randomBytes(18).toString("hex"),
      label: parsed.data.label,
      maxUses: parsed.data.maxUses,
      expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
    },
    include: includeEventType,
  });

  return NextResponse.json({ data: serializeOneOffLink(link) }, { status: 201 });
}
