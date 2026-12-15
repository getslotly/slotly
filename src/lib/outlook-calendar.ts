// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";
import type { OutlookCalendarConnection } from "@prisma/client";

const MICROSOFT_AUTH_URL =
  "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
const MICROSOFT_TOKEN_URL =
  "https://login.microsoftonline.com/common/oauth2/v2.0/token";
const MICROSOFT_GRAPH_URL = "https://graph.microsoft.com/v1.0";

const OUTLOOK_EVENT_WRITE_SCOPE = "Calendars.ReadWrite";

export const OUTLOOK_CALENDAR_SCOPES = [
  "offline_access",
  "openid",
  "profile",
  "email",
  "User.Read",
  "Calendars.Read",
  OUTLOOK_EVENT_WRITE_SCOPE,
];

export function getOutlookRedirectUri(): string {
  return `${MARKETING_URL}/api/integrations/outlook/callback`;
}

export function hasOutlookEventWriteScope(
  conn: Pick<OutlookCalendarConnection, "scopes"> | null,
): boolean {
  return Boolean(conn?.scopes.includes(OUTLOOK_EVENT_WRITE_SCOPE));
}

export function buildOutlookAuthUrl(state: string): string {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  if (!clientId) throw new Error("MICROSOFT_CLIENT_ID not set");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getOutlookRedirectUri(),
    response_type: "code",
    response_mode: "query",
    scope: OUTLOOK_CALENDAR_SCOPES.join(" "),
    state,
  });
  return `${MICROSOFT_AUTH_URL}?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
  token_type: string;
};

export async function exchangeOutlookCodeForTokens(
  code: string,
): Promise<TokenResponse> {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Microsoft OAuth env not set");

  const res = await fetch(MICROSOFT_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: getOutlookRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Microsoft token exchange failed: ${res.status} ${text}`);
  }
  return res.json();
}

async function refreshOutlookAccessToken(
  refreshToken: string,
): Promise<TokenResponse> {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Microsoft OAuth env not set");

  const res = await fetch(MICROSOFT_TOKEN_URL, {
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
    throw new Error(`Microsoft token refresh failed: ${res.status} ${text}`);
  }
  return res.json();
}

export type MicrosoftUserInfo = {
  id: string;
  displayName?: string;
  mail?: string;
  userPrincipalName?: string;
};

export async function fetchMicrosoftUserInfo(
  accessToken: string,
): Promise<MicrosoftUserInfo> {
  const res = await fetch(`${MICROSOFT_GRAPH_URL}/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Microsoft user info failed: ${res.status} ${text}`);
  }
  return res.json();
}

async function getValidOutlookAccessToken(
  conn: OutlookCalendarConnection,
): Promise<string> {
  const now = Date.now();
  const expiresAt = conn.tokenExpiresAt.getTime();
  if (expiresAt - now > 60_000) return conn.accessToken;

  const refreshed = await refreshOutlookAccessToken(conn.refreshToken);
  const newExpiresAt = new Date(now + refreshed.expires_in * 1000);
  await prisma.outlookCalendarConnection.update({
    where: { id: conn.id },
    data: {
      accessToken: refreshed.access_token,
      tokenExpiresAt: newExpiresAt,
      ...(refreshed.refresh_token
        ? { refreshToken: refreshed.refresh_token }
        : {}),
      scopes: refreshed.scope ? refreshed.scope.split(" ") : conn.scopes,
    },
  });
  return refreshed.access_token;
}

export type OutlookBusyBlock = { start: Date; end: Date };
export type OutlookProviderCalendar = {
  id: string;
  name: string;
  primary: boolean;
  canWrite: boolean;
};

