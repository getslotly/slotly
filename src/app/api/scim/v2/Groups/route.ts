// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { canUseScim } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { serializeScimGroup } from "@/lib/scim-groups";
import {
  parseScimEqFilter,
  parseScimPagination,
  requireScimOwner,
  scimErrorResponse,
  scimListResponse,
} from "@/lib/scim";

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
  const displayNameFilter = parseScimEqFilter(
    url.searchParams.get("filter"),
    "displayName",
  );
  const team = await prisma.team.findUnique({
    where: { id: owner.scimTeamId },
    include: {
      members: {
        include: {
          user: { select: { id: true, email: true, name: true, username: true } },
        },
        orderBy: { joinedAt: "asc" },
      },
    },
  });
  const resources =
    team && (!displayNameFilter || team.name === displayNameFilter)
      ? [serializeScimGroup(team)]
      : [];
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
