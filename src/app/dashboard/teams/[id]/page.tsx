// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import {
  BarChart3,
  CalendarClock,
  ChevronLeft,
  Download,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { teamSeatLimit, teamSeatLimitLabel } from "@/lib/plans";
import { TeamMembersPanel } from "@/components/dashboard/team-members";
import { PendingInvites } from "@/components/dashboard/pending-invites";
import { MonthlyCalendar } from "@/components/dashboard/monthly-calendar";
import { TeamCalendarEventForm } from "@/components/dashboard/team-calendar-event-form";
import { TeamEventTypeForm } from "@/components/dashboard/team-event-type-form";
import { TeamEventTypeManager } from "@/components/dashboard/team-event-type-manager";
import { ensureDefaultOrganization } from "@/lib/organizations";
import { parseHostDateParam } from "@/lib/date-params";
import { RenameInlineControl } from "@/components/dashboard/rename-inline-control";
import { TeamCalendarSharingToggle } from "@/components/dashboard/team-calendar-sharing-toggle";
import { DeleteTeamCalendarEventButton } from "@/components/dashboard/delete-team-calendar-event-button";
import { Input } from "@/components/ui/input";
import { displayBookingHost } from "@/lib/urls";

export const metadata = { title: "Team" };

type MasterCalendarStatusFilter = "all" | "upcoming" | "past" | "cancelled";
type MasterCalendarTypeFilter = "all" | "booking" | "event";

