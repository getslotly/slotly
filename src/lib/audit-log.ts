// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type AuditMetadata = Prisma.InputJsonObject;

type AuditLogInput = {
  action: string;
  userId?: string | null;
  actorId?: string | null;
  teamId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: AuditMetadata;
};

export async function logAuditEvent(input: AuditLogInput) {
  try {
    await prisma.auditLog.create({
      data: {
        action: input.action,
        userId: input.userId ?? input.actorId ?? null,
        actorId: input.actorId ?? null,
        teamId: input.teamId ?? null,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        metadata: input.metadata ?? {},
      },
    });
  } catch (error) {
    console.error("[audit-log] failed to record event", {
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      error,
    });
  }
}

export function emailDomain(email: string | null | undefined) {
  return email?.split("@")[1]?.toLowerCase() ?? null;
}
