// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { processWebhookRetries } from "@/lib/webhook-delivery";
import { authorizeCron } from "@/lib/cron-auth";

const BodySchema = z.object({
  now: z.string().datetime().optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

export async function GET(req: Request) {
  const auth = authorizeCron(req);
  if (auth) return auth;
  return NextResponse.json(await processWebhookRetries());
}

export async function POST(req: Request) {
  const auth = authorizeCron(req);
  if (auth) return auth;
  const body = await req.json().catch(() => ({}));
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  return NextResponse.json(
    await processWebhookRetries({
      now: parsed.data.now ? new Date(parsed.data.now) : new Date(),
      limit: parsed.data.limit ?? 25,
    }),
  );
}

