// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";

const ProgressSchema = z.object({
  tourCompleted: z.boolean().optional(),
  checklistCompleted: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = ProgressSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid onboarding update." }, { status: 400 });
  }

  const data: {
    onboardingTourCompletedAt?: Date;
    onboardingChecklistCompletedAt?: Date;
  } = {};
  const metadata: Record<string, boolean> = {};

  if (parsed.data.tourCompleted && !user.onboardingTourCompletedAt) {
    data.onboardingTourCompletedAt = new Date();
    metadata.tourCompleted = true;
  }
  if (
    parsed.data.checklistCompleted &&
    !user.onboardingChecklistCompletedAt
  ) {
    data.onboardingChecklistCompletedAt = new Date();
    metadata.checklistCompleted = true;
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({
      ok: true,
      onboardingTourCompletedAt: user.onboardingTourCompletedAt,
      onboardingChecklistCompletedAt: user.onboardingChecklistCompletedAt,
    });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data,
    select: {
      onboardingTourCompletedAt: true,
      onboardingChecklistCompletedAt: true,
    },
  });

  await logAuditEvent({
    action: "onboarding.progress.updated",
    userId: user.id,
    actorId: user.id,
    targetType: "user",
    targetId: user.id,
    metadata,
  });

  return NextResponse.json({ ok: true, ...updated });
}
