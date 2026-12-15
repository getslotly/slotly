// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit-log";
import { teamSeatLimit, teamSeatLimitLabel } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { normalizeEmail } from "@/lib/invites";
import { rateLimitOrResponse } from "@/lib/route-rate-limit";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { token } = await params;
  const rateLimited = await rateLimitOrResponse(req, {
    scope: "team-invite-accept",
    identifier: `${me.id}:${token}`,
    limit: 8,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const invite = await prisma.teamInvite.findUnique({
    where: { token },
    include: {
      team: {
        include: { owner: { select: { plan: true, role: true, teamSeats: true } } },
      },
    },
  });
  if (!invite) {
    return NextResponse.json({ error: "Invite not found" }, { status: 404 });
  }
  if (invite.acceptedAt) {
    return NextResponse.json(
      { error: "This invite was already used." },
      { status: 409 },
    );
  }
  if (invite.expiresAt.getTime() < Date.now()) {
    return NextResponse.json(
      { error: "This invite has expired. Ask the team owner to resend it." },
      { status: 410 },
    );
  }
  if (normalizeEmail(invite.email) !== normalizeEmail(me.email)) {
    return NextResponse.json(
      {
        error: "This invite is for a different email address.",
        expectedEmail: invite.email,
      },
      { status: 403 },
    );
  }

  const [currentSeats, alreadyMember] = await Promise.all([
    prisma.teamMembership.count({
      where: { teamId: invite.teamId, active: true },
    }),
    prisma.teamMembership.findFirst({
      where: { teamId: invite.teamId, userId: me.id },
      select: { id: true, active: true },
    }),
  ]);
  const seatLimit = teamSeatLimit(invite.team.owner);
  if ((!alreadyMember || !alreadyMember.active) && currentSeats >= seatLimit) {
    return NextResponse.json(
      {
        error: `This team is at its ${teamSeatLimitLabel(
          invite.team.owner,
        )}-seat plan limit. Ask the team owner to upgrade before accepting.`,
      },
      { status: 403 },
    );
  }

  try {
    await prisma.$transaction([
      alreadyMember
        ? prisma.teamMembership.update({
            where: { id: alreadyMember.id },
            data: {
              active: true,
              deactivatedAt: null,
              schedulingEnabled: true,
              role: invite.role,
            },
          })
        : prisma.teamMembership.create({
            data: {
              teamId: invite.teamId,
              userId: me.id,
              role: invite.role,
            },
          }),
      prisma.teamInvite.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      }),
    ]);
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      // Already a member — mark invite consumed and treat as success.
      await prisma.teamInvite.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      });
    } else {
      return NextResponse.json({ error: "Could not accept invite" }, { status: 500 });
    }
  }

  await logAuditEvent({
    action: "team.invite.accepted",
    userId: me.id,
    actorId: me.id,
    teamId: invite.teamId,
    targetType: "team_invite",
    targetId: invite.id,
    metadata: { role: invite.role },
  });

  return NextResponse.json({
    team: { id: invite.teamId, name: invite.team.name },
  });
}
