// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { uniqueOrganizationSlug } from "@/lib/organizations";
import { slugify } from "@/lib/utils";

const CreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export async function POST(req: Request) {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input." },
      { status: 400 },
    );
  }

  const baseSlug = slugify(parsed.data.name) || `organization-${me.username}`;
  const organization = await prisma.organization.create({
    data: {
      name: parsed.data.name,
      slug: await uniqueOrganizationSlug(baseSlug),
      ownerId: me.id,
    },
    select: { id: true, name: true, slug: true },
  });

  return NextResponse.json({ organization }, { status: 201 });
}
