// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { User } from "@prisma/client";
import { isSelfHosted } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

export function canUseTeams(user: Pick<User, "plan" | "role">): boolean {
  return isSelfHosted() || user.plan === "TEAM" || user.role === "SUPER_ADMIN";
}

/**
 * Solo users (no team memberships) can delete their own event types.
 * Team members can only delete if they hold OWNER or ADMIN role on at
 * least one team. SUPER_ADMINs bypass.
 */
export async function canDeleteEventTypes(
  user: Pick<User, "id" | "role">,
): Promise<boolean> {
  if (user.role === "SUPER_ADMIN") return true;

  const memberships = await prisma.teamMembership.findMany({
    where: { userId: user.id, active: true },
    select: { role: true },
  });

  if (memberships.length === 0) return true;
  return memberships.some((m) => m.role === "OWNER" || m.role === "ADMIN");
}
