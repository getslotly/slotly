// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  serializeTeamCalendarEvent,
  TeamCalendarEventCreateSchema,
} from "@/lib/api-teams";
import { parseUtcDateTimeParam } from "@/lib/date-params";
import { prisma } from "@/lib/prisma";
import { canUseTeams } from "@/lib/teams";
import { syncTeamCalendarEventToConnectedCalendars } from "@/lib/team-calendar-sync";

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
  const membership = await getMembership(id, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  const url = new URL(req.url);
  const rawLimit = url.searchParams.get("limit");
  const rawStart = url.searchParams.get("start");
  const rawEnd = url.searchParams.get("end");
  const rawUserId = url.searchParams.get("userId");
  const limit = rawLimit ? Number(rawLimit) : 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 250) {
    return NextResponse.json(
      { error: "Limit must be an integer between 1 and 250." },
      { status: 400 },
    );
  }

  const start = parseUtcDateTimeParam(rawStart, "start");
  const end = parseUtcDateTimeParam(rawEnd, "end");
  if (start === "invalid" || end === "invalid") {
    return NextResponse.json(
      { error: "Start and end filters must be valid dates." },
      { status: 400 },
    );
  }
  if (start && end && end <= start) {
    return NextResponse.json(
      { error: "End filter must be after start filter." },
      { status: 400 },
    );
  }
  if (rawUserId) {
    const targetMembership = await getMembership(id, rawUserId);
    if (!targetMembership) {
      return NextResponse.json(
        { error: "Selected user is not on this team." },
        { status: 400 },
      );
    }
  }

  const events = await prisma.teamCalendarEvent.findMany({
    where: {
      teamId: id,
      ...(rawUserId ? { userId: rawUserId } : {}),
      ...(start ? { endTime: { gt: start } } : {}),
      ...(end ? { startTime: { lt: end } } : {}),
    },
    orderBy: [{ startTime: "asc" }, { createdAt: "asc" }],
    take: limit,
    include: eventInclude,
  });

  return NextResponse.json({
    data: events.map(serializeTeamCalendarEvent),
  });
}

export async function POST(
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
  const membership = await getMembership(id, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = TeamCalendarEventCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const targetUserId = parsed.data.userId ?? user.id;
  const canAssignOthers = ["OWNER", "ADMIN"].includes(membership.role);
  if (targetUserId !== user.id && !canAssignOthers) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const targetMembership = await getMembership(id, targetUserId);
  if (!targetMembership) {
    return NextResponse.json(
      { error: "Selected user is not on this team." },
      { status: 400 },
    );
  }

  const startTime = new Date(parsed.data.startTime);
  const endTime = new Date(parsed.data.endTime);
  if (endTime <= startTime) {
    return NextResponse.json(
      { error: "End time must be after start time." },
      { status: 400 },
    );
  }

  const occurrences = parsed.data.occurrences?.length
    ? parsed.data.occurrences.map((occurrence) => ({
        startTime: new Date(occurrence.startTime),
        endTime: new Date(occurrence.endTime),
      }))
    : [{ startTime, endTime }];

  if (occurrences.some((occurrence) => occurrence.endTime <= occurrence.startTime)) {
    return NextResponse.json(
      { error: "Every occurrence must end after it starts." },
      { status: 400 },
    );
  }

  if (occurrences.length > 1) {
    // Recurring team events are a Team plan feature, checked on the team owner's plan
    // so a downgraded team keeps one-off events but can't add new series.
    const team = await prisma.team.findUnique({
      where: { id },
      select: { owner: { select: { plan: true, role: true } } },
    });
    if (!team || !canUseTeams(team.owner)) {
      return NextResponse.json(
        { error: "Recurring team events are available on the Team plan." },
        { status: 403 },
      );
    }
  }

  const events = await prisma.$transaction(
    occurrences.map((occurrence) =>
      prisma.teamCalendarEvent.create({
        data: {
          teamId: id,
          userId: targetUserId,
          title: parsed.data.title,
          description: parsed.data.description || null,
          location: parsed.data.location || null,
          startTime: occurrence.startTime,
          endTime: occurrence.endTime,
        },
        include: eventInclude,
      }),
    ),
  );

  await Promise.all(
    events.map((event) => syncTeamCalendarEventToConnectedCalendars(event.id)),
  );

  const syncedEvents = await prisma.teamCalendarEvent.findMany({
    where: { id: { in: events.map((event) => event.id) } },
    include: eventInclude,
    orderBy: { startTime: "asc" },
  });

  return NextResponse.json(
    {
      data: serializeTeamCalendarEvent(syncedEvents[0] ?? events[0]),
      events: syncedEvents.map(serializeTeamCalendarEvent),
      count: syncedEvents.length,
    },
    { status: 201 },
  );
}
