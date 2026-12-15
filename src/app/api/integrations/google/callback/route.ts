// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";
import {
  exchangeCodeForTokens,
  fetchUserInfo,
} from "@/lib/google-calendar";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  const settingsUrl = (status: string) =>
    `${MARKETING_URL}/dashboard/settings?google=${status}`;

  if (error) {
    return NextResponse.redirect(settingsUrl(`error_${encodeURIComponent(error)}`));
  }
  if (!code || !state) {
    return NextResponse.redirect(settingsUrl("missing_code"));
  }

  const cookieStore = await cookies();
  const stateCookie = cookieStore.get("google_oauth_state");
  cookieStore.delete("google_oauth_state");
  if (!stateCookie) {
    return NextResponse.redirect(settingsUrl("state_missing"));
  }
  const [cookieState, cookieUserId] = stateCookie.value.split(":");
  if (cookieState !== state) {
    return NextResponse.redirect(settingsUrl("state_mismatch"));
  }

  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.redirect(`${MARKETING_URL}/login`);
  }
  if (me.id !== cookieUserId) {
    return NextResponse.redirect(settingsUrl("user_mismatch"));
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    if (!tokens.refresh_token) {
      return NextResponse.redirect(settingsUrl("no_refresh_token"));
    }
    const userInfo = await fetchUserInfo(tokens.access_token);
    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);

    await prisma.googleCalendarConnection.upsert({
      where: { userId: me.id },
      create: {
        userId: me.id,
        googleEmail: userInfo.email,
        googleAccountId: userInfo.id,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        tokenExpiresAt: expiresAt,
        scopes: tokens.scope.split(" "),
        primaryCalendarId: userInfo.email,
      },
      update: {
        googleEmail: userInfo.email,
        googleAccountId: userInfo.id,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        tokenExpiresAt: expiresAt,
        scopes: tokens.scope.split(" "),
        primaryCalendarId: userInfo.email,
        syncEnabled: true,
      },
    });

    return NextResponse.redirect(settingsUrl("connected"));
  } catch (err) {
    console.error("[google-calendar:callback] error", err);
    const msg = err instanceof Error ? err.message.slice(0, 80) : "unknown";
    return NextResponse.redirect(
      settingsUrl(`exchange_failed_${encodeURIComponent(msg)}`),
    );
  }
}
