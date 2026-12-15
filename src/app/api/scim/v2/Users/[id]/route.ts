// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { z } from "zod";
import { logAuditEvent } from "@/lib/audit-log";
import { canUseScim } from "@/lib/plans";
import { reactivationSeatError } from "@/lib/team-invite-create";
import { prisma } from "@/lib/prisma";
import { requireScimOwner, scimErrorResponse } from "@/lib/scim";
import { serializeScimPendingInvite, serializeScimUser } from "@/lib/scim-users";

const PatchUserSchema = z.object({
  active: z.boolean().optional(),
  Operations: z
    .array(
      z.object({
        op: z.string(),
        path: z.string().optional(),
        value: z.unknown().optional(),
      }),
    )
    .optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Params) {
  const context = await getScimContext(req);
  if (context instanceof Response) return context;

  const { id } = await params;
  const member = await findTeamMember(context.teamId, id);
  if (!member) {
    const invite = await findTeamInvite(context.teamId, id);
    if (!invite) return scimErrorResponse(404, "SCIM user not found.");
    return Response.json(serializeScimPendingInvite(invite));
  }

  return Response.json(serializeScimUser(member));
}

export async function PATCH(req: Request, { params }: Params) {
  const context = await getScimContext(req);
  if (context instanceof Response) return context;

  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = PatchUserSchema.safeParse(body);
  if (!parsed.success) {
    return scimErrorResponse(400, "Invalid SCIM patch payload.");
  }

  const active = resolveActiveValue(parsed.data);
  if (active === null) {
    return scimErrorResponse(400, "Only active status updates are supported.");
  }

  const existing = await findTeamMember(context.teamId, id);
  if (!existing) {
    const invite = await findTeamInvite(context.teamId, id);
    if (!invite) return scimErrorResponse(404, "SCIM user not found.");
    if (active) {
      const updatedInvite = await prisma.teamInvite.update({
        where: { id: invite.id },
        data: { expiresAt: addDays(new Date(), 14), invitedAt: new Date() },
      });
      await logAuditEvent({
        action: "scim.invite.reactivated",
        userId: context.ownerId,
        actorId: context.ownerId,
        teamId: context.teamId,
        targetType: "team_invite",
        targetId: updatedInvite.id,
        metadata: { email: updatedInvite.email },
      });
      return Response.json(serializeScimPendingInvite(updatedInvite));
    }

    const updatedInvite = await prisma.teamInvite.update({
      where: { id: invite.id },
      data: { expiresAt: new Date() },
    });
    await logAuditEvent({
      action: "scim.invite.deactivated",
      userId: context.ownerId,
      actorId: context.ownerId,
      teamId: context.teamId,
      targetType: "team_invite",
      targetId: updatedInvite.id,
      metadata: { email: updatedInvite.email },
    });
    return Response.json(serializeScimPendingInvite(updatedInvite));
  }

  if (!active && existing.role === "OWNER") {
    return scimErrorResponse(
      400,
      "The team owner can't be deactivated over SCIM. Transfer ownership first.",
    );
  }

  if (active && !existing.active) {
    const seatError = await reactivationSeatError(context.teamId);
    if (seatError) return scimErrorResponse(403, seatError);
  }

  const member = await prisma.teamMembership.update({
    where: { id: existing.id },
    data: {
      active,
      schedulingEnabled: active,
      deactivatedAt: active ? null : new Date(),
    },
    include: {
      user: { select: { id: true, email: true, name: true, username: true } },
    },
  });

  await logAuditEvent({
    action: active ? "scim.user.reactivated" : "scim.user.deactivated",
    userId: member.userId,
    actorId: context.ownerId,
    teamId: context.teamId,
    targetType: "team_member",
    targetId: member.id,
    metadata: { email: member.user.email },
  });

  return Response.json(serializeScimUser(member));
}

export async function DELETE(req: Request, { params }: Params) {
  const context = await getScimContext(req);
  if (context instanceof Response) return context;

  const { id } = await params;
  const existing = await findTeamMember(context.teamId, id);
  if (!existing) {
    const invite = await findTeamInvite(context.teamId, id);
    if (!invite) return scimErrorResponse(404, "SCIM user not found.");
    await prisma.teamInvite.delete({ where: { id: invite.id } });
    await logAuditEvent({
      action: "scim.invite.deleted",
      userId: context.ownerId,
      actorId: context.ownerId,
      teamId: context.teamId,
      targetType: "team_invite",
      targetId: invite.id,
      metadata: { email: invite.email },
    });
    return new Response(null, { status: 204 });
  }

  if (existing.role === "OWNER") {
    return scimErrorResponse(
      400,
      "The team owner can't be deactivated over SCIM. Transfer ownership first.",
    );
  }

  const member = await prisma.teamMembership.update({
    where: { id: existing.id },
    data: {
      active: false,
      schedulingEnabled: false,
      deactivatedAt: new Date(),
    },
    include: {
      user: { select: { id: true, email: true, name: true, username: true } },
    },
  });

  await logAuditEvent({
    action: "scim.user.deactivated",
    userId: member.userId,
    actorId: context.ownerId,
    teamId: context.teamId,
    targetType: "team_member",
    targetId: member.id,
    metadata: { email: member.user.email },
  });

  return new Response(null, { status: 204 });
}

async function getScimContext(req: Request) {
  let owner;
  try {
    owner = await requireScimOwner(req);
  } catch {
    return scimErrorResponse(401, "Unauthorized");
  }
  if (!canUseScim(owner) || !owner.scimTeamId) {
    return scimErrorResponse(403, "SCIM provisioning requires the Team plan.");
  }
  return { ownerId: owner.id, teamId: owner.scimTeamId };
}

async function findTeamMember(teamId: string, id: string) {
  return prisma.teamMembership.findFirst({
    where: {
      teamId,
      OR: [{ id }, { userId: id }],
    },
    include: {
      user: { select: { id: true, email: true, name: true, username: true } },
    },
  });
}

async function findTeamInvite(teamId: string, id: string) {
  return prisma.teamInvite.findFirst({
    where: {
      teamId,
      acceptedAt: null,
      OR: [{ id }, { email: { equals: id, mode: "insensitive" } }],
    },
  });
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function resolveActiveValue(data: z.infer<typeof PatchUserSchema>) {
  if (typeof data.active === "boolean") return data.active;

  for (const operation of data.Operations ?? []) {
    const isActivePath = operation.path?.toLowerCase() === "active";
    const value =
      isActivePath || typeof operation.value === "boolean"
        ? operation.value
        : (operation.value as { active?: unknown } | null | undefined)?.active;
    if (typeof value === "boolean") return value;
  }

  return null;
}
