// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";
import { inviteToTeam, reactivationSeatError } from "@/lib/team-invite-create";

const AddSchema = z.object({
  username: z.string().min(1).max(80).optional(),
  identifier: z.string().min(1).max(120).optional(),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
}).refine((value) => value.username || value.identifier, {
  message: "Username or email is required.",
});

const UpdateSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["OWNER", "ADMIN", "MEMBER"]).optional(),
  active: z.boolean().optional(),
  schedulingEnabled: z.boolean().optional(),
  bookingWeight: z.number().int().min(1).max(10).optional(),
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
  const parsed = AddSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  if (parsed.data.role === "ADMIN" && manager.role !== "OWNER") {
    return NextResponse.json(
      { error: "Only the team owner can add admins." },
      { status: 403 },
    );
  }

  const identifier = (parsed.data.identifier ?? parsed.data.username ?? "")
    .trim()
    .toLowerCase()
    .replace(/^@/, "");
  const target = await prisma.user.findFirst({
    where: identifier.includes("@")
      ? { email: { equals: identifier, mode: "insensitive" } }
      : { username: identifier },
  });
  if (!target) {
    return NextResponse.json(
      { error: "No Slotly user with that handle." },
      { status: 404 },
    );
  }
  if (target.id === me.id) {
    return NextResponse.json(
      { error: "You're already on the team." },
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
    inviter: me,
    source: "web",
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(
    {
      invited: true,
      alreadyPending: result.alreadyPending,
      user: { name: target.name, username: target.username },
    },
    { status: 202 },
  );
}

export async function PATCH(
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

  const manager = await getManagerMembership(id, me.id);
  if (!manager) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const target = await prisma.teamMembership.findFirst({
    where: { teamId: id, userId: parsed.data.userId },
  });
  if (!target) {
    return NextResponse.json({ error: "Not on team" }, { status: 404 });
  }
  if (parsed.data.role !== undefined) {
    if (manager.role !== "OWNER") {
      return NextResponse.json(
        { error: "Only the team owner can change roles." },
        { status: 403 },
      );
    }
    if (parsed.data.role === "OWNER" && !target.active) {
      return NextResponse.json(
        { error: "Reactivate the member before transferring ownership." },
        { status: 400 },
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
    const membership = await prisma.$transaction(async (tx) => {
      await tx.teamMembership.update({
        where: { id: manager.id },
        data: { role: "ADMIN" },
      });
      await tx.team.update({
        where: { id },
        data: { ownerId: target.userId },
      });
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
      actorId: me.id,
      teamId: id,
      targetType: "team_member",
      targetId: membership.id,
      metadata: { previousOwnerId: me.id },
    });
    return NextResponse.json({ membership });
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
    action: parsed.data.active === false
      ? "team.member.deactivated"
      : parsed.data.active === true
        ? "team.member.reactivated"
        : parsed.data.role
      ? "team.member.role.updated"
      : "team.member.settings.updated",
    userId: parsed.data.userId,
    actorId: me.id,
    teamId: id,
    targetType: "team_member",
    targetId: membership.id,
    metadata: {
      fields: Object.keys(parsed.data).filter((field) => field !== "userId"),
      role: parsed.data.role,
      active: parsed.data.active,
    },
  });

  return NextResponse.json({ membership });
}

export async function DELETE(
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
  const { searchParams } = new URL(req.url);
  const targetUserId = searchParams.get("userId");
  if (!targetUserId)
    return NextResponse.json({ error: "Missing userId" }, { status: 400 });

  if (!(await getManagerMembership(id, me.id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const target = await prisma.teamMembership.findFirst({
    where: { teamId: id, userId: targetUserId },
  });
  if (!target) {
    return NextResponse.json({ error: "Not on team" }, { status: 404 });
  }
  if (target.role === "OWNER") {
    return NextResponse.json(
      { error: "Can't remove the team owner." },
      { status: 400 },
    );
  }

  await prisma.teamMembership.delete({ where: { id: target.id } });
  await logAuditEvent({
    action: "team.member.removed",
    userId: target.userId,
    actorId: me.id,
    teamId: id,
    targetType: "team_member",
    targetId: target.id,
    metadata: { role: target.role },
  });
  return NextResponse.json({ ok: true });
}
