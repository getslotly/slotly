// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { Search } from "lucide-react";
import { ManagedEventTemplateManager } from "@/components/dashboard/managed-event-template-manager";
import { requireUser } from "@/lib/auth";
import { ensureDefaultOrganization } from "@/lib/organizations";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata = { title: "Managed Events" };

type ManagedEventStatusFilter = "all" | "active" | "paused";

export default async function ManagedEventsPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; organizationId?: string; status?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const query = (params?.q ?? "").trim();
  const normalizedQuery = query.toLowerCase();
  const status = normalizeManagedEventStatus(params?.status);
  const defaultOrganization = await ensureDefaultOrganization(user);
  const organizations = await prisma.organization.findMany({
    where: { ownerId: user.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  const organizationOptions =
    organizations.length > 0 ? organizations : [defaultOrganization];
  const organizationId =
    organizationOptions.some(
      (organization) => organization.id === params?.organizationId,
    )
      ? params?.organizationId
      : "all";
  const templates = await prisma.managedEventTemplate.findMany({
    where: {
      organizationId: {
        in: organizationOptions.map((organization) => organization.id),
      },
    },
    include: { organization: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  const filteredTemplates = templates.filter((template) => {
    const matchesStatus =
      status === "all" ||
      (status === "active" && template.active) ||
      (status === "paused" && !template.active);
    if (!matchesStatus) return false;
    if (organizationId !== "all" && template.organizationId !== organizationId) {
      return false;
    }
    if (!normalizedQuery) return true;
    return [
      template.title,
      template.slug,
      template.description,
      template.organization.name,
      template.active ? "active" : "paused",
      template.locationType,
    ]
      .filter((value): value is string => Boolean(value))
      .some((value) => value.toLowerCase().includes(normalizedQuery));
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Managed Events
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Create organization-standard meeting templates, lock key settings,
          and apply them to booking links.
        </p>
      </div>

      {templates.length > 0 ? (
        <form className="rounded-lg border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03]">
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_220px_180px_auto_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={query}
                placeholder="Search templates, URLs, or locations"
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
              name="status"
              defaultValue={status}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <option value="all">All statuses</option>
              <option value="active">Active only</option>
              <option value="paused">Paused only</option>
            </select>
            <Button type="submit">Filter</Button>
            {query || status !== "all" || organizationId !== "all" ? (
              <Button variant="outline" asChild>
                <Link href="/dashboard/managed-events">Clear</Link>
              </Button>
            ) : null}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Showing {filteredTemplates.length} of {templates.length} managed
            events.
          </p>
        </form>
      ) : null}

      <ManagedEventTemplateManager
        organizations={organizationOptions.map((organization) => ({
          id: organization.id,
          name: organization.name,
        }))}
        templates={filteredTemplates.map((template) => ({
          id: template.id,
          organizationId: template.organizationId,
          title: template.title,
          description: template.description,
          slug: template.slug,
          duration: template.duration,
          bufferMins: template.bufferMins,
          minNoticeMins: template.minNoticeMins,
          bookingWindowDays: template.bookingWindowDays,
          cancelNoticeMins: template.cancelNoticeMins,
          rescheduleNoticeMins: template.rescheduleNoticeMins,
          slotIntervalMins: template.slotIntervalMins,
          locationType: template.locationType,
          requiresApproval: template.requiresApproval,
          lockedFields: template.lockedFields,
          active: template.active,
          organization: { name: template.organization.name },
        }))}
        emptyText={
          templates.length > 0
            ? "No managed event templates match these filters."
            : "Create one template to standardize team booking links."
        }
      />
    </div>
  );
}

function normalizeManagedEventStatus(
  value: string | undefined,
): ManagedEventStatusFilter {
  if (value === "active" || value === "paused") return value;
  return "all";
}
