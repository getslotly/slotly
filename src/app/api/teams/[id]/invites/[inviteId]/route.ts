// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  buildInviteAcceptUrl,
  sendTeamInvite,
} from "@/lib/email";
import { computeInviteExpiry } from "@/lib/invites";

async function assertOwnerOrAdmin(teamId: string, userId: string) {
  const m = await prisma.teamMembership.findFirst({
    where: { teamId, userId, active: true, role: { in: ["OWNER", "ADMIN"] } },
  });
  return m !== null;
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; inviteId: string }> },
) {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id, inviteId } = await params;

  if (!(await assertOwnerOrAdmin(id, me.id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const invite = await prisma.teamInvite.findFirst({
    where: { id: inviteId, teamId: id },
  });
  if (!invite) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await prisma.teamInvite.delete({ where: { id: inviteId } });
  return NextResponse.json({ ok: true });
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string; inviteId: string }> },
) {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id, inviteId } = await params;

  if (!(await assertOwnerOrAdmin(id, me.id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const invite = await prisma.teamInvite.findFirst({
    where: { id: inviteId, teamId: id },
    include: { team: true },
  });
  if (!invite) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (invite.acceptedAt) {
    return NextResponse.json(
      { error: "Invite was already accepted." },
      { status: 400 },
    );
  }

  const expiresAt = computeInviteExpiry();
  const updated = await prisma.teamInvite.update({
    where: { id: inviteId },
    data: { expiresAt, invitedAt: new Date() },
  });

  await sendTeamInvite({
    to: invite.email,
    inviterName: me.name ?? me.username,
    teamName: invite.team.name,
    role: invite.role as "ADMIN" | "MEMBER",
    acceptUrl: buildInviteAcceptUrl(invite.token),
    expiresAt,
  });

  return NextResponse.json({ invite: updated });
}
