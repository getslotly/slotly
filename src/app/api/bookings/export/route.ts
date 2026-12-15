// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { logAuditEvent } from "@/lib/audit-log";
import { requireUser } from "@/lib/auth";
import { serializeCsv } from "@/lib/csv";
import {
  getDashboardScheduleScope,
  manageableBookingWhere,
} from "@/lib/dashboard-schedule";
import { parseUtcDateTimeParam } from "@/lib/date-params";
import { prisma } from "@/lib/prisma";

const StatusSchema = z
  .enum([
    "PENDING",
    "AWAITING_PAYMENT",
    "CONFIRMED",
    "CANCELLED",
    "RESCHEDULED",
    "NO_SHOW",
    "CALENDAR_EVENT",
    "ALL",
  ])
  .optional();
const ViewSchema = z
  .enum([
    "all",
    "pending",
    "awaiting-payment",
    "upcoming",
    "changed",
    "past",
  ])
  .optional();
const MAX_EXPORT_ROWS = 25_000;
type CsvExportRow = {
  fields: string[];
  searchable: string[];
  sortTime: Date;
};

export async function GET(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const parsedStatus = StatusSchema.safeParse(
    url.searchParams.get("status")?.toUpperCase() ?? undefined,
  );
  const parsedView = ViewSchema.safeParse(
    url.searchParams.get("view") ?? undefined,
  );
  if (!parsedStatus.success) {
    return NextResponse.json(
      { error: "Invalid booking status filter." },
      { status: 400 },
    );
  }
  if (!parsedView.success) {
    return NextResponse.json(
      { error: "Invalid booking view filter." },
      { status: 400 },
    );
  }
  const range = parseExportRange(url.searchParams);
  if ("error" in range) {
    return NextResponse.json({ error: range.error }, { status: 400 });
  }
  const status = parsedStatus.data;
  const view = parsedView.data ?? "all";
  const query = url.searchParams.get("q")?.trim() ?? "";
  const normalizedQuery = query.toLowerCase();
  const now = new Date();
  const includeBookings = status ? status !== "CALENDAR_EVENT" : true;
  const includeCalendarEvents = status
    ? !status || status === "ALL" || status === "CALENDAR_EVENT"
    : view === "all" || view === "upcoming" || view === "past";
  const whereStatus = status
    ? status !== "ALL" && status !== "CALENDAR_EVENT"
      ? { status }
      : {}
    : bookingStatusWhereForView(view);
  const scope = await getDashboardScheduleScope(user.id);
  // Bulk export covers bookings this user owns or manages, not teammates' personal ones.
  const bookingScope = await manageableBookingWhere(user.id);
  const dateFilter = buildStartTimeFilter({
    rangeFrom: range.from,
    rangeTo: range.to,
    view,
    now,
    useViewTimeFilter: !status,
  });

  const [bookings, teamCalendarEvents] = await Promise.all([
    includeBookings
      ? prisma.booking.findMany({
          where: {
            ...bookingScope,
            ...whereStatus,
            ...dateFilter,
          },
          include: {
            eventType: { select: { title: true, slug: true, duration: true } },
            teamEventType: {
              select: {
                title: true,
                slug: true,
                duration: true,
                team: { select: { name: true, slug: true } },
              },
            },
            assignedHost: { select: { email: true, name: true, username: true } },
          },
          orderBy: { startTime: "desc" },
          take: range.limit,
        })
      : [],
    includeCalendarEvents
      ? prisma.teamCalendarEvent.findMany({
          where: {
            OR: getTeamCalendarEventVisibilityWhere(user.id, scope.teamIds),
            ...dateFilter,
          },
          include: {
            team: { select: { name: true, slug: true } },
            user: { select: { email: true, name: true, username: true } },
          },
          orderBy: { startTime: "desc" },
          take: range.limit,
        })
      : [],
  ]);

  const rows = [
    ...bookings.map((booking): CsvExportRow => {
      const event = booking.eventType ?? booking.teamEventType;
      const host =
        booking.assignedHost?.email ??
        booking.assignedHost?.username ??
        user.email;
      const fields = [
        booking.id,
        event?.title ?? "Meeting",
        booking.teamEventType?.team.name ?? "",
        host,
        booking.guestName,
        booking.guestEmail,
        booking.additionalGuestEmails.join("; "),
        booking.guestPhone ?? "",
        booking.guestTz,
        booking.startTime.toISOString(),
        booking.endTime.toISOString(),
        formatLocal(booking.startTime, booking.guestTz),
        formatLocal(booking.endTime, booking.guestTz),
        String(event?.duration ?? minutesBetween(booking.startTime, booking.endTime)),
        booking.status,
        booking.paymentStatus,
        booking.amountPaidCents != null ? String(booking.amountPaidCents) : "",
        booking.paymentCurrency ?? "",
        booking.referrer ?? "",
        booking.utmSource ?? "",
        booking.utmMedium ?? "",
        booking.utmCampaign ?? "",
        booking.utmTerm ?? "",
        booking.utmContent ?? "",
        booking.location ?? "",
        booking.notes ?? "",
        booking.cancellationReason ?? "",
        booking.rescheduleReason ?? "",
        booking.createdAt.toISOString(),
      ];
      return {
        fields,
        searchable: [
          event?.title,
          booking.teamEventType?.team.name,
          host,
          booking.guestName,
          booking.guestEmail,
          booking.location,
          booking.notes,
          booking.status,
        ].filter((value): value is string => Boolean(value)),
        sortTime: booking.startTime,
      };
    }),
    ...teamCalendarEvents.map((event): CsvExportRow => {
      const owner = event.user.email ?? event.user.username;
      const ownerName = event.user.name ?? `@${event.user.username}`;
      const fields = [
        event.id,
        event.title,
        event.team.name,
        owner,
        ownerName,
        owner,
        "",
        "",
        "",
        event.startTime.toISOString(),
        event.endTime.toISOString(),
        formatLocal(event.startTime, user.timezone || "America/Chicago"),
        formatLocal(event.endTime, user.timezone || "America/Chicago"),
        String(minutesBetween(event.startTime, event.endTime)),
        "CALENDAR_EVENT",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        event.location ?? "",
        event.description ?? "",
        "",
        "",
        event.createdAt.toISOString(),
      ];
      return {
        fields,
        searchable: [
          event.title,
          event.team.name,
          owner,
          ownerName,
          event.location,
          event.description,
          "CALENDAR_EVENT",
        ].filter((value): value is string => Boolean(value)),
        sortTime: event.startTime,
      };
    }),
  ]
    .filter((row) =>
      normalizedQuery
        ? row.searchable.some((value) =>
            value.toLowerCase().includes(normalizedQuery),
          )
        : true,
    )
    .sort((a, b) => b.sortTime.getTime() - a.sortTime.getTime())
    .slice(0, range.limit);

  await logAuditEvent({
    action: "bookings.exported",
    userId: user.id,
    actorId: user.id,
    targetType: "booking",
    metadata: {
      exportedRows: rows.length,
      bookingRows: bookings.length,
      calendarEventRows: teamCalendarEvents.length,
      query: query || null,
      status: status ?? "ALL",
      view,
      from: range.from?.toISOString() ?? null,
      to: range.to?.toISOString() ?? null,
      limit: range.limit,
    },
  });

  const csv = serializeCsv([
    [
      "id",
      "event",
      "team",
      "host",
      "guestName",
      "guestEmail",
      "additionalGuestEmails",
      "guestPhone",
      "guestTimezone",
      "startTimeUtc",
      "endTimeUtc",
      "startTimeLocal",
      "endTimeLocal",
      "durationMinutes",
      "status",
      "paymentStatus",
      "amountPaidCents",
      "paymentCurrency",
      "referrer",
      "utmSource",
      "utmMedium",
      "utmCampaign",
      "utmTerm",
      "utmContent",
      "location",
      "notes",
      "cancellationReason",
      "rescheduleReason",
      "createdAt",
    ],
    ...rows.map((row) => row.fields),
  ]);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${bookingExportFilename(
        user.username,
        range,
      )}"`,
    },
  });
}

