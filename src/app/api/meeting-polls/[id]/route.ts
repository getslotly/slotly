// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

const PatchPollSchema = z.object({
  status: z.enum(["OPEN", "CLOSED"]).optional(),
});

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
  if (!canUseAdvancedScheduling(user)) {
    return NextResponse.json(
      { error: "Meeting polls require a Standard or Team plan." },
      { status: 402 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchPollSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }
  if (!parsed.data.status) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  const { id } = await params;
  const poll = await prisma.meetingPoll.findFirst({
    where: { id, userId: user.id },
    select: { id: true, status: true },
  });
  if (!poll) {
    return NextResponse.json({ error: "Poll not found." }, { status: 404 });
  }
  if (poll.status === "FINALIZED") {
    return NextResponse.json(
      { error: "Finalized polls cannot be reopened or closed." },
      { status: 400 },
    );
  }

  const updated = await prisma.meetingPoll.update({
    where: { id },
    data: { status: parsed.data.status },
  });
  return NextResponse.json({ poll: updated });
}

export async function DELETE(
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
  const result = await prisma.meetingPoll.deleteMany({
    where: { id, userId: user.id },
  });
  if (result.count === 0) {
    return NextResponse.json({ error: "Poll not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
