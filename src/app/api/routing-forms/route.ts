// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

const QuestionSchema = z.object({
  label: z.string().min(1).max(160),
  type: z.enum(["text", "email", "select"]),
  required: z.boolean().default(false),
  options: z.array(z.string().min(1).max(80)).max(8).optional(),
});

const RoutingRuleSchema = z.object({
  questionLabel: z.string().trim().min(1).max(160),
  operator: z
    .enum(["equals", "not_equals", "contains", "starts_with"])
    .default("equals"),
  value: z.string().trim().min(1).max(160),
  targetEventTypeId: z.string().min(1),
});

const FormSchema = z.object({
  title: z.string().min(1).max(120),
  slug: z.string().min(1).max(80),
  description: z.string().max(500).optional(),
  targetEventTypeId: z.string().min(1),
  questions: z.array(QuestionSchema).min(1).max(8),
  routingRules: z.array(RoutingRuleSchema).max(10).optional().default([]),
  active: z.boolean().default(true),
});

export async function GET() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const forms = await prisma.routingForm.findMany({
    where: { userId: user.id },
    include: { targetEventType: { select: { title: true, slug: true } } },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ forms });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUseAdvancedScheduling(user)) {
    return NextResponse.json(
      { error: "Routing forms require a Standard or Team plan." },
      { status: 402 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = FormSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const slug = slugify(parsed.data.slug);
  if (!slug) {
    return NextResponse.json({ error: "Invalid form URL." }, { status: 400 });
  }

  const targetEventType = await prisma.eventType.findFirst({
    where: { id: parsed.data.targetEventTypeId, userId: user.id },
    select: { id: true },
  });
  if (!targetEventType) {
    return NextResponse.json(
      { error: "Pick one of your event types." },
      { status: 400 },
    );
  }
  const ruleTargetIds = Array.from(
    new Set(parsed.data.routingRules.map((rule) => rule.targetEventTypeId)),
  );
  if (ruleTargetIds.length > 0) {
    const validTargets = await prisma.eventType.findMany({
      where: { id: { in: ruleTargetIds }, userId: user.id },
      select: { id: true },
    });
    if (validTargets.length !== ruleTargetIds.length) {
      return NextResponse.json(
        { error: "Routing rules must point to your event types." },
        { status: 400 },
      );
    }
  }

  try {
    const form = await prisma.routingForm.create({
      data: {
        userId: user.id,
        targetEventTypeId: targetEventType.id,
        title: parsed.data.title.trim(),
        slug,
        description: parsed.data.description?.trim() || null,
        questions: parsed.data.questions,
        routingRules: parsed.data.routingRules,
        active: parsed.data.active,
      },
    });
    return NextResponse.json({ form }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "That routing form URL is already taken." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "Failed to create form." }, { status: 500 });
  }
}
