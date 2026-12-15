// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { canUseBranding } from "@/lib/plans";

export default async function BookingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; token?: string }>;
}) {
  const { id, token } = await searchParams;
  if (!id || !token) notFound();

  const booking = await prisma.booking.findFirst({
    where: { id, cancelToken: token },
    include: {
      eventType: { include: { user: true } },
      teamEventType: { include: { team: true } },
      assignedHost: true,
    },
  });
  if (!booking) notFound();

  const host = booking.eventType?.user ?? booking.assignedHost;
  const displayHostName =
    booking.teamEventType?.team.name ?? host?.name ?? host?.username ?? "Slotly";
  const eventTitle = booking.eventType?.title ?? booking.teamEventType?.title ?? "Meeting";
  const duration = booking.eventType?.duration ?? booking.teamEventType?.duration ?? 30;
  const companyLogoUrl = host && canUseBranding(host) ? host.companyLogoUrl : null;
  const dateLabel = booking.startTime.toLocaleString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: booking.guestTz,
  });
  const timeLabel = booking.startTime.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: booking.guestTz,
  });
  const shortId = booking.id.slice(-7).toUpperCase();
  const paymentPending = booking.paymentStatus === "PENDING";
  const approvalPending = booking.status === "PENDING";
  const awaitingPayment = booking.status === "AWAITING_PAYMENT";
  const paymentPaid = booking.paymentStatus === "PAID";
  const calendarLinks = buildCalendarLinks({
    id: booking.id,
    title: eventTitle,
    hostName: displayHostName,
    guestName: booking.guestName,
    startTime: booking.startTime,
    endTime: booking.endTime,
    location: booking.location,
    notes: booking.notes,
    token,
  });

  return (
    <div className="relative grid min-h-screen place-items-center bg-muted/20 px-6 py-12">
      <div className="relative w-full max-w-xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#315CF6]/30 bg-[#315CF6]/10 px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-[#315CF6]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#315CF6]" />
          {approvalPending
            ? "Pending approval"
            : awaitingPayment
              ? "Payment needed"
            : paymentPending
              ? "Payment pending"
              : "Confirmed"}{" "}
          · {shortId}
        </div>

        <h1 className="mt-7 text-5xl font-semibold tracking-tight text-slate-900 sm:text-7xl">
          {approvalPending
            ? "Request sent."
            : awaitingPayment
              ? "Payment needed."
            : paymentPending
              ? "Almost there."
              : "You're on."}
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          {approvalPending
            ? "The host will review your request for "
            : awaitingPayment
            ? "Your request was approved. Complete payment to confirm "
            : paymentPending
            ? "We are waiting for Stripe to confirm payment for "
            : process.env.RESEND_API_KEY
            ? "Calendar invite sent to "
            : "Booking confirmed for "}
          <span
            className="text-slate-900"
            style={{ fontFamily: "var(--font-geist-mono)" }}
          >
            {booking.guestEmail}
          </span>
        </p>
        {paymentPaid && booking.amountPaidCents ? (
          <p className="mt-2 text-xs font-medium text-[#315CF6]">
            Payment received:{" "}
            {formatPrice(booking.amountPaidCents, booking.paymentCurrency ?? "usd")}
          </p>
        ) : null}

        <div className="mt-8 rounded-xl border border-border bg-background p-6 text-left shadow-sm">
          {companyLogoUrl ? (
            <div className="mb-5 border-b border-border pb-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={companyLogoUrl}
                alt=""
                className="max-h-14 max-w-40 object-contain"
              />
            </div>
          ) : null}
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-foreground/5">
              <CheckCircle2 className="h-5 w-5 text-foreground" />
            </div>
            <div className="flex-1">
              <p className="font-medium">
                {eventTitle}
              </p>
              <p className="text-xs text-muted-foreground">
                with {displayHostName}
              </p>
            </div>
          </div>
          <div className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-3">
            <Detail label="When" value={dateLabel} sub={timeLabel} />
            <Detail
              label="Duration"
              value={`${duration} min`}
              sub="Auto-end on time"
            />
            <Detail
              label="Zone"
              value={booking.guestTz.split("/").slice(-1)[0]?.replace("_", " ") ?? ""}
              sub={booking.guestTz}
            />
          </div>
        </div>

        {!paymentPending && !approvalPending && !awaitingPayment ? (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <CalendarPill href={calendarLinks.google} label="Add to Google" />
            <CalendarPill href={calendarLinks.outlook} label="Add to Outlook" />
            <CalendarPill href={calendarLinks.office365} label="Add to Office 365" />
            <CalendarPill href={calendarLinks.ics} label="Add to Apple" />
            <CalendarPill href={calendarLinks.ics} label="Download .ics" />
          </div>
        ) : null}

        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          {booking.eventType && !approvalPending && !awaitingPayment ? (
            <Button asChild>
              <Link href={`/booking/reschedule/${booking.rescheduleToken}`}>
                <RotateCcw className="h-4 w-4" />
                Reschedule
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link href={`/booking/cancel/${booking.cancelToken}`}>
              <XCircle className="h-4 w-4" />
              Cancel
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={host ? `/${host.username}` : "/"}>Back to Slotly</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

function CalendarPill({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target={href.startsWith("http") ? "_blank" : undefined}
      rel={href.startsWith("http") ? "noopener" : undefined}
      className="rounded-full border border-border bg-background px-4 py-2 text-xs text-foreground/70 transition-colors hover:border-[#315CF6]/40 hover:text-[#315CF6]"
    >
      {label}
    </a>
  );
}

function buildCalendarLinks({
  id,
  title,
  hostName,
  guestName,
  startTime,
  endTime,
  location,
  notes,
  token,
}: {
  id: string;
  title: string;
  hostName: string;
  guestName: string;
  startTime: Date;
  endTime: Date;
  location: string | null;
  notes: string | null;
  token: string;
}) {
  const text = `${title} with ${hostName}`;
  const details = [`Guest: ${guestName}`, notes].filter(Boolean).join("\n");
  const dates = `${formatCalendarDate(startTime)}/${formatCalendarDate(endTime)}`;
  const params = new URLSearchParams({
    text,
    dates,
    details,
    location: location ?? "",
  });
  const outlookParams = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: text,
    startdt: startTime.toISOString(),
    enddt: endTime.toISOString(),
    body: details,
    location: location ?? "",
  });
  return {
    google: `https://calendar.google.com/calendar/render?action=TEMPLATE&${params.toString()}`,
    outlook: `https://outlook.live.com/calendar/0/deeplink/compose?${outlookParams.toString()}`,
    office365: `https://outlook.office.com/calendar/0/deeplink/compose?${outlookParams.toString()}`,
    ics: `/api/calendar/booking/${id}?token=${encodeURIComponent(token)}`,
  };
}

function formatCalendarDate(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function formatPrice(amountCents: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    maximumFractionDigits: amountCents % 100 === 0 ? 0 : 2,
  }).format(amountCents / 100);
}

function Detail({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-sm">
        {value}
      </div>
      <div
        className="mt-0.5 text-[11px] text-muted-foreground"
        style={{ fontFamily: "var(--font-geist-mono)" }}
      >
        {sub}
      </div>
    </div>
  );
}
