// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const PatchSchema = z.object({
  active: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }
  if (parsed.data.active === undefined) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  const { id } = await params;
  const existing = await prisma.managedEventTemplate.findFirst({
    where: {
      id,
      organization: { ownerId: user.id },
    },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Managed event template not found." },
      { status: 404 },
    );
  }

  const template = await prisma.managedEventTemplate.update({
    where: { id },
    data: { active: parsed.data.active },
  });
  return NextResponse.json({ template });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const result = await prisma.managedEventTemplate.deleteMany({
    where: {
      id,
      organization: { ownerId: user.id },
    },
  });
  if (result.count === 0) {
    return NextResponse.json(
      { error: "Managed event template not found." },
      { status: 404 },
    );
  }
  return NextResponse.json({ ok: true });
}
