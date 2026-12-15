// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { Building2, CalendarDays, Search, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureDefaultOrganization } from "@/lib/organizations";
import { OrganizationCreateForm } from "@/components/dashboard/organization-create-form";
import { RenameInlineControl } from "@/components/dashboard/rename-inline-control";
import { TeamOrganizationSelect } from "@/components/dashboard/team-organization-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata = { title: "Organizations" };

type OrganizationCalendarFilter = "all" | "shared" | "private";

export default async function OrganizationsPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; calendar?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const query = (params?.q ?? "").trim();
  const normalizedQuery = query.toLowerCase();
  const calendar = normalizeOrganizationCalendar(params?.calendar);
  await ensureDefaultOrganization(user);

  const organizations = await prisma.organization.findMany({
    where: { ownerId: user.id },
    include: {
      teams: {
        include: {
          _count: { select: { members: { where: { active: true } } } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  const organizationOptions = organizations.map((organization) => ({
    id: organization.id,
    name: organization.name,
  }));
  const totalTeams = organizations.reduce(
    (count, organization) => count + organization.teams.length,
    0,
  );
  const filteredOrganizations = organizations
    .map((organization) => {
      const organizationMatches =
        !normalizedQuery ||
        organization.name.toLowerCase().includes(normalizedQuery);
      const filteredTeams = organization.teams.filter((team) => {
        const matchesCalendar =
          calendar === "all" ||
          (calendar === "shared" && team.shareCalendarWithOrganization) ||
          (calendar === "private" && !team.shareCalendarWithOrganization);
        if (!matchesCalendar) return false;
        if (organizationMatches) return true;
        return [
          team.name,
          team.shareCalendarWithOrganization ? "shared" : "private",
        ].some((value) => value.toLowerCase().includes(normalizedQuery));
      });
      const shouldKeep =
        filteredTeams.length > 0 ||
        (organizationMatches && organization.teams.length === 0 && calendar === "all");
      return shouldKeep ? { ...organization, teams: filteredTeams } : null;
    })
    .filter((organization): organization is NonNullable<typeof organization> =>
      Boolean(organization),
    );
  const filteredTeams = filteredOrganizations.reduce(
    (count, organization) => count + organization.teams.length,
    0,
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Organizations</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage company workspaces and decide where each team belongs.
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 rounded-xl border border-[#DCE8FF] bg-white p-2 text-center shadow-sm shadow-blue-950/[0.03] sm:w-auto">
          <div className="rounded-lg bg-[#EEF4FF] px-4 py-2">
            <p className="text-xl font-semibold text-[#0F172A]">
              {organizations.length}
            </p>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#315CF6]">
              Orgs
            </p>
          </div>
          <div className="rounded-lg bg-[#EEF4FF] px-4 py-2">
            <p className="text-xl font-semibold text-[#0F172A]">{totalTeams}</p>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#315CF6]">
              Teams
            </p>
          </div>
        </div>
      </div>

      <OrganizationCreateForm />

      {organizations.length > 0 ? (
        <form className="rounded-xl border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03]">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_190px_auto_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={query}
                placeholder="Search organizations or teams"
                className="pl-9"
              />
            </div>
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
            {query || calendar !== "all" ? (
              <Button variant="outline" asChild>
                <Link href="/dashboard/organizations">Clear</Link>
              </Button>
            ) : null}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Showing {filteredOrganizations.length} of {organizations.length}{" "}
            organizations and {filteredTeams} of {totalTeams} teams.
          </p>
        </form>
      ) : null}

      {filteredOrganizations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#AFC7FF] bg-[#F8FBFF] p-10 text-center">
          <Building2 className="mx-auto h-6 w-6 text-muted-foreground" />
          <h3 className="mt-3 text-sm font-medium">No matching organizations</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Try a different organization, team, or calendar sharing filter.
          </p>
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-2">
        {filteredOrganizations.map((organization) => (
          <section
            key={organization.id}
            className="min-w-0 rounded-xl border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03] sm:p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
                  <Building2 className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
                    Company workspace
                  </p>
                  <div className="mt-1 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                    <h2 className="min-w-0 break-words text-lg font-semibold tracking-tight sm:truncate">
                      {organization.name}
                    </h2>
                    <RenameInlineControl
                      endpoint={`/api/organizations/${organization.id}`}
                      initialName={organization.name}
                      label="Organization"
                    />
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {organization.teams.length} team
                    {organization.teams.length === 1 ? "" : "s"} in this organization.
                  </p>
                </div>
              </div>
              <span className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#AFC7FF] bg-[#F8FBFF] px-3 text-xs font-semibold text-[#315CF6]">
                <CalendarDays className="h-4 w-4" />
                Master calendar group
              </span>
            </div>

            <div className="mt-5 space-y-3">
              {organization.teams.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] p-5 text-sm text-muted-foreground">
                  No teams in this organization yet. Move an owned team here or create a new team.
                </div>
              ) : (
                organization.teams.map((team) => (
                  <div
                    key={team.id}
                    className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <Link
                          href={`/dashboard/teams/${team.id}`}
                          className="break-words font-semibold text-slate-900 hover:text-[#315CF6]"
                        >
                          {team.name}
                        </Link>
                        <p className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-muted-foreground">
                          <Users className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {team._count.members} member
                            {team._count.members === 1 ? "" : "s"}
                          </span>
                          <span>·</span>
                          <span>
                            Calendar{" "}
                            {team.shareCalendarWithOrganization
                              ? "shared with organization"
                              : "private to this team"}
                          </span>
                        </p>
                      </div>
                      <div className="w-full sm:w-64">
                        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                          Move team to
                        </p>
                        <TeamOrganizationSelect
                          currentOrganizationId={organization.id}
                          organizations={organizationOptions}
                          teamId={team.id}
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function normalizeOrganizationCalendar(
  value: string | undefined,
): OrganizationCalendarFilter {
  if (value === "shared" || value === "private") return value;
  return "all";
}
