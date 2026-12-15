// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { canUseTeams } from "@/lib/teams";
import { syncTeamCalendarEventToConnectedCalendars } from "@/lib/team-calendar-sync";

const CreateCalendarEventSchema = z.object({
  teamId: z.string().min(1),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  location: z.string().trim().max(160).optional().or(z.literal("")),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  recurrenceFrequency: z.enum(["NONE", "DAILY", "WEEKLY", "MONTHLY"]).default("NONE"),
  recurrenceDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  recurrenceCount: z.number().int().min(1).max(24).default(1),
});

export async function GET(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const url = new URL(req.url);
  const now = new Date();
  const from = parseDateParam(url.searchParams.get("from")) ?? now;
  const to =
    parseDateParam(url.searchParams.get("to")) ??
    new Date(from.getTime() + 1000 * 60 * 60 * 24 * 45);

  const directTeams = await prisma.team.findMany({
    where: {
      OR: [
        { ownerId: user.id },
        { members: { some: { userId: user.id, active: true } } },
      ],
    },
    select: { id: true, organizationId: true },
  });
  const organizationIds = directTeams
    .map((team) => team.organizationId)
    .filter((id): id is string => Boolean(id));

  const sharedOrgTeams = organizationIds.length
    ? await prisma.team.findMany({
        where: {
          organizationId: { in: organizationIds },
          shareCalendarWithOrganization: true,
        },
        select: { id: true },
      })
    : [];
  const teamIds = Array.from(
    new Set([...directTeams.map((team) => team.id), ...sharedOrgTeams.map((team) => team.id)]),
  );

  const [teamEvents, bookings] = await Promise.all([
    prisma.teamCalendarEvent.findMany({
      where: {
        teamId: { in: teamIds },
        startTime: { gte: from, lte: to },
      },
      orderBy: { startTime: "asc" },
      select: {
        id: true,
        title: true,
        startTime: true,
        endTime: true,
        location: true,
        userId: true,
        team: {
          select: {
            id: true,
            name: true,
            ownerId: true,
            organization: { select: { ownerId: true } },
            members: {
              where: { userId: user.id, active: true },
              select: { role: true },
            },
          },
        },
        user: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.booking.findMany({
      where: {
        startTime: { gte: from, lte: to },
        status: { in: ["CONFIRMED", "PENDING", "AWAITING_PAYMENT"] },
        OR: [
          { eventType: { userId: user.id } },
          { assignedHostId: user.id },
          { teamEventType: { teamId: { in: teamIds } } },
        ],
      },
      orderBy: { startTime: "asc" },
      select: {
        id: true,
        guestName: true,
        startTime: true,
        endTime: true,
        status: true,
        eventType: { select: { title: true } },
        teamEventType: {
          select: {
            title: true,
            team: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ]);

  return NextResponse.json({
    data: {
      from: from.toISOString(),
      to: to.toISOString(),
      events: [
        ...teamEvents.map((event) => ({
          id: event.id,
          kind: "team_event" as const,
          title: event.title,
          startTime: event.startTime.toISOString(),
          endTime: event.endTime.toISOString(),
          location: event.location,
          teamId: event.team.id,
          teamName: event.team.name,
          ownerName: event.user.name ?? event.user.email,
          canDelete: canManageTeamCalendarEvent(event, user.id),
        })),
        ...bookings.map((booking) => ({
          id: booking.id,
          kind: "booking" as const,
          title: booking.eventType?.title ?? booking.teamEventType?.title ?? "Booking",
          guestName: booking.guestName,
          startTime: booking.startTime.toISOString(),
          endTime: booking.endTime.toISOString(),
          status: booking.status,
          teamId: booking.teamEventType?.team.id ?? null,
          teamName: booking.teamEventType?.team.name ?? null,
          canDelete: false,
        })),
      ].sort((a, b) => a.startTime.localeCompare(b.startTime)),
    },
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateCalendarEventSchema.safeParse(body);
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

  const team = await prisma.team.findFirst({
    where: {
      id: parsed.data.teamId,
      OR: [
        { ownerId: user.id },
        { members: { some: { userId: user.id, active: true, schedulingEnabled: true } } },
      ],
    },
    select: { id: true, name: true, owner: { select: { plan: true, role: true } } },
  });
  if (!team) {
    return NextResponse.json(
      { error: "You do not have access to add events to this team." },
      { status: 403 },
    );
  }

  const occurrences = buildOccurrences({
    startTime,
    endTime,
    frequency: parsed.data.recurrenceFrequency,
    recurrenceDays: parsed.data.recurrenceDays ?? [],
    count: parsed.data.recurrenceCount,
  });

  // Recurring team events are a Team plan feature, checked on the team owner's plan
  // (same rule as the web and v1 routes).
  if (occurrences.length > 1 && !canUseTeams(team.owner)) {
    return NextResponse.json(
      { error: "Recurring team events are available on the Team plan." },
      { status: 403 },
    );
  }

  const events = await prisma.$transaction(
    occurrences.map((occurrence) =>
      prisma.teamCalendarEvent.create({
        data: {
          teamId: team.id,
          userId: user.id,
          title: parsed.data.title,
          description: parsed.data.description || null,
          location: parsed.data.location || null,
          startTime: occurrence.startTime,
          endTime: occurrence.endTime,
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
      }),
    ),
  );

  await Promise.all(
    events.map((event) => syncTeamCalendarEventToConnectedCalendars(event.id)),
  );

  const syncedEvents = await prisma.teamCalendarEvent.findMany({
    where: { id: { in: events.map((event) => event.id) } },
    orderBy: { startTime: "asc" },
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
  const serializedEvents = syncedEvents.map((event) => serializeTeamCalendarEvent(event));

  return NextResponse.json(
    {
      data: serializedEvents[0],
      events: serializedEvents,
    },
    { status: 201 },
  );
}

function parseDateParam(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function isThirtyMinuteIncrement(date: Date) {
  return (
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0 &&
    date.getUTCMinutes() % 30 === 0
  );
}

type ManageableTeamCalendarEvent = {
  userId: string;
  team: {
    ownerId: string;
    organization: { ownerId: string } | null;
    members: { role: "OWNER" | "ADMIN" | "MEMBER" }[];
  };
};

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

type SerializedTeamEventSource = {
  id: string;
  title: string;
  startTime: Date;
  endTime: Date;
  location: string | null;
  team: { id: string; name: string };
  user: { name: string | null; email: string };
};

function serializeTeamCalendarEvent(event: SerializedTeamEventSource) {
  return {
    id: event.id,
    kind: "team_event",
    title: event.title,
    startTime: event.startTime.toISOString(),
    endTime: event.endTime.toISOString(),
    location: event.location,
    teamId: event.team.id,
    teamName: event.team.name,
    ownerName: event.user.name ?? event.user.email,
    canDelete: true,
  };
}

function buildOccurrences({
  count,
  endTime,
  frequency,
  recurrenceDays,
  startTime,
}: {
  count: number;
  endTime: Date;
  frequency: "NONE" | "DAILY" | "WEEKLY" | "MONTHLY";
  recurrenceDays: number[];
  startTime: Date;
}) {
  if (frequency === "NONE") return [{ startTime, endTime }];

  const occurrences: Array<{ startTime: Date; endTime: Date }> = [];
  const durationMs = endTime.getTime() - startTime.getTime();
  const selectedDays = new Set(recurrenceDays);
  const cursor = new Date(startTime);
  let guard = 0;

  while (occurrences.length < count && guard < 370) {
    const include =
      frequency !== "DAILY" ||
      selectedDays.size === 0 ||
      selectedDays.has(cursor.getDay());
    if (include) {
      occurrences.push({
        startTime: new Date(cursor),
        endTime: new Date(cursor.getTime() + durationMs),
      });
    }

    if (frequency === "DAILY") cursor.setDate(cursor.getDate() + 1);
    else if (frequency === "WEEKLY") cursor.setDate(cursor.getDate() + 7);
    else cursor.setMonth(cursor.getMonth() + 1);
    guard += 1;
  }

  return occurrences;
}
