// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimitOrResponse } from "@/lib/route-rate-limit";
import { WAITLIST_PLANS } from "@/lib/waitlist";

const WaitlistSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  plan: z.enum(WAITLIST_PLANS),
});

export async function POST(req: Request) {
  const rateLimited = await rateLimitOrResponse(req, {
    scope: "paid-plan-waitlist",
    limit: 5,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const body = await req.json().catch(() => null);
  const parsed = WaitlistSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const { email, plan } = parsed.data;
  await prisma.waitlistSignup.upsert({
    where: { email_plan: { email, plan } },
    create: { email, plan },
    update: {},
  });

  return NextResponse.json({ ok: true });
}
