// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";
import type { GoogleCalendarConnection } from "@prisma/client";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const GOOGLE_FREEBUSY_URL =
  "https://www.googleapis.com/calendar/v3/freeBusy";
const GOOGLE_CALENDAR_LIST_URL =
  "https://www.googleapis.com/calendar/v3/users/me/calendarList";
const GOOGLE_USERINFO_URL =
  "https://www.googleapis.com/oauth2/v2/userinfo";
const GOOGLE_CALENDAR_EVENTS_SCOPE =
  "https://www.googleapis.com/auth/calendar.events";

export const GOOGLE_CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.readonly",
  GOOGLE_CALENDAR_EVENTS_SCOPE,
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
  "openid",
];

export function hasGoogleEventWriteScope(
  conn: Pick<GoogleCalendarConnection, "scopes"> | null,
): boolean {
  return Boolean(
    conn?.scopes.includes(GOOGLE_CALENDAR_EVENTS_SCOPE) ||
      conn?.scopes.includes("https://www.googleapis.com/auth/calendar"),
  );
}

export function getRedirectUri(): string {
  return `${MARKETING_URL}/api/integrations/google/callback`;
}

export function buildGoogleAuthUrl(state: string): string {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  if (!clientId) throw new Error("GOOGLE_OAUTH_CLIENT_ID not set");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(),
    response_type: "code",
    scope: GOOGLE_CALENDAR_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
  token_type: string;
  id_token?: string;
};

export async function exchangeCodeForTokens(code: string): Promise<TokenResponse> {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("OAuth env not set");

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: getRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token exchange failed: ${res.status} ${text}`);
  }
  return res.json();
}

async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("OAuth env not set");

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token refresh failed: ${res.status} ${text}`);
  }
  return res.json();
}

export type GoogleUserInfo = {
  id: string;
  email: string;
  verified_email: boolean;
};

export async function fetchUserInfo(accessToken: string): Promise<GoogleUserInfo> {
  const res = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`User info failed: ${res.status} ${text}`);
  }
  return res.json();
}

async function getValidAccessToken(
  conn: GoogleCalendarConnection,
): Promise<string> {
  const now = Date.now();
  const expiresAt = conn.tokenExpiresAt.getTime();
  if (expiresAt - now > 60_000) {
    return conn.accessToken;
  }
  const refreshed = await refreshAccessToken(conn.refreshToken);
  const newExpiresAt = new Date(now + refreshed.expires_in * 1000);
  await prisma.googleCalendarConnection.update({
    where: { id: conn.id },
    data: {
      accessToken: refreshed.access_token,
      tokenExpiresAt: newExpiresAt,
      ...(refreshed.refresh_token
        ? { refreshToken: refreshed.refresh_token }
        : {}),
    },
  });
  return refreshed.access_token;
}

export type BusyBlock = { start: Date; end: Date };
export type ProviderCalendar = {
  id: string;
  name: string;
  primary: boolean;
  canWrite: boolean;
};

