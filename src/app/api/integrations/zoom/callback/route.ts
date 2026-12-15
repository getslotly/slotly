// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";
import {
  exchangeZoomCodeForTokens,
  fetchZoomUserInfo,
  ZOOM_SCOPES,
} from "@/lib/zoom";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  const settingsUrl = (status: string) =>
    `${MARKETING_URL}/dashboard/settings?zoom=${status}`;

  if (error) {
    return NextResponse.redirect(settingsUrl(`error_${encodeURIComponent(error)}`));
  }
  if (!code || !state) {
    return NextResponse.redirect(settingsUrl("missing_code"));
  }

  const cookieStore = await cookies();
  const stateCookie = cookieStore.get("zoom_oauth_state");
  cookieStore.delete("zoom_oauth_state");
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
    const tokens = await exchangeZoomCodeForTokens(code);
    if (!tokens.refresh_token) {
      return NextResponse.redirect(settingsUrl("no_refresh_token"));
    }
    const userInfo = await fetchZoomUserInfo(tokens.access_token);
    if (!userInfo.email) {
      return NextResponse.redirect(settingsUrl("missing_email"));
    }
    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);

    await prisma.zoomConnection.upsert({
      where: { userId: me.id },
      create: {
        userId: me.id,
        zoomUserId: userInfo.id,
        zoomEmail: userInfo.email,
        accountId: userInfo.account_id ?? null,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        tokenExpiresAt: expiresAt,
        scopes: tokens.scope ? tokens.scope.split(" ") : ZOOM_SCOPES,
      },
      update: {
        zoomUserId: userInfo.id,
        zoomEmail: userInfo.email,
        accountId: userInfo.account_id ?? null,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        tokenExpiresAt: expiresAt,
        scopes: tokens.scope ? tokens.scope.split(" ") : ZOOM_SCOPES,
      },
    });

    return NextResponse.redirect(settingsUrl("connected"));
  } catch (err) {
    console.error("[zoom:callback] error", err);
    const msg = err instanceof Error ? err.message.slice(0, 80) : "unknown";
    return NextResponse.redirect(
      settingsUrl(`exchange_failed_${encodeURIComponent(msg)}`),
    );
  }
}
