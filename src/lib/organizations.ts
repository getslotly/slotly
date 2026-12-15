// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

type UserForOrganization = {
  id: string;
  name: string | null;
  username: string;
};

export async function ensureDefaultOrganization(user: UserForOrganization) {
  const owned = await prisma.organization.findFirst({
    where: { ownerId: user.id },
    orderBy: { createdAt: "asc" },
  });
  if (owned) {
    await attachOwnedTeamsToOrganization(user.id, owned.id);
    return owned;
  }

  const existing = await prisma.organization.findFirst({
    where: {
      teams: { some: { members: { some: { userId: user.id, active: true } } } },
    },
    orderBy: { createdAt: "asc" },
  });
  if (existing) return existing;

  const baseName = user.name ? `${user.name}'s Organization` : "My Organization";
  const baseSlug = slugify(`${user.username}-organization`) || `org-${user.id}`;

  const organization = await prisma.organization.create({
    data: {
      name: baseName,
      slug: await uniqueOrganizationSlug(baseSlug),
      ownerId: user.id,
    },
  });
  await attachOwnedTeamsToOrganization(user.id, organization.id);
  return organization;
}

export async function uniqueOrganizationSlug(baseSlug: string) {
  let slug = baseSlug;
  let attempt = 1;

  while (attempt < 50) {
    const existing = await prisma.organization.findUnique({ where: { slug } });
    if (!existing) return slug;
    slug = `${baseSlug}-${attempt++}`;
  }

  return `${baseSlug}-${Date.now()}`;
}

async function attachOwnedTeamsToOrganization(userId: string, organizationId: string) {
  await prisma.team.updateMany({
    where: { ownerId: userId, organizationId: null },
    data: { organizationId },
  });
}
