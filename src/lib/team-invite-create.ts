// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { TeamInvite, UserPlan, UserRole } from "@prisma/client";
import { emailDomain, logAuditEvent } from "@/lib/audit-log";
import { buildInviteAcceptUrl, sendTeamInvite } from "@/lib/email";
import {
  computeInviteExpiry,
  generateInviteToken,
  normalizeEmail,
} from "@/lib/invites";
import { teamSeatLimit, teamSeatLimitLabel } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

export type InviteToTeamResult =
  | { ok: true; invite: TeamInvite; alreadyPending: boolean }
  | { ok: false; status: 403 | 409; error: string };

/**
 * Adding someone to a team always goes through an invite they accept themselves.
 * Joining a team shares your schedule with its managers, so nobody may be added
 * directly, whether by username, email, the API or SCIM.
 */
export async function inviteToTeam({
  team,
  email,
  role,
  inviter,
  source,
}: {
  team: {
    id: string;
    name: string;
    owner: { plan: UserPlan; role: UserRole; teamSeats?: number | null };
  };
  email: string;
  role: "ADMIN" | "MEMBER";
  inviter: { id: string; name: string | null; username: string };
  source: "web" | "api" | "scim";
}): Promise<InviteToTeamResult> {
  const normalized = normalizeEmail(email);
  const now = new Date();

  const pending = await prisma.teamInvite.findFirst({
    where: {
      teamId: team.id,
      email: { equals: normalized, mode: "insensitive" },
      acceptedAt: null,
      expiresAt: { gt: now },
    },
  });
  if (pending) return { ok: true, invite: pending, alreadyPending: true };

  const [currentSeats, pendingInvites] = await Promise.all([
    prisma.teamMembership.count({ where: { teamId: team.id, active: true } }),
    prisma.teamInvite.count({
      where: { teamId: team.id, acceptedAt: null, expiresAt: { gt: now } },
    }),
  ]);
  if (currentSeats + pendingInvites >= teamSeatLimit(team.owner)) {
    return {
      ok: false,
      status: 403,
      error: `This team is at its ${teamSeatLimitLabel(
        team.owner,
      )}-seat plan limit. Upgrade before inviting another member.`,
    };
  }

  const token = generateInviteToken();
  const expiresAt = computeInviteExpiry(now);
  const invite = await prisma.teamInvite.create({
    data: {
      teamId: team.id,
      email: normalized,
      role,
      token,
      inviterId: inviter.id,
      expiresAt,
    },
  });

  await sendTeamInvite({
    to: normalized,
    inviterName: inviter.name ?? inviter.username,
    teamName: team.name,
    role,
    acceptUrl: buildInviteAcceptUrl(token),
    expiresAt,
  });

  await logAuditEvent({
    action: "team.invite.sent",
    userId: inviter.id,
    actorId: inviter.id,
    teamId: team.id,
    targetType: "team_invite",
    targetId: invite.id,
    metadata: {
      role,
      source,
      emailDomain: emailDomain(normalized),
      expiresAt: expiresAt.toISOString(),
    },
  });

  return { ok: true, invite, alreadyPending: false };
}

/**
 * Seats are checked when someone is invited and when they accept, and also when a
 * deactivated member is switched back on: otherwise deactivate, invite, reactivate
 * would grow a team past the owner's seats. Pending invites hold seats too.
 * Returns an error message, or null when there is room.
 */
export async function reactivationSeatError(teamId: string): Promise<string | null> {
  const now = new Date();
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { owner: { select: { plan: true, role: true, teamSeats: true } } },
  });
  if (!team) return "Team not found.";
  const [activeSeats, pendingInvites] = await Promise.all([
    prisma.teamMembership.count({ where: { teamId, active: true } }),
    prisma.teamInvite.count({
      where: { teamId, acceptedAt: null, expiresAt: { gt: now } },
    }),
  ]);
  if (activeSeats + pendingInvites < teamSeatLimit(team.owner)) return null;
  return `This team is at its ${teamSeatLimitLabel(
    team.owner,
  )}-seat plan limit. Upgrade before reactivating a member.`;
}
