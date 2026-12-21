// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import {
  Plus,
  Users,
  ArrowRight,
  Lock,
  Building2,
  CalendarDays,
  Search,
} from "lucide-react";
import type { TeamRole } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUseTeams } from "@/lib/teams";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ensureDefaultOrganization } from "@/lib/organizations";
import { RenameInlineControl } from "@/components/dashboard/rename-inline-control";
import { TeamCalendarSharingToggle } from "@/components/dashboard/team-calendar-sharing-toggle";
import { IS_HOSTED } from "@/lib/hosted";

export const metadata = { title: "Teams" };

type TeamRoleFilter = "all" | "owner" | "admin" | "member";
type CalendarSharingFilter = "all" | "shared" | "private";

export default async function TeamsPage({
  searchParams,
}: {
  searchParams?: Promise<{
    q?: string;
    role?: string;
    calendar?: string;
    organizationId?: string;
  }>;
}) {
  const user = await requireUser();

  if (!canUseTeams(user)) {
    return <TeamsUpgrade />;
  }

  const params = await searchParams;
  const query = (params?.q ?? "").trim();
  const normalizedQuery = query.toLowerCase();
  const role = normalizeTeamRole(params?.role);
  const calendar = normalizeCalendarSharing(params?.calendar);
  const defaultOrganization = await ensureDefaultOrganization(user);
  const memberships = await prisma.teamMembership.findMany({
    where: { userId: user.id, active: true },
    include: {
      team: {
        include: {
          organization: true,
          _count: { select: { members: { where: { active: true } } } },
        },
      },
    },
    orderBy: { joinedAt: "desc" },
  });
  const organizationOptions = Array.from(
    new Map(
      memberships.map((membership) => {
        const organization = membership.team.organization ?? defaultOrganization;
        return [organization.id, organization] as const;
      }),
    ).values(),
  );
  const organizationId =
    organizationOptions.some(
      (organization) => organization.id === params?.organizationId,
    )
      ? params?.organizationId
      : "all";
  const filteredMemberships = memberships.filter((membership) => {
    const organization = membership.team.organization ?? defaultOrganization;
    const matchesRole =
      role === "all" || membership.role.toLowerCase() === role;
    if (!matchesRole) return false;
    const matchesCalendar =
      calendar === "all" ||
      (calendar === "shared" && membership.team.shareCalendarWithOrganization) ||
      (calendar === "private" && !membership.team.shareCalendarWithOrganization);
    if (!matchesCalendar) return false;
    if (organizationId !== "all" && organization.id !== organizationId) {
      return false;
    }
    if (!normalizedQuery) return true;
    return [
      membership.team.name,
      organization.name,
      membership.role,
      membership.team.shareCalendarWithOrganization ? "shared" : "private",
    ].some((value) => value.toLowerCase().includes(normalizedQuery));
  });
  const groupedMemberships = groupMembershipsByOrganization(
    filteredMemberships,
    defaultOrganization,
  );

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Teams</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Collective scheduling for multiple hosts.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/teams/new">
            <Plus className="h-4 w-4" />
            New team
          </Link>
        </Button>
      </div>

      {memberships.length > 0 ? (
        <form className="rounded-xl border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03]">
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_220px_160px_180px_auto_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={query}
                placeholder="Search teams, organizations, or roles"
                className="pl-9"
              />
            </div>
            <select
              name="organizationId"
              defaultValue={organizationId}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <option value="all">All organizations</option>
              {organizationOptions.map((organization) => (
                <option key={organization.id} value={organization.id}>
                  {organization.name}
                </option>
              ))}
            </select>
            <select
              name="role"
              defaultValue={role}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <option value="all">All roles</option>
              <option value="owner">Owner</option>
              <option value="admin">Admin</option>
              <option value="member">Member</option>
            </select>
            <select
              name="calendar"
              defaultValue={calendar}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <option value="all">All calendars</option>
              <option value="shared">Shared calendars</option>
              <option value="private">Private calendars</option>
            </select>
            <Button type="submit">Filter</Button>
            {query ||
            role !== "all" ||
            calendar !== "all" ||
            organizationId !== "all" ? (
              <Button variant="outline" asChild>
                <Link href="/dashboard/teams">Clear</Link>
              </Button>
            ) : null}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Showing {filteredMemberships.length} of {memberships.length} teams.
          </p>
        </form>
      ) : null}

      {memberships.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#AFC7FF] p-12 text-center">
          <Users className="mx-auto h-6 w-6 text-muted-foreground" />
          <h3 className="mt-3 text-sm font-medium">No teams yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Create your first team to share event types and rotate meetings.
          </p>
          <Button asChild className="mt-4" size="sm">
            <Link href="/dashboard/teams/new">
              <Plus className="h-4 w-4" />
              Create team
            </Link>
          </Button>
        </div>
      ) : filteredMemberships.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] p-12 text-center">
          <Users className="mx-auto h-6 w-6 text-muted-foreground" />
          <h3 className="mt-3 text-sm font-medium">No matching teams</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Try a different team name, organization, role, or calendar sharing
            filter.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedMemberships.map((group) => (
            <section
              key={group.organization.id}
              className="rounded-xl border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03] sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
                    <Building2 className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
                      Organization
                    </p>
                    <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <h2 className="text-lg font-semibold tracking-tight">
                        {group.organization.name}
                      </h2>
                      {group.organization.ownerId === user.id ? (
                        <RenameInlineControl
                          endpoint={`/api/organizations/${group.organization.id}`}
                          initialName={group.organization.name}
                          label="Organization"
                        />
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {group.memberships.length} subteam
                      {group.memberships.length === 1 ? "" : "s"} sharing one master calendar.
                    </p>
                  </div>
                </div>
                <span className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#AFC7FF] bg-[#F8FBFF] px-3 text-xs font-semibold text-[#315CF6]">
                  <CalendarDays className="h-4 w-4" />
                  Shared calendar
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {group.memberships.map((m) => (
                  <div
                    key={m.id}
                    className="group rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4 transition-colors hover:border-[#315CF6]/35 hover:bg-white"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{m.team.name}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {m.team._count.members} member
                          {m.team._count.members !== 1 ? "s" : ""}
                        </p>
                      </div>
                      <span
                        className={
                          m.role === "OWNER"
                            ? "rounded-md bg-gradient-to-r from-[#315CF6] to-[#1D4ED8] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white"
                            : "rounded-md bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground"
                        }
                      >
                        {m.role.toLowerCase()}
                      </span>
                    </div>
                    <p className="mt-3 inline-flex rounded-full border border-[#DCE8FF] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                      Calendar:{" "}
                      <span className="ml-1 text-[#315CF6]">
                        {m.team.shareCalendarWithOrganization
                          ? "shared with organization"
                          : "private to this team"}
                      </span>
                    </p>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <Link
                        href={`/dashboard/teams/${m.team.id}`}
                        className="inline-flex items-center gap-1 text-xs text-slate-600 transition-colors hover:text-[#315CF6]"
                      >
                        Manage subteam
                        <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                      </Link>
                      {m.role === "OWNER" || m.role === "ADMIN" ? (
                        <RenameInlineControl
                          endpoint={`/api/teams/${m.team.id}`}
                          initialName={m.team.name}
                          label="Team"
                        />
                      ) : null}
                    </div>
                    {m.role === "OWNER" || m.role === "ADMIN" ? (
                      <div className="mt-3">
                        <TeamCalendarSharingToggle
                          teamId={m.team.id}
                          initialShared={m.team.shareCalendarWithOrganization}
                        />
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <TeamPlanPanel />
    </div>
  );
}

type TeamMembershipWithOrganization = {
  id: string;
  role: TeamRole;
  team: {
    id: string;
    name: string;
    shareCalendarWithOrganization: boolean;
    organization: { id: string; name: string; slug: string; ownerId: string } | null;
    _count: { members: number };
  };
};

function groupMembershipsByOrganization(
  memberships: TeamMembershipWithOrganization[],
  defaultOrganization: { id: string; name: string; slug: string; ownerId: string },
) {
  const groups = new Map<
    string,
    {
      organization: { id: string; name: string; slug: string; ownerId: string };
      memberships: TeamMembershipWithOrganization[];
    }
  >();

  for (const membership of memberships) {
    const organization = membership.team.organization ?? defaultOrganization;
    const existing =
      groups.get(organization.id) ??
      { organization, memberships: [] };
    existing.memberships.push(membership);
    groups.set(organization.id, existing);
  }

  return Array.from(groups.values());
}

function TeamsUpgrade() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Teams</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Collective scheduling for multiple hosts.
        </p>
      </div>
      <div className="relative overflow-hidden rounded-2xl border border-slate-900/10 bg-gradient-to-br from-[#5B8CFF]/10 via-[#315CF6]/10 to-[#EEF4FF] p-10">
        <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-gradient-to-br from-[#5B8CFF]/45 via-[#315CF6]/35 to-[#EEF4FF] blur-2xl" />
        <div className="relative">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-900/10 bg-white text-slate-700 shadow-sm">
            <Lock className="h-4 w-4" />
          </div>
          <h2 className="mt-4 text-xl font-semibold tracking-tight">
            Teams is a Team-plan feature
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-700">
            Round-robin, collective availability, admin controls, and shared
            event types. Upgrade to unlock — or have an admin grant your
            account a Team license.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {IS_HOSTED ? (
              <Button asChild className="bg-[#315CF6] hover:bg-[#2563EB]">
                <Link href="/pricing#pricing">See plans</Link>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href="/contact?topic=team">Talk to sales</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TeamPlanPanel() {
  return (
    <div className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#EEF4FF]/60 p-5 text-xs text-slate-600">
      <p className="font-medium text-[#315CF6]">Team plan controls</p>
      <ul className="mt-2 space-y-1">
        <li>· Round-robin and collective scheduling links</li>
        <li>· Email invites for people who do not have Slotly accounts yet</li>
        <li>· Seat limits based on the team owner&apos;s plan</li>
        <li>· Shared master calendars with manual team events</li>
      </ul>
    </div>
  );
}

function normalizeTeamRole(value: string | undefined): TeamRoleFilter {
  if (value === "owner" || value === "admin" || value === "member") {
    return value;
  }
  return "all";
}

function normalizeCalendarSharing(
  value: string | undefined,
): CalendarSharingFilter {
  if (value === "shared" || value === "private") return value;
  return "all";
}
