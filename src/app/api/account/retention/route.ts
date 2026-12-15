// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";

const BodySchema = z.object({
  bookingRetentionDays: z.union([
    z.literal(null),
    z.number().int().min(30).max(1095),
  ]),
});

export async function PATCH(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid retention setting." }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { bookingRetentionDays: parsed.data.bookingRetentionDays },
    select: { bookingRetentionDays: true },
  });

  await logAuditEvent({
    action: "account.retention.updated",
    userId: user.id,
    actorId: user.id,
    targetType: "user",
    targetId: user.id,
    metadata: { bookingRetentionDays: updated.bookingRetentionDays },
  });

  return NextResponse.json({ bookingRetentionDays: updated.bookingRetentionDays });
}
