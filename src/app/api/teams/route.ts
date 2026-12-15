// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";
import { canUseTeams } from "@/lib/teams";
import { ensureDefaultOrganization } from "@/lib/organizations";

const CreateSchema = z.object({
  name: z.string().min(1).max(80),
  slug: z.string().min(2).max(40).optional(),
});

export async function POST(req: Request) {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUseTeams(me)) {
    return NextResponse.json(
      { error: "Team plan required to create teams." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const baseSlug = slugify(parsed.data.slug ?? parsed.data.name);
  if (!baseSlug) {
    return NextResponse.json({ error: "Invalid team URL" }, { status: 400 });
  }
  const organization = await ensureDefaultOrganization(me);

  let slug = baseSlug;
  let attempt = 1;
  while (attempt < 50) {
    try {
      const team = await prisma.team.create({
        data: {
          name: parsed.data.name,
          slug,
          ownerId: me.id,
          organizationId: organization.id,
          members: {
            create: { userId: me.id, role: "OWNER" },
          },
        },
        include: { members: true },
      });
      return NextResponse.json({ team }, { status: 201 });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        const target = err.meta?.target as string[] | string | undefined;
        const targets = Array.isArray(target) ? target : [target ?? ""];
        if (targets.some((t) => t.includes("slug"))) {
          slug = `${baseSlug}-${attempt++}`;
          continue;
        }
      }
      return NextResponse.json({ error: "Failed to create team" }, { status: 500 });
    }
  }
  return NextResponse.json({ error: "Could not find available slug" }, { status: 500 });
}
