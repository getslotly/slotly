// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { CalendarX, Clock, UserRound } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { CancelBookingButton } from "@/components/booking/cancel-booking-button";

export const metadata = { title: "Cancel booking" };

export default async function CancelBookingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const booking = await prisma.booking.findUnique({
    where: { cancelToken: token },
    include: {
      eventType: { include: { user: true } },
      teamEventType: { include: { team: true } },
      assignedHost: true,
    },
  });
  if (!booking) notFound();

  const host = booking.eventType?.user ?? booking.assignedHost;
  const eventTitle = booking.eventType?.title ?? booking.teamEventType?.title ?? "Meeting";
  const hostLabel = booking.teamEventType?.team.name ?? host?.name ?? host?.username ?? "Slotly";
  const isPast = booking.startTime <= new Date();
  const isCancelled = booking.status === "CANCELLED";
  const cancellationBlocked =
    !isPast &&
    !isCancelled &&
    (booking.eventType?.cancelNoticeMins ?? 0) > 0 &&
    booking.startTime.getTime() - Date.now() <
      (booking.eventType?.cancelNoticeMins ?? 0) * 60_000;
  const when = booking.startTime.toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: booking.guestTz,
    timeZoneName: "short",
  });

  return (
    <div className="grid min-h-screen place-items-center bg-[#F8FBFF] px-6 py-12">
      <main className="w-full max-w-xl rounded-xl border border-[#DCE8FF] bg-white p-6 shadow-sm shadow-blue-950/[0.03] sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#EEF4FF] text-[#315CF6]">
          <CalendarX className="h-6 w-6" />
        </span>
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
          Manage booking
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          Cancel this booking?
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          This will remove the meeting from Slotly. If a Google Calendar event
          was created by Slotly, we&apos;ll ask Google to cancel it too.
        </p>

        <div className="mt-6 space-y-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4">
          <Detail icon={<CalendarX className="h-4 w-4" />} label={eventTitle} />
          <Detail icon={<Clock className="h-4 w-4" />} label={when} />
          <Detail
            icon={<UserRound className="h-4 w-4" />}
            label={`with ${hostLabel}`}
          />
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          {isCancelled ? (
            <p className="rounded-md border border-[#315CF6]/30 bg-[#315CF6]/10 px-4 py-3 text-sm font-medium text-[#315CF6]">
              This booking is already cancelled.
            </p>
          ) : (
            <CancelBookingButton
              token={token}
              disabled={isPast || cancellationBlocked}
              collectReason
            />
          )}
          {booking.eventType && host ? (
            <Button asChild variant="outline">
              <Link href={`/${host.username}/${booking.eventType.slug}`}>
                Back to booking page
              </Link>
            </Button>
          ) : null}
        </div>
        {isPast && !isCancelled ? (
          <p className="mt-3 text-sm text-destructive">
            Past meetings can&apos;t be cancelled from this page.
          </p>
        ) : null}
        {cancellationBlocked ? (
          <p className="mt-3 text-sm text-destructive">
            This booking is inside the host&apos;s cancellation cutoff. Please
            contact the host directly.
          </p>
        ) : null}
      </main>
    </div>
  );
}

function Detail({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-slate-700">
      <span className="text-[#315CF6]">{icon}</span>
      <span>{label}</span>
    </div>
  );
}
