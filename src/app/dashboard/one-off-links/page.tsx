// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { ReactNode } from "react";
import Link from "next/link";
import { LockKeyhole, MousePointerClick, Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { OneOffLinkManager } from "@/components/dashboard/one-off-links/one-off-link-manager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata = { title: "One-Off Links" };

type OneOffStatusFilter = "all" | "active" | "disabled" | "exhausted";

export default async function OneOffLinksPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; status?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const query = (params?.q ?? "").trim();
  const normalizedQuery = query.toLowerCase();
  const status = normalizeOneOffStatus(params?.status);
  const [eventTypes, links] = await Promise.all([
    prisma.eventType.findMany({
      where: { userId: user.id, active: true },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, duration: true },
    }),
    prisma.oneOffLink.findMany({
      where: { userId: user.id },
      include: {
        eventType: { select: { title: true, duration: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
  ]);
  const filteredLinks = links.filter((link) => {
    const matchesStatus =
      status === "all" || link.status.toLowerCase() === status;
    if (!matchesStatus) return false;
    if (!normalizedQuery) return true;

    return [link.label, link.token, link.status, link.eventType.title]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(normalizedQuery));
  });

  const active = links.filter((link) => link.status === "ACTIVE").length;
  const used = links.reduce((sum, link) => sum + link.usedCount, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            One-Off Links
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create private booking URLs with limited uses and optional expiry.
          </p>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:w-auto sm:min-w-[300px]">
          <Stat icon={<LockKeyhole className="h-4 w-4" />} label="Active" value={active} />
          <Stat icon={<MousePointerClick className="h-4 w-4" />} label="Used" value={used} />
        </div>
      </div>

      {links.length > 0 ? (
        <form className="rounded-lg border border-[#DCE8FF] bg-white/90 p-4 shadow-sm shadow-blue-950/[0.03]">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_auto]">
            <label className="relative block">
              <span className="sr-only">Search one-off links</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                name="q"
                defaultValue={query}
                placeholder="Search by label, event type, status, or token"
                className="pl-9"
              />
            </label>
            <label className="block">
              <span className="sr-only">Filter one-off link status</span>
              <select
                name="status"
                defaultValue={status}
                className="flex h-9 w-full rounded-md border border-[#DCE8FF] bg-white px-3 py-1 text-sm shadow-sm shadow-blue-950/[0.02] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315CF6] focus-visible:ring-offset-1"
              >
                <option value="all">All statuses</option>
                <option value="active">Active only</option>
                <option value="disabled">Disabled only</option>
                <option value="exhausted">Exhausted only</option>
              </select>
            </label>
            <div className="flex gap-2">
              <Button type="submit" size="sm" className="h-9">
                <Search className="h-4 w-4" />
                Filter
              </Button>
              {(query || status !== "all") && (
                <Button asChild type="button" size="sm" variant="outline" className="h-9">
                  <Link href="/dashboard/one-off-links">Clear</Link>
                </Button>
              )}
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Showing {filteredLinks.length} of {links.length} one-off links.
          </p>
        </form>
      ) : null}

      <OneOffLinkManager
        eventTypes={eventTypes}
        emptyText={
          links.length > 0
            ? "No one-off links match these filters."
            : "No one-off links yet. Create one to share a controlled booking URL."
        }
        links={filteredLinks.map((link) => ({
          id: link.id,
          token: link.token,
          label: link.label,
          status: link.status,
          maxUses: link.maxUses,
          usedCount: link.usedCount,
          expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
          eventType: link.eventType,
        }))}
      />
    </div>
  );
}

function normalizeOneOffStatus(value: string | undefined): OneOffStatusFilter {
  if (value === "active" || value === "disabled" || value === "exhausted") {
    return value;
  }
  return "all";
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-lg border border-[#DCE8FF] bg-white px-3 py-2">
      <div className="flex items-center gap-2 text-[#315CF6]">{icon}</div>
      <p className="mt-2 text-lg font-semibold">{value}</p>
      <p className="text-[11px] font-medium uppercase text-muted-foreground">
        {label}
      </p>
    </div>
  );
}
