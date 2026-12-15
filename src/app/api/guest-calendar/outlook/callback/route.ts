// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  MICROSOFT_GUEST_TOKEN_URL,
  MICROSOFT_GRAPH_URL,
  guestOutlookRedirectUri,
} from "@/lib/guest-outlook-calendar";
import {
  GUEST_CALENDAR_COOKIE,
  guestCalendarCookieMaxAge,
  sealGuestCalendarSession,
} from "@/lib/guest-calendar-session";

type TokenResponse = {
  access_token: string;
  expires_in: number;
};

type MicrosoftUserInfo = {
  mail?: string;
  userPrincipalName?: string;
};

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieStore = await cookies();
  const stateCookie = cookieStore.get("guest_outlook_oauth_state");
  cookieStore.delete("guest_outlook_oauth_state");

  const redirectTo = (reason?: string) => {
    const fallback = "/";
    const returnTo = stateCookie?.value.split(":").slice(1).join(":") || fallback;
    const target = new URL(returnTo, url.origin);
    if (reason) {
      target.searchParams.set("guestCalendar", reason);
      target.searchParams.set("guestProvider", "outlook");
    }
    return NextResponse.redirect(target);
  };

  if (!code || !state || !stateCookie) return redirectTo("failed");
  const [expectedState, ...returnToParts] = stateCookie.value.split(":");
  if (state !== expectedState || returnToParts.length === 0) {
    return redirectTo("failed");
  }

  try {
    const tokens = await exchangeCode(code);
    const userInfo = await fetchMicrosoftUserInfo(tokens.access_token);
    const sealed = sealGuestCalendarSession({
      provider: "outlook",
      email: userInfo.mail ?? userInfo.userPrincipalName ?? "Outlook Calendar",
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
    console.error("[guest-outlook-calendar] callback failed", error);
    return redirectTo("failed");
  }
}

async function exchangeCode(code: string): Promise<TokenResponse> {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Microsoft OAuth env not set");
  const res = await fetch(MICROSOFT_GUEST_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: guestOutlookRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    throw new Error(`Token exchange failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

async function fetchMicrosoftUserInfo(
  accessToken: string,
): Promise<MicrosoftUserInfo> {
  const res = await fetch(`${MICROSOFT_GRAPH_URL}/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`User info failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}
