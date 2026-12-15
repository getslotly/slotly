// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useMemo } from "react";
import { addMonths, startOfMonth, isSameDay, isBefore } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

export function DatePicker({
  monthAnchor,
  selectedDate,
  onMonthChange,
  onSelect,
  enabledDays,
}: {
  monthAnchor: Date;
  selectedDate: Date | null;
  onMonthChange: (d: Date) => void;
  onSelect: (d: Date) => void;
  enabledDays: Set<number>;
}) {
  const days = useMemo(() => buildMonthGrid(monthAnchor), [monthAnchor]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-medium">
          {monthAnchor.toLocaleString(undefined, {
            month: "long",
            year: "numeric",
          })}
        </h3>
        <div className="flex gap-1">
          <button
            onClick={() => onMonthChange(addMonths(monthAnchor, -1))}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => onMonthChange(addMonths(monthAnchor, 1))}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {WEEKDAYS.map((w, i) => (
          <div key={i} className="py-1">
            {w}
          </div>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((d, i) => {
          if (!d) return <div key={i} className="aspect-square" />;
          const past = isBefore(d, today);
          const allowedDow = enabledDays.has(d.getDay());
          const disabled = past || !allowedDow;
          const selected = selectedDate && isSameDay(d, selectedDate);
          const isToday = isSameDay(d, today);

          return (
            <button
              key={i}
              disabled={disabled}
              onClick={() => onSelect(d)}
              className={cn(
                "relative flex aspect-square items-center justify-center rounded-md text-sm transition-colors",
                disabled && "cursor-not-allowed text-muted-foreground/40",
                !disabled && !selected && "hover:bg-accent",
                selected && "bg-foreground text-background",
                !selected && isToday && "font-semibold underline underline-offset-4",
              )}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function buildMonthGrid(anchor: Date): (Date | null)[] {
  const first = startOfMonth(anchor);
  const startDow = first.getDay();
  const daysInMonth = new Date(
    anchor.getFullYear(),
    anchor.getMonth() + 1,
    0,
  ).getDate();
  const cells: (Date | null)[] = Array(startDow).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(new Date(anchor.getFullYear(), anchor.getMonth(), d));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
