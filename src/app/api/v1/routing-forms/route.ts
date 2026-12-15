// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  RoutingFormCreateSchema,
  serializeRoutingForm,
} from "@/lib/api-routing-forms";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

export async function GET(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const url = new URL(req.url);
  const rawLimit = url.searchParams.get("limit");
  const cursor = url.searchParams.get("cursor");
  const rawActive = url.searchParams.get("active");
  const limit = rawLimit ? Number(rawLimit) : 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return NextResponse.json(
      { error: "Limit must be an integer between 1 and 100." },
      { status: 400 },
    );
  }
  if (rawActive && !["true", "false"].includes(rawActive)) {
    return NextResponse.json(
      { error: "Active filter must be true or false." },
      { status: 400 },
    );
  }
  if (cursor) {
    const cursorForm = await prisma.routingForm.findFirst({
      where: { id: cursor, userId: user.id },
      select: { id: true },
    });
    if (!cursorForm) {
      return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
    }
  }

  const forms = await prisma.routingForm.findMany({
    where: {
      userId: user.id,
      ...(rawActive ? { active: rawActive === "true" } : {}),
    },
    include: {
      targetEventType: { select: { id: true, title: true, slug: true } },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const page = forms.slice(0, limit);
  const hasMore = forms.length > limit;

  return NextResponse.json({
    data: page.map((form) => serializeRoutingForm(form, user.username)),
    pagination: {
      limit,
      hasMore,
      nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
    },
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }
  if (!canUseAdvancedScheduling(user)) {
    return NextResponse.json(
      { error: "Routing forms require a Standard or Team plan." },
      { status: 402 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = RoutingFormCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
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
        title: parsed.data.title,
        slug,
        description: parsed.data.description || null,
        questions: parsed.data.questions,
        routingRules: parsed.data.routingRules,
        active: parsed.data.active,
      },
      include: {
        targetEventType: { select: { id: true, title: true, slug: true } },
      },
    });
    return NextResponse.json(
      { data: serializeRoutingForm(form, user.username) },
      { status: 201 },
    );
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
    return NextResponse.json(
      { error: "Failed to create routing form." },
      { status: 500 },
    );
  }
}
