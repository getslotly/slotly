// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { logAuditEvent } from "@/lib/audit-log";
import { requireUser } from "@/lib/auth";
import { serializeCsv } from "@/lib/csv";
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
    "ALL",
  ])
  .optional();
const CalendarStatusSchema = z
  .enum(["all", "upcoming", "past", "cancelled"])
  .optional();
const CalendarTypeSchema = z.enum(["all", "booking", "event"]).optional();
const MAX_EXPORT_ROWS = 25_000;
type ExportRow = {
  fields: string[];
  searchable: string[];
  sortTime: Date;
};

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const membership = await prisma.teamMembership.findFirst({
    where: { teamId: id, userId: user.id, active: true },
    include: {
      team: {
        include: {
          members: {
            where: { active: true },
            select: { userId: true },
          },
        },
      },
    },
  });
  if (!membership) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }
  if (!["OWNER", "ADMIN"].includes(membership.role)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const url = new URL(req.url);
  const parsedStatus = StatusSchema.safeParse(
    url.searchParams.get("status")?.toUpperCase() ?? undefined,
  );
  const parsedCalendarStatus = CalendarStatusSchema.safeParse(
    url.searchParams.get("calendarStatus") ?? undefined,
  );
  const parsedType = CalendarTypeSchema.safeParse(
    url.searchParams.get("type") ?? undefined,
  );
  if (!parsedStatus.success) {
    return NextResponse.json(
      { error: "Invalid booking status filter." },
      { status: 400 },
    );
  }
  if (!parsedCalendarStatus.success) {
    return NextResponse.json(
      { error: "Invalid calendar status filter." },
      { status: 400 },
    );
  }
  if (!parsedType.success) {
    return NextResponse.json(
      { error: "Invalid calendar item type filter." },
      { status: 400 },
    );
  }
  const range = parseExportRange(url.searchParams);
  if ("error" in range) {
    return NextResponse.json({ error: range.error }, { status: 400 });
  }

  const status = parsedStatus.data;
  const calendarStatus = parsedCalendarStatus.data ?? "all";
  const itemType = parsedType.data ?? "all";
  const query = url.searchParams.get("q")?.trim() ?? "";
  const normalizedQuery = query.toLowerCase();
  const now = new Date();
  const includeBookings = itemType !== "event";
  const includeManualEvents =
    itemType !== "booking" && calendarStatus !== "cancelled" && !status;
  const whereStatus = status
    ? status !== "ALL"
      ? { status }
      : {}
    : bookingStatusWhereForCalendarStatus(calendarStatus);
  const timeFilter = buildStartTimeFilter({
    calendarStatus: status ? "all" : calendarStatus,
    from: range.from,
    now,
    to: range.to,
  });

  const [bookings, manualEvents] = await Promise.all([
    includeBookings
      ? prisma.booking.findMany({
          where: {
            // Only this team's own scheduling links: members' personal bookings
            // are not part of a team export.
            teamEventType: { teamId: id },
            ...whereStatus,
            ...timeFilter,
          },
          include: {
            eventType: {
              select: {
                title: true,
                slug: true,
                duration: true,
                user: { select: { email: true, name: true, username: true } },
              },
            },
            teamEventType: {
              select: {
                title: true,
                slug: true,
                duration: true,
                schedulingMode: true,
              },
            },
            assignedHost: { select: { email: true, name: true, username: true } },
          },
          orderBy: { startTime: "desc" },
          take: range.limit,
        })
      : [],
    includeManualEvents
      ? prisma.teamCalendarEvent.findMany({
          where: {
            teamId: id,
            ...timeFilter,
          },
          include: {
            user: { select: { email: true, name: true, username: true } },
          },
          orderBy: { startTime: "desc" },
          take: range.limit,
        })
      : [],
  ]);
  const timeZone = user.timezone || "America/Chicago";
  const rows = [
    ...bookings.map((booking): ExportRow => {
      const event = booking.teamEventType ?? booking.eventType;
      const host = booking.assignedHost ?? booking.eventType?.user ?? null;
      const fields = [
        "booking",
        booking.id,
        event?.title ?? "Meeting",
        event?.slug ?? "",
        host?.name ?? host?.username ?? "",
        host?.email ?? "",
        booking.guestName,
        booking.guestEmail,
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
          "booking",
          event?.title,
          event?.slug,
          host?.name,
          host?.username,
          host?.email,
          booking.guestName,
          booking.guestEmail,
          booking.location,
          booking.notes,
          booking.status,
        ].filter((value): value is string => Boolean(value)),
        sortTime: booking.startTime,
      };
    }),
    ...manualEvents.map((event): ExportRow => {
      const owner = event.user.name ?? event.user.username;
      const fields = [
        "manual_event",
        event.id,
        event.title,
        "",
        owner,
        event.user.email,
        "",
        "",
        "",
        timeZone,
        event.startTime.toISOString(),
        event.endTime.toISOString(),
        formatLocal(event.startTime, timeZone),
        formatLocal(event.endTime, timeZone),
        String(minutesBetween(event.startTime, event.endTime)),
        event.startTime < now ? "PAST" : "UPCOMING",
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
          "event",
          "manual_event",
          event.title,
          owner,
          event.user.email,
          event.location,
          event.description,
          event.startTime < now ? "past" : "upcoming",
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
    action: "team.bookings.exported",
    userId: user.id,
    actorId: user.id,
    teamId: id,
    targetType: "team",
    targetId: id,
    metadata: {
      exportedRows: rows.length,
      bookingRows: bookings.length,
      manualEventRows: manualEvents.length,
      calendarStatus,
      itemType,
      query: query || null,
      status: status ?? "ALL",
      from: range.from?.toISOString() ?? null,
      to: range.to?.toISOString() ?? null,
      limit: range.limit,
    },
  });

  const csv = serializeCsv([
    [
      "type",
      "id",
      "event",
      "eventSlug",
      "host",
      "hostEmail",
      "guestName",
      "guestEmail",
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
      "Content-Disposition": `attachment; filename="${teamExportFilename(
        membership.team.slug,
        range,
      )}"`,
    },
  });
}

function bookingStatusWhereForCalendarStatus(
  calendarStatus: z.infer<typeof CalendarStatusSchema> | "all",
): Prisma.BookingWhereInput {
  if (calendarStatus === "cancelled") return { status: "CANCELLED" };
  if (calendarStatus === "upcoming" || calendarStatus === "past") {
    return { status: { not: "CANCELLED" } };
  }
  return {};
}

function buildStartTimeFilter({
  calendarStatus,
  from,
  now,
  to,
}: {
  calendarStatus: z.infer<typeof CalendarStatusSchema> | "all";
  from: Date | null;
  now: Date;
  to: Date | null;
}): { startTime: Prisma.DateTimeFilter } | Record<string, never> {
  const startTime: Prisma.DateTimeFilter = {};
  if (from) startTime.gte = from;
  if (to) startTime.lte = to;
  if (calendarStatus === "upcoming") {
    startTime.gte = laterDate(startTime.gte, now);
  }
  if (calendarStatus === "past") {
    startTime.lt = now;
  }
  return Object.keys(startTime).length ? { startTime } : {};
}

function laterDate(current: string | Date | undefined, fallback: Date) {
  if (!current) return fallback;
  const currentDate = typeof current === "string" ? new Date(current) : current;
  return currentDate > fallback ? currentDate : fallback;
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

function teamExportFilename(
  teamSlug: string,
  range: { from: Date | null; to: Date | null },
) {
  const dates = [range.from, range.to]
    .map((date) => date?.toISOString().slice(0, 10))
    .filter(Boolean)
    .join("_to_");
  return `slotly-team-${teamSlug}-calendar${dates ? `-${dates}` : ""}.csv`;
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
