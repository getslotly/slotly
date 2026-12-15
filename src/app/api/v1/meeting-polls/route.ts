// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomBytes } from "crypto";
import { addMinutes } from "date-fns";
import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  MeetingPollCreateSchema,
  serializeMeetingPoll,
} from "@/lib/api-meeting-polls";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

const includePollDetails = {
  eventType: { select: { id: true, title: true, slug: true, duration: true } },
  finalizedBooking: { select: { id: true, startTime: true, endTime: true } },
  options: {
    orderBy: { startTime: "asc" as const },
    include: { responses: { select: { id: true } } },
  },
  responses: {
    orderBy: { createdAt: "desc" as const },
    include: { options: { select: { id: true } } },
  },
};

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
  if (rawStatus && !["OPEN", "CLOSED", "FINALIZED"].includes(rawStatus)) {
    return NextResponse.json(
      { error: "Status must be OPEN, CLOSED, or FINALIZED." },
      { status: 400 },
    );
  }
  if (cursor) {
    const cursorPoll = await prisma.meetingPoll.findFirst({
      where: { id: cursor, userId: user.id },
      select: { id: true },
    });
    if (!cursorPoll) {
      return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
    }
  }

  const polls = await prisma.meetingPoll.findMany({
    where: {
      userId: user.id,
      ...(rawStatus ? { status: rawStatus as "OPEN" | "CLOSED" | "FINALIZED" } : {}),
    },
    include: includePollDetails,
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const page = polls.slice(0, limit);
  const hasMore = polls.length > limit;

  return NextResponse.json({
    data: page.map(serializeMeetingPoll),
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
      { error: "Meeting polls require a Standard or Team plan." },
      { status: 402 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = MeetingPollCreateSchema.safeParse(body);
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
  )
    .map((start) => new Date(start))
    .sort((a, b) => a.getTime() - b.getTime());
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
      title: parsed.data.title,
      description: parsed.data.description || null,
      publicToken: randomBytes(18).toString("hex"),
      expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
      options: {
        create: starts.map((startTime) => ({
          startTime,
          endTime: addMinutes(startTime, eventType.duration),
        })),
      },
    },
    include: includePollDetails,
  });

  return NextResponse.json(
    { data: serializeMeetingPoll(poll) },
    { status: 201 },
  );
}
