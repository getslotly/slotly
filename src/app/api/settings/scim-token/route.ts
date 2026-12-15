// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit-log";
import { canUseScim } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { createScimToken, hashScimToken, scimTokenPrefix } from "@/lib/scim";

const CreateSchema = z.object({
  teamId: z.string().min(1),
});

export async function POST(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUseScim(user)) {
    return NextResponse.json(
      { error: "SCIM provisioning requires the Team plan." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Pick a team to provision." }, { status: 400 });
  }

  const membership = await prisma.teamMembership.findFirst({
    where: {
      teamId: parsed.data.teamId,
      userId: user.id,
      active: true,
      role: { in: ["OWNER", "ADMIN"] },
    },
    include: { team: { select: { id: true, name: true } } },
  });
  if (!membership) {
    return NextResponse.json(
      { error: "You must be a team owner or admin to enable SCIM." },
      { status: 403 },
    );
  }

  const token = createScimToken();
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      scimTokenHash: hashScimToken(token),
      scimTokenPrefix: scimTokenPrefix(token),
      scimTokenCreatedAt: new Date(),
      scimTeamId: membership.teamId,
    },
    select: {
      scimTokenPrefix: true,
      scimTokenCreatedAt: true,
      scimTeamId: true,
    },
  });
  await logAuditEvent({
    action: "scim.token.created",
    userId: user.id,
    actorId: user.id,
    teamId: membership.teamId,
    targetType: "scim_token",
    targetId: user.id,
    metadata: { teamName: membership.team.name },
  });
  return NextResponse.json({
    token,
    scim: serializeScim(updated),
  });
}

export async function DELETE() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const teamId = user.scimTeamId;
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      scimTokenHash: null,
      scimTokenPrefix: null,
      scimTokenCreatedAt: null,
      scimTeamId: null,
    },
    select: {
      scimTokenPrefix: true,
      scimTokenCreatedAt: true,
      scimTeamId: true,
    },
  });
  await logAuditEvent({
    action: "scim.token.revoked",
    userId: user.id,
    actorId: user.id,
    teamId,
    targetType: "scim_token",
    targetId: user.id,
    metadata: {},
  });
  return NextResponse.json({ scim: serializeScim(updated) });
}

function serializeScim(scim: {
  scimTokenPrefix: string | null;
  scimTokenCreatedAt: Date | null;
  scimTeamId: string | null;
}) {
  return {
    tokenPrefix: scim.scimTokenPrefix,
    tokenCreatedAt: scim.scimTokenCreatedAt?.toISOString() ?? null,
    teamId: scim.scimTeamId,
    baseUrl: "/api/scim/v2",
  };
}
