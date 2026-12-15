// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import { serializeTeam, TeamPatchSchema } from "@/lib/api-teams";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

const teamInclude = {
  members: {
    orderBy: [{ role: "asc" as const }, { joinedAt: "asc" as const }],
    include: {
      user: {
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          image: true,
        },
      },
    },
  },
  eventTypes: {
    orderBy: [{ createdAt: "desc" as const }],
    include: {
      hosts: {
        include: {
          user: {
            select: { id: true, name: true, username: true, email: true },
          },
        },
      },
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
  const team = await prisma.team.findFirst({
    where: { id, members: { some: { userId: user.id, active: true } } },
    include: teamInclude,
  });
  if (!team) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }
  return NextResponse.json({ data: serializeTeam(team) });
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
  const membership = await getMembership(id, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }
  if (!["OWNER", "ADMIN"].includes(membership.role)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = TeamPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }
  const update = {
    ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
    ...(parsed.data.slug !== undefined
      ? { slug: slugify(parsed.data.slug) }
      : {}),
  };
  if (update.slug === "") {
    return NextResponse.json({ error: "Invalid team URL." }, { status: 400 });
  }
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  try {
    const team = await prisma.team.update({
      where: { id },
      data: update,
      include: teamInclude,
    });
    return NextResponse.json({ data: serializeTeam(team) });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A team with that URL already exists." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Failed to update team." },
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
  const membership = await getMembership(id, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }
  if (membership.role !== "OWNER") {
    return NextResponse.json(
      { error: "Only the team owner can delete a team." },
      { status: 403 },
    );
  }

  await prisma.team.delete({ where: { id } });
  return NextResponse.json({ data: { id, deleted: true } });
}
