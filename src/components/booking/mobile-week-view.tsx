// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useMemo, useRef, useEffect } from "react";
import { addDays, isSameDay } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { dayKey } from "@/lib/slot-days";
import type { GridSlot, GridBusy } from "@/components/booking/week-grid";

export function MobileWeekView({
  weekStart,
  guestTz,
  slotsByDay,
  busyBlocks,
  overlayOn,
  selectedStart,
  selectedDate,
  onSelectDate,
  onSelect,
}: {
  weekStart: Date;
  guestTz: string;
  slotsByDay: Record<string, GridSlot[]>;
  busyBlocks: GridBusy[];
  overlayOn: boolean;
  selectedStart: string | null;
  selectedDate: Date | null;
  onSelectDate: (d: Date) => void;
  onSelect: (iso: string) => void;
}) {
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  const stripRef = useRef<HTMLDivElement>(null);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const activeDate = selectedDate ?? findFirstAvailable(days, slotsByDay, today);

  useEffect(() => {
    if (!stripRef.current || !activeDate) return;
    const el = stripRef.current.querySelector<HTMLButtonElement>(
      `[data-date="${dayKey(activeDate)}"]`,
    );
    el?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [activeDate]);

  const activeKey = (activeDate ? dayKey(activeDate) : undefined);
  const activeSlots = activeKey ? slotsByDay[activeKey] ?? [] : [];

  const busyForDay = activeDate
    ? busyBlocks.filter((b) => {
        const bs = new Date(b.start);
        return (
          isSameDay(bs, activeDate) ||
          isSameDay(new Date(b.end), activeDate)
        );
      })
    : [];

  return (
    <div className="space-y-4">
      <div
        ref={stripRef}
        className="-mx-2 flex gap-1.5 overflow-x-auto px-2 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ scrollSnapType: "x mandatory" }}
      >
        {days.map((d) => {
          const key = dayKey(d);
          const slots = slotsByDay[key] ?? [];
          const past = d < today;
          const isActive = activeDate ? isSameDay(d, activeDate) : false;
          const isToday = isSameDay(d, today);
          const hasSlots = slots.length > 0 && !past;
          return (
            <button
              key={key}
              data-date={key}
              disabled={!hasSlots}
              onClick={() => onSelectDate(d)}
              style={{ scrollSnapAlign: "center" }}
              className={cn(
                "flex h-16 min-w-10 flex-1 flex-col items-center justify-center rounded-xl border text-center transition-all",
                isActive &&
                  "border-[#315CF6] bg-[#315CF6]/10 shadow-[0_0_0_4px_rgba(49,92,246,0.1)]",
                !isActive &&
                  hasSlots &&
                  "border-slate-200 bg-white hover:border-slate-300",
                !hasSlots &&
                  "border-slate-100 bg-slate-50 opacity-50",
              )}
            >
              <span
                className={cn(
                  "text-[10px] uppercase tracking-wider text-slate-500",
                  isActive && "text-[#315CF6]/70",
                )}
              >
                {formatInTimeZone(d, guestTz, "EEE")}
              </span>
              <span
                className={cn(
                  "mt-0.5 text-lg font-semibold tabular-nums",
                  isActive
                    ? "text-[#315CF6]"
                    : "text-slate-900",
                  isToday && !isActive && "text-[#315CF6]",
                )}
              >
                {formatInTimeZone(d, guestTz, "d")}
              </span>
              {hasSlots && !isActive && (
                <span className="mt-0.5 h-1 w-1 rounded-full bg-[#315CF6]" />
              )}
            </button>
          );
        })}
      </div>

      <div>
        {activeDate && (
          <p className="px-1 text-sm font-medium text-slate-700">
            {formatInTimeZone(activeDate, guestTz, "EEEE, MMMM d")}
          </p>
        )}
        <div className="mt-3 space-y-2">
          {activeSlots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
              No times available on this day.
            </div>
          ) : (
            activeSlots.map((s) => {
              const slotStart = new Date(s.start).getTime();
              const slotEnd = new Date(s.end).getTime();
              const conflict =
                overlayOn &&
                busyForDay.some(
                  (b) =>
                    slotStart < new Date(b.end).getTime() &&
                    slotEnd > new Date(b.start).getTime(),
                );
              const isSelected = selectedStart === s.start;
              const isMutual = overlayOn && !conflict;
              return (
                <button
                  key={s.start}
                  onClick={() => !conflict && onSelect(s.start)}
                  disabled={conflict}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-all",
                    s.priority === "IDEAL"
                      ? "border-[#315CF6]/30 bg-[#315CF6]/10 text-[#0F172A]"
                      : "border-slate-200 bg-white text-slate-800",
                    isMutual && "ring-1 ring-[#5B8CFF]/70",
                    isSelected &&
                      "border-[#315CF6] bg-[#315CF6]/15 text-[#0F172A] ring-2 ring-[#315CF6] shadow-[0_0_18px_-2px_rgba(49,92,246,0.45)]",
                    conflict && "cursor-not-allowed opacity-40 saturate-0",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="text-base font-medium tabular-nums"
                      style={{ fontFamily: "var(--font-geist-mono)" }}
                    >
                      {formatInTimeZone(new Date(s.start), guestTz, "h:mm a")}
                    </span>
                    {s.capacity && s.capacity > 1 && s.remainingSpots != null ? (
                      <span className="rounded-full bg-[#EEF4FF] px-2 py-0.5 text-xs font-semibold text-[#315CF6]">
                        {s.remainingSpots} spot
                        {s.remainingSpots === 1 ? "" : "s"} left
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        "rounded-md border px-1.5 py-0.5 text-[9px] uppercase tracking-wider opacity-80",
                        s.priority === "IDEAL"
                          ? "border-[#315CF6]/30 text-[#315CF6]"
                          : "border-slate-300 text-slate-500",
                        isSelected && "border-[#315CF6]/40",
                      )}
                    >
                      {s.priority === "IDEAL" ? "Ideal" : "Backup"}
                    </span>
                  </div>
                  {conflict ? (
                    <X className="h-4 w-4 opacity-60" />
                  ) : isSelected ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <span className="text-xs text-slate-400">
                      {formatInTimeZone(new Date(s.end), guestTz, "h:mm a")}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function findFirstAvailable(
  days: Date[],
  slotsByDay: Record<string, GridSlot[]>,
  today: Date,
): Date | null {
  for (const d of days) {
    if (d < today) continue;
    const key = dayKey(d);
    if ((slotsByDay[key] ?? []).length > 0) return d;
  }
  return days[0] ?? null;
}
