// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { CalendarClock, Download, Search } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import {
  accessibleBookingWhere,
  getDashboardScheduleScope,
} from "@/lib/dashboard-schedule";
import { prisma } from "@/lib/prisma";
import { hostLocalToUtc } from "@/lib/timezone";
import { BookingApprovalButtons } from "@/components/dashboard/booking-approval-buttons";
import { CancelBookingButton } from "@/components/dashboard/cancel-booking-button";
import { MarkNoShowButton } from "@/components/dashboard/mark-no-show-button";
import { Button } from "@/components/ui/button";

type BookingSectionItem = {
  id: string;
  source: "booking" | "team-event";
  title: string;
  meta: string;
  startTime: Date;
  status:
    | "PENDING"
    | "AWAITING_PAYMENT"
    | "CONFIRMED"
    | "CANCELLED"
    | "RESCHEDULED"
    | "NO_SHOW"
    | "CALENDAR_EVENT";
  cancellationReason: string | null;
  rescheduleReason: string | null;
  rescheduleToken: string | null;
};

type BookingViewFilter =
  | "all"
  | "pending"
  | "awaiting-payment"
  | "upcoming"
  | "changed"
  | "past";

export default async function BookingsPage({
  searchParams,
}: {
  searchParams?: Promise<{
    from?: string;
    q?: string;
    to?: string;
    view?: string;
  }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const query = params?.q?.trim() ?? "";
  const view = normalizeBookingView(params?.view);
  const displayTimeZone = user.timezone || "America/Chicago";
  const fromInput = (params?.from ?? "").trim();
  const toInput = (params?.to ?? "").trim();
  const parsedFrom = parseDashboardDate(fromInput, "start", displayTimeZone);
  const parsedTo = parseDashboardDate(toInput, "end", displayTimeZone);
  const dateRangeError =
    parsedFrom === "invalid"
      ? "Start date is invalid."
      : parsedTo === "invalid"
        ? "End date is invalid."
        : parsedFrom && parsedTo && parsedFrom > parsedTo
          ? "Start date must be before end date."
          : null;
  const rangeFrom = dateRangeError || parsedFrom === "invalid" ? null : parsedFrom;
  const rangeTo = dateRangeError || parsedTo === "invalid" ? null : parsedTo;
  const exportParams = new URLSearchParams();
  if (query) exportParams.set("q", query);
  if (view !== "all") exportParams.set("view", view);
  if (fromInput && !dateRangeError) exportParams.set("from", fromInput);
  if (toInput && !dateRangeError) exportParams.set("to", toInput);
  const exportHref = `/api/bookings/export${
    exportParams.size ? `?${exportParams.toString()}` : ""
  }`;
  const now = new Date();
  const upcomingTimeFilter = startTimeFilter({
    from: laterDate(rangeFrom, now),
    to: rangeTo,
  });
  const pastTimeFilter = startTimeFilter({
    from: rangeFrom,
    lt: rangeTo && rangeTo < now ? rangeTo : now,
  });
  const rangeTimeFilter = startTimeFilter({
    from: rangeFrom,
    to: rangeTo,
  });
  const scope = await getDashboardScheduleScope(user.id);
  const bookingScope = accessibleBookingWhere(user.id, scope);
  const teamCalendarEventVisibilityWhere = getTeamCalendarEventVisibilityWhere(
    user.id,
    scope.teamIds,
  );

  const [
    pending,
    awaitingPayment,
    upcomingBookings,
    upcomingTeamEvents,
    changed,
    pastBookings,
    pastTeamEvents,
  ] = await Promise.all([
    prisma.booking.findMany({
      where: { ...bookingScope, ...upcomingTimeFilter, status: "PENDING" },
      include: bookingIncludes,
      orderBy: { startTime: "asc" },
    }),
    prisma.booking.findMany({
      where: {
        ...bookingScope,
        ...upcomingTimeFilter,
        status: "AWAITING_PAYMENT",
      },
      include: bookingIncludes,
      orderBy: { startTime: "asc" },
    }),
    prisma.booking.findMany({
      where: { ...bookingScope, ...upcomingTimeFilter, status: "CONFIRMED" },
      include: bookingIncludes,
      orderBy: { startTime: "asc" },
      take: 100,
    }),
    prisma.teamCalendarEvent.findMany({
      where: {
        ...upcomingTimeFilter,
        OR: teamCalendarEventVisibilityWhere,
      },
      include: teamEventIncludes,
      orderBy: { startTime: "asc" },
      take: 100,
    }),
    prisma.booking.findMany({
      where: {
        ...bookingScope,
        ...rangeTimeFilter,
        status: { in: ["CANCELLED", "RESCHEDULED"] },
      },
      include: bookingIncludes,
      orderBy: { cancelledAt: "desc" },
      take: 20,
    }),
    prisma.booking.findMany({
      where: { ...bookingScope, ...pastTimeFilter },
      include: bookingIncludes,
      orderBy: { startTime: "desc" },
      take: 20,
    }),
    prisma.teamCalendarEvent.findMany({
      where: {
        ...pastTimeFilter,
        OR: teamCalendarEventVisibilityWhere,
      },
      include: teamEventIncludes,
      orderBy: { startTime: "desc" },
      take: 20,
    }),
  ]);

  const upcoming = [
    ...upcomingBookings.map(toBookingItem),
    ...upcomingTeamEvents.map(toTeamEventItem),
  ]
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime())
    .slice(0, 100);
  const past = [
    ...pastBookings.map(toBookingItem),
    ...pastTeamEvents.map(toTeamEventItem),
  ]
    .sort((a, b) => b.startTime.getTime() - a.startTime.getTime())
    .slice(0, 40);
  const pendingItems = filterBookingItems(pending.map(toBookingItem), query);
  const awaitingPaymentItems = filterBookingItems(
    awaitingPayment.map(toBookingItem),
    query,
  );
  const upcomingItems = filterBookingItems(upcoming, query);
  const changedItems = filterBookingItems(changed.map(toBookingItem), query);
  const pastItems = filterBookingItems(past, query);

  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Bookings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Meetings from your booking links, assigned hosts, and team master calendars.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={exportHref}>
            <Download className="h-4 w-4" />
            Export CSV
          </Link>
        </Button>
      </div>

      <form
        action="/dashboard/bookings"
        className="rounded-lg border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03]"
      >
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_180px_190px_auto] lg:items-end">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="booking-search"
              className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              Search bookings
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="booking-search"
                name="q"
                defaultValue={query}
                placeholder="Guest, email, host, team, or event title"
                className="flex h-10 w-full rounded-md border border-[#DCE8FF] bg-white px-3 py-2 pl-9 text-sm outline-none transition focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
              />
            </div>
          </div>
          <div className="sm:w-48">
            <label
              htmlFor="booking-view"
              className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              View
            </label>
            <select
              id="booking-view"
              name="view"
              defaultValue={view}
              className="mt-1.5 flex h-10 w-full rounded-md border border-[#DCE8FF] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
            >
              <option value="all">All sections</option>
              <option value="pending">Pending approval</option>
              <option value="awaiting-payment">Awaiting payment</option>
              <option value="upcoming">Upcoming</option>
              <option value="changed">Changed</option>
              <option value="past">Past</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="booking-from"
              className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              From
            </label>
            <input
              id="booking-from"
              name="from"
              type="date"
              defaultValue={fromInput}
              className="mt-1.5 flex h-10 w-full rounded-md border border-[#DCE8FF] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
            />
          </div>
          <div>
            <label
              htmlFor="booking-to"
              className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              To
            </label>
            <input
              id="booking-to"
              name="to"
              type="date"
              defaultValue={toInput}
              className="mt-1.5 flex h-10 w-full rounded-md border border-[#DCE8FF] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit">
              <Search className="h-4 w-4" />
              Filter
            </Button>
            {query || view !== "all" || fromInput || toInput ? (
              <Button asChild type="button" variant="outline">
                <Link href="/dashboard/bookings">Clear</Link>
              </Button>
            ) : null}
          </div>
        </div>
        {dateRangeError ? (
          <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {dateRangeError} Showing unfiltered dates until it is fixed.
          </p>
        ) : null}
      </form>

      {(view === "all" || view === "pending") && (
        <Section
          title="Pending approval"
          empty={
            query
              ? "No pending approval requests match your search."
              : "No booking requests waiting for approval."
          }
          items={pendingItems}
          timeZone={displayTimeZone}
          allowApproval
        />
      )}
      {(view === "all" || view === "awaiting-payment") && (
        <Section
          title="Awaiting payment"
          empty={
            query
              ? "No payment-waiting bookings match your search."
              : "No approved requests waiting for payment."
          }
          items={awaitingPaymentItems}
          timeZone={displayTimeZone}
          allowCancel
        />
      )}
      {(view === "all" || view === "upcoming") && (
        <Section
          title="Upcoming"
          empty={
            query
              ? "No upcoming bookings or team calendar events match your search."
              : "No upcoming bookings or team calendar events."
          }
          items={upcomingItems}
          timeZone={displayTimeZone}
          allowCancel
        />
      )}
      {(view === "all" || view === "changed") && (
        <Section
          title="Changed"
          empty={
            query
              ? "No cancelled or rescheduled bookings match your search."
              : "No cancelled or rescheduled bookings."
          }
          items={changedItems}
          muted
          timeZone={displayTimeZone}
        />
      )}
      {(view === "all" || view === "past") && (
        <Section
          title="Past"
          empty={
            query
              ? "No past bookings or team calendar events match your search."
              : "No past bookings or team calendar events yet."
          }
          items={pastItems}
          muted
          timeZone={displayTimeZone}
          allowNoShow
        />
      )}
    </div>
  );
}

