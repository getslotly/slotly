// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { CalendarClock, Clock, RotateCcw, UserRound } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { CancelBookingButton } from "@/components/booking/cancel-booking-button";
import { RescheduleBookingAction } from "@/components/booking/reschedule-booking-action";

export const metadata = { title: "Reschedule booking" };

export default async function RescheduleBookingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const booking = await prisma.booking.findUnique({
    where: { rescheduleToken: token },
    include: { eventType: { include: { user: true } } },
  });
  if (!booking || !booking.eventType) notFound();

  const host = booking.eventType.user;
  const isPast = booking.startTime <= new Date();
  const isInactive = booking.status !== "CONFIRMED";
  const rescheduleBlocked =
    !isPast &&
    !isInactive &&
    booking.eventType.rescheduleNoticeMins > 0 &&
    booking.startTime.getTime() - Date.now() <
      booking.eventType.rescheduleNoticeMins * 60_000;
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
  const rescheduleHref = `/${host.username}/${booking.eventType.slug}?reschedule=${encodeURIComponent(token)}`;

  return (
    <div className="grid min-h-screen place-items-center bg-[#F8FBFF] px-6 py-12">
      <main className="w-full max-w-xl rounded-xl border border-[#DCE8FF] bg-white p-6 shadow-sm shadow-blue-950/[0.03] sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#EEF4FF] text-[#315CF6]">
          <RotateCcw className="h-6 w-6" />
        </span>
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
          Manage booking
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          Pick a new time
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Choose a replacement time for this meeting. Once the new time is
          confirmed, Slotly will mark the original booking as rescheduled and
          remove its Google Calendar event when connected.
        </p>

        <div className="mt-6 space-y-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4">
          <Detail icon={<CalendarClock className="h-4 w-4" />} label={booking.eventType.title} />
          <Detail icon={<Clock className="h-4 w-4" />} label={when} />
          <Detail
            icon={<UserRound className="h-4 w-4" />}
            label={`with ${host.name ?? host.username}`}
          />
        </div>

        {isInactive ? (
          <p className="mt-6 rounded-md border border-[#315CF6]/30 bg-[#315CF6]/10 px-4 py-3 text-sm font-medium text-[#315CF6]">
            This booking has already been {booking.status.toLowerCase()}.
          </p>
        ) : isPast ? (
          <p className="mt-6 rounded-md border border-destructive/25 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
            Past meetings can&apos;t be rescheduled from this page.
          </p>
        ) : rescheduleBlocked ? (
          <p className="mt-6 rounded-md border border-destructive/25 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
            This booking is inside the host&apos;s reschedule cutoff. Please
            contact the host directly.
          </p>
        ) : (
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <RescheduleBookingAction href={rescheduleHref} />
            <CancelBookingButton token={booking.cancelToken} />
          </div>
        )}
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
