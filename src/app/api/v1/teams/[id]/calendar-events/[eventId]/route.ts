// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  serializeTeamCalendarEvent,
  TeamCalendarEventPatchSchema,
} from "@/lib/api-teams";
import { prisma } from "@/lib/prisma";
import {
  deleteExternalTeamCalendarEvents,
  resyncTeamCalendarEventToConnectedCalendars,
} from "@/lib/team-calendar-sync";

const eventInclude = {
  user: {
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      image: true,
    },
  },
};

async function getMembership(teamId: string, userId: string) {
  return prisma.teamMembership.findFirst({
    where: { teamId, userId, active: true },
  });
}

function canManageEvent(membership: { role: string; userId: string }, eventUserId: string) {
  return (
    eventUserId === membership.userId ||
    membership.role === "OWNER" ||
    membership.role === "ADMIN"
  );
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string; eventId: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const { id, eventId } = await params;
  const membership = await getMembership(id, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  const event = await prisma.teamCalendarEvent.findFirst({
    where: { id: eventId, teamId: id },
    include: eventInclude,
  });
  if (!event) {
    return NextResponse.json(
      { error: "Calendar event not found." },
      { status: 404 },
    );
  }
  return NextResponse.json({ data: serializeTeamCalendarEvent(event) });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; eventId: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const { id, eventId } = await params;
  const membership = await getMembership(id, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  const existing = await prisma.teamCalendarEvent.findFirst({
    where: { id: eventId, teamId: id },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Calendar event not found." },
      { status: 404 },
    );
  }
  if (!canManageEvent(membership, existing.userId)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = TeamCalendarEventPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const targetUserId = parsed.data.userId ?? existing.userId;
  const canAssignOthers = ["OWNER", "ADMIN"].includes(membership.role);
  if (targetUserId !== existing.userId && !canAssignOthers) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  if (targetUserId !== existing.userId) {
    const targetMembership = await getMembership(id, targetUserId);
    if (!targetMembership) {
      return NextResponse.json(
        { error: "Selected user is not on this team." },
        { status: 400 },
      );
    }
  }

  const startTime = parsed.data.startTime
    ? new Date(parsed.data.startTime)
    : existing.startTime;
  const endTime = parsed.data.endTime
    ? new Date(parsed.data.endTime)
    : existing.endTime;
  if (endTime <= startTime) {
    return NextResponse.json(
      { error: "End time must be after start time." },
      { status: 400 },
    );
  }

  const event = await prisma.teamCalendarEvent.update({
    where: { id: eventId },
    data: {
      title: parsed.data.title,
      description:
        parsed.data.description === undefined
          ? undefined
          : parsed.data.description || null,
      location:
        parsed.data.location === undefined
          ? undefined
          : parsed.data.location || null,
      startTime,
      endTime,
      userId: targetUserId,
    },
    include: eventInclude,
  });

  await resyncTeamCalendarEventToConnectedCalendars({
    eventId: event.id,
    previous: {
      googleEventId: existing.googleEventId,
      outlookEventId: existing.outlookEventId,
      userId: existing.userId,
    },
  });

  const syncedEvent = await prisma.teamCalendarEvent.findUniqueOrThrow({
    where: { id: event.id },
    include: eventInclude,
  });

  return NextResponse.json({ data: serializeTeamCalendarEvent(syncedEvent) });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string; eventId: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const { id, eventId } = await params;
  const membership = await getMembership(id, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  const existing = await prisma.teamCalendarEvent.findFirst({
    where: { id: eventId, teamId: id },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Calendar event not found." },
      { status: 404 },
    );
  }
  if (!canManageEvent(membership, existing.userId)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  await deleteExternalTeamCalendarEvents({
    googleEventId: existing.googleEventId,
    outlookEventId: existing.outlookEventId,
    userId: existing.userId,
  });
  await prisma.teamCalendarEvent.delete({ where: { id: eventId } });
  return NextResponse.json({ data: { id: eventId, deleted: true } });
}
