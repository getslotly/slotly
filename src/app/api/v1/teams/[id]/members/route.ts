// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  serializeTeamMember,
  TeamMemberCreateSchema,
  TeamMemberPatchSchema,
} from "@/lib/api-teams";
import { logAuditEvent } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";
import { inviteToTeam, reactivationSeatError } from "@/lib/team-invite-create";

async function getManagerMembership(teamId: string, userId: string) {
  return prisma.teamMembership.findFirst({
    where: { teamId, userId, active: true, role: { in: ["OWNER", "ADMIN"] } },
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
    select: { id: true },
  });
  if (!team) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  const members = await prisma.teamMembership.findMany({
    where: { teamId: id },
    orderBy: [{ active: "desc" }, { joinedAt: "asc" }],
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
  });
  return NextResponse.json({ data: members.map(serializeTeamMember) });
}

export async function POST(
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
  const manager = await getManagerMembership(id, user.id);
  if (!manager) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = TeamMemberCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }
  if (parsed.data.role === "ADMIN" && manager.role !== "OWNER") {
    return NextResponse.json(
      { error: "Only the team owner can add admins." },
      { status: 403 },
    );
  }

  const team = await prisma.team.findUnique({
    where: { id },
    include: { owner: { select: { plan: true, role: true, teamSeats: true } } },
  });
  if (!team) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  const identifier = parsed.data.identifier.trim().toLowerCase().replace(/^@/, "");
  const target = await prisma.user.findFirst({
    where: identifier.includes("@")
      ? { email: { equals: identifier, mode: "insensitive" } }
      : { username: identifier },
  });
  if (!target) {
    return NextResponse.json(
      { error: "No Slotly user with that handle or email." },
      { status: 404 },
    );
  }
  if (target.id === user.id) {
    return NextResponse.json(
      { error: "You're already on this team." },
      { status: 400 },
    );
  }

  const alreadyOnTeam = await prisma.teamMembership.findFirst({
    where: { teamId: id, userId: target.id, active: true },
  });
  if (alreadyOnTeam) {
    return NextResponse.json(
      { error: "That user is already on this team." },
      { status: 409 },
    );
  }

  // Never add someone directly: they get an invite and join only if they accept.
  const result = await inviteToTeam({
    team,
    email: target.email,
    role: parsed.data.role,
    inviter: user,
    source: "api",
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(
    {
      data: {
        status: "invited",
        alreadyPending: result.alreadyPending,
        username: target.username,
        role: result.invite.role,
        expiresAt: result.invite.expiresAt.toISOString(),
      },
    },
    { status: 202 },
  );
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
  const manager = await getManagerMembership(id, user.id);
  if (!manager) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = TeamMemberPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const target = await prisma.teamMembership.findFirst({
    where: { teamId: id, userId: parsed.data.userId },
  });
  if (!target) {
    return NextResponse.json({ error: "Member not found." }, { status: 404 });
  }
  if (parsed.data.role !== undefined) {
    if (manager.role !== "OWNER") {
      return NextResponse.json(
        { error: "Only the team owner can change roles." },
        { status: 403 },
      );
    }
    if (target.role === "OWNER") {
      return NextResponse.json(
        { error: "The owner role can't be changed." },
        { status: 400 },
      );
    }
  }
  if (parsed.data.active === false && target.role === "OWNER") {
    return NextResponse.json(
      { error: "Transfer ownership before deactivating the owner." },
      { status: 400 },
    );
  }

  if (parsed.data.role === "OWNER") {
    if (!target.active) {
      return NextResponse.json(
        { error: "Reactivate the member before transferring ownership." },
        { status: 400 },
      );
    }
    const membership = await prisma.$transaction(async (tx) => {
      await tx.teamMembership.update({
        where: { id: manager.id },
        data: { role: "ADMIN" },
      });
      await tx.team.update({ where: { id }, data: { ownerId: target.userId } });
      return tx.teamMembership.update({
        where: { id: target.id },
        data: {
          role: "OWNER",
          active: true,
          deactivatedAt: null,
          schedulingEnabled: true,
        },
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
      });
    });
    await logAuditEvent({
      action: "team.owner.transferred",
      userId: parsed.data.userId,
      actorId: user.id,
      teamId: id,
      targetType: "team_member",
      targetId: membership.id,
      metadata: { source: "api" },
    });
    return NextResponse.json({ data: serializeTeamMember(membership) });
  }

  if (parsed.data.active === true && !target.active) {
    const seatError = await reactivationSeatError(id);
    if (seatError) {
      return NextResponse.json({ error: seatError }, { status: 403 });
    }
  }

  const membership = await prisma.teamMembership.update({
    where: { id: target.id },
    data: {
      role: parsed.data.role,
      active: parsed.data.active,
      deactivatedAt:
        parsed.data.active === false
          ? new Date()
          : parsed.data.active === true
            ? null
            : undefined,
      schedulingEnabled:
        parsed.data.active === false ? false : parsed.data.schedulingEnabled,
      bookingWeight: parsed.data.bookingWeight,
    },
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
  });

  if (parsed.data.active === false) {
    await prisma.teamEventHost.updateMany({
      where: { userId: parsed.data.userId, teamEventType: { teamId: id } },
      data: { enabled: false },
    });
  }
  await logAuditEvent({
    action: "team.member.updated",
    userId: parsed.data.userId,
    actorId: user.id,
    teamId: id,
    targetType: "team_member",
    targetId: membership.id,
    metadata: {
      fields: Object.keys(parsed.data).filter((field) => field !== "userId"),
      source: "api",
    },
  });

  return NextResponse.json({ data: serializeTeamMember(membership) });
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
  const { searchParams } = new URL(req.url);
  const targetUserId = searchParams.get("userId");
  if (!targetUserId) {
    return NextResponse.json({ error: "Missing userId." }, { status: 400 });
  }
  const manager = await getManagerMembership(id, user.id);
  if (!manager) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const target = await prisma.teamMembership.findFirst({
    where: { teamId: id, userId: targetUserId },
  });
  if (!target) {
    return NextResponse.json({ error: "Member not found." }, { status: 404 });
  }
  if (target.role === "OWNER") {
    return NextResponse.json(
      { error: "The owner can't be removed." },
      { status: 400 },
    );
  }

  await prisma.teamMembership.delete({ where: { id: target.id } });
  await logAuditEvent({
    action: "team.member.removed",
    userId: target.userId,
    actorId: user.id,
    teamId: id,
    targetType: "team_member",
    targetId: target.id,
    metadata: { source: "api" },
  });
  return NextResponse.json({ data: { userId: targetUserId, deleted: true } });
}
