// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { MeetingPollPatchSchema, serializeMeetingPoll } from "@/lib/api-meeting-polls";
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

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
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
  const parsed = MeetingPollPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const update = {
    title: parsed.data.title,
    description:
      parsed.data.description === undefined
        ? undefined
        : parsed.data.description || null,
    status: parsed.data.status,
    expiresAt:
      parsed.data.expiresAt === undefined
        ? undefined
        : parsed.data.expiresAt
          ? new Date(parsed.data.expiresAt)
          : null,
  };
  if (Object.values(update).every((value) => value === undefined)) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  const { id } = await params;
  const existing = await prisma.meetingPoll.findFirst({
    where: { id, userId: user.id },
    select: { id: true, status: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Poll not found." }, { status: 404 });
  }
  if (existing.status === "FINALIZED" && parsed.data.status) {
    return NextResponse.json(
      { error: "Finalized polls cannot be reopened or closed." },
      { status: 400 },
    );
  }

  const poll = await prisma.meetingPoll.update({
    where: { id },
    data: update,
    include: pollInclude,
  });

  return NextResponse.json({ data: serializeMeetingPoll(poll) });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const { id } = await params;
  const result = await prisma.meetingPoll.deleteMany({
    where: { id, userId: user.id },
  });
  if (result.count === 0) {
    return NextResponse.json({ error: "Poll not found." }, { status: 404 });
  }

  return NextResponse.json({ data: { id, deleted: true } });
}
