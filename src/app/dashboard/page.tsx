// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  Clock,
  PlusCircle,
  Search,
} from "lucide-react";
import { addDays, startOfDay } from "date-fns";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MonthlyCalendar } from "@/components/dashboard/monthly-calendar";
import { TeamCalendarEventForm } from "@/components/dashboard/team-calendar-event-form";
import { OnboardingChecklist } from "@/components/dashboard/onboarding-checklist";
import { DeleteTeamCalendarEventButton } from "@/components/dashboard/delete-team-calendar-event-button";
import { Input } from "@/components/ui/input";
import {
  accessibleBookingWhere,
  getDashboardScheduleScope,
} from "@/lib/dashboard-schedule";

type DashboardUpcomingTypeFilter = "all" | "booking" | "event";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<{ upcomingQ?: string; upcomingType?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const upcomingQuery = (params?.upcomingQ ?? "").trim();
  const normalizedUpcomingQuery = upcomingQuery.toLowerCase();
  const upcomingType = normalizeDashboardUpcomingType(params?.upcomingType);
  const displayTimeZone = user.timezone || "America/Chicago";
  const now = new Date();
  const analyticsWindowStart = addDays(startOfDay(now), -30);
  const calendarRangeStart = new Date(now.getFullYear(), now.getMonth() - 12, 1);
  const calendarRangeEnd = new Date(now.getFullYear(), now.getMonth() + 13, 1);
  const scope = await getDashboardScheduleScope(user.id);
  const bookingScope = accessibleBookingWhere(user.id, scope);

  const [
    eventTypeCount,
    upcomingBookings,
    upcomingTeamEvents,
    monthBookings,
    monthTeamEvents,
    myTeamMemberships,
    recentBookingCount,
    recentPageViewCount,
    availabilityBlockCount,
    calendarConnectionCount,
  ] = await Promise.all([
    prisma.eventType.count({ where: { userId: user.id, active: true } }),
    prisma.booking.findMany({
      where: {
        ...bookingScope,
        startTime: { gte: now },
        status: "CONFIRMED",
      },
      include: {
        eventType: true,
        teamEventType: { include: { team: true } },
      },
      orderBy: { startTime: "asc" },
      take: 50,
    }),
    prisma.teamCalendarEvent.findMany({
      where: {
        teamId: { in: scope.teamIds },
        startTime: { gte: now },
      },
      include: {
        team: {
          select: {
            id: true,
            ownerId: true,
            organization: { select: { ownerId: true } },
          },
        },
        user: { select: { id: true, name: true, username: true } },
      },
      orderBy: { startTime: "asc" },
      take: 50,
    }),
    prisma.booking.findMany({
      where: {
        ...bookingScope,
        startTime: { gte: calendarRangeStart, lt: calendarRangeEnd },
        status: "CONFIRMED",
      },
      include: {
        eventType: true,
        teamEventType: { include: { team: true } },
      },
      orderBy: { startTime: "asc" },
      take: 500,
    }),
    prisma.teamCalendarEvent.findMany({
      where: {
        teamId: { in: scope.teamIds },
        startTime: { gte: calendarRangeStart, lt: calendarRangeEnd },
      },
      include: {
        team: {
          select: {
            id: true,
            ownerId: true,
            organization: { select: { ownerId: true } },
          },
        },
        user: { select: { id: true, name: true, username: true } },
      },
      orderBy: { startTime: "asc" },
      take: 500,
    }),
    prisma.teamMembership.findMany({
      where: { userId: user.id, active: true },
      include: {
        team: {
          include: {
            members: {
              where: { active: true },
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    username: true,
                  },
                },
              },
              orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
            },
          },
        },
      },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.booking.count({
      where: {
        eventType: { userId: user.id },
        createdAt: { gte: analyticsWindowStart },
        status: "CONFIRMED",
      },
    }),
    prisma.bookingPageView.count({
      where: {
        userId: user.id,
        createdAt: { gte: analyticsWindowStart },
      },
    }),
    prisma.availability.count({ where: { userId: user.id } }),
    Promise.all([
      prisma.googleCalendarConnection.count({ where: { userId: user.id } }),
      prisma.outlookCalendarConnection.count({ where: { userId: user.id } }),
    ]).then(([google, outlook]) => google + outlook),
  ]);
  const conversionRate = recentPageViewCount
    ? Math.round((recentBookingCount / recentPageViewCount) * 100)
    : 0;
  const teamRoleById = new Map(
    myTeamMemberships.map((membership) => [
      membership.teamId,
      membership.role,
    ]),
  );
  const upcoming = [
    ...upcomingBookings.map((booking) => ({
      deleteUrl: undefined,
      id: booking.id,
      guestName: booking.guestName,
      metaLabel: `with ${booking.guestName}`,
      startTime: booking.startTime,
      title: booking.eventType?.title ?? booking.teamEventType?.title ?? "Meeting",
      type: "booking" as const,
    })),
    ...upcomingTeamEvents.map((event) => ({
      deleteUrl: canDeleteDashboardTeamCalendarEvent({
        currentUserId: user.id,
        eventTeamOwnerId: event.team.ownerId,
        eventUserId: event.user.id,
        organizationOwnerId: event.team.organization?.ownerId,
        teamRole: teamRoleById.get(event.team.id),
      })
        ? `/api/teams/${event.team.id}/calendar-events/${event.id}`
        : undefined,
      id: event.id,
      guestName: event.user.name ?? event.user.username,
      metaLabel: `event for ${event.user.name ?? `@${event.user.username}`}${
        event.location ? ` · ${event.location}` : ""
      }`,
      startTime: event.startTime,
      title: event.title,
      type: "event" as const,
    })),
  ]
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
  const filteredUpcoming = upcoming
    .filter((item) => {
      if (upcomingType !== "all" && item.type !== upcomingType) return false;
      if (!normalizedUpcomingQuery) return true;
      return [
        item.title,
        item.guestName,
        item.metaLabel,
        item.type,
        new Date(item.startTime).toLocaleString(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: displayTimeZone,
        }),
      ].some((value) => value.toLowerCase().includes(normalizedUpcomingQuery));
    })
    .slice(0, 5);
  const calendarItems = [
    ...monthBookings.map((booking) => ({
      deleteUrl: undefined,
      guestName: booking.guestName,
      metaLabel: `with ${booking.guestName}`,
      startTime: booking.startTime.toISOString(),
      title: booking.eventType?.title ?? booking.teamEventType?.title ?? "Meeting",
      type: "booking" as const,
    })),
    ...monthTeamEvents.map((event) => ({
      deleteUrl: canDeleteDashboardTeamCalendarEvent({
        currentUserId: user.id,
        eventTeamOwnerId: event.team.ownerId,
        eventUserId: event.user.id,
        organizationOwnerId: event.team.organization?.ownerId,
        teamRole: teamRoleById.get(event.team.id),
      })
        ? `/api/teams/${event.team.id}/calendar-events/${event.id}`
        : undefined,
      guestName: event.user.name ?? event.user.username,
      metaLabel: `event for ${event.user.name ?? `@${event.user.username}`}${
        event.location ? ` · ${event.location}` : ""
      }`,
      startTime: event.startTime.toISOString(),
      title: event.title,
      type: "event" as const,
    })),
  ];
  const onboardingItems = [
    {
      id: "profile",
      title: "Add your profile",
      description: "Set your display name so invitees know who they are meeting.",
      href: "/dashboard/settings",
      action: "Open settings",
      done: Boolean(user.name?.trim()),
    },
    {
      id: "timezone",
      title: "Confirm your time zone",
      description: "Keep every booking aligned to your local working hours.",
      href: "/dashboard/settings",
      action: "Set time zone",
      done: user.timezone !== "UTC",
    },
    {
      id: "availability",
      title: "Set availability",
      description: "Choose weekly hours and date overrides for valid booking slots.",
      href: "/dashboard/availability",
      action: "Edit hours",
      done: availabilityBlockCount > 0,
    },
    {
      id: "event-type",
      title: "Create an event type",
      description: "Publish your first booking link with duration and location rules.",
      href: "/dashboard/event-types/new",
      action: "Create link",
      done: eventTypeCount > 0,
    },
    {
      id: "calendar",
      title: "Connect a calendar",
      description: "Avoid conflicts and add confirmed meetings automatically.",
      href: "/dashboard/settings",
      action: "Connect calendar",
      done: calendarConnectionCount > 0,
    },
    {
      id: "booking",
      title: "Receive a booking",
      description: "Your setup is working once the first invitee books a time.",
      href: "/dashboard/bookings",
      action: "View bookings",
      done: recentBookingCount > 0,
    },
  ];

  return (
    <div className="space-y-10">
      <div data-tour="dashboard-overview">
        <h1 className="text-2xl font-semibold tracking-tight">
          Welcome back, {user.name?.split(" ")[0] ?? "there"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your scheduling overview.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-6">
            <div>
              <p className="text-sm text-muted-foreground">Event types</p>
              <p className="mt-1 text-3xl font-semibold text-[#0F172A]">{eventTypeCount}</p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#315CF6]/10 text-[#315CF6]">
              <CalendarClock className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-6">
            <div>
              <p className="text-sm text-muted-foreground">Upcoming items</p>
              <p className="mt-1 text-3xl font-semibold text-[#0F172A]">
                {upcoming.length}
              </p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#315CF6]/10 text-[#315CF6]">
              <Clock className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-6">
            <div>
              <p className="text-sm text-muted-foreground">Page views</p>
              <p className="mt-1 text-3xl font-semibold text-[#0F172A]">
                {recentPageViewCount}
              </p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#315CF6]/10 text-[#315CF6]">
              <ArrowRight className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-6">
            <div>
              <p className="text-sm text-muted-foreground">Conversion</p>
              <p className="mt-1 text-3xl font-semibold text-[#0F172A]">
                {conversionRate}%
              </p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#315CF6]/10 text-[#315CF6]">
              <CalendarClock className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>
      </div>

      <OnboardingChecklist items={onboardingItems} />

      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.35fr]">
        <div className="space-y-6">
          <MonthlyCalendar
            emptyText="No bookings or team events on this date."
            meetings={calendarItems}
            timeZone={displayTimeZone}
          />
        </div>

        <section className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
                Schedule
              </p>
              <h2 className="mt-1 text-lg font-semibold tracking-tight">
                Upcoming meetings
              </h2>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/bookings">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
          {upcoming.length > 0 ? (
            <form className="mt-3 rounded-lg border border-[#DCE8FF] bg-white p-3 shadow-sm shadow-blue-950/[0.03]">
              <div className="grid gap-3 sm:grid-cols-[1fr_150px_auto]">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    name="upcomingQ"
                    defaultValue={upcomingQuery}
                    placeholder="Search upcoming items"
                    className="pl-9"
                  />
                </div>
                <select
                  name="upcomingType"
                  defaultValue={upcomingType}
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="all">All items</option>
                  <option value="booking">Bookings</option>
                  <option value="event">Calendar events</option>
                </select>
                <Button type="submit">Filter</Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Showing {filteredUpcoming.length} of {upcoming.length} upcoming
                items.
              </p>
            </form>
          ) : null}
          {upcoming.length === 0 ? (
            <Card className="mt-3">
              <CardContent className="p-8 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
                  <Clock className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-sm font-semibold text-slate-900">
                  No upcoming meetings yet
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-600">
                  Once invitees book your links or you add team calendar events,
                  they'll appear here automatically.
                </p>
              </CardContent>
            </Card>
          ) : filteredUpcoming.length === 0 ? (
            <Card className="mt-3">
              <CardContent className="p-8 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
                  <Clock className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-sm font-semibold text-slate-900">
                  No matching upcoming items
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-600">
                  Try a different title, guest, owner, date, or item type.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="mt-3 divide-y divide-[#DCE8FF] overflow-hidden rounded-lg border border-[#DCE8FF] bg-white shadow-sm shadow-blue-950/[0.03]">
              {filteredUpcoming.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#EEF4FF]/55 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {b.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {b.metaLabel}
                    </p>
                  </div>
                  <div className="rounded-md bg-[#EEF4FF] px-3 py-2 text-left sm:text-right">
                    <p className="text-sm font-medium text-[#315CF6]">
                      {new Date(b.startTime).toLocaleString(undefined, {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        timeZone: displayTimeZone,
                      })}
                    </p>
                    <p className="text-xs text-slate-600">
                      {new Date(b.startTime).toLocaleTimeString(undefined, {
                        hour: "numeric",
                        minute: "2-digit",
                        timeZone: displayTimeZone,
                      })}
                    </p>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-[#315CF6]/70">
                      {b.type}
                    </p>
                    {b.deleteUrl ? (
                      <div className="mt-2 flex justify-start sm:justify-end">
                        <DeleteTeamCalendarEventButton
                          endpoint={b.deleteUrl}
                          size="text"
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}

          <Link
            className="group block rounded-lg border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03] transition-colors hover:border-[#315CF6]/35 hover:bg-[#F8FBFF]"
            href="/dashboard/event-types/new"
          >
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#315CF6] text-white shadow-sm shadow-blue-900/15">
                <PlusCircle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
                  Create
                </p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight">
                  Create Event Type
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Build a new booking link with duration, location, buffers,
                  and availability rules.
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#315CF6]">
                  Start setup
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </div>
          </Link>
        </section>
      </div>

      {myTeamMemberships.length > 0 && (
        <TeamCalendarEventForm
          teams={myTeamMemberships.map((membership) => ({
            id: membership.team.id,
            name: membership.team.name,
            canAssignOthers:
              membership.role === "OWNER" || membership.role === "ADMIN",
            members: membership.team.members.map((member) => ({
              user: member.user,
            })),
          }))}
          myUserId={user.id}
        />
      )}
    </div>
  );
}

function normalizeDashboardUpcomingType(
  value: string | undefined,
): DashboardUpcomingTypeFilter {
  if (value === "booking" || value === "event") return value;
  return "all";
}

function canDeleteDashboardTeamCalendarEvent({
  currentUserId,
  eventTeamOwnerId,
  eventUserId,
  organizationOwnerId,
  teamRole,
}: {
  currentUserId: string;
  eventTeamOwnerId: string;
  eventUserId: string;
  organizationOwnerId?: string | null;
  teamRole?: string;
}) {
  return (
    eventUserId === currentUserId ||
    eventTeamOwnerId === currentUserId ||
    organizationOwnerId === currentUserId ||
    teamRole === "OWNER" ||
    teamRole === "ADMIN"
  );
}
