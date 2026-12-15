// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type DashboardScheduleScope = {
  teamIds: string[];
  organizationMemberIds: string[];
};

export async function getDashboardScheduleScope(
  userId: string,
): Promise<DashboardScheduleScope> {
  const [memberships, ownedOrganizations] = await Promise.all([
    prisma.teamMembership.findMany({
      where: { userId, active: true },
      select: { teamId: true, team: { select: { organizationId: true } } },
    }),
    prisma.organization.findMany({
      where: { ownerId: userId },
      select: { id: true },
    }),
  ]);

  const directTeamIds = memberships.map((membership) => membership.teamId);
  const organizationIds = Array.from(
    new Set([
      ...memberships
        .map((membership) => membership.team.organizationId)
        .filter((id): id is string => Boolean(id)),
      ...ownedOrganizations.map((organization) => organization.id),
    ]),
  );

  const teamClauses = [
    directTeamIds.length ? { id: { in: directTeamIds } } : undefined,
    organizationIds.length
      ? {
          organizationId: { in: organizationIds },
          shareCalendarWithOrganization: true,
        }
      : undefined,
  ].filter(Boolean) as Prisma.TeamWhereInput[];
  const organizationTeams = teamClauses.length
    ? await prisma.team.findMany({
        where: { OR: teamClauses },
        select: {
          id: true,
          members: {
            where: { active: true },
            select: { userId: true },
          },
        },
      })
    : [];

  return {
    teamIds: Array.from(new Set(organizationTeams.map((team) => team.id))),
    organizationMemberIds: Array.from(
      new Set([
        userId,
        ...organizationTeams.flatMap((team) =>
          team.members.map((member) => member.userId),
        ),
      ]),
    ),
  };
}

export function accessibleBookingWhere(
  userId: string,
  scope: DashboardScheduleScope,
): Prisma.BookingWhereInput {
  const clauses: Prisma.BookingWhereInput[] = [
    { eventType: { userId } },
    { assignedHostId: userId },
  ];

  if (scope.organizationMemberIds.length > 0) {
    clauses.push(
      { eventType: { userId: { in: scope.organizationMemberIds } } },
      { assignedHostId: { in: scope.organizationMemberIds } },
    );
  }
  if (scope.teamIds.length > 0) {
    clauses.push({ teamEventType: { teamId: { in: scope.teamIds } } });
  }

  return { OR: clauses };
}

/**
 * Bookings a user may act on or export in bulk: their own, ones assigned to them,
 * and bookings of team event types on teams they manage (OWNER or ADMIN, or teams
 * in an organization they own). Teammates' personal bookings stay visible on the
 * shared calendar but can't be cancelled or exported by other members.
 */
export async function manageableBookingWhere(
  userId: string,
): Promise<Prisma.BookingWhereInput> {
  const managed = await prisma.teamMembership.findMany({
    where: { userId, active: true, role: { in: ["OWNER", "ADMIN"] } },
    select: { teamId: true },
  });
  const clauses: Prisma.BookingWhereInput[] = [
    { eventType: { userId } },
    { assignedHostId: userId },
    { teamEventType: { team: { organization: { ownerId: userId } } } },
  ];
  if (managed.length > 0) {
    clauses.push({
      teamEventType: { teamId: { in: managed.map((m) => m.teamId) } },
    });
  }
  return { OR: clauses };
}
