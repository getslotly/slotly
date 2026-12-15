// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  serializeTeamEventType,
  TeamEventTypeCreateSchema,
  TeamEventTypePatchSchema,
} from "@/lib/api-teams";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

const eventTypeInclude = {
  hosts: {
    include: {
      user: {
        select: { id: true, name: true, username: true, email: true },
      },
    },
  },
};

async function getMembership(teamId: string, userId: string) {
  return prisma.teamMembership.findFirst({
    where: { teamId, userId, active: true },
  });
}

function canManage(role: string) {
  return role === "OWNER" || role === "ADMIN";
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
  const cursor = url.searchParams.get("cursor");
  const rawActive = url.searchParams.get("active");
  const limit = rawLimit ? Number(rawLimit) : 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return NextResponse.json(
      { error: "Limit must be an integer between 1 and 100." },
      { status: 400 },
    );
  }
  if (rawActive && !["true", "false"].includes(rawActive)) {
    return NextResponse.json(
      { error: "Active filter must be true or false." },
      { status: 400 },
    );
  }
  if (cursor) {
    const cursorEventType = await prisma.teamEventType.findFirst({
      where: { id: cursor, teamId: id },
      select: { id: true },
    });
    if (!cursorEventType) {
      return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
    }
  }

  const team = await prisma.team.findUnique({
    where: { id },
    select: { slug: true },
  });
  if (!team) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  const eventTypes = await prisma.teamEventType.findMany({
    where: {
      teamId: id,
      ...(rawActive ? { active: rawActive === "true" } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: eventTypeInclude,
  });
  const page = eventTypes.slice(0, limit);
  const hasMore = eventTypes.length > limit;

  return NextResponse.json({
    data: page.map((eventType) => serializeTeamEventType(eventType, team.slug)),
    pagination: {
      limit,
      hasMore,
      nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
    },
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
  if (!canManage(membership.role)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = TeamEventTypeCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const slug = slugify(parsed.data.slug);
  if (!slug) {
    return NextResponse.json({ error: "Invalid event URL." }, { status: 400 });
  }

  const team = await prisma.team.findUnique({
    where: { id },
    select: { slug: true },
  });
  if (!team) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }
  const hostMemberships = await prisma.teamMembership.findMany({
    where: {
      teamId: id,
      userId: { in: parsed.data.hostUserIds },
      active: true,
      schedulingEnabled: true,
    },
    select: { userId: true, bookingWeight: true },
  });
  if (hostMemberships.length !== parsed.data.hostUserIds.length) {
    return NextResponse.json(
      { error: "Hosts must be active scheduling-enabled team members." },
      { status: 400 },
    );
  }
  const assignmentWeights = new Map(
    (parsed.data.hostAssignments ?? []).map((host) => [host.userId, host.weight]),
  );

  try {
    const eventType = await prisma.teamEventType.create({
      data: {
        teamId: id,
        title: parsed.data.title,
        slug,
        description: parsed.data.description || null,
        duration: parsed.data.duration,
        bufferMins: parsed.data.bufferMins,
        minNoticeMins: parsed.data.minNoticeMins,
        bookingWindowDays: parsed.data.bookingWindowDays,
        capacity: parsed.data.capacity,
        slotIntervalMins: parsed.data.slotIntervalMins,
        locationType: parsed.data.locationType,
        locationDetails:
          parsed.data.locationType === "NONE"
            ? null
            : parsed.data.locationDetails || null,
        schedulingMode: parsed.data.schedulingMode,
        active: parsed.data.active,
        hosts: {
          create: hostMemberships.map((host) => ({
            userId: host.userId,
            enabled: true,
            weight: assignmentWeights.get(host.userId) ?? host.bookingWeight,
          })),
        },
      },
      include: eventTypeInclude,
    });
    return NextResponse.json(
      { data: serializeTeamEventType(eventType, team.slug) },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This team already has an event type with that URL." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Failed to create team event type." },
      { status: 500 },
    );
  }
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

  const { id } = await params;
  const eventTypeId = new URL(req.url).searchParams.get("eventTypeId");
  if (!eventTypeId) {
    return NextResponse.json({ error: "Missing eventTypeId." }, { status: 400 });
  }
  const membership = await getMembership(id, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }
  if (!canManage(membership.role)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = TeamEventTypePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const eventType = await prisma.teamEventType.findFirst({
    where: { id: eventTypeId, teamId: id },
    include: { team: { select: { slug: true } } },
  });
  if (!eventType) {
    return NextResponse.json(
      { error: "Team event type not found." },
      { status: 404 },
    );
  }
  if (parsed.data.hosts) {
    const enabledHosts = parsed.data.hosts.filter((host) => host.enabled);
    if (enabledHosts.length === 0) {
      return NextResponse.json(
        { error: "At least one host must stay enabled." },
        { status: 400 },
      );
    }
    const validMemberships = await prisma.teamMembership.findMany({
      where: {
        teamId: id,
        userId: { in: parsed.data.hosts.map((host) => host.userId) },
        active: true,
        schedulingEnabled: true,
      },
      select: { userId: true },
    });
    if (validMemberships.length !== parsed.data.hosts.length) {
      return NextResponse.json(
        { error: "Hosts must be active scheduling-enabled team members." },
        { status: 400 },
      );
    }
  }

  const slug =
    parsed.data.slug === undefined ? undefined : slugify(parsed.data.slug);
  if (slug === "") {
    return NextResponse.json({ error: "Invalid event URL." }, { status: 400 });
  }
  const update = {
    title: parsed.data.title,
    slug,
    description:
      parsed.data.description === undefined
        ? undefined
        : parsed.data.description || null,
    duration: parsed.data.duration,
    bufferMins: parsed.data.bufferMins,
    minNoticeMins: parsed.data.minNoticeMins,
    bookingWindowDays: parsed.data.bookingWindowDays,
    capacity: parsed.data.capacity,
    slotIntervalMins: parsed.data.slotIntervalMins,
    locationType: parsed.data.locationType,
    locationDetails:
      parsed.data.locationDetails === undefined
        ? undefined
        : parsed.data.locationType === "NONE"
          ? null
          : parsed.data.locationDetails || null,
    schedulingMode: parsed.data.schedulingMode,
    active: parsed.data.active,
  };

  try {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.teamEventType.update({
        where: { id: eventType.id },
        data: update,
      });
      if (parsed.data.hosts) {
        const nextUserIds = parsed.data.hosts.map((host) => host.userId);
        await tx.teamEventHost.deleteMany({
          where: {
            teamEventTypeId: eventType.id,
            userId: { notIn: nextUserIds },
          },
        });
        await Promise.all(
          parsed.data.hosts.map((host) =>
            tx.teamEventHost.upsert({
              where: {
                teamEventTypeId_userId: {
                  teamEventTypeId: eventType.id,
                  userId: host.userId,
                },
              },
              create: {
                teamEventTypeId: eventType.id,
                userId: host.userId,
                enabled: host.enabled,
                weight: host.weight,
              },
              update: { enabled: host.enabled, weight: host.weight },
            }),
          ),
        );
      }
      return tx.teamEventType.findUniqueOrThrow({
        where: { id: eventType.id },
        include: eventTypeInclude,
      });
    });
    return NextResponse.json({
      data: serializeTeamEventType(updated, eventType.team.slug),
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This team already has an event type with that URL." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Failed to update team event type." },
      { status: 500 },
    );
  }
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
  const eventTypeId = new URL(req.url).searchParams.get("eventTypeId");
  if (!eventTypeId) {
    return NextResponse.json({ error: "Missing eventTypeId." }, { status: 400 });
  }
  const membership = await getMembership(id, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }
  if (!canManage(membership.role)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const result = await prisma.teamEventType.deleteMany({
    where: { id: eventTypeId, teamId: id },
  });
  if (result.count === 0) {
    return NextResponse.json(
      { error: "Team event type not found." },
      { status: 404 },
    );
  }
  return NextResponse.json({ data: { id: eventTypeId, deleted: true } });
}
