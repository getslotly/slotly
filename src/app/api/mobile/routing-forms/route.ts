// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import {
  RoutingFormCreateSchema,
  serializeRoutingForm,
} from "@/lib/api-routing-forms";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

const includeTarget = {
  targetEventType: { select: { id: true, title: true, slug: true } },
};

export async function GET(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const forms = await prisma.routingForm.findMany({
    where: { userId: user.id },
    include: includeTarget,
    orderBy: { updatedAt: "desc" },
    take: 50,
  });

  return NextResponse.json({
    data: forms.map((form) => serializeRoutingForm(form, user.username)),
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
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

  const eventTypeIds = [
    parsed.data.targetEventTypeId,
    ...parsed.data.routingRules.map((rule) => rule.targetEventTypeId),
  ];
  const uniqueEventTypeIds = Array.from(new Set(eventTypeIds));
  const validTargets = await prisma.eventType.findMany({
    where: { id: { in: uniqueEventTypeIds }, userId: user.id },
    select: { id: true },
  });
  if (validTargets.length !== uniqueEventTypeIds.length) {
    return NextResponse.json(
      { error: "Routing forms must point to your event types." },
      { status: 400 },
    );
  }

  try {
    const form = await prisma.routingForm.create({
      data: {
        userId: user.id,
        targetEventTypeId: parsed.data.targetEventTypeId,
        title: parsed.data.title,
        slug,
        description: parsed.data.description || null,
        questions: parsed.data.questions,
        routingRules: parsed.data.routingRules,
        active: parsed.data.active,
      },
      include: includeTarget,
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
    return NextResponse.json({ error: "Failed to create form." }, { status: 500 });
  }
}
