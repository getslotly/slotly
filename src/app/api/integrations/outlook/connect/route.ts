// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth";
import { buildOutlookAuthUrl } from "@/lib/outlook-calendar";
import { canUseCalendarIntegrations } from "@/lib/plans";

export async function GET() {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.redirect(
      new URL(
        "/login",
        process.env.NEXT_PUBLIC_MARKETING_URL ?? "http://localhost:3000",
      ),
    );
  }
  if (!canUseCalendarIntegrations(me)) {
    return NextResponse.redirect(
      new URL(
        "/dashboard/settings?upgrade=calendar-integrations",
        process.env.NEXT_PUBLIC_MARKETING_URL ?? "http://localhost:3000",
      ),
    );
  }

  const state = crypto.randomBytes(24).toString("base64url");
  const cookieStore = await cookies();
  cookieStore.set("outlook_oauth_state", `${state}:${me.id}`, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/integrations/outlook",
    maxAge: 600,
  });

  return NextResponse.redirect(buildOutlookAuthUrl(state));
}
