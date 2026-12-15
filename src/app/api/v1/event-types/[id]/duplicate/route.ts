// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import { serializeEventType } from "@/lib/api-event-types";
import { duplicateEventTypeForUser } from "@/lib/event-type-duplicate";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

const DuplicateSchema = z.object({
  title: z.string().min(1).max(120).optional(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => ({}));
  const parsed = DuplicateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input." },
      { status: 400 },
    );
  }

  const { id } = await params;
  const eventType = await duplicateEventTypeForUser({
    allowCustomQuestions: canUseAdvancedScheduling(user),
    sourceId: id,
    title: parsed.data.title,
    userId: user.id,
  });
  if (!eventType) {
    return NextResponse.json({ error: "Event type not found." }, { status: 404 });
  }
  const created = await prisma.eventType.findUniqueOrThrow({
    where: { id: eventType.id },
    include: { customQuestions: { orderBy: { position: "asc" } } },
  });

  return NextResponse.json(
    { data: serializeEventType(created, user.username) },
    { status: 201 },
  );
}
