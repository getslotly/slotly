// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import { serializeTeam, TeamCreateSchema } from "@/lib/api-teams";
import { canUseTeams } from "@/lib/teams";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

export async function GET(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const url = new URL(req.url);
  const rawLimit = url.searchParams.get("limit");
  const cursor = url.searchParams.get("cursor");
  const limit = rawLimit ? Number(rawLimit) : 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return NextResponse.json(
      { error: "Limit must be an integer between 1 and 100." },
      { status: 400 },
    );
  }
  if (cursor) {
    const cursorTeam = await prisma.team.findFirst({
      where: {
        id: cursor,
        members: { some: { userId: user.id, active: true } },
      },
      select: { id: true },
    });
    if (!cursorTeam) {
      return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
    }
  }

  const teams = await prisma.team.findMany({
    where: { members: { some: { userId: user.id, active: true } } },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const page = teams.slice(0, limit);
  const hasMore = teams.length > limit;

  return NextResponse.json({
    data: page.map(serializeTeam),
    pagination: {
      limit,
      hasMore,
      nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
    },
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }
  if (!canUseTeams(user)) {
    return NextResponse.json(
      { error: "Team plan required to create teams." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = TeamCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const baseSlug = slugify(parsed.data.slug ?? parsed.data.name);
  if (!baseSlug) {
    return NextResponse.json({ error: "Invalid team URL." }, { status: 400 });
  }

  let slug = baseSlug;
  let attempt = 1;
  while (attempt < 50) {
    try {
      const team = await prisma.team.create({
        data: {
          name: parsed.data.name,
          slug,
          ownerId: user.id,
          members: { create: { userId: user.id, role: "OWNER" } },
        },
        include: {
          members: {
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
        },
      });
      return NextResponse.json({ data: serializeTeam(team) }, { status: 201 });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        slug = `${baseSlug}-${attempt++}`;
        continue;
      }
      return NextResponse.json(
        { error: "Failed to create team." },
        { status: 500 },
      );
    }
  }
  return NextResponse.json(
    { error: "Could not find an available team URL." },
    { status: 500 },
  );
}
