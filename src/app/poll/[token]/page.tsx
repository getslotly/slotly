// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { notFound } from "next/navigation";
import { Vote } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";
import { PublicMeetingPoll } from "@/components/poll/public-meeting-poll";

export default async function PublicPollPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const poll = await prisma.meetingPoll.findUnique({
    where: { publicToken: token },
    include: {
      user: true,
      eventType: true,
      options: {
        orderBy: { startTime: "asc" },
        include: { responses: { select: { id: true } } },
      },
    },
  });
  if (!poll) notFound();

  const isClosed =
    poll.status !== "OPEN" || Boolean(poll.expiresAt && poll.expiresAt <= new Date());

  return (
    <div className="relative min-h-screen overflow-hidden bg-white text-slate-900">
      <div className="bg-slotly-grid bg-slotly-grid-fade pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-75" />
      <div className="gradient-mesh pointer-events-none absolute inset-x-0 top-0 h-[320px] opacity-40" />
      <header className="relative border-b border-slate-200/60 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-2">
            <SlotlyWordmark markClassName="h-5" />
          </Link>
          <span className="text-xs text-slate-500">
            {poll.user.name ?? poll.user.username}
          </span>
        </div>
      </header>

      <main className="relative mx-auto grid min-h-[calc(100vh-3.5rem)] max-w-5xl place-items-center px-4 py-12 sm:px-6">
        <section className="w-full max-w-2xl rounded-xl border border-[#DCE8FF] bg-white p-6 shadow-sm shadow-blue-950/[0.04] sm:p-8">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#EEF4FF] text-[#315CF6]">
            <Vote className="h-6 w-6" />
          </span>
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
            Meeting poll
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            {poll.title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {poll.description ??
              `Select every ${poll.eventType.duration}-minute option that works for you.`}
          </p>

          {isClosed ? (
            <div className="mt-6 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-5 text-sm text-muted-foreground">
              This poll is closed.
            </div>
          ) : (
            <PublicMeetingPoll
              token={token}
              options={poll.options.map((option) => ({
                id: option.id,
                startTime: option.startTime.toISOString(),
                endTime: option.endTime.toISOString(),
                votes: option.responses.length,
              }))}
            />
          )}
        </section>
      </main>
    </div>
  );
}
