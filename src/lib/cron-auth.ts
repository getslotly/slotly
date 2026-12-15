// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { MIN_SECRET_LENGTH, readStrongSecret } from "@/lib/secrets";

/**
 * Authorizes calls to scheduled-job endpoints (/api/workflows/*).
 * Fails closed: if CRON_SECRET is unset, shorter than 32 characters, or a placeholder,
 * every call is rejected.
 * Accepts `Authorization: Bearer <secret>` (what Vercel Cron sends) or `x-cron-secret`.
 * Returns null when authorized, or an error response to return as-is.
 */
export function authorizeCron(req: Request): NextResponse | null {
  const secret = readStrongSecret("CRON_SECRET");
  if (!secret) {
    console.error(
      `[cron] CRON_SECRET is missing, a placeholder, or shorter than ${MIN_SECRET_LENGTH} characters; refusing scheduled-job request.`,
    );
    return NextResponse.json(
      { error: "CRON_SECRET is not configured on this server." },
      { status: 503 },
    );
  }
  const header =
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    req.headers.get("x-cron-secret");
  if (header === secret) return null;
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
