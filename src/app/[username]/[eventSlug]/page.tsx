// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  recordBookingPageView,
  utmAttributionFromSearchParams,
} from "@/lib/booking-page-analytics";
import { SmartOverlayFlow } from "@/components/booking/smart-overlay-flow";
import { guestCalendarProviders } from "@/lib/integrations";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";
import { canUseBranding } from "@/lib/plans";
import { displayBookingPath } from "@/lib/urls";
import { findVerifiedCustomDomainUser } from "@/lib/custom-domains";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string; eventSlug: string }>;
}) {
  const { username, eventSlug } = await params;
  const headerList = await headers();
  const customDomainUser = await findVerifiedCustomDomainUser(
    headerList.get("host"),
  );
  const eventType = await prisma.eventType.findFirst({
    where: {
      slug: eventSlug,
      active: true,
      user: customDomainUser ? { id: customDomainUser.id } : { username },
    },
    include: { user: true },
  });
  if (!eventType) return { title: "Slotly" };
  return {
    title: `${eventType.title} · ${eventType.user.name ?? eventType.user.username}`,
    description: eventType.description ?? `Book a meeting on Slotly.`,
  };
}

export default async function PublicBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string; eventSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { username, eventSlug } = await params;
  const query = await searchParams;
  const reschedule = firstSearchParam(query.reschedule);
  const reason = firstSearchParam(query.reason);
  const headerList = await headers();
  const customDomainUser = await findVerifiedCustomDomainUser(
    headerList.get("host"),
  );

  const user =
    customDomainUser ??
    (await prisma.user.findUnique({
      where: { username },
    }));
  if (!user) notFound();

  const eventType = await prisma.eventType.findFirst({
    where: { userId: user.id, slug: eventSlug, active: true },
    include: { customQuestions: { orderBy: { position: "asc" } } },
  });
  if (!eventType) notFound();
  await recordBookingPageView({
    userId: user.id,
    eventTypeId: eventType.id,
    referrer: headerList.get("referer"),
    utm: utmAttributionFromSearchParams(query),
  });

  const hostName = user.name ?? user.username;
  const initial = (user.name?.[0] ?? user.username[0] ?? "?").toUpperCase();
  const branded = canUseBranding(user);
  const accent = branded ? eventType.bookingPageAccent ?? "#315CF6" : "#315CF6";
  const headline =
    branded && eventType.bookingPageHeadline
      ? eventType.bookingPageHeadline
      : eventType.title;
  const intro =
    branded && eventType.bookingPageIntro
      ? eventType.bookingPageIntro
      : eventType.description;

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
            {displayBookingPath(username, eventSlug)}
          </span>
        </div>
      </header>

      <main className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
        {(branded && (user.companyLogoUrl || eventType.bookingPageHeadline || eventType.bookingPageIntro)) ? (
          <section className="mb-6 rounded-2xl border border-slate-200/70 bg-white/85 p-5 shadow-sm shadow-blue-950/[0.04] backdrop-blur-xl sm:mb-8 sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4">
                {user.companyLogoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- company logos are user-provided URLs from any host
                  <img
                    src={user.companyLogoUrl}
                    alt={`${hostName} logo`}
                    className="h-14 w-14 rounded-xl border border-slate-200 object-contain p-2"
                  />
                ) : (
                  <span
                    className="grid h-14 w-14 place-items-center rounded-xl text-lg font-semibold text-white"
                    style={{ backgroundColor: accent }}
                  >
                    {initial}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-500">
                    {hostName}
                  </p>
                  <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                    {headline}
                  </h1>
                  {intro ? (
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                      {intro}
                    </p>
                  ) : null}
                </div>
              </div>
              <span
                className="h-2 w-24 rounded-full sm:w-32"
                style={{ backgroundColor: accent }}
                aria-hidden="true"
              />
            </div>
          </section>
        ) : null}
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
          collectPayment={eventType.collectPayment}
          requiresApproval={eventType.requiresApproval}
          paymentAmountCents={eventType.paymentAmountCents}
          paymentCurrency={eventType.paymentCurrency}
          rescheduleToken={reschedule}
          rescheduleReason={reason}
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
          <span>All times shown in your local zone</span>
        </div>
      </footer>
    </div>
  );
}

function firstSearchParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
