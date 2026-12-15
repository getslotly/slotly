// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { processTrialReminders } from "@/lib/billing-emails";
import { authorizeCron } from "@/lib/cron-auth";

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
