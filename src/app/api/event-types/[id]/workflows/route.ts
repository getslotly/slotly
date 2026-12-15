// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  clearEventReminderRules,
  getEventReminderRules,
  setEventReminderRules,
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

const PatchSchema = z.discriminatedUnion("usesDefaults", [
  z.object({ usesDefaults: z.literal(true) }),
  z.object({
    usesDefaults: z.literal(false),
    reminders: z.array(RuleSchema).min(1).max(8),
  }),
]);

export async function GET(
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

  const eventType = await prisma.eventType.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });
  if (!eventType) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const result = await getEventReminderRules({ userId: user.id, eventTypeId: id });
  return NextResponse.json(formatReminderResult(result));
}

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
  const { id } = await params;

  const eventType = await prisma.eventType.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });
  if (!eventType) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  if (parsed.data.usesDefaults) {
    await clearEventReminderRules({ userId: user.id, eventTypeId: id });
  } else {
    await setEventReminderRules({
      userId: user.id,
      eventTypeId: id,
      rules: enforceSmsPlan(user, parsed.data.reminders),
    });
  }

  const result = await getEventReminderRules({ userId: user.id, eventTypeId: id });
  return NextResponse.json(formatReminderResult(result));
}

function formatReminderResult({
  usesDefaults,
  reminders,
}: Awaited<ReturnType<typeof getEventReminderRules>>) {
  return {
    usesDefaults,
    reminders: reminders.map((rule) => ({
      id: rule.id,
      type: rule.type,
      offsetMinutes: rule.offsetMinutes,
      enabled: rule.enabled,
    })),
  };
}