function parseDashboardDate(
  value: string,
  bound: "start" | "end",
  timeZone: string,
) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return "invalid" as const;
  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  if (Number.isNaN(date.getTime())) return "invalid" as const;
  return hostLocalToUtc(date, bound === "start" ? 0 : 1439, timeZone);
}

function startTimeFilter({
  from,
  lt,
  to,
}: {
  from?: Date | null;
  lt?: Date | null;
  to?: Date | null;
}): { startTime: Prisma.DateTimeFilter } | Record<string, never> {
  const startTime: Prisma.DateTimeFilter = {};
  if (from) startTime.gte = from;
  if (to) startTime.lte = to;
  if (lt) startTime.lt = lt;
  return Object.keys(startTime).length ? { startTime } : {};
}

function laterDate(current: Date | null, fallback: Date) {
  if (!current) return fallback;
  return current > fallback ? current : fallback;
}

function normalizeBookingView(value: string | undefined): BookingViewFilter {
  if (
    value === "pending" ||
    value === "awaiting-payment" ||
    value === "upcoming" ||
    value === "changed" ||
    value === "past"
  ) {
    return value;
  }
  return "all";
}

function filterBookingItems(items: BookingSectionItem[], query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return items;
  return items.filter((item) =>
    [item.title, item.meta, item.status]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(normalized)),
  );
}

