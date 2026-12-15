// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useMemo } from "react";
import { addDays, format, isSameDay } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { cn } from "@/lib/utils";
import { dayKey } from "@/lib/slot-days";

export type GridSlot = {
  start: string;
  end: string;
  priority: "IDEAL" | "BACKUP";
  capacity?: number;
  remainingSpots?: number;
};

export type GridBusy = { start: string; end: string; title: string };

const HOUR_HEIGHT = 56;
const COL_MIN_HEIGHT = 14 * HOUR_HEIGHT;

export function WeekGrid({
  weekStart,
  guestTz,
  slotsByDay,
  busyBlocks,
  overlayOn,
  selectedStart,
  onSelect,
  startHour = 7,
  endHour = 21,
}: {
  weekStart: Date;
  guestTz: string;
  slotsByDay: Record<string, GridSlot[]>;
  busyBlocks: GridBusy[];
  overlayOn: boolean;
  selectedStart: string | null;
  onSelect: (iso: string) => void;
  startHour?: number;
  endHour?: number;
}) {
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  // Widen the default window so slots outside it (e.g. early mornings for a guest far
  // from the host's time zone) are drawn inside the grid instead of above or below it.
  const [gridStart, gridEnd] = useMemo(() => {
    let lo = startHour;
    let hi = endHour;
    for (const list of Object.values(slotsByDay)) {
      for (const s of list) {
        const startMin = minutesOfDay(new Date(s.start), guestTz);
        const endMin = minutesOfDay(new Date(s.end), guestTz);
        lo = Math.min(lo, Math.floor(startMin / 60));
        hi = Math.max(hi, Math.ceil((endMin <= startMin ? 24 * 60 : endMin) / 60));
      }
    }
    return [Math.max(0, lo), Math.min(24, hi)];
  }, [slotsByDay, guestTz, startHour, endHour]);

  const hours = useMemo(
    () => Array.from({ length: gridEnd - gridStart }, (_, i) => gridStart + i),
    [gridStart, gridEnd],
  );

  const totalHeight = (gridEnd - gridStart) * HOUR_HEIGHT;

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="grid min-w-[640px] grid-cols-[64px_repeat(7,minmax(0,1fr))]">
        <div className="border-b border-r border-slate-200 bg-slate-50/60 px-2 py-3 text-[10px] uppercase tracking-wider text-slate-500">
          {guestTz.split("/").slice(-1)[0]?.replace("_", " ")}
        </div>
        {days.map((d) => {
          const isToday = isSameDay(d, new Date());
          return (
            <div
              key={d.toISOString()}
              className="border-b border-l border-slate-200 px-3 py-3 text-left"
            >
              <p className="text-[10px] uppercase tracking-wider text-slate-500">
                {format(d, "EEE")}
              </p>
              <p
                className={cn(
                  "mt-0.5 text-lg font-semibold tabular-nums",
                  isToday
                    ? "text-[#315CF6]"
                    : "text-slate-900",
                )}
              >
                {format(d, "d")}
              </p>
            </div>
          );
        })}

        <div
          className="relative border-r border-slate-200"
          style={{ height: Math.max(totalHeight, COL_MIN_HEIGHT) }}
        >
          {hours.map((h, idx) => (
            <div
              key={h}
              className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums text-slate-400"
              style={{ top: idx * HOUR_HEIGHT, fontFamily: "var(--font-geist-mono)" }}
            >
              {formatHour(h)}
            </div>
          ))}
        </div>

        {days.map((d) => {
          const key = dayKey(d);
          const slots = slotsByDay[key] ?? [];
          const busyForDay = busyBlocks.filter((b) => {
            return (
              formatInTimeZone(new Date(b.start), guestTz, "yyyy-MM-dd") === key ||
              formatInTimeZone(new Date(b.end), guestTz, "yyyy-MM-dd") === key
            );
          });

          return (
            <DayColumn
              key={key}
              dayKey={key}
              date={d}
              guestTz={guestTz}
              slots={slots}
              busy={busyForDay}
              overlayOn={overlayOn}
              selectedStart={selectedStart}
              onSelect={onSelect}
              startHour={gridStart}
              endHour={gridEnd}
            />
          );
        })}
      </div>
    </div>
  );
}

