// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { addMinutes } from "date-fns";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

const CreatePollSchema = z.object({
  title: z.string().min(1).max(140),
  description: z.string().max(500).optional(),
  eventTypeId: z.string().min(1),
  starts: z.array(z.string().datetime()).min(2).max(12),
  expiresAt: z.string().datetime().optional(),
});

export async function GET() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const polls = await prisma.meetingPoll.findMany({
    where: { userId: user.id },
    include: {
      eventType: { select: { title: true, duration: true } },
      options: { orderBy: { startTime: "asc" } },
      responses: { select: { id: true } },
      finalizedBooking: { select: { startTime: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ polls });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUseAdvancedScheduling(user)) {
    return NextResponse.json(
      { error: "Meeting polls require a Standard or Team plan." },
      { status: 402 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = CreatePollSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const eventType = await prisma.eventType.findFirst({
    where: { id: parsed.data.eventTypeId, userId: user.id, active: true },
  });
  if (!eventType) {
    return NextResponse.json(
      { error: "Pick one of your active event types." },
      { status: 400 },
    );
  }

  const starts = Array.from(
    new Set(parsed.data.starts.map((start) => new Date(start).toISOString())),
  ).map((start) => new Date(start));
  if (starts.length < 2) {
    return NextResponse.json(
      { error: "Add at least two unique time options." },
      { status: 400 },
    );
  }
  if (starts.some((start) => start.getTime() <= Date.now())) {
    return NextResponse.json(
      { error: "Poll options must be in the future." },
      { status: 400 },
    );
  }

  const poll = await prisma.meetingPoll.create({
    data: {
      userId: user.id,
      eventTypeId: eventType.id,
      title: parsed.data.title.trim(),
      description: parsed.data.description?.trim() || null,
      publicToken: randomBytes(18).toString("hex"),
      expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
      options: {
        create: starts
          .sort((a, b) => a.getTime() - b.getTime())
          .map((startTime) => ({
            startTime,
            endTime: addMinutes(startTime, eventType.duration),
          })),
      },
    },
    include: { options: true, eventType: true },
  });

  return NextResponse.json({ poll }, { status: 201 });
}
