// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import Link from "next/link";
import { useEffect } from "react";
import {
  CalendarCheck2,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Link2,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type ChecklistItem = {
  id: string;
  title: string;
  description: string;
  href: string;
  action: string;
  done: boolean;
};

export function OnboardingChecklist({
  items,
}: {
  items: ChecklistItem[];
}) {
  const complete = items.filter((item) => item.done).length;
  const percent = Math.round((complete / items.length) * 100);
  const nextItem = items.find((item) => !item.done);
  const isComplete = complete === items.length;

  useEffect(() => {
    if (!isComplete) return;
    void fetch("/api/onboarding/progress", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checklistCompleted: true }),
    });
  }, [isComplete]);

  if (isComplete) {
    return null;
  }

  return (
    <section className="rounded-lg border border-[#BFD2FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
            Setup
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight">
            Finish your Slotly launch
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
            Complete the essentials so your booking links, availability, and
            calendar sync are ready for invitees.
          </p>
        </div>
        <div className="min-w-[180px] rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>{complete} of {items.length}</span>
            <span>{percent}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#DCE8FF]">
            <div
              className="h-full rounded-full bg-[#315CF6] transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-3 lg:grid-cols-3">
        {items.map((item, index) => (
          <Link
            key={item.id}
            href={item.href}
            className="group rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4 transition-colors hover:border-[#315CF6]/35 hover:bg-[#EEF4FF]"
          >
            <div className="flex items-start gap-3">
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                  item.done
                    ? "bg-emerald-50 text-emerald-600"
                    : "bg-white text-[#315CF6]"
                }`}
              >
                {item.done ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <ChecklistIcon index={index} />
                )}
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  {item.description}
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#315CF6]">
                  {item.done ? "Done" : item.action}
                  {!item.done ? (
                    <ExternalLink className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                  ) : null}
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {nextItem ? (
        <div className="mt-5 flex flex-col gap-3 rounded-lg border border-[#DCE8FF] bg-[#EEF4FF]/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
              Next step
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {nextItem.title}
            </p>
          </div>
          <Button asChild size="sm">
            <Link href={nextItem.href}>
              {nextItem.action}
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function ChecklistIcon({ index }: { index: number }) {
  const icons = [
    UserRound,
    Clock3,
    CalendarCheck2,
    Link2,
    CalendarCheck2,
    CheckCircle2,
  ];
  const Icon = icons[index] ?? CheckCircle2;
  return <Icon className="h-5 w-5" />;
}
