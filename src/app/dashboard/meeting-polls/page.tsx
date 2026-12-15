// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { ReactNode } from "react";
import Link from "next/link";
import { BarChart3, Search, Vote } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MeetingPollBuilder } from "@/components/dashboard/meeting-polls/meeting-poll-builder";
import { MeetingPollResults } from "@/components/dashboard/meeting-polls/meeting-poll-results";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata = { title: "Meeting Polls" };

type MeetingPollStatusFilter = "all" | "open" | "closed" | "finalized";

export default async function MeetingPollsPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; status?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const query = (params?.q ?? "").trim();
  const normalizedQuery = query.toLowerCase();
  const status = normalizeMeetingPollStatus(params?.status);
  const timeZone = user.timezone || "America/Chicago";
  const [eventTypes, polls] = await Promise.all([
    prisma.eventType.findMany({
      where: { userId: user.id, active: true },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, duration: true },
    }),
    prisma.meetingPoll.findMany({
      where: { userId: user.id },
      include: {
        eventType: { select: { title: true, duration: true } },
        options: {
          orderBy: { startTime: "asc" },
          include: { responses: { select: { id: true } } },
        },
        responses: { select: { id: true } },
        finalizedBooking: { select: { startTime: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
  ]);
  const filteredPolls = polls.filter((poll) => {
    const matchesStatus =
      status === "all" || poll.status.toLowerCase() === status;
    if (!matchesStatus) return false;
    if (!normalizedQuery) return true;

    return [
      poll.title,
      poll.publicToken,
      poll.status,
      poll.eventType.title,
      poll.finalizedBooking?.startTime.toISOString(),
    ]
      .filter((value): value is string => Boolean(value))
      .some((value) => value.toLowerCase().includes(normalizedQuery));
  });

  const openPolls = polls.filter((poll) => poll.status === "OPEN").length;
  const totalVotes = polls.reduce((sum, poll) => sum + poll.responses.length, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Meeting Polls
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Offer a handful of times and let invitees vote before you lock one
            in.
          </p>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:w-auto sm:min-w-[300px]">
          <Stat icon={<Vote className="h-4 w-4" />} label="Open" value={openPolls} />
          <Stat icon={<BarChart3 className="h-4 w-4" />} label="Votes" value={totalVotes} />
        </div>
      </div>

      {polls.length > 0 ? (
        <form className="rounded-lg border border-[#DCE8FF] bg-white/90 p-4 shadow-sm shadow-blue-950/[0.03]">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_auto]">
            <label className="relative block">
              <span className="sr-only">Search meeting polls</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                name="q"
                defaultValue={query}
                placeholder="Search by title, event type, status, or token"
                className="pl-9"
              />
            </label>
            <label className="block">
              <span className="sr-only">Filter meeting poll status</span>
              <select
                name="status"
                defaultValue={status}
                className="flex h-9 w-full rounded-md border border-[#DCE8FF] bg-white px-3 py-1 text-sm shadow-sm shadow-blue-950/[0.02] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315CF6] focus-visible:ring-offset-1"
              >
                <option value="all">All statuses</option>
                <option value="open">Open only</option>
                <option value="closed">Closed only</option>
                <option value="finalized">Finalized only</option>
              </select>
            </label>
            <div className="flex gap-2">
              <Button type="submit" size="sm" className="h-9">
                <Search className="h-4 w-4" />
                Filter
              </Button>
              {(query || status !== "all") && (
                <Button asChild type="button" size="sm" variant="outline" className="h-9">
                  <Link href="/dashboard/meeting-polls">Clear</Link>
                </Button>
              )}
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Showing {filteredPolls.length} of {polls.length} meeting polls.
          </p>
        </form>
      ) : null}

      <MeetingPollBuilder
        eventTypes={eventTypes}
        timeZone={timeZone}
        emptyText={
          polls.length > 0
            ? "No meeting polls match these filters."
            : "No meeting polls yet. Create one and share the voting link."
        }
        polls={filteredPolls.map((poll) => ({
          id: poll.id,
          title: poll.title,
          publicToken: poll.publicToken,
          status: poll.status,
          eventType: poll.eventType,
          options: poll.options.map((option) => ({
            id: option.id,
            startTime: option.startTime.toISOString(),
            endTime: option.endTime.toISOString(),
          })),
          responses: poll.responses,
          finalizedBooking: poll.finalizedBooking
            ? { startTime: poll.finalizedBooking.startTime.toISOString() }
            : null,
        }))}
      />

      {filteredPolls.length > 0 ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Poll results
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Finalize the winning option when enough people have responded.
            </p>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {filteredPolls.map((poll) => (
              <div
                key={poll.id}
                className="rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4"
              >
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {poll.title}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {poll.responses.length} response
                      {poll.responses.length === 1 ? "" : "s"} ·{" "}
                      {poll.status.toLowerCase()}
                    </p>
                  </div>
                </div>
                <MeetingPollResults
                  timeZone={timeZone}
                  poll={{
                    id: poll.id,
                    status: poll.status,
                    options: poll.options.map((option) => ({
                      id: option.id,
                      startTime: option.startTime.toISOString(),
                      endTime: option.endTime.toISOString(),
                      responses: option.responses,
                    })),
                  }}
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function normalizeMeetingPollStatus(
  value: string | undefined,
): MeetingPollStatusFilter {
  if (value === "open" || value === "closed" || value === "finalized") {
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
