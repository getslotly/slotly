// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  OneOffLinkCreateSchema,
  serializeOneOffLink,
} from "@/lib/api-one-off-links";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const url = new URL(req.url);
  const rawLimit = url.searchParams.get("limit");
  const cursor = url.searchParams.get("cursor");
  const rawStatus = url.searchParams.get("status");
  const limit = rawLimit ? Number(rawLimit) : 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return NextResponse.json(
      { error: "Limit must be an integer between 1 and 100." },
      { status: 400 },
    );
  }
  if (rawStatus && !["ACTIVE", "DISABLED", "EXHAUSTED"].includes(rawStatus)) {
    return NextResponse.json(
      { error: "Status must be ACTIVE, DISABLED, or EXHAUSTED." },
      { status: 400 },
    );
  }
  if (cursor) {
    const cursorLink = await prisma.oneOffLink.findFirst({
      where: { id: cursor, userId: user.id },
      select: { id: true },
    });
    if (!cursorLink) {
      return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
    }
  }

  const links = await prisma.oneOffLink.findMany({
    where: {
      userId: user.id,
      ...(rawStatus ? { status: rawStatus as "ACTIVE" | "DISABLED" | "EXHAUSTED" } : {}),
    },
    include: {
      eventType: { select: { id: true, title: true, slug: true, duration: true } },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const page = links.slice(0, limit);
  const hasMore = links.length > limit;

  return NextResponse.json({
    data: page.map(serializeOneOffLink),
    pagination: {
      limit,
      hasMore,
      nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
    },
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }
  if (!canUseAdvancedScheduling(user)) {
    return NextResponse.json(
      { error: "One-off links require a Standard or Team plan." },
      { status: 402 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = OneOffLinkCreateSchema.safeParse(body);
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
    include: {
      eventType: { select: { id: true, title: true, slug: true, duration: true } },
    },
  });

  return NextResponse.json(
    { data: serializeOneOffLink(link) },
    { status: 201 },
  );
}
