// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  RoutingFormPatchSchema,
  serializeRoutingForm,
} from "@/lib/api-routing-forms";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

const includeTarget = {
  targetEventType: { select: { id: true, title: true, slug: true } },
};

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const { id } = await params;
  const form = await prisma.routingForm.findFirst({
    where: { id, userId: user.id },
    include: includeTarget,
  });
  if (!form) {
    return NextResponse.json(
      { error: "Routing form not found." },
      { status: 404 },
    );
  }
  return NextResponse.json({ data: serializeRoutingForm(form, user.username) });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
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
  const parsed = RoutingFormPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const { id } = await params;
  const existing = await prisma.routingForm.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Routing form not found." },
      { status: 404 },
    );
  }
  const eventTypeIds = [
    parsed.data.targetEventTypeId,
    ...(parsed.data.routingRules ?? []).map((rule) => rule.targetEventTypeId),
  ].filter((id): id is string => Boolean(id));
  if (eventTypeIds.length > 0) {
    const uniqueIds = Array.from(new Set(eventTypeIds));
    const targets = await prisma.eventType.findMany({
      where: { id: { in: uniqueIds }, userId: user.id },
      select: { id: true },
    });
    if (targets.length !== uniqueIds.length) {
      return NextResponse.json(
        { error: "Routing forms must point to your event types." },
        { status: 400 },
      );
    }
  }

  const slug =
    parsed.data.slug === undefined ? undefined : slugify(parsed.data.slug);
  if (slug === "") {
    return NextResponse.json({ error: "Invalid form URL." }, { status: 400 });
  }
  const update = {
    title: parsed.data.title,
    slug,
    description:
      parsed.data.description === undefined
        ? undefined
        : parsed.data.description || null,
    targetEventTypeId: parsed.data.targetEventTypeId,
    questions: parsed.data.questions,
    routingRules: parsed.data.routingRules,
    active: parsed.data.active,
  };
  if (Object.values(update).every((value) => value === undefined)) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  try {
    const form = await prisma.routingForm.update({
      where: { id },
      data: update,
      include: includeTarget,
    });
    return NextResponse.json({ data: serializeRoutingForm(form, user.username) });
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
      { error: "Failed to update routing form." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const { id } = await params;
  const result = await prisma.routingForm.deleteMany({
    where: { id, userId: user.id },
  });
  if (result.count === 0) {
    return NextResponse.json(
      { error: "Routing form not found." },
      { status: 404 },
    );
  }
  return NextResponse.json({ data: { id, deleted: true } });
}