export async function listOutlookCalendars(
  userId: string,
): Promise<OutlookProviderCalendar[]> {
  const conn = await prisma.outlookCalendarConnection.findUnique({
    where: { userId },
  });
  if (!conn) return [];

  const accessToken = await getValidOutlookAccessToken(conn);
  const res = await fetch(
    `${MICROSOFT_GRAPH_URL}/me/calendars?$select=id,name,canEdit,isDefaultCalendar`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Outlook calendar list failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as {
    value?: {
      id?: string;
      name?: string;
      canEdit?: boolean;
      isDefaultCalendar?: boolean;
    }[];
  };
  return (data.value ?? [])
    .filter((calendar) => calendar.id)
    .map((calendar) => ({
      id: calendar.id!,
      name: calendar.name || "Calendar",
      primary: Boolean(calendar.isDefaultCalendar),
      canWrite: calendar.canEdit !== false,
    }));
}

export async function fetchOutlookBusyBlocks({
  userId,
  from,
  to,
}: {
  userId: string;
  from: Date;
  to: Date;
}): Promise<OutlookBusyBlock[]> {
  const conn = await prisma.outlookCalendarConnection.findUnique({
    where: { userId },
  });
  if (!conn || !conn.syncEnabled || !conn.checkConflictsEnabled) return [];

  try {
    const accessToken = await getValidOutlookAccessToken(conn);
    if (conn.conflictCalendarIds.length > 0) {
      const blocks = await Promise.all(
        conn.conflictCalendarIds.map((calendarId) =>
          fetchOutlookCalendarViewBusyBlocks({
            accessToken,
            calendarId,
            from,
            to,
          }),
        ),
      );
      await prisma.outlookCalendarConnection.update({
        where: { id: conn.id },
        data: { lastSyncedAt: new Date() },
      });
      return blocks.flat();
    }
    const res = await fetch(`${MICROSOFT_GRAPH_URL}/me/calendar/getSchedule`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        Prefer: 'outlook.timezone="UTC"',
      },
      body: JSON.stringify({
        schedules: [conn.microsoftEmail],
        startTime: { dateTime: from.toISOString(), timeZone: "UTC" },
        endTime: { dateTime: to.toISOString(), timeZone: "UTC" },
        availabilityViewInterval: 15,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error("[outlook-calendar] getSchedule failed", res.status, text);
      return [];
    }
    const data = (await res.json()) as {
      value?: {
        scheduleItems?: {
          status?: string;
          start?: { dateTime?: string };
          end?: { dateTime?: string };
        }[];
      }[];
    };
    await prisma.outlookCalendarConnection.update({
      where: { id: conn.id },
      data: { lastSyncedAt: new Date() },
    });
    const items = data.value?.flatMap((schedule) => schedule.scheduleItems ?? []) ?? [];
    return items
      .filter((item) => item.status !== "free")
      .flatMap((item) =>
        item.start?.dateTime && item.end?.dateTime
          ? [{ start: new Date(item.start.dateTime), end: new Date(item.end.dateTime) }]
          : [],
      );
  } catch (err) {
    console.error("[outlook-calendar] fetchOutlookBusyBlocks error", err);
    return [];
  }
}

async function fetchOutlookCalendarViewBusyBlocks({
  accessToken,
  calendarId,
  from,
  to,
}: {
  accessToken: string;
  calendarId: string;
  from: Date;
  to: Date;
}) {
  const url = `${MICROSOFT_GRAPH_URL}/me/calendars/${encodeURIComponent(
    calendarId,
  )}/calendarView?startDateTime=${encodeURIComponent(
    from.toISOString(),
  )}&endDateTime=${encodeURIComponent(
    to.toISOString(),
  )}&$select=start,end,showAs`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Prefer: 'outlook.timezone="UTC"',
    },
  });
  if (!res.ok) {
    const text = await res.text();
    console.error("[outlook-calendar] calendarView failed", res.status, text);
    return [];
  }
  const data = (await res.json()) as {
    value?: {
      showAs?: string;
      start?: { dateTime?: string };
      end?: { dateTime?: string };
    }[];
  };
  return (data.value ?? [])
    .filter((event) => event.showAs !== "free")
    .flatMap((event) =>
      event.start?.dateTime && event.end?.dateTime
        ? [{ start: new Date(event.start.dateTime), end: new Date(event.end.dateTime) }]
        : [],
    );
}

type CreateOutlookCalendarEventInput = {
  userId: string;
  title: string;
  description?: string | null;
  location?: string | null;
  conferenceProvider?: "MICROSOFT_TEAMS";
  startTime: Date;
  endTime: Date;
  timeZone: string;
  attendeeEmail?: string | null;
  attendeeName?: string | null;
  additionalAttendeeEmails?: string[];
};

export async function createOutlookCalendarEvent({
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
}: CreateOutlookCalendarEventInput): Promise<
  | { ok: true; id?: string; webLink?: string; onlineMeetingUrl?: string }
  | { ok: false; skipped?: boolean; error: string }
