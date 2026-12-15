// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { CalendarCheck, Clock, Mail, UserRound } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Booking request", robots: { index: false } };

/**
 * Opened from the host's "new booking request" email. Showing this page changes nothing:
 * email link scanners open every link, so only the button below (a POST) approves or declines.
 */
export default async function BookingApprovalPage({
  params,
}: {
  params: Promise<{ token: string; action: string }>;
}) {
  const { token, action: rawAction } = await params;
  const action = rawAction.toLowerCase();
  if (action !== "approve" && action !== "decline") notFound();

  const booking = await prisma.booking.findUnique({
    where: { approvalToken: token },
    include: { eventType: { include: { user: true } } },
  });
  if (!booking?.eventType) notFound();

  const host = booking.eventType.user;
  const when = booking.startTime.toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: host.timezone,
    timeZoneName: "short",
  });
  const pending = booking.status === "PENDING";
  const approve = action === "approve";
  const other = approve ? "decline" : "approve";

  return (
    <div className="grid min-h-screen place-items-center bg-[#F8FBFF] px-6 py-12">
      <main className="w-full max-w-xl rounded-xl border border-[#DCE8FF] bg-white p-6 shadow-sm shadow-blue-950/[0.03] sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#EEF4FF] text-[#315CF6]">
          <CalendarCheck className="h-6 w-6" />
        </span>
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
          Booking request
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          {pending
            ? approve
              ? "Approve this booking?"
              : "Decline this booking?"
            : "This request was already handled"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {pending
            ? approve
              ? "The guest gets a confirmation email and the meeting goes on your calendar."
              : "The guest is told the time isn't available, and the slot opens up again."
            : `Its status is now ${booking.status.toLowerCase().replace(/_/g, " ")}.`}
        </p>

        <div className="mt-6 space-y-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4">
          <Detail icon={<CalendarCheck className="h-4 w-4" />} label={booking.eventType.title} />
          <Detail icon={<Clock className="h-4 w-4" />} label={when} />
          <Detail icon={<UserRound className="h-4 w-4" />} label={booking.guestName} />
          <Detail icon={<Mail className="h-4 w-4" />} label={booking.guestEmail} />
        </div>

        {pending ? (
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <form method="post" action="/api/booking-approvals">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="action" value={action} />
              <Button type="submit" variant={approve ? "default" : "destructive"}>
                {approve ? "Approve booking" : "Decline booking"}
              </Button>
            </form>
            <Button asChild variant="outline">
              <a href={`/booking/approval/${token}/${other}`}>
                {approve ? "Decline instead" : "Approve instead"}
              </a>
            </Button>
          </div>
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
