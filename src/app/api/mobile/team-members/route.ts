// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent } from "@/lib/audit-log";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { reactivationSeatError } from "@/lib/team-invite-create";

const UpdateMobileTeamMemberSchema = z.object({
  teamId: z.string().min(1),
  userId: z.string().uuid(),
  role: z.enum(["ADMIN", "MEMBER"]).optional(),
  active: z.boolean().optional(),
  schedulingEnabled: z.boolean().optional(),
  bookingWeight: z.number().int().min(1).max(10).optional(),
});

export async function PATCH(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateMobileTeamMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid team member input." }, { status: 400 });
  }

  const manager = await prisma.teamMembership.findFirst({
    where: {
      teamId: parsed.data.teamId,
      userId: user.id,
      active: true,
      role: { in: ["OWNER", "ADMIN"] },
    },
  });
  if (!manager) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const target = await prisma.teamMembership.findFirst({
    where: { teamId: parsed.data.teamId, userId: parsed.data.userId },
    include: { user: { select: { name: true, email: true } } },
  });
  if (!target) {
    return NextResponse.json({ error: "Not on team." }, { status: 404 });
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
        { error: "The owner role can't be changed from mobile." },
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

  if (parsed.data.active === true && !target.active) {
    const seatError = await reactivationSeatError(parsed.data.teamId);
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
    include: { user: { select: { name: true, email: true } } },
  });

  if (parsed.data.active === false) {
    await prisma.teamEventHost.updateMany({
      where: {
        userId: parsed.data.userId,
        teamEventType: { teamId: parsed.data.teamId },
      },
      data: { enabled: false },
    });
  }

  await logAuditEvent({
    action:
      parsed.data.active === false
        ? "team.member.deactivated"
        : parsed.data.active === true
          ? "team.member.reactivated"
          : parsed.data.role
            ? "team.member.role.updated"
            : "team.member.settings.updated",
    userId: parsed.data.userId,
    actorId: user.id,
    teamId: parsed.data.teamId,
    targetType: "team_member",
    targetId: membership.id,
    metadata: {
      fields: Object.keys(parsed.data).filter((field) => !["teamId", "userId"].includes(field)),
      role: parsed.data.role,
      active: parsed.data.active,
    },
  });

  return NextResponse.json({
    data: {
      id: membership.id,
      userId: membership.userId,
      name: membership.user.name ?? membership.user.email,
      email: membership.user.email,
      role: membership.role,
      schedulingEnabled: membership.schedulingEnabled,
      bookingWeight: membership.bookingWeight,
    },
  });
}
