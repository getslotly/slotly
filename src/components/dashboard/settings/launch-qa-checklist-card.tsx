// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  LayoutDashboard,
  MailCheck,
  RotateCcw,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "slotly.launchQaChecklist.v1";

const qaItems = [
  {
    id: "dashboard",
    title: "Dashboard overview",
    detail: "Confirm upcoming meetings, calendar events, and quick actions load.",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "event-type",
    title: "Create event type",
    detail: "Create or review one public booking link and copy its public booking URL.",
    href: "/dashboard/event-types/new",
    icon: CalendarCheck,
  },
  {
    id: "booking",
    title: "Book a test meeting",
    detail: "Use the public link, complete the invitee flow, and confirm the booking.",
    href: "/dashboard/event-types",
    icon: ClipboardCheck,
  },
  {
    id: "bookings-sync",
    title: "Bookings sync",
    detail: "Verify the test meeting appears in Dashboard and Bookings.",
    href: "/dashboard/bookings",
    icon: CheckCircle2,
  },
  {
    id: "team-calendar",
    title: "Team calendar",
    detail: "Create a team calendar event and verify it appears on team surfaces.",
    href: "/dashboard/teams",
    icon: Users,
  },
  {
    id: "email",
    title: "Email delivery",
    detail: "Send a test email from Launch setup and confirm delivery in Resend logs.",
    href: "/admin/setup",
    icon: MailCheck,
  },
];

export function LaunchQaChecklistCard() {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const completed = useMemo(
    () => qaItems.filter((item) => checked[item.id]).length,
    [checked],
  );

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) setChecked(JSON.parse(stored));
    } catch {
      setChecked({});
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(checked));
    } catch {
      // Local persistence is a convenience only.
    }
  }, [checked]);

  function toggle(id: string) {
    setChecked((current) => ({ ...current, [id]: !current[id] }));
  }

  function reset() {
    setChecked({});
  }

  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <ClipboardCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Launch QA checklist
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              Walk the core admin flows after each production deploy and mark
              them off as you verify them.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#EEF4FF] px-2.5 py-1 text-[11px] font-semibold text-[#315CF6]">
            {completed}/{qaItems.length} done
          </span>
          <Button type="button" size="sm" variant="outline" onClick={reset}>
            <RotateCcw className="mr-2 h-3.5 w-3.5" />
            Reset
          </Button>
        </div>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {qaItems.map((item) => {
          const Icon = item.icon;
          const isChecked = Boolean(checked[item.id]);
          return (
            <div
              key={item.id}
              className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4"
            >
              <div className="flex items-start gap-3">
                <input
                  aria-label={`Mark ${item.title} complete`}
                  checked={isChecked}
                  onChange={() => toggle(item.id)}
                  type="checkbox"
                  className="mt-1 h-4 w-4 rounded border-[#BFD0FF] text-[#315CF6] focus:ring-[#315CF6]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 shrink-0 text-[#315CF6]" />
                    <h3 className="text-sm font-semibold text-slate-950">
                      {item.title}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {item.detail}
                  </p>
                  <Button asChild size="sm" variant="outline" className="mt-3">
                    <Link href={item.href}>Open</Link>
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
