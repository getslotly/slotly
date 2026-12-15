// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { notFound } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";
import { SmartOverlayFlow } from "@/components/booking/smart-overlay-flow";
import { guestCalendarProviders } from "@/lib/integrations";

export default async function OneOffBookingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const link = await prisma.oneOffLink.findUnique({
    where: { token },
    include: {
      user: true,
      eventType: { include: { customQuestions: { orderBy: { position: "asc" } } } },
    },
  });
  if (!link || !link.eventType.active) notFound();

  const unavailable =
    link.status !== "ACTIVE" ||
    link.usedCount >= link.maxUses ||
    Boolean(link.expiresAt && link.expiresAt <= new Date());
  const hostName = link.user.name ?? link.user.username;
  const initial = (link.user.name?.[0] ?? link.user.username[0] ?? "?").toUpperCase();

  return (
    <div className="relative min-h-screen overflow-hidden bg-white text-slate-900">
      <div className="bg-slotly-grid bg-slotly-grid-fade pointer-events-none absolute inset-x-0 top-0 h-[560px] opacity-75" />
      <div className="gradient-mesh pointer-events-none absolute inset-x-0 top-0 h-[360px] opacity-50" />
      <header className="relative border-b border-slate-200/60 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-2">
            <SlotlyWordmark markClassName="h-5" />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#315CF6]/25 bg-[#315CF6]/10 px-3 py-1 text-xs font-medium text-[#315CF6]">
            <LockKeyhole className="h-3.5 w-3.5" />
            Private link
          </span>
        </div>
      </header>

      <main className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
        {unavailable ? (
          <div className="mx-auto max-w-xl rounded-xl border border-[#DCE8FF] bg-white p-8 text-center shadow-sm">
            <h1 className="text-2xl font-semibold tracking-tight">
              This private booking link is no longer available.
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Ask {hostName} for a fresh link if you still need to book.
            </p>
          </div>
        ) : (
          <SmartOverlayFlow
            guestCalendars={guestCalendarProviders()}
            username={link.user.username}
            slug={link.eventType.slug}
            hostName={hostName}
            hostInitial={initial}
            hostImage={link.user.image}
            eventTitle={link.eventType.title}
            eventDescription={link.eventType.description}
            duration={link.eventType.duration}
            locationType={link.eventType.locationType}
            locationDetails={link.eventType.locationDetails}
            hostTimezone={link.user.timezone}
            requiresApproval={link.eventType.requiresApproval}
            oneOffToken={token}
            customQuestions={link.eventType.customQuestions.map((question) => ({
              id: question.id,
              label: question.label,
              type: question.type,
              required: question.required,
              showWhenQuestionPosition: question.showWhenQuestionPosition,
              showWhenAnswer: question.showWhenAnswer,
              options: Array.isArray(question.options)
                ? question.options.filter(
                    (option): option is string => typeof option === "string",
                  )
                : [],
            }))}
          />
        )}
      </main>
    </div>
  );
}
