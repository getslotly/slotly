// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { Route, Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RoutingFormBuilder } from "@/components/dashboard/routing-form-builder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  normalizeRoutingQuestions,
  normalizeRoutingRules,
} from "@/lib/api-routing-forms";

export const metadata = { title: "Routing Forms" };

type RoutingFormStatusFilter = "all" | "active" | "paused";

export default async function RoutingFormsPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; status?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const query = (params?.q ?? "").trim();
  const normalizedQuery = query.toLowerCase();
  const status = normalizeRoutingFormStatus(params?.status);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const [eventTypes, forms] = await Promise.all([
    prisma.eventType.findMany({
      where: { userId: user.id, active: true },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, slug: true },
    }),
    prisma.routingForm.findMany({
      where: { userId: user.id },
      include: {
        targetEventType: { select: { title: true, slug: true } },
        _count: { select: { responses: true } },
        responses: {
          where: { createdAt: { gte: thirtyDaysAgo } },
          orderBy: { createdAt: "desc" },
          take: 1000,
          select: {
            targetEventTypeId: true,
            matchedRuleIndex: true,
            createdAt: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  const eventTypeTitles = new Map(
    eventTypes.map((eventType) => [eventType.id, eventType.title]),
  );
  const activeForms = forms.filter((form) => form.active).length;
  const filteredForms = forms.filter((form) => {
    const matchesStatus =
      status === "all" ||
      (status === "active" && form.active) ||
      (status === "paused" && !form.active);
    if (!matchesStatus) return false;
    if (!normalizedQuery) return true;
    return [
      form.title,
      form.slug,
      form.description,
      form.active ? "active" : "paused",
      form.targetEventType.title,
      form.targetEventType.slug,
    ]
      .filter((value): value is string => Boolean(value))
      .some((value) => value.toLowerCase().includes(normalizedQuery));
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Routing Forms
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ask intake questions before showing the right scheduling link.
          </p>
        </div>
        <div className="rounded-lg border border-[#315CF6]/20 bg-[#EEF4FF] px-4 py-3 text-sm text-[#1D3FBF]">
          <Route className="mr-2 inline h-4 w-4" />
          {activeForms} active intake {activeForms === 1 ? "flow" : "flows"}
        </div>
      </div>

      {forms.length > 0 ? (
        <form className="rounded-xl border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03]">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_auto_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={query}
                placeholder="Search routing forms, URLs, or destinations"
                className="pl-9"
              />
            </div>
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
            {query || status !== "all" ? (
              <Button variant="outline" asChild>
                <Link href="/dashboard/routing-forms">Clear</Link>
              </Button>
            ) : null}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Showing {filteredForms.length} of {forms.length} routing forms.
          </p>
        </form>
      ) : null}

      <RoutingFormBuilder
        eventTypes={eventTypes}
        forms={filteredForms.map((form) => {
          const targetCounts = new Map<string, number>();
          for (const response of form.responses) {
            targetCounts.set(
              response.targetEventTypeId,
              (targetCounts.get(response.targetEventTypeId) ?? 0) + 1,
            );
          }
          const topTarget = Array.from(targetCounts.entries()).sort(
            (a, b) => b[1] - a[1],
          )[0];
          return {
            id: form.id,
            title: form.title,
            slug: form.slug,
            description: form.description ?? "",
            active: form.active,
            targetEventTypeId: form.targetEventTypeId,
            targetEventType: form.targetEventType,
            questions: normalizeRoutingQuestions(form.questions),
            routingRules: normalizeRoutingRules(form.routingRules),
            analytics: {
              totalResponses: form._count.responses,
              last30Days: form.responses.length,
              ruleRouted: form.responses.filter(
                (response) => response.matchedRuleIndex !== null,
              ).length,
              topTarget: topTarget
                ? {
                    title:
                      eventTypeTitles.get(topTarget[0]) ??
                      form.targetEventType.title,
                    count: topTarget[1],
                  }
                : null,
              lastResponseAt:
                form.responses[0]?.createdAt.toISOString() ?? null,
            },
          };
        })}
        emptyText={
          forms.length > 0
            ? "No routing forms match these filters."
            : "No routing forms yet. Create one to collect intake details before booking."
        }
        username={user.username}
      />
    </div>
  );
}

function normalizeRoutingFormStatus(
  value: string | undefined,
): RoutingFormStatusFilter {
  if (value === "active" || value === "paused") return value;
  return "all";
}