export default async function TeamDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{
    calendarFrom?: string;
    calendarQ?: string;
    calendarStatus?: string;
    calendarTo?: string;
    calendarType?: string;
  }>;
}) {
  const { id } = await params;
  const filters = await searchParams;
  const calendarQuery = (filters?.calendarQ ?? "").trim();
  const normalizedCalendarQuery = calendarQuery.toLowerCase();
  const calendarStatus = normalizeCalendarStatus(filters?.calendarStatus);
  const calendarType = normalizeCalendarType(filters?.calendarType);
  const calendarFromInput = (filters?.calendarFrom ?? "").trim();
  const calendarToInput = (filters?.calendarTo ?? "").trim();
  const me = await requireUser();

  const team = await prisma.team.findFirst({
    where: {
      id,
      members: { some: { userId: me.id, active: true } },
    },
    include: {
      owner: { select: { id: true, name: true, username: true, plan: true, role: true, teamSeats: true } },
      organization: true,
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              username: true,
              email: true,
              image: true,
            },
          },
        },
        orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
      },
      invites: {
        where: { acceptedAt: null },
        orderBy: { invitedAt: "desc" },
        include: {
          inviter: { select: { name: true, username: true } },
        },
      },
      eventTypes: {
        orderBy: { createdAt: "desc" },
        include: {
          hosts: {
            include: {
              user: { select: { id: true, name: true, username: true } },
            },
          },
        },
      },
    },
  });
  if (!team) notFound();

  const myMembership = team.members.find((m) => m.user.id === me.id);
  if (!myMembership) notFound();

  const canManage =
    myMembership.role === "OWNER" || myMembership.role === "ADMIN";
  const organization =
    team.organization ?? (await ensureDefaultOrganization(team.owner));
  if (!team.organizationId) {
    await prisma.team.update({
      where: { id: team.id },
      data: { organizationId: organization.id },
    });
  }
  const displayTimeZone = me.timezone || "America/Chicago";
  const parsedCalendarFrom = parseHostDateParam(
    calendarFromInput,
    "start",
    displayTimeZone,
  );
  const parsedCalendarTo = parseHostDateParam(
    calendarToInput,
    "end",
    displayTimeZone,
  );
  const calendarDateError =
    parsedCalendarFrom === "invalid"
      ? "Start date is invalid."
      : parsedCalendarTo === "invalid"
        ? "End date is invalid."
        : parsedCalendarFrom &&
            parsedCalendarTo &&
            parsedCalendarFrom > parsedCalendarTo
          ? "Start date must be before end date."
          : null;
  const calendarFrom =
    calendarDateError || parsedCalendarFrom === "invalid"
      ? null
      : parsedCalendarFrom;
  const calendarTo =
    calendarDateError || parsedCalendarTo === "invalid" ? null : parsedCalendarTo;
  const now = new Date();
  const pendingSeatInvites = team.invites.filter((invite) => invite.expiresAt > now);
  const seatLimit = teamSeatLimit(team.owner);
  const seatLimitText = teamSeatLimitLabel(team.owner);
  const activeMembers = team.members.filter((member) => member.active);
  const reservedSeats = activeMembers.length + pendingSeatInvites.length;
  const seatPercent = Number.isFinite(seatLimit)
    ? Math.min(100, Math.round((reservedSeats / seatLimit) * 100))
    : 35;
  const calendarRangeStart = new Date(now.getFullYear(), now.getMonth() - 12, 1);
  const calendarRangeEnd = new Date(now.getFullYear(), now.getMonth() + 13, 1);
  const hasValidCalendarDateRange = Boolean(calendarFrom || calendarTo);
  const masterCalendarTimeFilter = startTimeFilter({
    from: calendarFrom ?? (!hasValidCalendarDateRange ? calendarRangeStart : null),
    lt: !hasValidCalendarDateRange ? calendarRangeEnd : null,
    to: calendarTo,
  });
  const organizationTeams = await prisma.team.findMany({
    where: { organizationId: organization.id },
    select: {
      id: true,
      name: true,
      shareCalendarWithOrganization: true,
      members: {
        where: { active: true },
        select: { userId: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  const visibleOrganizationTeams = organizationTeams.filter(
    (orgTeam) =>
      orgTeam.id === team.id || orgTeam.shareCalendarWithOrganization,
  );
  const organizationTeamIds = Array.from(
    new Set([team.id, ...visibleOrganizationTeams.map((orgTeam) => orgTeam.id)]),
  );
  const memberIds = team.members.map((member) => member.user.id);
  const organizationMemberIds = Array.from(
    new Set([
      ...memberIds,
      ...visibleOrganizationTeams.flatMap((orgTeam) =>
        orgTeam.members.map((member) => member.userId),
      ),
    ]),
  );
  const teamMemberOptions = team.members.map((member) => ({
    user: {
      id: member.user.id,
      name: member.user.name,
      username: member.user.username,
      email: member.user.email,
    },
    schedulingEnabled: member.schedulingEnabled,
    active: member.active,
    bookingWeight: member.bookingWeight,
  }));
  const [teamBookings, teamCalendarEvents] = await Promise.all([
    prisma.booking.findMany({
      where: {
        OR: [
          { eventType: { userId: { in: memberIds } } },
          { eventType: { userId: { in: organizationMemberIds } } },
          { assignedHostId: { in: organizationMemberIds } },
          { teamEventType: { teamId: { in: organizationTeamIds } } },
        ],
        ...masterCalendarTimeFilter,
      },
      include: {
        eventType: {
          include: {
            user: { select: { name: true, username: true } },
          },
        },
        teamEventType: { include: { team: { select: { name: true } } } },
        assignedHost: { select: { name: true, username: true } },
      },
      orderBy: { startTime: "asc" },
      take: 500,
    }),
    prisma.teamCalendarEvent.findMany({
      where: {
        teamId: { in: organizationTeamIds },
        ...masterCalendarTimeFilter,
      },
      include: {
        team: {
          select: {
            id: true,
            name: true,
            ownerId: true,
            organization: { select: { ownerId: true } },
          },
        },
        user: { select: { id: true, name: true, username: true } },
      },
      orderBy: { startTime: "asc" },
      take: 500,
    }),
  ]);
  const masterCalendarItems = [
    ...teamBookings.map((booking) => ({
      guestName: booking.guestName,
      hostName:
        booking.eventType?.user.name ??
        (booking.eventType?.user.username ? `@${booking.eventType.user.username}` : null) ??
        booking.assignedHost?.name ??
        (booking.assignedHost?.username ? `@${booking.assignedHost.username}` : undefined),
      metaLabel: booking.teamEventType?.team.name
        ? `${booking.teamEventType.team.name} booking with ${booking.guestName}`
        : `booking with ${booking.guestName}`,
      startTime: booking.startTime.toISOString(),
      endTime: booking.endTime.toISOString(),
      status:
        booking.status === "CANCELLED"
          ? ("cancelled" as const)
          : booking.startTime < now
            ? ("past" as const)
            : ("upcoming" as const),
      title: booking.eventType?.title ?? booking.teamEventType?.title ?? "Meeting",
      type: "booking" as const,
    })),
    ...teamCalendarEvents.map((event) => ({
      deleteUrl: canDeleteTeamCalendarEvent({
        currentTeamId: team.id,
        currentUserId: me.id,
        eventTeamId: event.team.id,
        eventTeamOwnerId: event.team.ownerId,
        eventUserId: event.user.id,
        isCurrentTeamManager: canManage,
        organizationOwnerId: event.team.organization?.ownerId ?? organization.ownerId,
      })
        ? `/api/teams/${event.team.id}/calendar-events/${event.id}`
        : undefined,
      guestName: event.user.name ?? `@${event.user.username}`,
      hostName: event.location || undefined,
      metaLabel: `${event.team.name} event for ${
        event.user.name ?? `@${event.user.username}`
      }`,
      startTime: event.startTime.toISOString(),
      endTime: event.endTime.toISOString(),
      status: event.startTime < now ? ("past" as const) : ("upcoming" as const),
      title: event.title,
      type: "event" as const,
    })),
  ].sort(
    (a, b) =>
      new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
  );
  const filteredMasterCalendarItems = masterCalendarItems.filter((item) => {
    const matchesStatus =
      calendarStatus === "all" || item.status === calendarStatus;
    const matchesType = calendarType === "all" || item.type === calendarType;
    if (!matchesStatus || !matchesType) return false;
    if (!normalizedCalendarQuery) return true;

    return [item.title, item.guestName, item.hostName, item.metaLabel, item.type, item.status]
      .filter((value): value is string => Boolean(value))
      .some((value) => value.toLowerCase().includes(normalizedCalendarQuery));
  });
  const upcomingItems = filteredMasterCalendarItems
    .filter((item) => item.status === "upcoming")
    .slice(0, 6);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const monthBookings = teamBookings.filter(
    (booking) =>
      booking.startTime >= monthStart &&
      booking.startTime < monthEnd &&
      booking.status !== "CANCELLED",
  );
  const teamStats = {
    activeHosts: teamMemberOptions.filter(
      (member) => member.active && member.schedulingEnabled,
    ).length,
    manualEvents: teamCalendarEvents.filter(
      (event) => event.startTime >= monthStart && event.startTime < monthEnd,
    ).length,
    thisMonth: monthBookings.length,
    upcoming: teamBookings.filter(
      (booking) =>
        booking.startTime >= now &&
        !["CANCELLED", "NO_SHOW"].includes(booking.status),
    ).length,
  };
  const exportParams = new URLSearchParams();
  if (calendarQuery) exportParams.set("q", calendarQuery);
  if (calendarType !== "all") exportParams.set("type", calendarType);
  if (calendarStatus !== "all") exportParams.set("calendarStatus", calendarStatus);
  if (calendarFromInput && !calendarDateError) {
    exportParams.set("from", calendarFromInput);
  }
  if (calendarToInput && !calendarDateError) {
    exportParams.set("to", calendarToInput);
  }
  const teamExportHref = `/api/teams/${team.id}/bookings/export${
    exportParams.size ? `?${exportParams.toString()}` : ""
  }`;

  return (
    <div className="space-y-8">
      <Link
        href="/dashboard/teams"
        className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-[#315CF6]"
      >
        <ChevronLeft className="h-4 w-4" /> Teams
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <h1 className="text-2xl font-semibold tracking-tight">{team.name}</h1>
            {canManage ? (
              <RenameInlineControl
                endpoint={`/api/teams/${team.id}`}
                initialName={team.name}
                label="Team"
              />
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {displayBookingHost()}/team/{team.slug} · {team.members.length} member
            {team.members.length !== 1 ? "s" : ""}
            {team.invites.length > 0 &&
              ` · ${team.invites.length} pending invite${team.invites.length !== 1 ? "s" : ""}`}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
          <Link
            href={`/dashboard/teams/${team.id}/analytics`}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#315CF6] px-3 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-900/20 transition hover:bg-[#1D4ED8] sm:min-h-0"
          >
            <BarChart3 className="h-4 w-4" />
            Analytics
          </Link>
          {canManage ? (
            <Link
              href={teamExportHref}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#AFC7FF] bg-white px-3 py-2 text-sm font-semibold text-[#315CF6] shadow-sm shadow-blue-950/[0.03] transition hover:border-[#315CF6] hover:bg-[#F8FBFF] sm:min-h-0"
            >
              <Download className="h-4 w-4" />
              Export team CSV
            </Link>
          ) : null}
        </div>
      </div>

      {canManage && (
        <TeamSeatSummary
          memberCount={activeMembers.length}
          pendingInviteCount={pendingSeatInvites.length}
          reservedSeats={reservedSeats}
          seatLimit={seatLimit}
          seatLimitText={seatLimitText}
          seatPercent={seatPercent}
        />
      )}

      {canManage ? (
        <TeamCalendarSharingToggle
          teamId={team.id}
          initialShared={team.shareCalendarWithOrganization}
        />
      ) : null}

      {canManage && (
        <TeamEventTypeForm
          teamId={team.id}
          teamSlug={team.slug}
          members={teamMemberOptions}
        />
      )}

      <TeamActivityStats stats={teamStats} />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-lg font-medium">Team scheduling links</h2>
        </div>
        {team.eventTypes.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] p-5 text-sm text-muted-foreground">
            No team scheduling links yet.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {team.eventTypes.map((eventType) => (
              <div
                key={eventType.id}
                className="rounded-lg border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {eventType.title}
                    </p>
                    <Link
                      href={`/team/${team.slug}/${eventType.slug}`}
                      className="mt-1 block truncate text-xs text-[#315CF6] hover:underline"
                    >
                      {displayBookingHost()}/team/{team.slug}/{eventType.slug}
                    </Link>
                  </div>
                  <span className="shrink-0 rounded-md bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#315CF6]">
                    {eventType.schedulingMode === "ROUND_ROBIN"
                      ? "Round-robin"
                      : "Collective"}
                  </span>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  {eventType.duration} min ·{" "}
                  {eventType.capacity > 1
                    ? `${eventType.capacity} seats · `
                    : ""}
                  {eventType.hosts.filter((host) => host.enabled).length} active host
                  {eventType.hosts.filter((host) => host.enabled).length === 1
                    ? ""
                    : "s"}
                </p>
                {eventType.hosts.length > 0 ? (
                  <p className="mt-2 text-xs text-slate-600">
                    {eventType.hosts
                      .filter((host) => host.enabled)
                      .map((host) => host.user.name ?? `@${host.user.username}`)
                      .join(", ")}
                  </p>
                ) : null}
                {canManage ? (
                  <TeamEventTypeManager
                    teamId={team.id}
                    eventType={{
                      id: eventType.id,
                      title: eventType.title,
                      schedulingMode: eventType.schedulingMode,
                      active: eventType.active,
                      hosts: eventType.hosts.map((host) => ({
                        userId: host.userId,
                        enabled: host.enabled,
                        weight: host.weight,
                      })),
                    }}
                    members={teamMemberOptions}
                  />
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="space-y-5">
        <form className="rounded-lg border border-[#DCE8FF] bg-white/90 p-4 shadow-sm shadow-blue-950/[0.03]">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Master calendar filters
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Showing {filteredMasterCalendarItems.length} of {masterCalendarItems.length} items.
              </p>
            </div>
            {(calendarQuery ||
              calendarStatus !== "all" ||
              calendarType !== "all" ||
              calendarFromInput ||
              calendarToInput) ? (
              <Link
                href={`/dashboard/teams/${team.id}`}
                className="inline-flex h-9 items-center justify-center rounded-md border border-[#AFC7FF] bg-white px-3 text-sm font-semibold text-[#315CF6] shadow-sm shadow-blue-950/[0.03] transition hover:border-[#315CF6] hover:bg-[#F8FBFF]"
              >
                Clear filters
              </Link>
            ) : null}
          </div>
          {calendarDateError ? (
            <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {calendarDateError}
            </p>
          ) : null}
          <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_170px_170px_auto]">
            <label className="relative block">
              <span className="sr-only">Search master calendar</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                name="calendarQ"
                defaultValue={calendarQuery}
                placeholder="Search title, owner, team, guest, or location"
                className="pl-9"
              />
            </label>
            <label className="block">
              <span className="sr-only">Filter calendar item type</span>
              <select
                name="calendarType"
                defaultValue={calendarType}
                className="flex h-9 w-full rounded-md border border-[#DCE8FF] bg-white px-3 py-1 text-sm shadow-sm shadow-blue-950/[0.02] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315CF6] focus-visible:ring-offset-1"
              >
                <option value="all">All item types</option>
                <option value="booking">Bookings</option>
                <option value="event">Calendar events</option>
              </select>
            </label>
            <label className="block">
              <span className="sr-only">Filter calendar item status</span>
              <select
                name="calendarStatus"
                defaultValue={calendarStatus}
                className="flex h-9 w-full rounded-md border border-[#DCE8FF] bg-white px-3 py-1 text-sm shadow-sm shadow-blue-950/[0.02] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315CF6] focus-visible:ring-offset-1"
              >
                <option value="all">All statuses</option>
                <option value="upcoming">Upcoming</option>
                <option value="past">Past</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
            <button
              type="submit"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-[#315CF6] px-3 text-sm font-semibold text-white shadow-sm shadow-blue-900/20 transition hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315CF6] focus-visible:ring-offset-1"
            >
              <Search className="h-4 w-4" />
              Filter
            </button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:max-w-[28rem]">
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Start date
              </span>
              <Input
                className="mt-1.5"
                name="calendarFrom"
                defaultValue={calendarFromInput}
                type="date"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                End date
              </span>
              <Input
                className="mt-1.5"
                name="calendarTo"
                defaultValue={calendarToInput}
                type="date"
              />
            </label>
          </div>
        </form>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(18rem,1fr)]">
          <MonthlyCalendar
            description={`Bookings and manual events from ${team.name} plus organization-shared subteams.`}
            emptyText="No bookings or team events on this date."
            meetings={filteredMasterCalendarItems}
            timeZone={displayTimeZone}
            title="Organization master calendar"
          />
          <UpcomingTeamItems items={upcomingItems} timeZone={displayTimeZone} />
        </div>
        <TeamCalendarEventForm
          teamId={team.id}
          members={team.members.map((member) => ({ user: member.user }))}
          myUserId={me.id}
          canAssignOthers={canManage}
        />
      </div>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-lg font-medium">Members</h2>
        </div>
        <TeamMembersPanel
          teamId={team.id}
          myUserId={me.id}
          myRole={myMembership.role}
          initialMembers={team.members.map((m) => ({
            id: m.id,
            role: m.role,
            active: m.active,
            schedulingEnabled: m.schedulingEnabled,
            bookingWeight: m.bookingWeight,
            user: m.user,
          }))}
          seatLimit={seatLimitText}
          seatsAvailable={
            Number.isFinite(seatLimit)
              ? Math.max(0, seatLimit - reservedSeats)
              : null
          }
        />
      </section>

      {canManage && team.invites.length > 0 && (
        <section className="space-y-3">
          <PendingInvites
            teamId={team.id}
            initial={team.invites.map((i) => ({
              id: i.id,
              email: i.email,
              role: i.role as "ADMIN" | "MEMBER",
              invitedAt: i.invitedAt.toISOString(),
              expiresAt: i.expiresAt.toISOString(),
              inviter: i.inviter,
            }))}
          />
        </section>
      )}
      <section className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#EEF4FF]/60 p-5 text-xs text-slate-600">
        <p className="font-medium text-[#315CF6]">
          Public team booking pages · next
        </p>
        <p className="mt-1">
          Team links now have real records and host assignments. The next pass
          connects these links to public availability and booking creation.
        </p>
      </section>
    </div>
  );
}

function normalizeCalendarStatus(
  value: string | undefined,
): MasterCalendarStatusFilter {
  if (value === "upcoming" || value === "past" || value === "cancelled") {
    return value;
  }
  return "all";
}

function normalizeCalendarType(
  value: string | undefined,
): MasterCalendarTypeFilter {
  if (value === "booking" || value === "event") return value;
  return "all";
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

function TeamActivityStats({
  stats,
}: {
  stats: {
    activeHosts: number;
    manualEvents: number;
    thisMonth: number;
    upcoming: number;
  };
}) {
  const items = [
    {
      label: "This month",
      value: stats.thisMonth,
      hint: "scheduled bookings",
    },
    {
      label: "Upcoming",
      value: stats.upcoming,
      hint: "bookings on deck",
    },
    {
      label: "Team events",
      value: stats.manualEvents,
      hint: "manual calendar items",
    },
    {
      label: "Active hosts",
      value: stats.activeHosts,
      hint: "available for routing",
    },
  ];

  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-lg border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03]"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
            {item.label}
          </p>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">
            {item.value}
          </p>
          <p className="mt-1 text-xs text-slate-500">{item.hint}</p>
        </div>
      ))}
    </section>
  );
}

function TeamSeatSummary({
  memberCount,
  pendingInviteCount,
  reservedSeats,
  seatLimit,
  seatLimitText,
  seatPercent,
}: {
  memberCount: number;
  pendingInviteCount: number;
  reservedSeats: number;
  seatLimit: number;
  seatLimitText: string;
  seatPercent: number;
}) {
  const limited = Number.isFinite(seatLimit);
  const seatsLeft = limited ? Math.max(0, seatLimit - reservedSeats) : null;

  return (
    <section className="grid gap-4 rounded-lg border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03] lg:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">Team seats</p>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {memberCount} active member{memberCount === 1 ? "" : "s"}
            {pendingInviteCount > 0
              ? ` and ${pendingInviteCount} pending invite${pendingInviteCount === 1 ? "" : "s"}`
              : ""}{" "}
            count toward this team&apos;s {seatLimitText}-seat limit.
          </p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#EEF4FF]">
            <div
              className="h-full rounded-full bg-[#315CF6]"
              style={{ width: `${seatPercent}%` }}
            />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 text-center min-[420px]:grid-cols-3 sm:min-w-[20rem]">
        <div className="rounded-md border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-2">
          <p className="text-lg font-semibold text-slate-900">{memberCount}</p>
          <p className="text-[11px] text-slate-500">Members</p>
        </div>
        <div className="rounded-md border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-2">
          <p className="text-lg font-semibold text-slate-900">
            {pendingInviteCount}
          </p>
          <p className="text-[11px] text-slate-500">Pending</p>
        </div>
        <div className="rounded-md border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-2">
          <p className="text-lg font-semibold text-slate-900">
            {limited ? seatsLeft : "Unlimited"}
          </p>
          <p className="text-[11px] text-slate-500">Open</p>
        </div>
      </div>
    </section>
  );
}

function UpcomingTeamItems({
  items,
  timeZone,
}: {
  items: {
    deleteUrl?: string;
    endTime: string;
    guestName: string;
    hostName?: string;
    metaLabel: string;
    startTime: string;
    title: string;
    type: "booking" | "event";
  }[];
  timeZone: string;
}) {
  return (
    <aside className="rounded-lg border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
            Upcoming
          </p>
          <h2 className="mt-1 text-base font-semibold tracking-tight">
            Meetings
          </h2>
        </div>
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
          <CalendarClock className="h-4 w-4" />
        </span>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 rounded-md border border-dashed border-[#DCE8FF] bg-[#F8FBFF] p-3 text-xs leading-5 text-slate-500">
          No upcoming team meetings or events this month.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {items.map((item) => (
            <div
              key={`${item.startTime}-${item.title}`}
              className="rounded-md border border-[#DCE8FF] bg-[#F8FBFF] p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-medium text-slate-900">
                  {item.title}
                </p>
                <span className="shrink-0 rounded-full bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-medium capitalize text-[#315CF6]">
                  {item.type}
                </span>
                {item.deleteUrl ? (
                  <DeleteTeamCalendarEventButton
                    endpoint={item.deleteUrl}
                  />
                ) : null}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {formatUpcomingDate(item.startTime, timeZone)}
              </p>
              <p className="mt-1 text-[11px] leading-4 text-slate-500">
                {item.metaLabel}
                {item.hostName ? ` · ${item.hostName}` : ""}
              </p>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}

function formatUpcomingDate(value: string, timeZone: string) {
  return new Date(value).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
}

function canDeleteTeamCalendarEvent({
  currentTeamId,
  currentUserId,
  eventTeamId,
  eventTeamOwnerId,
  eventUserId,
  isCurrentTeamManager,
  organizationOwnerId,
}: {
  currentTeamId: string;
  currentUserId: string;
  eventTeamId: string;
  eventTeamOwnerId: string;
  eventUserId: string;
  isCurrentTeamManager: boolean;
  organizationOwnerId?: string | null;
}) {
  return (
    eventUserId === currentUserId ||
    eventTeamOwnerId === currentUserId ||
    organizationOwnerId === currentUserId ||
    (eventTeamId === currentTeamId && isCurrentTeamManager)
  );
}
