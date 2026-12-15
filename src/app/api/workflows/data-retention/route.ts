// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { processBookingRetention } from "@/lib/data-retention";
import { authorizeCron } from "@/lib/cron-auth";
import { pruneExpiredRateLimitCounters } from "@/lib/route-rate-limit";

export async function GET(req: Request) {
  const auth = authorizeCron(req);
  if (auth) return auth;
  return NextResponse.json(await runRetention());
}

export async function POST(req: Request) {
  const auth = authorizeCron(req);
  if (auth) return auth;
  return NextResponse.json(await runRetention());
}

async function runRetention() {
  return {
    bookings: await processBookingRetention(),
    rateLimitCounters: await pruneExpiredRateLimitCounters(),
  };
}
