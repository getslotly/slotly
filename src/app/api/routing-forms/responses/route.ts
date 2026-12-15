// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimitOrResponse } from "@/lib/route-rate-limit";

const ResponseSchema = z.object({
  routingFormId: z.string().min(1),
  targetEventTypeId: z.string().min(1),
  matchedRuleIndex: z.number().int().min(0).max(50).nullable().optional(),
  answers: z.record(z.string().max(160), z.string().max(500)).default({}),
  referrer: z.string().url().max(500).nullable().optional(),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = ResponseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid routing response." }, { status: 400 });
  }

  const rateLimited = await rateLimitOrResponse(req, {
    scope: "routing-form-response",
    identifier: parsed.data.routingFormId,
    limit: 30,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const form = await prisma.routingForm.findFirst({
    where: { id: parsed.data.routingFormId, active: true },
    select: {
      id: true,
      userId: true,
      targetEventTypeId: true,
      routingRules: true,
    },
  });
  if (!form) {
    return NextResponse.json({ error: "Routing form not found." }, { status: 404 });
  }

  const ruleTargetIds = normalizeRuleTargetIds(form.routingRules);
  const allowedTargetIds = new Set([form.targetEventTypeId, ...ruleTargetIds]);
  if (!allowedTargetIds.has(parsed.data.targetEventTypeId)) {
    return NextResponse.json({ error: "Invalid routing target." }, { status: 400 });
  }

  await prisma.routingFormResponse.create({
    data: {
      routingFormId: form.id,
      userId: form.userId,
      targetEventTypeId: parsed.data.targetEventTypeId,
      matchedRuleIndex: parsed.data.matchedRuleIndex ?? null,
      answers: parsed.data.answers as Prisma.InputJsonObject,
      referrer: parsed.data.referrer ?? null,
      userAgent: req.headers.get("user-agent")?.slice(0, 500) ?? null,
    },
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}

function normalizeRuleTargetIds(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const targetEventTypeId = (item as { targetEventTypeId?: unknown })
        .targetEventTypeId;
      return typeof targetEventTypeId === "string" ? targetEventTypeId : null;
    })
    .filter((id): id is string => Boolean(id));
}
