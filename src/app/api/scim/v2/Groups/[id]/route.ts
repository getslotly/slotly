// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent } from "@/lib/audit-log";
import { canUseScim } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { inviteToTeam, reactivationSeatError } from "@/lib/team-invite-create";
import { requireScimOwner, scimErrorResponse } from "@/lib/scim";
import { serializeScimGroup } from "@/lib/scim-groups";

const GroupPatchSchema = z.object({
  Operations: z.array(
    z.object({
      op: z.string(),
      path: z.string().optional(),
      value: z.unknown().optional(),
    }),
  ),
});

const GroupReplaceSchema = z.object({
  displayName: z.string().optional(),
  members: z
    .array(
      z.object({
        value: z.string().min(1),
      }),
    )
    .optional()
    .default([]),
});

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getScimGroupContext(req);
  if (context instanceof Response) return context;
  const { id } = await params;
  if (id !== context.teamId) {
    return scimErrorResponse(404, "SCIM group not found.");
  }

  const team = await getScimTeam(context.teamId);
  if (!team) {
    return scimErrorResponse(404, "SCIM group not found.");
  }

  return NextResponse.json(serializeScimGroup(team));
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getScimGroupContext(req);
  if (context instanceof Response) return context;
  const { id } = await params;
  if (id !== context.teamId) {
    return scimErrorResponse(404, "SCIM group not found.");
  }

  const body = await req.json().catch(() => null);
  const parsed = GroupReplaceSchema.safeParse(body);
  if (!parsed.success) {
    return scimErrorResponse(400, "Invalid SCIM group payload.");
  }

  const requestedMemberIds = new Set(
    parsed.data.members.map((member) => member.value.trim()).filter(Boolean),
  );
  const team = await getScimTeam(context.teamId);
  if (!team) return scimErrorResponse(404, "SCIM group not found.");

  for (const memberId of requestedMemberIds) {
    const alreadyActive = team.members.some(
      (member) => member.active && matchesScimMemberValue(member, memberId),
    );
    if (!alreadyActive) {
      const result = await addGroupMember({
        teamId: context.teamId,
        ownerId: context.owner.id,
        memberId,
      });
      if (result instanceof Response) return result;
    }
  }

  for (const member of team.members) {
    const shouldRemainActive = [...requestedMemberIds].some((memberId) =>
      matchesScimMemberValue(member, memberId),
    );
    if (member.active && !shouldRemainActive) {
      await removeGroupMember({
        teamId: context.teamId,
        ownerId: context.owner.id,
        memberId: member.user.id,
      });
    }
  }

  const updatedTeam = await getScimTeam(context.teamId);
  if (!updatedTeam) return scimErrorResponse(404, "SCIM group not found.");
  return NextResponse.json(serializeScimGroup(updatedTeam));
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getScimGroupContext(req);
  if (context instanceof Response) return context;
  const { id } = await params;
  if (id !== context.teamId) {
    return scimErrorResponse(404, "SCIM group not found.");
  }

  const body = await req.json().catch(() => null);
  const parsed = GroupPatchSchema.safeParse(body);
  if (!parsed.success) {
    return scimErrorResponse(400, "Invalid SCIM group patch payload.");
  }

  for (const operation of parsed.data.Operations) {
    const op = operation.op.toLowerCase();
    if (op !== "add" && op !== "remove") {
      return scimErrorResponse(400, "Only add and remove group members are supported.");
    }
    const memberIds = extractMemberIds(operation);
    if (memberIds.length === 0) {
      return scimErrorResponse(400, "Group member operations require member values.");
    }

    for (const memberId of memberIds) {
      if (op === "add") {
        const result = await addGroupMember({
          teamId: context.teamId,
          ownerId: context.owner.id,
          memberId,
        });
        if (result instanceof Response) return result;
      } else {
        await removeGroupMember({
          teamId: context.teamId,
          ownerId: context.owner.id,
          memberId,
        });
      }
    }
  }

  const team = await getScimTeam(context.teamId);
  if (!team) return scimErrorResponse(404, "SCIM group not found.");
  return NextResponse.json(serializeScimGroup(team));
}

async function getScimGroupContext(req: Request) {
  let owner;
  try {
    owner = await requireScimOwner(req);
  } catch {
    return scimErrorResponse(401, "Unauthorized");
  }
  if (!canUseScim(owner) || !owner.scimTeamId) {
    return scimErrorResponse(403, "SCIM provisioning requires the Team plan.");
  }
  return { owner, teamId: owner.scimTeamId };
}

async function getScimTeam(teamId: string) {
  return prisma.team.findUnique({
    where: { id: teamId },
    include: {
      members: {
        include: {
          user: { select: { id: true, email: true, name: true, username: true } },
        },
        orderBy: { joinedAt: "asc" },
      },
    },
  });
}

