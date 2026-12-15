// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { duplicateEventTypeForUser } from "@/lib/event-type-duplicate";
import { canUseAdvancedScheduling } from "@/lib/plans";

const DuplicateSchema = z.object({
  title: z.string().min(1).max(120).optional(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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

  return NextResponse.json({ eventType }, { status: 201 });
}
