// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { SmartOverlayFlow } from "@/components/booking/smart-overlay-flow";
import { guestCalendarProviders } from "@/lib/integrations";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string; eventSlug: string }>;
}) {
  const { username, eventSlug } = await params;
  const eventType = await prisma.eventType.findFirst({
    where: { slug: eventSlug, active: true, user: { username } },
    include: { user: true },
  });
  if (!eventType) return { title: "Slotly Embed" };
  return {
    title: `Book ${eventType.title}`,
    description: eventType.description ?? "Book a meeting with Slotly.",
  };
}

export default async function EmbeddedBookingPage({
  params,
}: {
  params: Promise<{ username: string; eventSlug: string }>;
}) {
  const { username, eventSlug } = await params;
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) notFound();

  const eventType = await prisma.eventType.findFirst({
    where: { userId: user.id, slug: eventSlug, active: true },
    include: { customQuestions: { orderBy: { position: "asc" } } },
  });
  if (!eventType) notFound();

  const hostName = user.name ?? user.username;
  const initial = (user.name?.[0] ?? user.username[0] ?? "?").toUpperCase();

  return (
    <main className="min-h-screen bg-white px-4 py-5 text-slate-900 sm:px-6">
      <SmartOverlayFlow
        guestCalendars={guestCalendarProviders()}
        username={user.username}
        slug={eventType.slug}
        hostName={hostName}
        hostInitial={initial}
        hostImage={user.image}
        eventTitle={eventType.title}
        eventDescription={eventType.description}
        duration={eventType.duration}
        locationType={eventType.locationType}
        locationDetails={eventType.locationDetails}
        hostTimezone={user.timezone}
        requiresApproval={eventType.requiresApproval}
        customQuestions={eventType.customQuestions.map((question) => ({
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
    </main>
  );
}
