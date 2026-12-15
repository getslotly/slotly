// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { canUseTeams } from "@/lib/teams";
import { slugify } from "@/lib/utils";
import { BOOKING_URL } from "@/lib/urls";

const MobileTeamSchema = z.object({
  name: z.string().trim().min(1).max(120),
  shareCalendarWithOrganization: z.boolean().default(true),
});

export async function GET(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const teams = await prisma.team.findMany({
    where: {
      OR: [
        { ownerId: user.id },
        { members: { some: { userId: user.id, active: true } } },
      ],
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      shareCalendarWithOrganization: true,
      organization: { select: { id: true, name: true } },
      members: {
        where: { active: true },
        select: {
          id: true,
          role: true,
          userId: true,
          schedulingEnabled: true,
          bookingWeight: true,
          user: { select: { name: true, email: true } },
        },
      },
      invites: {
        where: {
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { invitedAt: "desc" },
        select: {
          id: true,
          email: true,
          role: true,
          invitedAt: true,
          expiresAt: true,
        },
      },
      eventTypes: {
        orderBy: { createdAt: "desc" },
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
      },
      _count: {
        select: {
          calendarEvents: true,
          eventTypes: true,
        },
      },
    },
  });

  return NextResponse.json({
    data: teams.map((team) => {
      const myMembership = team.members.find((member) => member.userId === user.id);
      return {
        id: team.id,
        name: team.name,
        slug: team.slug,
        role: myMembership?.role ?? "OWNER",
        organization: team.organization,
        memberCount: team.members.length,
        calendarEventsCount: team._count.calendarEvents,
        eventTypesCount: team._count.eventTypes,
        shareCalendarWithOrganization: team.shareCalendarWithOrganization,
        members: team.members.map((member) => ({
          id: member.id,
          userId: member.userId,
          name: member.user.name ?? member.user.email,
          email: member.user.email,
          role: member.role,
          schedulingEnabled: member.schedulingEnabled,
          bookingWeight: member.bookingWeight,
        })),
        pendingInvites: team.invites.map((invite) => ({
          id: invite.id,
          email: invite.email,
          role: invite.role,
          invitedAt: invite.invitedAt.toISOString(),
          expiresAt: invite.expiresAt.toISOString(),
        })),
        eventTypes: team.eventTypes.map(serializeTeamEventType),
      };
    }),
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  if (!canUseTeams(user)) {
    return NextResponse.json(
      { error: "Team plan required to create teams." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = MobileTeamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid team input." },
      { status: 400 },
    );
  }

  const slug = await getAvailableTeamSlug(parsed.data.name);
  if (!slug) {
    return NextResponse.json({ error: "Invalid team name." }, { status: 400 });
  }

  try {
    const team = await prisma.team.create({
      data: {
        name: parsed.data.name,
        slug,
        ownerId: user.id,
        shareCalendarWithOrganization: parsed.data.shareCalendarWithOrganization,
        members: {
          create: {
            userId: user.id,
            role: "OWNER",
            active: true,
            schedulingEnabled: true,
          },
        },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        shareCalendarWithOrganization: true,
        organization: { select: { id: true, name: true } },
        members: {
          where: { active: true },
          select: {
            id: true,
            role: true,
            userId: true,
            schedulingEnabled: true,
            bookingWeight: true,
            user: { select: { name: true, email: true } },
          },
        },
        invites: {
          where: {
            acceptedAt: null,
            expiresAt: { gt: new Date() },
          },
          orderBy: { invitedAt: "desc" },
          select: {
            id: true,
            email: true,
            role: true,
            invitedAt: true,
            expiresAt: true,
          },
        },
        eventTypes: {
          orderBy: { createdAt: "desc" },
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
        },
        _count: {
          select: {
            calendarEvents: true,
            eventTypes: true,
          },
        },
      },
    });

    const myMembership = team.members.find((member) => member.userId === user.id);
    return NextResponse.json(
      {
        data: {
          id: team.id,
          name: team.name,
          slug: team.slug,
          role: myMembership?.role ?? "OWNER",
          organization: team.organization,
          memberCount: team.members.length,
          calendarEventsCount: team._count.calendarEvents,
          eventTypesCount: team._count.eventTypes,
          shareCalendarWithOrganization: team.shareCalendarWithOrganization,
          members: team.members.map((member) => ({
            id: member.id,
            userId: member.userId,
            name: member.user.name ?? member.user.email,
            email: member.user.email,
            role: member.role,
            schedulingEnabled: member.schedulingEnabled,
            bookingWeight: member.bookingWeight,
          })),
          pendingInvites: team.invites.map((invite) => ({
            id: invite.id,
            email: invite.email,
            role: invite.role,
            invitedAt: invite.invitedAt.toISOString(),
            expiresAt: invite.expiresAt.toISOString(),
          })),
          eventTypes: team.eventTypes.map(serializeTeamEventType),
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
        { error: "A team with that name already exists. Try a more specific name." },
        { status: 409 },
      );
    }

    return NextResponse.json({ error: "Failed to create team." }, { status: 500 });
  }
}

type MobileTeamEventTypeRecord = {
  id: string;
  teamId: string;
  title: string;
  slug: string;
  duration: number;
  schedulingMode: "ROUND_ROBIN" | "COLLECTIVE";
  active: boolean;
  team: { name: string; slug: string };
};

function serializeTeamEventType(eventType: MobileTeamEventTypeRecord) {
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

async function getAvailableTeamSlug(name: string) {
  const base = slugify(name);
  if (!base) return "";

  for (let index = 0; index < 20; index += 1) {
    const slug = index === 0 ? base : `${base}-${index + 1}`;
    const existing = await prisma.team.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!existing) return slug;
  }

  return `${base}-${Date.now().toString(36)}`;
}