function getTeamCalendarEventVisibilityWhere(
  userId: string,
  teamIds: string[],
): Prisma.TeamCalendarEventWhereInput[] {
  const clauses: Prisma.TeamCalendarEventWhereInput[] = [
    { team: { members: { some: { userId, active: true } } } },
  ];

  if (teamIds.length > 0) {
    clauses.push({ teamId: { in: teamIds } });
  }

  return clauses;
}

function parseExportRange(params: URLSearchParams):
  | { from: Date | null; to: Date | null; limit: number; error?: undefined }
  | { error: string } {
  const from = parseUtcDateTimeParam(params.get("from"), "start");
  const to = parseUtcDateTimeParam(params.get("to"), "end");
  if (from === "invalid") return { error: "From date is invalid." };
  if (to === "invalid") return { error: "To date is invalid." };
  if (from && to && from > to) {
    return { error: "From date must be before the to date." };
  }

  const rawLimit = params.get("limit");
  const limit = rawLimit ? Number(rawLimit) : 10000;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_EXPORT_ROWS) {
    return {
      error: `Limit must be an integer between 1 and ${MAX_EXPORT_ROWS}.`,
    };
  }
  return { from, to, limit };
}

function bookingStatusWhereForView(
  view: z.infer<typeof ViewSchema> | "all",
): Prisma.BookingWhereInput {
  if (view === "pending") return { status: "PENDING" };
  if (view === "awaiting-payment") return { status: "AWAITING_PAYMENT" };
  if (view === "upcoming") return { status: "CONFIRMED" };
  if (view === "changed") {
    return { status: { in: ["CANCELLED", "RESCHEDULED"] } };
  }
  return {};
}

function buildStartTimeFilter({
  now,
  rangeFrom,
  rangeTo,
  useViewTimeFilter,
  view,
}: {
  now: Date;
  rangeFrom: Date | null;
  rangeTo: Date | null;
  useViewTimeFilter: boolean;
  view: z.infer<typeof ViewSchema> | "all";
}): { startTime: Prisma.DateTimeFilter } | Record<string, never> {
  const startTime: Prisma.DateTimeFilter = {};

  if (rangeFrom) startTime.gte = rangeFrom;
  if (rangeTo) startTime.lte = rangeTo;

  if (useViewTimeFilter) {
    if (
      view === "pending" ||
      view === "awaiting-payment" ||
      view === "upcoming"
    ) {
      startTime.gte = laterDate(startTime.gte, now);
    }
    if (view === "past") {
      startTime.lt = now;
    }
  }

  return Object.keys(startTime).length ? { startTime } : {};
}

function laterDate(
  current: string | Date | undefined,
  fallback: Date,
): Date {
  if (!current) return fallback;
  const currentDate = typeof current === "string" ? new Date(current) : current;
  return currentDate > fallback ? currentDate : fallback;
}

function bookingExportFilename(
  username: string,
  range: { from: Date | null; to: Date | null },
) {
  const dates = [range.from, range.to]
    .map((date) => date?.toISOString().slice(0, 10))
    .filter(Boolean)
    .join("_to_");
  return `slotly-bookings-${username}${dates ? `-${dates}` : ""}.csv`;
}

function formatLocal(date: Date, timeZone: string) {
  return date.toLocaleString("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  });
}

function minutesBetween(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / 60000);
}
