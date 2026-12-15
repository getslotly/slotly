// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  ensureDefaultWorkflowRules,
  setDefaultReminderRules,
  enforceSmsPlan,
} from "@/lib/workflows";

const RuleSchema = z.object({
  type: z
    .enum([
      "EMAIL_REMINDER",
      "SMS_REMINDER",
      "HOST_EMAIL_REMINDER",
      "EMAIL_FOLLOW_UP",
    ])
    .default("EMAIL_REMINDER"),
  offsetMinutes: z.number().int().min(5).max(30 * 24 * 60),
  enabled: z.boolean(),
});

const PatchSchema = z.object({
  reminders: z.array(RuleSchema).min(1).max(8),
});

export async function GET() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDefaultWorkflowRules(user.id);
  const rules = await prisma.workflowRule.findMany({
    where: {
      userId: user.id,
      eventTypeId: null,
      type: {
        in: [
          "EMAIL_REMINDER",
          "SMS_REMINDER",
          "HOST_EMAIL_REMINDER",
          "EMAIL_FOLLOW_UP",
        ],
      },
    },
    orderBy: [{ type: "asc" }, { offsetMinutes: "desc" }],
  });

  return NextResponse.json({
    reminders: rules.map((rule) => ({
      id: rule.id,
      type: rule.type,
      offsetMinutes: rule.offsetMinutes,
      enabled: rule.enabled,
    })),
  });
}

export async function PATCH(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  await setDefaultReminderRules({
    userId: user.id,
    rules: enforceSmsPlan(user, parsed.data.reminders),
  });
  const rules = await prisma.workflowRule.findMany({
    where: {
      userId: user.id,
      eventTypeId: null,
      type: {
        in: [
          "EMAIL_REMINDER",
          "SMS_REMINDER",
          "HOST_EMAIL_REMINDER",
          "EMAIL_FOLLOW_UP",
        ],
      },
    },
    orderBy: [{ type: "asc" }, { offsetMinutes: "desc" }],
  });

  return NextResponse.json({
    reminders: rules.map((rule) => ({
      id: rule.id,
      type: rule.type,
      offsetMinutes: rule.offsetMinutes,
      enabled: rule.enabled,
    })),
  });
}
