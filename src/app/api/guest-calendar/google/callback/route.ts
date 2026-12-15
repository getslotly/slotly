// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  GOOGLE_TOKEN_URL,
  GOOGLE_USERINFO_URL,
  guestGoogleRedirectUri,
} from "@/lib/guest-google-calendar";
import {
  GUEST_CALENDAR_COOKIE,
  guestCalendarCookieMaxAge,
  sealGuestCalendarSession,
} from "@/lib/guest-calendar-session";

type TokenResponse = {
  access_token: string;
  expires_in: number;
};

type GoogleUserInfo = {
  email?: string;
};

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieStore = await cookies();
  const stateCookie = cookieStore.get("guest_google_oauth_state");
  cookieStore.delete("guest_google_oauth_state");

  const redirectTo = (reason?: string) => {
    const fallback = "/";
    const returnTo = stateCookie?.value.split(":").slice(1).join(":") || fallback;
    const target = new URL(returnTo, url.origin);
    if (reason) target.searchParams.set("guestCalendar", reason);
    return NextResponse.redirect(target);
  };

  if (!code || !state || !stateCookie) return redirectTo("failed");
  const [expectedState, ...returnToParts] = stateCookie.value.split(":");
  if (state !== expectedState || returnToParts.length === 0) {
    return redirectTo("failed");
  }

  try {
    const tokens = await exchangeCode(code);
    const userInfo = await fetchGoogleUserInfo(tokens.access_token);
    const sealed = sealGuestCalendarSession({
      provider: "google",
      email: userInfo.email ?? "Google Calendar",
      accessToken: tokens.access_token,
      expiresAt: Date.now() + tokens.expires_in * 1000,
    });
    const response = redirectTo("connected");
    response.cookies.set(GUEST_CALENDAR_COOKIE, sealed, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: Math.min(guestCalendarCookieMaxAge(), tokens.expires_in),
    });
    return response;
  } catch (error) {
    console.error("[guest-google-calendar] callback failed", error);
    return redirectTo("failed");
  }
}

async function exchangeCode(code: string): Promise<TokenResponse> {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Google OAuth env not set");
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: guestGoogleRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    throw new Error(`Token exchange failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfo> {
  const res = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`User info failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}