> {
  const conn = await prisma.outlookCalendarConnection.findUnique({
    where: { userId },
  });
  if (!conn || !conn.syncEnabled || !conn.writeEventsEnabled) {
    return { ok: false, skipped: true, error: "Outlook Calendar not connected." };
  }
  if (!hasOutlookEventWriteScope(conn)) {
    return {
      ok: false,
      skipped: true,
      error: "Outlook Calendar write scope missing. Reconnect required.",
    };
  }

  try {
    const accessToken = await getValidOutlookAccessToken(conn);
    const endpoint = conn.primaryCalendarId
      ? `${MICROSOFT_GRAPH_URL}/me/calendars/${encodeURIComponent(
          conn.primaryCalendarId,
        )}/events`
      : `${MICROSOFT_GRAPH_URL}/me/events`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        Prefer: `outlook.timezone="${timeZone}"`,
      },
      body: JSON.stringify({
        subject: title,
        ...(description
          ? { body: { contentType: "text", content: description } }
          : {}),
        ...(location ? { location: { displayName: location } } : {}),
        start: { dateTime: startTime.toISOString(), timeZone },
        end: { dateTime: endTime.toISOString(), timeZone },
        ...(attendeeEmail || additionalAttendeeEmails.length
          ? {
              attendees: [
                ...(attendeeEmail
                  ? [
                      {
                        emailAddress: {
                          address: attendeeEmail,
                          name: attendeeName ?? attendeeEmail,
                        },
                        type: "required",
                      },
                    ]
                  : []),
                ...additionalAttendeeEmails.map((email) => ({
                  emailAddress: {
                    address: email,
                    name: email,
                  },
                  type: "optional",
                })),
              ],
            }
          : {}),
        isOnlineMeeting: conferenceProvider === "MICROSOFT_TEAMS",
        ...(conferenceProvider === "MICROSOFT_TEAMS"
          ? { onlineMeetingProvider: "teamsForBusiness" }
          : {}),
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error("[outlook-calendar] event create failed", res.status, text);
      return { ok: false, error: `Outlook event create failed: ${res.status}` };
    }
    const data = (await res.json()) as {
      id?: string;
      webLink?: string;
      onlineMeeting?: { joinUrl?: string };
    };
    await prisma.outlookCalendarConnection.update({
      where: { id: conn.id },
      data: { lastSyncedAt: new Date() },
    });
    return {
      ok: true,
      id: data.id,
      webLink: data.webLink,
      onlineMeetingUrl: data.onlineMeeting?.joinUrl,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown Outlook error";
    console.error("[outlook-calendar] createOutlookCalendarEvent error", err);
    return { ok: false, error: msg };
  }
}

export async function deleteOutlookCalendarEvent({
  userId,
  outlookEventId,
}: {
  userId: string;
  outlookEventId: string;
}): Promise<{ ok: true } | { ok: false; skipped?: boolean; error: string }> {
  const conn = await prisma.outlookCalendarConnection.findUnique({
    where: { userId },
  });
  if (!conn || !conn.syncEnabled) {
    return { ok: false, skipped: true, error: "Outlook Calendar not connected." };
  }
  if (!hasOutlookEventWriteScope(conn)) {
    return {
      ok: false,
      skipped: true,
      error: "Outlook Calendar write scope missing. Reconnect required.",
    };
  }

  try {
    const accessToken = await getValidOutlookAccessToken(conn);
    const res = await fetch(
      `${MICROSOFT_GRAPH_URL}/me/events/${encodeURIComponent(outlookEventId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );
    if (res.status === 404 || res.status === 410) return { ok: true };
    if (!res.ok) {
      const text = await res.text();
      console.error("[outlook-calendar] event delete failed", res.status, text);
      return { ok: false, error: `Outlook event delete failed: ${res.status}` };
    }
    await prisma.outlookCalendarConnection.update({
      where: { id: conn.id },
      data: { lastSyncedAt: new Date() },
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown Outlook error";
    console.error("[outlook-calendar] deleteOutlookCalendarEvent error", err);
    return { ok: false, error: msg };
  }
}

export async function revokeAndDeleteOutlookConnection(
  userId: string,
): Promise<void> {
  const conn = await prisma.outlookCalendarConnection.findUnique({
    where: { userId },
  });
  if (!conn) return;
  await prisma.outlookCalendarConnection.delete({ where: { userId } });
}
