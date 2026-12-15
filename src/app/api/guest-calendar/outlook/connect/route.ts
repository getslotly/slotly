// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  MICROSOFT_GUEST_AUTH_URL,
  OUTLOOK_GUEST_SCOPES,
  guestOutlookRedirectUri,
} from "@/lib/guest-outlook-calendar";
import { safeRelativePath } from "@/lib/safe-redirect";

export async function GET(req: Request) {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  if (!clientId) {
    return NextResponse.json(
      { error: "Microsoft OAuth is not configured." },
      { status: 503 },
    );
  }

  const url = new URL(req.url);
  const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
  const state = randomBytes(24).toString("base64url");
  const cookieStore = await cookies();
  cookieStore.set("guest_outlook_oauth_state", `${state}:${returnTo}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: guestOutlookRedirectUri(),
    response_type: "code",
    response_mode: "query",
    scope: OUTLOOK_GUEST_SCOPES.join(" "),
    state,
  });

  return NextResponse.redirect(`${MICROSOFT_GUEST_AUTH_URL}?${params.toString()}`);
}

function safeReturnTo(value: string | null) {
  return safeRelativePath(value?.slice(0, 500), "/");
}
