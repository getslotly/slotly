// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { GOOGLE_FREEBUSY_URL } from "@/lib/guest-google-calendar";
import { MICROSOFT_GRAPH_URL } from "@/lib/guest-outlook-calendar";
import {
  GUEST_CALENDAR_COOKIE,
  type GuestCalendarSession,
  openGuestCalendarSession,
} from "@/lib/guest-calendar-session";

const QuerySchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
});

export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid date range." }, { status: 400 });
  }

  const from = new Date(parsed.data.from);
  const to = new Date(parsed.data.to);
  if (to <= from || to.getTime() - from.getTime() > 1000 * 60 * 60 * 24 * 31) {
    return NextResponse.json({ error: "Invalid date range." }, { status: 400 });
  }

  const cookieStore = await cookies();
  const session = openGuestCalendarSession(
    cookieStore.get(GUEST_CALENDAR_COOKIE)?.value,
  );
  if (!session) {
    return NextResponse.json({ error: "Guest calendar not connected." }, { status: 401 });
  }

  try {
    const busy =
      session.provider === "outlook"
        ? await fetchOutlookBusyBlocks(session, from, to)
        : await fetchGoogleBusyBlocks(session, from, to);

    return NextResponse.json({
      provider: session.provider,
      email: session.email,
      busy,
    });
  } catch (error) {
    console.error("[guest-calendar] busy failed", error);
    if (error instanceof GuestCalendarBusyError && error.status === 401) {
      return NextResponse.json(
        { error: "Guest calendar connection expired." },
        { status: 401 },
      );
    }
    return NextResponse.json(
      { error: "Could not read guest calendar availability." },
      { status: 502 },
    );
  }
}

async function fetchGoogleBusyBlocks(
  session: GuestCalendarSession,
  from: Date,
  to: Date,
) {
  const res = await fetch(GOOGLE_FREEBUSY_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      timeZone: "UTC",
      items: [{ id: "primary" }],
    }),
  });
  if (!res.ok) {
    throw new GuestCalendarBusyError(res.status);
  }
  const data = (await res.json()) as {
    calendars?: Record<string, { busy?: { start: string; end: string }[] }>;
  };
  return Object.values(data.calendars ?? {})
    .flatMap((calendar) => calendar.busy ?? [])
    .filter((block) => block.start && block.end)
    .map((block) => ({
      start: new Date(block.start).toISOString(),
      end: new Date(block.end).toISOString(),
      title: "Busy",
    }));
}

async function fetchOutlookBusyBlocks(
  session: GuestCalendarSession,
  from: Date,
  to: Date,
) {
  const url = `${MICROSOFT_GRAPH_URL}/me/calendarView?startDateTime=${encodeURIComponent(
    from.toISOString(),
  )}&endDateTime=${encodeURIComponent(
    to.toISOString(),
  )}&$select=start,end,showAs`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      Prefer: 'outlook.timezone="UTC"',
    },
  });
  if (!res.ok) {
    throw new GuestCalendarBusyError(res.status);
  }
  const data = (await res.json()) as {
    value?: {
      showAs?: string;
      start?: { dateTime?: string; timeZone?: string };
      end?: { dateTime?: string; timeZone?: string };
    }[];
  };
  return (data.value ?? [])
    .filter((event) => event.showAs !== "free")
    .flatMap((event) =>
      event.start?.dateTime && event.end?.dateTime
        ? [
            {
              start: new Date(event.start.dateTime).toISOString(),
              end: new Date(event.end.dateTime).toISOString(),
              title: "Busy",
            },
          ]
        : [],
    );
}

class GuestCalendarBusyError extends Error {
  constructor(public readonly status: number) {
    super(`Guest calendar busy lookup failed: ${status}`);
  }
}
