// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const UpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  organizationId: z.string().min(1).optional(),
  shareCalendarWithOrganization: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const membership = await prisma.teamMembership.findFirst({
    where: {
      teamId: id,
      userId: me.id,
      active: true,
      role: { in: ["OWNER", "ADMIN"] },
    },
    select: { id: true, role: true },
  });
  if (!membership) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input." },
      { status: 400 },
    );
  }

  if (
    parsed.data.name === undefined &&
    parsed.data.organizationId === undefined &&
    parsed.data.shareCalendarWithOrganization === undefined
  ) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }
  if (parsed.data.organizationId !== undefined) {
    const targetOrganization = await prisma.organization.findFirst({
      where: { id: parsed.data.organizationId, ownerId: me.id },
      select: { id: true },
    });
    if (!targetOrganization) {
      return NextResponse.json(
        { error: "Organization not found." },
        { status: 404 },
      );
    }
    if (membership.role !== "OWNER") {
      return NextResponse.json(
        { error: "Only the team owner can move a team between organizations." },
        { status: 403 },
      );
    }
  }

  const updated = await prisma.team.update({
    where: { id },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.organizationId !== undefined
        ? { organizationId: parsed.data.organizationId }
        : {}),
      ...(parsed.data.shareCalendarWithOrganization !== undefined
        ? {
            shareCalendarWithOrganization:
              parsed.data.shareCalendarWithOrganization,
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      slug: true,
      organizationId: true,
      shareCalendarWithOrganization: true,
    },
  });

  return NextResponse.json({ team: updated });
}
