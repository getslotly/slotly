// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import {
  deleteExternalTeamCalendarEvents,
  resyncTeamCalendarEventToConnectedCalendars,
} from "@/lib/team-calendar-sync";

const UpdateCalendarEventSchema = z.object({
  title: z.string().trim().min(1).max(120),
  location: z.string().trim().max(160).optional().or(z.literal("")),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
});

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

  const body = await req.json().catch(() => null);
  const parsed = UpdateCalendarEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid calendar event input." }, { status: 400 });
  }

  const startTime = new Date(parsed.data.startTime);
  const endTime = new Date(parsed.data.endTime);
  if (endTime <= startTime) {
    return NextResponse.json({ error: "End time must be after start time." }, { status: 400 });
  }
  if (!isThirtyMinuteIncrement(startTime) || !isThirtyMinuteIncrement(endTime)) {
    return NextResponse.json(
      { error: "Start and end times must use 30-minute increments." },
      { status: 400 },
    );
  }

  const { id } = await params;
  const event = await findManageableEvent(id, user.id);
  if (!event) {
    return NextResponse.json({ error: "Calendar event not found." }, { status: 404 });
  }
  if (!canManageTeamCalendarEvent(event, user.id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const updated = await prisma.teamCalendarEvent.update({
    where: { id: event.id },
    data: {
      title: parsed.data.title,
      location: parsed.data.location || null,
      startTime,
      endTime,
    },
    select: {
      id: true,
      title: true,
      startTime: true,
      endTime: true,
      location: true,
      team: { select: { id: true, name: true } },
      user: { select: { name: true, email: true } },
    },
  });

  await resyncTeamCalendarEventToConnectedCalendars({
    eventId: updated.id,
    previous: {
      googleEventId: event.googleEventId,
      outlookEventId: event.outlookEventId,
      userId: event.userId,
    },
  });

  const syncedEvent = await prisma.teamCalendarEvent.findUniqueOrThrow({
    where: { id: updated.id },
    select: {
      id: true,
      title: true,
      startTime: true,
      endTime: true,
      location: true,
      team: { select: { id: true, name: true } },
      user: { select: { name: true, email: true } },
    },
  });

  return NextResponse.json({
    data: {
      id: syncedEvent.id,
      kind: "team_event",
      title: syncedEvent.title,
      startTime: syncedEvent.startTime.toISOString(),
      endTime: syncedEvent.endTime.toISOString(),
      location: syncedEvent.location,
      teamId: syncedEvent.team.id,
      teamName: syncedEvent.team.name,
      ownerName: syncedEvent.user.name ?? syncedEvent.user.email,
      canDelete: true,
    },
  });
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
  const event = await findManageableEvent(id, user.id);

  if (!event) {
    return NextResponse.json({ error: "Calendar event not found." }, { status: 404 });
  }

  if (!canManageTeamCalendarEvent(event, user.id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await deleteExternalTeamCalendarEvents({
    googleEventId: event.googleEventId,
    outlookEventId: event.outlookEventId,
    userId: event.userId,
  });
  await prisma.teamCalendarEvent.delete({ where: { id: event.id } });

  return NextResponse.json({ data: { id: event.id, deleted: true } });
}

function findManageableEvent(id: string, userId: string) {
  return prisma.teamCalendarEvent.findUnique({
    where: { id },
    include: {
      team: {
        include: {
          organization: { select: { ownerId: true } },
          members: {
            where: { userId, active: true },
            select: { role: true },
          },
        },
      },
    },
  });
}

type ManageableTeamCalendarEvent = Awaited<ReturnType<typeof findManageableEvent>> extends infer T
  ? NonNullable<T>
  : never;

function canManageTeamCalendarEvent(event: ManageableTeamCalendarEvent, userId: string) {
  const membershipRole = event.team.members[0]?.role;
  return (
    event.userId === userId ||
    event.team.ownerId === userId ||
    event.team.organization?.ownerId === userId ||
    membershipRole === "OWNER" ||
    membershipRole === "ADMIN"
  );
}

function isThirtyMinuteIncrement(date: Date) {
  return (
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0 &&
    date.getUTCMinutes() % 30 === 0
  );
}
