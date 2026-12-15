// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";
import { BOOKING_URL } from "@/lib/urls";

const MobileTeamEventTypePatchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  slug: z.string().trim().min(1).max(80).optional().or(z.literal("")),
  duration: z.number().int().min(5).max(480).optional(),
  schedulingMode: z.enum(["ROUND_ROBIN", "COLLECTIVE"]).optional(),
  active: z.boolean().optional(),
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

  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = MobileTeamEventTypePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid team booking link input." },
      { status: 400 },
    );
  }

  const existing = await prisma.teamEventType.findUnique({
    where: { id },
    select: {
      id: true,
      teamId: true,
      team: {
        select: {
          ownerId: true,
          members: {
            where: { userId: user.id, active: true },
            select: { role: true },
          },
        },
      },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Team booking link not found." }, { status: 404 });
  }
  if (!canManageTeamLink(existing.team, user.id)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const data = parsed.data;
  const nextSlug = data.slug === undefined ? undefined : slugify(data.slug);
  if (data.slug !== undefined && !nextSlug) {
    return NextResponse.json({ error: "Invalid booking URL slug." }, { status: 400 });
  }

  try {
    const eventType = await prisma.teamEventType.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
        ...(data.duration !== undefined ? { duration: data.duration } : {}),
        ...(data.schedulingMode !== undefined
          ? { schedulingMode: data.schedulingMode }
          : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
      },
      select: teamEventTypeSelect,
    });

    return NextResponse.json({ data: serializeTeamEventType(eventType) });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This team already has a booking link with that URL slug." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { error: "Failed to update team booking link." },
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
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const { id } = await params;
  const existing = await prisma.teamEventType.findUnique({
    where: { id },
    select: {
      id: true,
      team: {
        select: {
          ownerId: true,
          members: {
            where: { userId: user.id, active: true },
            select: { role: true },
          },
        },
      },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Team booking link not found." }, { status: 404 });
  }
  if (!canManageTeamLink(existing.team, user.id)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  await prisma.teamEventType.delete({ where: { id } });
  return NextResponse.json({ data: { id } });
}

const teamEventTypeSelect = {
  id: true,
  teamId: true,
  title: true,
  slug: true,
  duration: true,
  schedulingMode: true,
  active: true,
  team: { select: { name: true, slug: true } },
} satisfies Prisma.TeamEventTypeSelect;

type MobileTeamLinkRecord = Prisma.TeamEventTypeGetPayload<{
  select: typeof teamEventTypeSelect;
}>;

function serializeTeamEventType(eventType: MobileTeamLinkRecord) {
  return {
    id: eventType.id,
    teamId: eventType.teamId,
    teamName: eventType.team.name,
    title: eventType.title,
    slug: eventType.slug,
    duration: eventType.duration,
    schedulingMode: eventType.schedulingMode,
    active: eventType.active,
    bookingUrl: `${BOOKING_URL}/team/${eventType.team.slug}/${eventType.slug}`,
  };
}

function canManageTeamLink(
  team: { ownerId: string; members: Array<{ role: string }> },
  userId: string,
) {
  return (
    team.ownerId === userId ||
    team.members.some((member) => member.role === "OWNER" || member.role === "ADMIN")
  );
}
