// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { processTrialReminders } from "@/lib/billing-emails";

// Hourly backup for the trial reminder, in case Stripe's trial_will_end event is late or missed.

export async function GET(req: Request) {
  const auth = authorizeCron(req);
  if (auth) return auth;
  return NextResponse.json(await processTrialReminders());
}

export async function POST(req: Request) {
  const auth = authorizeCron(req);
  if (auth) return auth;
  return NextResponse.json(await processTrialReminders());
}

function authorizeCron(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return null;
  const header =
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    req.headers.get("x-cron-secret");
  if (header === secret) return null;
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
