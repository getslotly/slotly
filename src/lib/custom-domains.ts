// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { prisma } from "@/lib/prisma";
import { MARKETING_HOST, isBookingHostOrSubdomain } from "@/lib/urls";

export function normalizeRequestHost(host: string | null) {
  return host?.split(":")[0]?.toLowerCase() ?? null;
}

export function isSlotlyOwnedHost(host: string | null) {
  const normalized = normalizeRequestHost(host);
  if (!normalized) return true;
  return (
    isBookingHostOrSubdomain(normalized) ||
    normalized === MARKETING_HOST.split(":")[0].toLowerCase() ||
    normalized.endsWith(".vercel.app") ||
    normalized === "localhost" ||
    normalized === "127.0.0.1"
  );
}

export async function findVerifiedCustomDomainUser(host: string | null) {
  const domain = normalizeRequestHost(host);
  if (!domain || isSlotlyOwnedHost(domain)) return null;

  return prisma.user.findFirst({
    where: {
      customDomain: { equals: domain, mode: "insensitive" },
      customDomainStatus: "VERIFIED",
    },
  });
}
