// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { processBookingReminders } from "@/lib/workflows";
import { authorizeCron } from "@/lib/cron-auth";

const BodySchema = z.object({
  now: z.string().datetime().optional(),
  windowMinutes: z.number().int().min(1).max(60).optional(),
});

// The job runs every 10 minutes (Vercel Cron calls GET; the README's cron lines and the
// Docker scheduler POST). The 15-minute window overlaps the next run so late starts never
// leave a gap; each booking/rule pair is sent at most once (workflow deliveries are recorded
// and excluded on later runs).
const CRON_WINDOW_MINUTES = 15;

export async function GET(req: Request) {
  const unauthorized = authorizeCron(req);
  if (unauthorized) return unauthorized;
  return NextResponse.json(
    await processBookingReminders({
      now: new Date(),
      windowMinutes: CRON_WINDOW_MINUTES,
    }),
  );
}

export async function POST(req: Request) {
  const unauthorized = authorizeCron(req);
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => ({}));
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const result = await processBookingReminders({
    now: parsed.data.now ? new Date(parsed.data.now) : new Date(),
    windowMinutes: parsed.data.windowMinutes ?? CRON_WINDOW_MINUTES,
  });

  return NextResponse.json(result);
}
