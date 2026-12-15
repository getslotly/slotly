// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import { teamSeatLimit, teamSeatLimitLabel } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import {
  buildInviteAcceptUrl,
  sendTeamInvite,
} from "@/lib/email";
import {
  computeInviteExpiry,
  generateInviteToken,
  normalizeEmail,
} from "@/lib/invites";

const CreateSchema = z.object({
  email: z.string().email(),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
});

async function getManagerMembership(teamId: string, userId: string) {
  return prisma.teamMembership.findFirst({
    where: { teamId, userId, active: true, role: { in: ["OWNER", "ADMIN"] } },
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

  const team = await prisma.team.findUnique({
    where: { id },
    include: { owner: { select: { plan: true, role: true, teamSeats: true } } },
  });
  if (!team) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const manager = await getManagerMembership(id, me.id);
  if (!manager) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  if (parsed.data.role === "ADMIN" && manager.role !== "OWNER") {
    return NextResponse.json(
      { error: "Only the team owner can invite admins." },
      { status: 403 },
    );
  }

  const email = normalizeEmail(parsed.data.email);
  if (email === normalizeEmail(me.email)) {
    return NextResponse.json(
      { error: "You can't invite yourself." },
      { status: 400 },
    );
  }

  const existingMember = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });
  if (existingMember) {
    const alreadyOnTeam = await prisma.teamMembership.findFirst({
      where: { teamId: id, userId: existingMember.id, active: true },
    });
    if (alreadyOnTeam) {
      return NextResponse.json(
        { error: "That user is already on this team." },
        { status: 409 },
      );
    }
  }

  const [currentSeats, pendingInvites] = await Promise.all([
    prisma.teamMembership.count({ where: { teamId: id, active: true } }),
    prisma.teamInvite.count({
      where: {
        teamId: id,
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
        teamId: id,
        email,
        role: parsed.data.role,
        token,
        inviterId: me.id,
        expiresAt,
      },
      include: { inviter: { select: { name: true, username: true } } },
    });

    await sendTeamInvite({
      to: email,
      inviterName: me.name ?? me.username,
      teamName: team.name,
      role: parsed.data.role,
      acceptUrl: buildInviteAcceptUrl(token),
      expiresAt,
    });

    await logAuditEvent({
      action: "team.invite.sent",
      userId: me.id,
      actorId: me.id,
      teamId: id,
      targetType: "team_invite",
      targetId: invite.id,
      metadata: {
        role: invite.role,
        emailDomain: emailDomain(invite.email),
        expiresAt: invite.expiresAt.toISOString(),
      },
    });

    return NextResponse.json({ invite }, { status: 201 });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "There's already a pending invite for that email." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "Failed to send invite" }, { status: 500 });
  }
}
