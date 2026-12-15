// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomBytes } from "crypto";
import { addMinutes } from "date-fns";
import { NextResponse } from "next/server";
import { MeetingPollCreateSchema, serializeMeetingPoll } from "@/lib/api-meeting-polls";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

const pollInclude = {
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
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const polls = await prisma.meetingPoll.findMany({
    where: { userId: user.id },
    include: pollInclude,
    orderBy: { updatedAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ data: polls.map(serializeMeetingPoll) });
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
    select: { id: true, duration: true },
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
  if (starts.some((start) => !isThirtyMinuteIncrement(start))) {
    return NextResponse.json(
      { error: "Poll options must use 30-minute increments." },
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
    include: pollInclude,
  });

  return NextResponse.json({ data: serializeMeetingPoll(poll) }, { status: 201 });
}

function isThirtyMinuteIncrement(date: Date) {
  return (
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0 &&
    date.getUTCMinutes() % 30 === 0
  );
}
