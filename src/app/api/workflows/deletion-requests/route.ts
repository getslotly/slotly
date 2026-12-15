// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { processDeletionReminders } from "@/lib/account-deletion";
import { authorizeCron } from "@/lib/cron-auth";

export async function GET(req: Request) {
  const auth = authorizeCron(req);
  if (auth) return auth;
  return NextResponse.json(await processDeletionReminders());
}

export async function POST(req: Request) {
  const auth = authorizeCron(req);
  if (auth) return auth;
  return NextResponse.json(await processDeletionReminders());
}

