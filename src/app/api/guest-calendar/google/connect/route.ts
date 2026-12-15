// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  GOOGLE_GUEST_SCOPES,
  guestGoogleRedirectUri,
} from "@/lib/guest-google-calendar";
import { safeRelativePath } from "@/lib/safe-redirect";

export async function GET(req: Request) {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  if (!clientId) {
    return NextResponse.json(
      { error: "Google OAuth is not configured." },
      { status: 503 },
    );
  }

  const url = new URL(req.url);
  const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
  const state = randomBytes(24).toString("base64url");
  const cookieStore = await cookies();
  cookieStore.set("guest_google_oauth_state", `${state}:${returnTo}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: guestGoogleRedirectUri(),
    response_type: "code",
    scope: GOOGLE_GUEST_SCOPES.join(" "),
    include_granted_scopes: "true",
    prompt: "consent",
    state,
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
  );
}

function safeReturnTo(value: string | null) {
  return safeRelativePath(value?.slice(0, 500), "/");
}
