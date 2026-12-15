// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUseTeams } from "@/lib/teams";
import { syncTeamCalendarEventToConnectedCalendars } from "@/lib/team-calendar-sync";

const CreateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(800).optional().nullable(),
  location: z.string().trim().max(160).optional().nullable(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  userId: z.string().uuid().optional(),
  occurrences: z
    .array(
      z.object({
        startTime: z.string().datetime(),
        endTime: z.string().datetime(),
      }),
    )
    .min(1)
    .max(52)
    .optional(),
});

async function getMembership(teamId: string, userId: string) {
  return prisma.teamMembership.findFirst({
    where: { teamId, userId, active: true },
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const myMembership = await getMembership(id, me.id);
  if (!myMembership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const startTime = new Date(parsed.data.startTime);
  const endTime = new Date(parsed.data.endTime);
  if (endTime <= startTime) {
    return NextResponse.json(
      { error: "End time must be after start time." },
      { status: 400 },
    );
  }

  const targetUserId = parsed.data.userId ?? me.id;
  const canAssignOthers =
    myMembership.role === "OWNER" || myMembership.role === "ADMIN";
  if (targetUserId !== me.id && !canAssignOthers) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const targetMembership = await getMembership(id, targetUserId);
  if (!targetMembership) {
    return NextResponse.json(
      { error: "Selected person is not on this team." },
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
        include: {
          user: { select: { name: true, username: true } },
        },
      }),
    ),
  );

  await Promise.all(
    events.map((event) => syncTeamCalendarEventToConnectedCalendars(event.id)),
  );

  return NextResponse.json(
    { event: events[0], events, count: events.length },
    { status: 201 },
  );
}
