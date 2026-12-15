// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { CalendarDays, Check, Copy, ExternalLink, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CalendarFeedCard({ feedUrl }: { feedUrl: string }) {
  const [copied, setCopied] = useState(false);
  const webcalUrl = feedUrl.replace(/^https?:\/\//, "webcal://");
  const googleSubscribeUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`;
  const outlookSubscribeUrl = `https://outlook.live.com/calendar/0/addcalendar?url=${encodeURIComponent(feedUrl)}&name=${encodeURIComponent("Slotly calendar")}`;

  async function copyFeedUrl() {
    await navigator.clipboard?.writeText(feedUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
          <CalendarDays className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold tracking-tight">
            Calendar subscription feed
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Subscribe from Apple Calendar, iOS Calendar, Outlook, or Google
            Calendar to keep hosted bookings and team calendar events visible.
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3">
        <p className="break-all font-mono text-xs text-slate-700">{feedUrl}</p>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button asChild type="button">
          <a href={webcalUrl}>
            <Smartphone className="h-4 w-4" />
            Add to Apple or iOS
          </a>
        </Button>
        <Button type="button" onClick={copyFeedUrl}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copied" : "Copy feed URL"}
        </Button>
        <Button asChild type="button" variant="outline">
          <a href={googleSubscribeUrl} rel="noreferrer" target="_blank">
            Google subscribe
            <ExternalLink className="h-4 w-4" />
          </a>
        </Button>
        <Button asChild type="button" variant="outline">
          <a href={outlookSubscribeUrl} rel="noreferrer" target="_blank">
            Outlook subscribe
            <ExternalLink className="h-4 w-4" />
          </a>
        </Button>
        <Button asChild type="button" variant="outline">
          <a href={feedUrl}>Download .ics</a>
        </Button>
      </div>

      <div className="mt-5 grid gap-3 text-sm leading-6 text-slate-600 lg:grid-cols-3">
        <div className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3">
          <p className="font-semibold text-slate-900">iPhone or iPad</p>
          <p className="mt-1">
            Tap Add to Apple or iOS, confirm Subscribe, then choose the account
            where the Slotly calendar should appear.
          </p>
        </div>
        <div className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3">
          <p className="font-semibold text-slate-900">Apple Calendar on Mac</p>
          <p className="mt-1">
            Open the webcal link, set auto-refresh, and keep it synced through
            iCloud for all Apple devices.
          </p>
        </div>
        <div className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3">
          <p className="font-semibold text-slate-900">What syncs</p>
          <p className="mt-1">
            Confirmed bookings and team calendar events appear here. Use Google
            or Outlook connect for conflict checks and event write-back.
          </p>
        </div>
      </div>
    </section>
  );
}
