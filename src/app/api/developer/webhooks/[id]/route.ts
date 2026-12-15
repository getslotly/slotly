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
      { error: "Developer webhooks require a Standard or Team plan." },
      { status: 402 },
    );
  }

  const { id } = await params;
  const endpoint = await prisma.webhookEndpoint.findFirst({
    where: { id, userId: user.id },
    select: { id: true, url: true },
  });
  if (!endpoint) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.webhookEndpoint.update({
    where: { id },
    data: { active: false },
  });
  await logAuditEvent({
    action: "webhook.disabled",
    userId: user.id,
    actorId: user.id,
    targetType: "webhook",
    targetId: endpoint.id,
    metadata: { url: endpoint.url },
  });
  return NextResponse.json({ ok: true });
}