export async function listGoogleCalendars(userId: string): Promise<ProviderCalendar[]> {
  const conn = await prisma.googleCalendarConnection.findUnique({
    where: { userId },
  });
  if (!conn) return [];

  const accessToken = await getValidAccessToken(conn);
  const res = await fetch(
    `${GOOGLE_CALENDAR_LIST_URL}?minAccessRole=reader&showHidden=false`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google calendar list failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as {
    items?: {
      id?: string;
      summary?: string;
      primary?: boolean;
      accessRole?: string;
    }[];
  };
  return (data.items ?? [])
    .filter((calendar) => calendar.id)
    .map((calendar) => ({
      id: calendar.id!,
      name: calendar.summary || calendar.id!,
      primary: Boolean(calendar.primary),
      canWrite: ["owner", "writer"].includes(calendar.accessRole ?? ""),
    }));
}

export async function fetchHostBusyBlocks({
  userId,
  from,
  to,
}: {
  userId: string;
  from: Date;
  to: Date;
}): Promise<BusyBlock[]> {
  const conn = await prisma.googleCalendarConnection.findUnique({
    where: { userId },
  });
  if (!conn || !conn.syncEnabled || !conn.checkConflictsEnabled) return [];

  try {
    const accessToken = await getValidAccessToken(conn);
    const calendarIds =
      conn.conflictCalendarIds.length > 0
        ? conn.conflictCalendarIds
        : [conn.primaryCalendarId ?? "primary"];
    const res = await fetch(GOOGLE_FREEBUSY_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        timeMin: from.toISOString(),
        timeMax: to.toISOString(),
        timeZone: "UTC",
        items: calendarIds.map((id) => ({ id })),
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error("[google-calendar] freeBusy failed", res.status, text);
      return [];
    }
    const data = (await res.json()) as {
      calendars?: Record<string, { busy?: { start: string; end: string }[] }>;
    };
    const blocks = Object.values(data.calendars ?? {}).flatMap(
      (calendar) => calendar.busy ?? [],
    );

    await prisma.googleCalendarConnection.update({
      where: { id: conn.id },
      data: { lastSyncedAt: new Date() },
    });

    return blocks.map((b) => ({
      start: new Date(b.start),
      end: new Date(b.end),
    }));
  } catch (err) {
    console.error("[google-calendar] fetchHostBusyBlocks error", err);
    return [];
  }
}

type CreateCalendarEventInput = {
  userId: string;
  title: string;
  description?: string | null;
  location?: string | null;
  conferenceProvider?: "GOOGLE_MEET";
  startTime: Date;
  endTime: Date;
  timeZone: string;
  attendeeEmail?: string | null;
  attendeeName?: string | null;
  additionalAttendeeEmails?: string[];
};

export async function createGoogleCalendarEvent({
  userId,
  title,
  description,
  location,
  conferenceProvider,
  startTime,
  endTime,
  timeZone,
  attendeeEmail,
  attendeeName,
  additionalAttendeeEmails = [],
}: CreateCalendarEventInput): Promise<
  | { ok: true; id?: string; htmlLink?: string; hangoutLink?: string }
  | { ok: false; skipped?: boolean; error: string }
> {
  const conn = await prisma.googleCalendarConnection.findUnique({
    where: { userId },
  });
  if (!conn || !conn.syncEnabled || !conn.writeEventsEnabled) {
    return { ok: false, skipped: true, error: "Google Calendar not connected." };
  }
  if (!hasGoogleEventWriteScope(conn)) {
    return {
      ok: false,
      skipped: true,
      error: "Google Calendar write scope missing. Reconnect required.",
    };
  }

  try {
    const accessToken = await getValidAccessToken(conn);
    const calendarId = conn.primaryCalendarId ?? "primary";
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId,
    )}/events?sendUpdates=all${
      conferenceProvider === "GOOGLE_MEET" ? "&conferenceDataVersion=1" : ""
    }`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: title,
        ...(description ? { description } : {}),
        ...(location ? { location } : {}),
        start: {
          dateTime: startTime.toISOString(),
          timeZone,
        },
        end: {
          dateTime: endTime.toISOString(),
          timeZone,
        },
        ...(attendeeEmail || additionalAttendeeEmails.length
          ? {
              attendees: [
                ...(attendeeEmail
                  ? [
                      {
                        email: attendeeEmail,
                        displayName: attendeeName ?? attendeeEmail,
                      },
                    ]
                  : []),
                ...additionalAttendeeEmails.map((email) => ({
                  email,
                  displayName: email,
                })),
              ],
            }
          : {}),
        ...(conferenceProvider === "GOOGLE_MEET"
          ? {
              conferenceData: {
                createRequest: {
                  requestId: `slotly-${Date.now()}-${Math.random()
                    .toString(36)
                    .slice(2, 10)}`,
                  conferenceSolutionKey: { type: "hangoutsMeet" },
                },
              },
            }
          : {}),
        reminders: { useDefault: true },
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error("[google-calendar] event insert failed", res.status, text);
      return { ok: false, error: `Google event insert failed: ${res.status}` };
    }

    const data = (await res.json()) as {
      id?: string;
      htmlLink?: string;
      hangoutLink?: string;
    };
    await prisma.googleCalendarConnection.update({
      where: { id: conn.id },
      data: { lastSyncedAt: new Date() },
    });
    return {
      ok: true,
      id: data.id,
      htmlLink: data.htmlLink,
      hangoutLink: data.hangoutLink,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown Google error";
    console.error("[google-calendar] createGoogleCalendarEvent error", err);
    return { ok: false, error: msg };
  }
}

export async function deleteGoogleCalendarEvent({
  userId,
  googleEventId,
}: {
  userId: string;
  googleEventId: string;
}): Promise<{ ok: true } | { ok: false; skipped?: boolean; error: string }> {
  const conn = await prisma.googleCalendarConnection.findUnique({
    where: { userId },
  });
  if (!conn || !conn.syncEnabled) {
    return { ok: false, skipped: true, error: "Google Calendar not connected." };
  }
  if (!hasGoogleEventWriteScope(conn)) {
    return {
      ok: false,
      skipped: true,
      error: "Google Calendar write scope missing. Reconnect required.",
    };
  }

  try {
    const accessToken = await getValidAccessToken(conn);
    const calendarId = conn.primaryCalendarId ?? "primary";
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId,
    )}/events/${encodeURIComponent(googleEventId)}?sendUpdates=all`;
    const res = await fetch(url, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.status === 404 || res.status === 410) {
      return { ok: true };
    }
    if (!res.ok) {
      const text = await res.text();
      console.error("[google-calendar] event delete failed", res.status, text);
      return { ok: false, error: `Google event delete failed: ${res.status}` };
    }
    await prisma.googleCalendarConnection.update({
      where: { id: conn.id },
      data: { lastSyncedAt: new Date() },
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown Google error";
    console.error("[google-calendar] deleteGoogleCalendarEvent error", err);
    return { ok: false, error: msg };
  }
}

export async function revokeAndDeleteConnection(userId: string): Promise<void> {
  const conn = await prisma.googleCalendarConnection.findUnique({
    where: { userId },
  });
  if (!conn) return;
  try {
    await fetch(`${GOOGLE_REVOKE_URL}?token=${conn.refreshToken}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
  } catch {
    // Best effort; still delete locally.
  }
  await prisma.googleCalendarConnection.delete({ where: { userId } });
}