function DayColumn({
  date,
  guestTz,
  slots,
  busy,
  overlayOn,
  selectedStart,
  onSelect,
  startHour,
  endHour,
}: {
  dayKey: string;
  date: Date;
  guestTz: string;
  slots: GridSlot[];
  busy: GridBusy[];
  overlayOn: boolean;
  selectedStart: string | null;
  onSelect: (iso: string) => void;
  startHour: number;
  endHour: number;
}) {
  const totalHeight = (endHour - startHour) * HOUR_HEIGHT;

  function minutesFromTop(d: Date) {
    return minutesOfDay(d, guestTz) - startHour * 60;
  }

  function pxOffset(d: Date) {
    return (minutesFromTop(d) / 60) * HOUR_HEIGHT;
  }

  const sortedSlots = [...slots].sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
  );

  const conflictKeys = new Set<string>();
  if (overlayOn) {
    for (const s of slots) {
      const ss = new Date(s.start).getTime();
      const se = new Date(s.end).getTime();
      const hit = busy.some(
        (b) =>
          ss < new Date(b.end).getTime() && se > new Date(b.start).getTime(),
      );
      if (hit) conflictKeys.add(s.start);
    }
  }

  return (
    <div
      className="relative border-l border-slate-200"
      style={{ height: totalHeight }}
    >
      {Array.from({ length: endHour - startHour }).map((_, i) => (
        <div
          key={i}
          className="absolute left-0 right-0 border-t border-slate-100"
          style={{ top: i * HOUR_HEIGHT }}
        />
      ))}

      {sortedSlots.map((s, i) => {
        const startDate = new Date(s.start);
        const top = pxOffset(startDate);
        // When slots start more often than they last (15-minute interval, 30-minute meeting),
        // draw each one only until the next slot starts so buttons don't stack on each other.
        const endMs = Math.min(
          new Date(s.end).getTime(),
          sortedSlots[i + 1] ? new Date(sortedSlots[i + 1].start).getTime() : Infinity,
        );
        const height = Math.max(
          ((endMs - startDate.getTime()) / 60_000 / 60) * HOUR_HEIGHT - 2,
          14,
        );
        const isSelected = selectedStart === s.start;
        const isConflict = conflictKeys.has(s.start);
        const isMutual = overlayOn && !isConflict;

        const base =
          s.priority === "IDEAL"
            ? "border-[#315CF6]/40 bg-[#315CF6]/10 hover:bg-[#315CF6]/15 text-[#0F172A]"
            : "border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700";

        return (
          <button
            key={s.start}
            onClick={() => !isConflict && onSelect(s.start)}
            disabled={isConflict}
            className={cn(
              "absolute left-1 right-1 rounded-md border px-1.5 text-left text-[10px] font-medium leading-tight transition-all",
              base,
              isMutual && "ring-1 ring-[#5B8CFF]/70 shadow-[0_0_14px_-4px_rgba(91,140,255,0.6)]",
              isConflict && "cursor-not-allowed opacity-40 saturate-0",
              isSelected &&
                "bg-[#315CF6]/15 text-[#0F172A] ring-2 ring-[#315CF6] shadow-[0_0_18px_-2px_rgba(49,92,246,0.55)]",
            )}
            style={{ top, height, fontFamily: "var(--font-geist-mono)" }}
          >
            <span className="block truncate tabular-nums">
              {formatInTimeZone(new Date(s.start), guestTz, "h:mm a")}
            </span>
            {s.capacity && s.capacity > 1 && s.remainingSpots != null ? (
              <span className="mt-0.5 block truncate text-[9px] font-semibold text-[#315CF6]">
                {s.remainingSpots} spot{s.remainingSpots === 1 ? "" : "s"}
              </span>
            ) : null}
          </button>
        );
      })}

      {overlayOn &&
        busy.map((b, i) => {
          const top = Math.max(pxOffset(new Date(b.start)), 0);
          const bottom = Math.min(pxOffset(new Date(b.end)), totalHeight);
          if (bottom <= top) return null;
          const height = Math.max(bottom - top, 16);
          return (
            <div
              key={i}
              className="pointer-events-none absolute left-0 right-0 overflow-hidden rounded-sm border border-[#5B8CFF]/40 bg-[repeating-linear-gradient(135deg,rgba(91,140,255,0.22)_0px,rgba(91,140,255,0.22)_6px,transparent_6px,transparent_12px)]"
              style={{ top, height }}
            >
              <span className="absolute left-1 top-0.5 text-[9px] font-medium tracking-tight text-[#315CF6]">
                {b.title}
              </span>
            </div>
          );
        })}
    </div>
  );
}

/** Minutes since midnight of `d` in time zone `tz`. */
function minutesOfDay(d: Date, tz: string) {
  return Number(formatInTimeZone(d, tz, "H")) * 60 + Number(formatInTimeZone(d, tz, "m"));
}

function formatHour(h: number) {
  if (h === 0) return "12a";
  if (h === 12) return "12p";
  return h < 12 ? `${h}a` : `${h - 12}p`;
}
