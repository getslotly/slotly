// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import {
  buildInviteAcceptUrl,
  sendTeamInvite,
} from "@/lib/email";
import {
  computeInviteExpiry,
  generateInviteToken,
  normalizeEmail,
} from "@/lib/invites";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { teamSeatLimit, teamSeatLimitLabel } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

const MobileInviteSchema = z.object({
  teamId: z.string().min(1),
  email: z.string().email(),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
});

export async function POST(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = MobileInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid invite input." }, { status: 400 });
  }

  const team = await prisma.team.findUnique({
    where: { id: parsed.data.teamId },
    include: { owner: { select: { plan: true, role: true, teamSeats: true } } },
  });
  if (!team) return NextResponse.json({ error: "Team not found." }, { status: 404 });

  const manager = await prisma.teamMembership.findFirst({
    where: {
      teamId: team.id,
      userId: user.id,
      active: true,
      role: { in: ["OWNER", "ADMIN"] },
    },
  });
  if (!manager) {
    return NextResponse.json(
      { error: "Only team owners and admins can invite members." },
      { status: 403 },
    );
  }
  if (parsed.data.role === "ADMIN" && manager.role !== "OWNER") {
    return NextResponse.json(
      { error: "Only the team owner can invite admins." },
      { status: 403 },
    );
  }

  const email = normalizeEmail(parsed.data.email);
  if (email === normalizeEmail(user.email)) {
    return NextResponse.json({ error: "You can't invite yourself." }, { status: 400 });
  }

  const existingUser = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  if (existingUser) {
    const alreadyOnTeam = await prisma.teamMembership.findFirst({
      where: { teamId: team.id, userId: existingUser.id, active: true },
      select: { id: true },
    });
    if (alreadyOnTeam) {
      return NextResponse.json(
        { error: "That user is already on this team." },
        { status: 409 },
      );
    }
  }

  const [currentSeats, pendingInvites] = await Promise.all([
    prisma.teamMembership.count({ where: { teamId: team.id, active: true } }),
    prisma.teamInvite.count({
      where: {
        teamId: team.id,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
    }),
  ]);
  const seatLimit = teamSeatLimit(team.owner);
  if (currentSeats + pendingInvites >= seatLimit) {
    return NextResponse.json(
      {
        error: `This team is at its ${teamSeatLimitLabel(
          team.owner,
        )}-seat plan limit. Upgrade before inviting another member.`,
      },
      { status: 403 },
    );
  }

  const token = generateInviteToken();
  const expiresAt = computeInviteExpiry();

  try {
    const invite = await prisma.teamInvite.create({
      data: {
        teamId: team.id,
        email,
        role: parsed.data.role,
        token,
        inviterId: user.id,
        expiresAt,
      },
      select: {
        id: true,
        email: true,
        role: true,
        invitedAt: true,
        expiresAt: true,
      },
    });

    const sendResult = await sendTeamInvite({
      to: email,
      inviterName: user.name ?? user.username,
      teamName: team.name,
      role: parsed.data.role,
      acceptUrl: buildInviteAcceptUrl(token),
      expiresAt,
    });
    if (!sendResult.ok) {
      await prisma.teamInvite.delete({ where: { id: invite.id } });
      return NextResponse.json({ error: sendResult.error }, { status: 500 });
    }

    await logAuditEvent({
      action: "team.invite.sent",
      userId: user.id,
      actorId: user.id,
      teamId: team.id,
      targetType: "team_invite",
      targetId: invite.id,
      metadata: {
        role: invite.role,
        emailDomain: emailDomain(invite.email),
        expiresAt: invite.expiresAt.toISOString(),
      },
    });

    return NextResponse.json(
      {
        data: {
          id: invite.id,
          email: invite.email,
          role: invite.role,
          invitedAt: invite.invitedAt.toISOString(),
          expiresAt: invite.expiresAt.toISOString(),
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
        { error: "There's already a pending invite for that email." },
        { status: 409 },
      );
    }

    return NextResponse.json({ error: "Failed to send invite." }, { status: 500 });
  }
}
