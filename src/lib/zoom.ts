// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";
import type { ZoomConnection } from "@prisma/client";

const ZOOM_AUTH_URL = "https://zoom.us/oauth/authorize";
const ZOOM_TOKEN_URL = "https://zoom.us/oauth/token";
const ZOOM_API_URL = "https://api.zoom.us/v2";

export const ZOOM_SCOPES = ["user:read:user", "meeting:write:meeting"];

export function getZoomRedirectUri(): string {
  return `${MARKETING_URL}/api/integrations/zoom/callback`;
}

export function hasZoomMeetingWriteScope(
  conn: Pick<ZoomConnection, "scopes"> | null,
): boolean {
  return Boolean(
    conn?.scopes.some((scope) =>
      ["meeting:write", "meeting:write:meeting"].includes(scope),
    ),
  );
}

export function buildZoomAuthUrl(state: string): string {
  const clientId = process.env.ZOOM_CLIENT_ID;
  if (!clientId) throw new Error("ZOOM_CLIENT_ID not set");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: getZoomRedirectUri(),
    state,
  });
  return `${ZOOM_AUTH_URL}?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  scope?: string;
  token_type: string;
};

function zoomBasicAuthHeader() {
  const clientId = process.env.ZOOM_CLIENT_ID;
  const clientSecret = process.env.ZOOM_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Zoom OAuth env not set");
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
}

export async function exchangeZoomCodeForTokens(
  code: string,
): Promise<TokenResponse> {
  const res = await fetch(ZOOM_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: zoomBasicAuthHeader(),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      code,
      redirect_uri: getZoomRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Zoom token exchange failed: ${res.status} ${text}`);
  }
  return res.json();
}

async function refreshZoomAccessToken(
  refreshToken: string,
): Promise<TokenResponse> {
  const res = await fetch(ZOOM_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: zoomBasicAuthHeader(),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Zoom token refresh failed: ${res.status} ${text}`);
  }
  return res.json();
}

export type ZoomUserInfo = {
  id: string;
  email: string;
  account_id?: string;
  first_name?: string;
  last_name?: string;
};

export async function fetchZoomUserInfo(
  accessToken: string,
): Promise<ZoomUserInfo> {
  const res = await fetch(`${ZOOM_API_URL}/users/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Zoom user info failed: ${res.status} ${text}`);
  }
  return res.json();
}

async function getValidZoomAccessToken(conn: ZoomConnection): Promise<string> {
  const now = Date.now();
  const expiresAt = conn.tokenExpiresAt.getTime();
  if (expiresAt - now > 60_000) return conn.accessToken;

  const refreshed = await refreshZoomAccessToken(conn.refreshToken);
  const newExpiresAt = new Date(now + refreshed.expires_in * 1000);
  await prisma.zoomConnection.update({
    where: { id: conn.id },
    data: {
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token,
      tokenExpiresAt: newExpiresAt,
      scopes: refreshed.scope ? refreshed.scope.split(" ") : conn.scopes,
    },
  });
  return refreshed.access_token;
}

type CreateZoomMeetingInput = {
  userId: string;
  title: string;
  agenda?: string | null;
  startTime: Date;
  durationMinutes: number;
  timeZone: string;
};

export async function createZoomMeeting({
  userId,
  title,
  agenda,
  startTime,
  durationMinutes,
  timeZone,
}: CreateZoomMeetingInput): Promise<
  | { ok: true; id: string; joinUrl: string; startUrl?: string }
  | { ok: false; skipped?: boolean; error: string }
> {
  const conn = await prisma.zoomConnection.findUnique({ where: { userId } });
  if (!conn) {
    return { ok: false, skipped: true, error: "Zoom not connected." };
  }
  if (!hasZoomMeetingWriteScope(conn)) {
    return {
      ok: false,
      skipped: true,
      error: "Zoom meeting write scope missing. Reconnect required.",
    };
  }

  try {
    const accessToken = await getValidZoomAccessToken(conn);
    const res = await fetch(`${ZOOM_API_URL}/users/me/meetings`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        topic: title,
        type: 2,
        start_time: startTime.toISOString(),
        duration: durationMinutes,
        timezone: timeZone,
        ...(agenda ? { agenda } : {}),
        settings: {
          join_before_host: false,
          waiting_room: true,
          approval_type: 2,
          calendar_type: 1,
        },
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error("[zoom] meeting create failed", res.status, text);
      return { ok: false, error: `Zoom meeting create failed: ${res.status}` };
    }
    const data = (await res.json()) as {
      id?: number | string;
      join_url?: string;
      start_url?: string;
    };
    if (!data.id || !data.join_url) {
      return { ok: false, error: "Zoom meeting response missing join URL." };
    }
    await prisma.zoomConnection.update({
      where: { id: conn.id },
      data: { lastUsedAt: new Date() },
    });
    return {
      ok: true,
      id: String(data.id),
      joinUrl: data.join_url,
      startUrl: data.start_url,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown Zoom error";
    console.error("[zoom] createZoomMeeting error", err);
    return { ok: false, error: msg };
  }
}

export async function deleteZoomMeeting({
  userId,
  zoomMeetingId,
}: {
  userId: string;
  zoomMeetingId: string;
}): Promise<{ ok: true } | { ok: false; skipped?: boolean; error: string }> {
  const conn = await prisma.zoomConnection.findUnique({ where: { userId } });
  if (!conn) return { ok: false, skipped: true, error: "Zoom not connected." };
  if (!hasZoomMeetingWriteScope(conn)) {
    return {
      ok: false,
      skipped: true,
      error: "Zoom meeting write scope missing. Reconnect required.",
    };
  }

  try {
    const accessToken = await getValidZoomAccessToken(conn);
    const res = await fetch(
      `${ZOOM_API_URL}/meetings/${encodeURIComponent(zoomMeetingId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );
    if (res.status === 404 || res.status === 410 || res.status === 204) {
      return { ok: true };
    }
    if (!res.ok) {
      const text = await res.text();
      console.error("[zoom] meeting delete failed", res.status, text);
      return { ok: false, error: `Zoom meeting delete failed: ${res.status}` };
    }
    await prisma.zoomConnection.update({
      where: { id: conn.id },
      data: { lastUsedAt: new Date() },
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown Zoom error";
    console.error("[zoom] deleteZoomMeeting error", err);
    return { ok: false, error: msg };
  }
}

export async function revokeAndDeleteZoomConnection(
  userId: string,
): Promise<void> {
  const conn = await prisma.zoomConnection.findUnique({ where: { userId } });
  if (!conn) return;
  await prisma.zoomConnection.delete({ where: { userId } });
}