const bookingIncludes = {
  eventType: true,
  teamEventType: { include: { team: { select: { name: true } } } },
  assignedHost: { select: { name: true, username: true } },
};

const teamEventIncludes = {
  team: { select: { name: true } },
  user: { select: { name: true, username: true, email: true } },
};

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

function toBookingItem(booking: {
  id: string;
  guestName: string;
  guestEmail: string;
  additionalGuestEmails: string[];
  startTime: Date;
  eventType: { title: string; duration: number } | null;
  teamEventType: {
    title: string;
    duration: number;
    team?: { name: string } | null;
  } | null;
  assignedHost?: { name: string | null; username: string } | null;
  status:
    | "PENDING"
    | "AWAITING_PAYMENT"
    | "CONFIRMED"
    | "CANCELLED"
    | "RESCHEDULED"
    | "NO_SHOW";
  cancellationReason: string | null;
  rescheduleReason: string | null;
  rescheduleToken: string;
}): BookingSectionItem {
  const host =
    booking.assignedHost?.name ??
    (booking.assignedHost?.username ? `@${booking.assignedHost.username}` : null);
  return {
    id: booking.id,
    source: "booking",
    title: booking.eventType?.title ?? booking.teamEventType?.title ?? "Meeting",
    meta: [
      booking.guestName,
      booking.guestEmail,
      booking.additionalGuestEmails.length
        ? `guests: ${booking.additionalGuestEmails.join(", ")}`
        : null,
      booking.teamEventType?.team?.name,
      host ? `host: ${host}` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    startTime: booking.startTime,
    status: booking.status,
    cancellationReason: booking.cancellationReason,
    rescheduleReason: booking.rescheduleReason,
    rescheduleToken: booking.rescheduleToken,
  };
}

function toTeamEventItem(event: {
  id: string;
  title: string;
  location: string | null;
  startTime: Date;
  team: { name: string };
  user: { name: string | null; username: string; email: string };
}): BookingSectionItem {
  const owner = event.user.name ?? `@${event.user.username}`;
  return {
    id: event.id,
    source: "team-event",
    title: event.title,
    meta: [event.team.name, `calendar event for ${owner}`, event.location]
      .filter(Boolean)
      .join(" · "),
    startTime: event.startTime,
    status: "CALENDAR_EVENT",
    cancellationReason: null,
    rescheduleReason: null,
    rescheduleToken: null,
  };
}

function Section({
  title,
  items,
  timeZone,
  empty,
  muted,
  allowNoShow = false,
  allowApproval = false,
  allowCancel = false,
}: {
  title: string;
  empty: string;
  items: BookingSectionItem[];
  timeZone: string;
  muted?: boolean;
  allowNoShow?: boolean;
  allowApproval?: boolean;
  allowCancel?: boolean;
}) {
  return (
    <div>
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="mt-3 divide-y divide-[#DCE8FF] rounded-lg border border-[#DCE8FF] bg-white shadow-sm shadow-blue-950/[0.03]">
          {items.map((item) => (
            <div
              key={`${item.source}-${item.id}`}
              className={`flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-[#EEF4FF]/55 sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
                muted ? "opacity-70" : ""
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium">{item.title}</p>
                  {item.source === "team-event" ? (
                    <span className="rounded-full border border-[#BFD2FF] bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#315CF6]">
                      Calendar event
                    </span>
                  ) : null}
                </div>
                <p className="break-words text-xs text-muted-foreground">
                  {item.meta}
                </p>
                {item.status !== "CONFIRMED" && item.status !== "CALENDAR_EVENT" ? (
                  <p className="mt-1 max-w-xl text-xs text-muted-foreground">
                    <span className="font-medium capitalize">
                      {item.status.toLowerCase().replace("_", " ")}:
                    </span>{" "}
                    {item.status === "PENDING"
                      ? "Waiting for host approval"
                      : item.status === "AWAITING_PAYMENT"
                        ? "Approved by host, waiting for guest payment"
                        : item.cancellationReason ??
                          item.rescheduleReason ??
                          "No reason provided"}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col items-start gap-2 text-left text-sm sm:items-end sm:text-right">
                <span>
                  {item.startTime.toLocaleString(undefined, {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                    timeZone,
                  })}
                </span>
                {allowApproval && item.source === "booking" && item.status === "PENDING" ? (
                  <BookingApprovalButtons bookingId={item.id} />
                ) : allowCancel &&
                  item.source === "booking" &&
                  (item.status === "CONFIRMED" ||
                    item.status === "AWAITING_PAYMENT") ? (
                  <div className="flex flex-col items-stretch gap-2 sm:items-end">
                    {item.status === "CONFIRMED" && item.rescheduleToken ? (
                      <Button
                        asChild
                        type="button"
                        variant="outline"
                        size="sm"
                        className="border-[#DCE8FF] text-slate-700 hover:bg-[#EEF4FF]"
                      >
                        <Link href={`/booking/reschedule/${item.rescheduleToken}`}>
                          <CalendarClock className="h-3.5 w-3.5" />
                          Reschedule
                        </Link>
                      </Button>
                    ) : null}
                    <CancelBookingButton bookingId={item.id} />
                  </div>
                ) : item.status === "NO_SHOW" ? (
                  <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
                    No-show
                  </span>
                ) : allowNoShow &&
                  item.source === "booking" &&
                  item.status === "CONFIRMED" ? (
                  <MarkNoShowButton bookingId={item.id} />
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