async function addGroupMember({
  teamId,
  ownerId,
  memberId,
}: {
  teamId: string;
  ownerId: string;
  memberId: string;
}) {
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { id: memberId },
        { email: { equals: memberId, mode: "insensitive" } },
      ],
    },
    select: { id: true, email: true },
  });
  if (!user) return scimErrorResponse(404, `SCIM user ${memberId} not found.`);

  const existing = await prisma.teamMembership.findUnique({
    where: { teamId_userId: { teamId, userId: user.id } },
  });
  if (!existing) {
    // Someone who was never on this team gets an invite they must accept: SCIM never
    // adds an existing Slotly account directly. Past members can be reactivated below.
    const [team, inviter] = await Promise.all([
      prisma.team.findUnique({
        where: { id: teamId },
        select: {
          id: true,
          name: true,
          owner: { select: { plan: true, role: true, teamSeats: true } },
        },
      }),
      prisma.user.findUnique({
        where: { id: ownerId },
        select: { id: true, name: true, username: true },
      }),
    ]);
    if (!team || !inviter) return scimErrorResponse(404, "SCIM group not found.");
    const result = await inviteToTeam({
      team,
      email: user.email,
      role: "MEMBER",
      inviter,
      source: "scim",
    });
    if (!result.ok) return scimErrorResponse(result.status, result.error);
    return null;
  }
  if (!existing.active) {
    // Checked against the team owner's seats, not the SCIM token holder's plan.
    const seatError = await reactivationSeatError(teamId);
    if (seatError) return scimErrorResponse(403, seatError);
  }

  const membership = await prisma.teamMembership.upsert({
    where: { teamId_userId: { teamId, userId: user.id } },
    create: {
      teamId,
      userId: user.id,
      role: "MEMBER",
      active: true,
      schedulingEnabled: true,
    },
    update: {
      active: true,
      schedulingEnabled: true,
      deactivatedAt: null,
    },
  });
  await logAuditEvent({
    action: "scim.group.member.added",
    userId: user.id,
    actorId: ownerId,
    teamId,
    targetType: "team_member",
    targetId: membership.id,
    metadata: { email: user.email },
  });

  return null;
}

async function removeGroupMember({
  teamId,
  ownerId,
  memberId,
}: {
  teamId: string;
  ownerId: string;
  memberId: string;
}) {
  const membership = await prisma.teamMembership.findFirst({
    where: {
      teamId,
      OR: [
        { id: memberId },
        { userId: memberId },
        { user: { email: { equals: memberId, mode: "insensitive" } } },
      ],
    },
    include: { user: { select: { email: true } } },
  });
  // The team owner is never deactivated over SCIM (an IdP group may simply omit them).
  if (!membership || membership.role === "OWNER") return;

  const updated = await prisma.teamMembership.update({
    where: { id: membership.id },
    data: {
      active: false,
      schedulingEnabled: false,
      deactivatedAt: new Date(),
    },
  });
  await logAuditEvent({
    action: "scim.group.member.removed",
    userId: updated.userId,
    actorId: ownerId,
    teamId,
    targetType: "team_member",
    targetId: updated.id,
    metadata: { email: membership.user.email },
  });
}

function extractMemberIds(operation: {
  path?: string;
  value?: unknown;
}) {
  const ids = new Set<string>();
  const pathMatch = operation.path?.match(/members\[value\s+eq\s+"([^"]+)"\]/i);
  if (pathMatch?.[1]) ids.add(pathMatch[1]);

  const value = operation.value;
  if (Array.isArray(value)) {
    for (const item of value) addMemberValue(ids, item);
  } else if (value && typeof value === "object" && "members" in value) {
    const members = (value as { members?: unknown }).members;
    if (Array.isArray(members)) {
      for (const item of members) addMemberValue(ids, item);
    }
  } else {
    addMemberValue(ids, value);
  }

  return [...ids];
}

function addMemberValue(ids: Set<string>, value: unknown) {
  if (typeof value === "string" && value.trim()) {
    ids.add(value.trim());
    return;
  }
  if (!value || typeof value !== "object") return;
  const rawValue = (value as { value?: unknown; userName?: unknown }).value;
  if (typeof rawValue === "string" && rawValue.trim()) {
    ids.add(rawValue.trim());
    return;
  }
  const userName = (value as { userName?: unknown }).userName;
  if (typeof userName === "string" && userName.trim()) {
    ids.add(userName.trim());
  }
}

function matchesScimMemberValue(
  member: NonNullable<Awaited<ReturnType<typeof getScimTeam>>>["members"][number],
  value: string,
) {
  const normalized = value.toLowerCase();
  return (
    member.id === value ||
    member.user.id === value ||
    member.user.email.toLowerCase() === normalized
  );
}
