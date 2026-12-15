// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimitOrResponse } from "@/lib/route-rate-limit";

const VoteSchema = z.object({
  token: z.string().min(20),
  inviteeName: z.string().min(1).max(120),
  inviteeEmail: z.string().email(),
  optionIds: z.array(z.string().min(1)).min(1).max(12),
  notes: z.string().max(500).optional(),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = VoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const rateLimited = await rateLimitOrResponse(req, {
    scope: "meeting-poll-vote",
    identifier: parsed.data.token,
    limit: 20,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const poll = await prisma.meetingPoll.findUnique({
    where: { publicToken: parsed.data.token },
    include: { options: { select: { id: true } } },
  });
  if (!poll || poll.status !== "OPEN") {
    return NextResponse.json(
      { error: "This meeting poll is no longer open." },
      { status: 404 },
    );
  }
  if (poll.expiresAt && poll.expiresAt <= new Date()) {
    return NextResponse.json(
      { error: "This meeting poll has expired." },
      { status: 400 },
    );
  }

  const optionIds = Array.from(new Set(parsed.data.optionIds));
  const validOptionIds = new Set(poll.options.map((option) => option.id));
  if (optionIds.some((id) => !validOptionIds.has(id))) {
    return NextResponse.json(
      { error: "Pick options from this poll." },
      { status: 400 },
    );
  }

  const response = await prisma.meetingPollResponse.upsert({
    where: {
      pollId_inviteeEmail: {
        pollId: poll.id,
        inviteeEmail: parsed.data.inviteeEmail.toLowerCase(),
      },
    },
    update: {
      inviteeName: parsed.data.inviteeName.trim(),
      notes: parsed.data.notes?.trim() || null,
      options: { set: optionIds.map((id) => ({ id })) },
    },
    create: {
      pollId: poll.id,
      inviteeName: parsed.data.inviteeName.trim(),
      inviteeEmail: parsed.data.inviteeEmail.toLowerCase(),
      notes: parsed.data.notes?.trim() || null,
      options: { connect: optionIds.map((id) => ({ id })) },
    },
  });

  return NextResponse.json({ response: { id: response.id } });
}
