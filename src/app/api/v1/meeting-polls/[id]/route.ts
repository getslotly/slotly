// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  MeetingPollPatchSchema,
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

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const { id } = await params;
  const poll = await prisma.meetingPoll.findFirst({
    where: { id, userId: user.id },
    include: includePollDetails,
  });
  if (!poll) {
    return NextResponse.json(
      { error: "Meeting poll not found." },
      { status: 404 },
    );
  }
  return NextResponse.json({ data: serializeMeetingPoll(poll) });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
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
    return NextResponse.json(
      { error: "Meeting poll not found." },
      { status: 404 },
    );
  }
  if (existing.status === "FINALIZED") {
    return NextResponse.json(
      { error: "Finalized polls cannot be edited." },
      { status: 400 },
    );
  }

  const poll = await prisma.meetingPoll.update({
    where: { id },
    data: update,
    include: includePollDetails,
  });
  return NextResponse.json({ data: serializeMeetingPoll(poll) });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const { id } = await params;
  const existing = await prisma.meetingPoll.findFirst({
    where: { id, userId: user.id },
    select: { id: true, status: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Meeting poll not found." },
      { status: 404 },
    );
  }
  if (existing.status === "FINALIZED") {
    return NextResponse.json(
      { error: "Finalized polls cannot be deleted." },
      { status: 400 },
    );
  }
  await prisma.meetingPoll.delete({ where: { id } });
  return NextResponse.json({ data: { id, deleted: true } });
}
