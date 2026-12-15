// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit-log";
import { canUseDeveloperPlatform } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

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
  if (!canUseDeveloperPlatform(user)) {
    return NextResponse.json(
      { error: "Developer API access requires a Standard or Team plan." },
      { status: 402 },
    );
  }

  const { id } = await params;
  const key = await prisma.apiKey.findFirst({
    where: { id, userId: user.id, revokedAt: null },
    select: { id: true, name: true, keyPrefix: true },
  });
  if (!key) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.apiKey.update({
    where: { id },
    data: { revokedAt: new Date() },
  });
  await logAuditEvent({
    action: "api_key.revoked",
    userId: user.id,
    actorId: user.id,
    targetType: "api_key",
    targetId: key.id,
    metadata: { name: key.name, keyPrefix: key.keyPrefix },
  });
  return NextResponse.json({ ok: true });
}
