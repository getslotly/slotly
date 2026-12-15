// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { SmartOverlayFlow } from "@/components/booking/smart-overlay-flow";
import { guestCalendarProviders } from "@/lib/integrations";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";
import { displayBookingHost } from "@/lib/urls";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ teamSlug: string; eventSlug: string }>;
}) {
  const { teamSlug, eventSlug } = await params;
  const eventType = await prisma.teamEventType.findFirst({
    where: { slug: eventSlug, active: true, team: { slug: teamSlug } },
    include: { team: true },
  });
  if (!eventType) return { title: "Slotly" };
  return {
    title: `${eventType.title} · ${eventType.team.name}`,
    description: eventType.description ?? `Book a team meeting on Slotly.`,
  };
}

export default async function PublicTeamBookingPage({
  params,
}: {
  params: Promise<{ teamSlug: string; eventSlug: string }>;
}) {
  const { teamSlug, eventSlug } = await params;
  const eventType = await prisma.teamEventType.findFirst({
    where: { slug: eventSlug, active: true, team: { slug: teamSlug } },
    include: {
      team: true,
      hosts: {
        where: { enabled: true },
        include: { user: true },
      },
    },
  });
  if (!eventType || eventType.hosts.length === 0) notFound();

  const primaryHost = eventType.hosts[0]?.user;
  const teamName = eventType.team.name;
  const initial = (teamName[0] ?? "?").toUpperCase();
  const publicPath = `${displayBookingHost()}/team/${teamSlug}/${eventSlug}`;

  return (
    <div className="relative min-h-screen overflow-hidden bg-white text-slate-900">
      <div className="bg-slotly-grid bg-slotly-grid-fade pointer-events-none absolute inset-x-0 top-0 h-[560px] opacity-75" />
      <div className="gradient-mesh pointer-events-none absolute inset-x-0 top-0 h-[360px] opacity-50" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[360px] bg-gradient-to-b from-transparent via-white/50 to-white" />

      <header className="relative border-b border-slate-200/60 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight text-slate-900"
          >
            <SlotlyWordmark markClassName="h-5" />
          </Link>
          <span className="hidden text-xs text-slate-500 sm:inline">
            {publicPath}
          </span>
        </div>
      </header>

      <main className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
        <SmartOverlayFlow
          guestCalendars={guestCalendarProviders()}
          username={teamSlug}
          slug={eventSlug}
          slotsEndpoint={`/api/team-slots/week?teamSlug=${encodeURIComponent(
            teamSlug,
          )}&eventSlug=${encodeURIComponent(eventSlug)}`}
          bookingEndpoint="/api/team-bookings"
          bookingPayload={{ teamSlug, eventSlug }}
          hostName={teamName}
          hostInitial={initial}
          hostImage={primaryHost?.image ?? null}
          eventTitle={eventType.title}
          eventDescription={eventType.description}
          duration={eventType.duration}
          locationType={eventType.locationType}
          locationDetails={eventType.locationDetails}
          hostTimezone={primaryHost?.timezone ?? "UTC"}
        />
      </main>

      <footer className="relative border-t border-slate-200/60 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-12 max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:px-6">
          <span className="inline-flex items-center gap-1.5">
            Powered by{" "}
            <Link
              href="/"
              className="font-medium text-slate-700 hover:text-slate-900"
            >
              Slotly
            </Link>
          </span>
          <span>{eventType.schedulingMode === "COLLECTIVE" ? "Collective team availability" : "Round-robin team scheduling"}</span>
        </div>
      </footer>
    </div>
  );
}
