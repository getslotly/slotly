// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

const LocationTypeSchema = z.enum([
  "NONE",
  "GOOGLE_MEET",
  "ZOOM",
  "PHONE",
  "CUSTOM",
]);

const CreateSchema = z.object({
  title: z.string().min(1).max(120),
  slug: z.string().min(1).max(80),
  description: z.string().max(500).optional().default(""),
  duration: z.number().int().min(5).max(480).default(30),
  bufferMins: z.number().int().min(0).max(120).default(0),
  minNoticeMins: z.number().int().min(0).max(10080).default(60),
  bookingWindowDays: z.number().int().min(1).max(365).default(60),
  capacity: z.number().int().min(1).max(250).default(1),
  slotIntervalMins: z
    .number()
    .int()
    .refine((value) => [15, 30, 45, 60].includes(value))
    .default(15),
  locationType: LocationTypeSchema.default("NONE"),
  locationDetails: z.string().max(240).optional().default(""),
  schedulingMode: z.enum(["ROUND_ROBIN", "COLLECTIVE"]).default("ROUND_ROBIN"),
  hostUserIds: z.array(z.string().uuid()).min(1).max(50),
  hostAssignments: z
    .array(
      z.object({
        userId: z.string().uuid(),
        weight: z.number().int().min(1).max(10).default(1),
      }),
    )
    .min(1)
    .max(50)
    .optional(),
});

const UpdateSchema = z.object({
  eventTypeId: z.string().min(1),
  schedulingMode: z.enum(["ROUND_ROBIN", "COLLECTIVE"]).optional(),
  active: z.boolean().optional(),
  hosts: z
    .array(
      z.object({
        userId: z.string().uuid(),
        enabled: z.boolean(),
        weight: z.number().int().min(1).max(10),
      }),
    )
    .min(1)
    .max(50)
    .optional(),
});

async function getMembership(teamId: string, userId: string) {
  return prisma.teamMembership.findFirst({
    where: { teamId, userId, active: true },
  });
}

function canManage(role: string) {
  return role === "OWNER" || role === "ADMIN";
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
  const membership = await getMembership(id, me.id);
  if (!membership) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!canManage(membership.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const slug = slugify(parsed.data.slug);
  if (!slug) {
    return NextResponse.json({ error: "Invalid event URL" }, { status: 400 });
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
  if (hostMemberships.length === 0) {
    return NextResponse.json(
      { error: "Choose at least one scheduling-enabled team member." },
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
            : parsed.data.locationDetails.trim() || null,
        schedulingMode: parsed.data.schedulingMode,
        hosts: {
          create: hostMemberships.map((host) => ({
            userId: host.userId,
            enabled: true,
            weight: assignmentWeights.get(host.userId) ?? host.bookingWeight,
          })),
        },
      },
      include: {
        hosts: {
          include: {
            user: {
              select: { id: true, name: true, username: true, email: true },
            },
          },
        },
      },
    });
    return NextResponse.json({ eventType }, { status: 201 });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This team already has an event type with that URL." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Failed to create team event type" },
      { status: 500 },
    );
  }
}

export async function PATCH(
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
  const membership = await getMembership(id, me.id);
  if (!membership) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!canManage(membership.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const eventType = await prisma.teamEventType.findFirst({
    where: { id: parsed.data.eventTypeId, teamId: id },
    select: { id: true },
  });
  if (!eventType) {
    return NextResponse.json({ error: "Team link not found" }, { status: 404 });
  }

  const enabledHosts =
    parsed.data.hosts?.filter((host) => host.enabled).map((host) => host.userId) ??
    [];
  if (parsed.data.hosts && enabledHosts.length === 0) {
    return NextResponse.json(
      { error: "At least one host must stay enabled." },
      { status: 400 },
    );
  }

  const validMemberships = parsed.data.hosts
    ? await prisma.teamMembership.findMany({
        where: {
          teamId: id,
          userId: { in: parsed.data.hosts.map((host) => host.userId) },
          active: true,
          schedulingEnabled: true,
        },
        select: { userId: true },
      })
    : [];
  if (
    parsed.data.hosts &&
    validMemberships.length !== parsed.data.hosts.length
  ) {
    return NextResponse.json(
      { error: "Hosts must be scheduling-enabled team members." },
      { status: 400 },
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.teamEventType.update({
      where: { id: eventType.id },
      data: {
        schedulingMode: parsed.data.schedulingMode,
        active: parsed.data.active,
      },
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
            update: {
              enabled: host.enabled,
              weight: host.weight,
            },
          }),
        ),
      );
    }

    return tx.teamEventType.findUnique({
      where: { id: eventType.id },
      include: {
        hosts: {
          include: {
            user: {
              select: { id: true, name: true, username: true, email: true },
            },
          },
        },
      },
    });
  });

  return NextResponse.json({ eventType: updated });
}

export async function DELETE(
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
  const membership = await getMembership(id, me.id);
  if (!membership) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!canManage(membership.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const eventTypeId = new URL(req.url).searchParams.get("eventTypeId");
  if (!eventTypeId) {
    return NextResponse.json({ error: "Missing eventTypeId" }, { status: 400 });
  }

  const result = await prisma.teamEventType.deleteMany({
    where: { id: eventTypeId, teamId: id },
  });
  if (result.count === 0) {
    return NextResponse.json({ error: "Team link not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, eventTypeId });
}
