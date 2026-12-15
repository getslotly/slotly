// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";
import { BOOKING_URL } from "@/lib/urls";

const MobileTeamEventTypeSchema = z.object({
  teamId: z.string().min(1),
  title: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(80).optional().or(z.literal("")),
  duration: z.number().int().min(5).max(480).default(30),
  schedulingMode: z.enum(["ROUND_ROBIN", "COLLECTIVE"]).default("ROUND_ROBIN"),
  locationType: z
    .enum(["NONE", "GOOGLE_MEET", "ZOOM", "PHONE", "CUSTOM"])
    .default("NONE"),
  locationDetails: z.string().trim().max(240).optional().or(z.literal("")),
});

export async function POST(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = MobileTeamEventTypeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid team event type input." },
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
    select: {
      id: true,
      name: true,
      slug: true,
      ownerId: true,
      members: {
        where: { active: true, schedulingEnabled: true },
        select: { userId: true },
      },
    },
  });

  if (!team) {
    return NextResponse.json(
      { error: "You do not have access to create booking links for this team." },
      { status: 403 },
    );
  }

  const slug = slugify(parsed.data.slug || parsed.data.title);
  if (!slug) {
    return NextResponse.json({ error: "Invalid booking URL slug." }, { status: 400 });
  }

  const hostIds = Array.from(
    new Set([
      user.id,
      ...team.members.map((member) => member.userId),
      team.ownerId,
    ]),
  );

  try {
    const eventType = await prisma.teamEventType.create({
      data: {
        teamId: team.id,
        title: parsed.data.title,
        slug,
        duration: parsed.data.duration,
        schedulingMode: parsed.data.schedulingMode,
        locationType: parsed.data.locationType,
        locationDetails: parsed.data.locationDetails || null,
        hosts: {
          createMany: {
            data: hostIds.map((userId) => ({
              userId,
              enabled: true,
              weight: 1,
            })),
            skipDuplicates: true,
          },
        },
      },
      select: {
        id: true,
        teamId: true,
        title: true,
        slug: true,
        duration: true,
        schedulingMode: true,
        active: true,
        team: { select: { name: true, slug: true } },
      },
    });

    return NextResponse.json(
      {
        data: {
          id: eventType.id,
          teamId: eventType.teamId,
          teamName: eventType.team.name,
          title: eventType.title,
          slug: eventType.slug,
          duration: eventType.duration,
          schedulingMode: eventType.schedulingMode,
          active: eventType.active,
          bookingUrl: `${BOOKING_URL}/team/${eventType.team.slug}/${eventType.slug}`,
        },
      },
      { status: 201 },
    );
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
      { error: "Failed to create team booking link." },
      { status: 500 },
    );
  }
}
