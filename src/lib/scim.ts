// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";

const SCIM_PREFIX = "scim_slotly_";
const DEFAULT_SCIM_PAGE_SIZE = 100;
const MAX_SCIM_PAGE_SIZE = 200;

export function createScimToken() {
  return `${SCIM_PREFIX}${randomBytes(24).toString("base64url")}`;
}

export function hashScimToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function scimTokenPrefix(token: string) {
  return token.slice(0, 18);
}

export async function requireScimOwner(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error("UNAUTHORIZED");

  const user = await prisma.user.findUnique({
    where: { scimTokenHash: hashScimToken(match[1]) },
  });
  if (!user || !user.scimTeamId) throw new Error("UNAUTHORIZED");
  // The token is only as good as its holder's current role: someone demoted or
  // removed from the team loses SCIM access at once.
  const manager = await prisma.teamMembership.findFirst({
    where: {
      teamId: user.scimTeamId,
      userId: user.id,
      active: true,
      role: { in: ["OWNER", "ADMIN"] },
    },
    select: { id: true },
  });
  if (!manager) throw new Error("UNAUTHORIZED");
  return user;
}

export function scimErrorResponse(status: number, detail: string) {
  return Response.json(
    {
      schemas: ["urn:ietf:params:scim:api:messages:2.0:Error"],
      detail,
      status: String(status),
    },
    { status },
  );
}

export function parseScimPagination(url: URL, totalResults: number) {
  const startIndex = parsePositiveInt(url.searchParams.get("startIndex"), 1);
  const requestedCount = parsePositiveInt(
    url.searchParams.get("count"),
    DEFAULT_SCIM_PAGE_SIZE,
  );
  const count = Math.min(requestedCount, MAX_SCIM_PAGE_SIZE);
  const start = Math.min(Math.max(startIndex - 1, 0), totalResults);
  const end = Math.min(start + count, totalResults);

  return {
    startIndex,
    count,
    start,
    end,
  };
}

export function scimListResponse({
  resources,
  totalResults,
  startIndex,
  itemsPerPage,
}: {
  resources: unknown[];
  totalResults: number;
  startIndex: number;
  itemsPerPage: number;
}) {
  return {
    schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"],
    totalResults,
    startIndex,
    itemsPerPage,
    Resources: resources,
  };
}

export function parseScimEqFilter(filter: string | null, attribute: string) {
  if (!filter) return null;
  const match = filter.match(/^([A-Za-z.]+)\s+eq\s+"([^"]+)"$/i);
  if (!match) return null;
  return match[1].toLowerCase() === attribute.toLowerCase() ? match[2] : null;
}

function parsePositiveInt(value: string | null, fallback: number) {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
