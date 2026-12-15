// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent } from "@/lib/audit-log";
import { normalizeEmail } from "@/lib/invites";
import { canUseScim, teamSeatLimit, teamSeatLimitLabel } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { inviteToTeam } from "@/lib/team-invite-create";
import {
  parseScimEqFilter,
  parseScimPagination,
  requireScimOwner,
  scimErrorResponse,
  scimListResponse,
} from "@/lib/scim";
import { serializeScimPendingInvite, serializeScimUser } from "@/lib/scim-users";

const CreateUserSchema = z.object({
  userName: z.string().email(),
  active: z.boolean().optional().default(true),
  name: z
    .object({
      givenName: z.string().optional(),
      familyName: z.string().optional(),
      formatted: z.string().optional(),
    })
    .optional(),
});

export async function GET(req: Request) {
  let owner;
  try {
    owner = await requireScimOwner(req);
  } catch {
    return scimErrorResponse(401, "Unauthorized");
  }
  if (!canUseScim(owner) || !owner.scimTeamId) {
    return scimErrorResponse(403, "SCIM provisioning requires the Team plan.");
  }

  const url = new URL(req.url);
  const userNameFilter = parseScimEqFilter(url.searchParams.get("filter"), "userName");
  const [members, invites] = await Promise.all([
    prisma.teamMembership.findMany({
      where: { teamId: owner.scimTeamId },
      include: {
        user: { select: { id: true, email: true, name: true, username: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.teamInvite.findMany({
      where: {
        teamId: owner.scimTeamId,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { invitedAt: "asc" },
    }),
  ]);
  const resources = [
    ...members.map((member) => serializeScimUser(member)),
    ...invites.map((invite) => serializeScimPendingInvite(invite)),
  ].filter((resource) =>
    userNameFilter
      ? resource.userName.toLowerCase() === userNameFilter.toLowerCase()
      : true,
  );
  const page = parseScimPagination(url, resources.length);
  const pagedResources = resources.slice(page.start, page.end);

  return NextResponse.json(
    scimListResponse({
      resources: pagedResources,
      totalResults: resources.length,
      startIndex: page.startIndex,
      itemsPerPage: pagedResources.length,
    }),
  );
}

export async function POST(req: Request) {
  let owner;
  try {
    owner = await requireScimOwner(req);
  } catch {
    return scimErrorResponse(401, "Unauthorized");
  }
  if (!canUseScim(owner) || !owner.scimTeamId) {
    return scimErrorResponse(403, "SCIM provisioning requires the Team plan.");
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateUserSchema.safeParse(body);
  if (!parsed.success) {
    return scimErrorResponse(400, "Invalid SCIM user payload.");
  }
  const email = normalizeEmail(parsed.data.userName);
  const team = await prisma.team.findUnique({
    where: { id: owner.scimTeamId },
    include: { owner: { select: { plan: true, role: true, teamSeats: true } } },
  });
  if (!team) return scimErrorResponse(404, "Provisioning team not found.");

  const existingInvite = await prisma.teamInvite.findFirst({
    where: {
      teamId: team.id,
      email: { equals: email, mode: "insensitive" },
      acceptedAt: null,
      expiresAt: { gt: new Date() },
    },
  });
  if (existingInvite) {
    return NextResponse.json(serializeScimPendingInvite(existingInvite), {
      status: 200,
    });
  }

  const [currentSeats, pendingInvites] = await Promise.all([
    prisma.teamMembership.count({ where: { teamId: team.id, active: true } }),
    prisma.teamInvite.count({
      where: { teamId: team.id, acceptedAt: null, expiresAt: { gt: new Date() } },
    }),
  ]);
  const seatLimit = teamSeatLimit(team.owner);
  if (currentSeats + pendingInvites >= seatLimit) {
    return scimErrorResponse(
      403,
      `This team is at its ${teamSeatLimitLabel(team.owner)}-seat plan limit.`,
    );
  }

  // Existing users and new people alike get an invite they must accept: SCIM never
  // adds an existing Slotly account to a team directly.
  const result = await inviteToTeam({
    team,
    email,
    role: "MEMBER",
    inviter: owner,
    source: "scim",
  });
  if (!result.ok) return scimErrorResponse(result.status, result.error);
  await logAuditEvent({
    action: "scim.invite.created",
    userId: owner.id,
    actorId: owner.id,
    teamId: team.id,
    targetType: "team_invite",
    targetId: result.invite.id,
    metadata: { email },
  });
  return NextResponse.json(serializeScimPendingInvite(result.invite), {
    status: result.alreadyPending ? 200 : 201,
  });
}
