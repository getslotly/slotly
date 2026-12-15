// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { addMinutes } from "date-fns";
import { hostLocalToUtc, utcToHostLocal } from "@/lib/timezone";

export type Priority = "IDEAL" | "BACKUP";

export type AvailabilityWindow = {
  dayOfWeek: number;
  startTime: number;
  endTime: number;
  priority: Priority;
  activeFrom?: string | Date | null;
  activeUntil?: string | Date | null;
};

export type DateOverrideWindow = {
  date: string | Date;
  unavailable: boolean;
  startTime?: number | null;
  endTime?: number | null;
  priority: Priority;
};

export type BookedRange = {
  startTime: Date;
  endTime: Date;
};

export type Slot = { start: Date; end: Date; priority: Priority };

export type SlotComputeInput = {
  date: Date;
  hostTz: string;
  duration: number;
  bufferMins?: number;
  availability: AvailabilityWindow[];
  dateOverrides?: DateOverrideWindow[];
  bookings: BookedRange[];
  granularityMins?: number;
  now?: Date;
};

export function computeAvailableSlots(input: SlotComputeInput): Slot[] {
  const {
    date,
    hostTz,
    duration,
    bufferMins = 0,
    availability,
    dateOverrides = [],
    bookings,
    granularityMins = 15,
    now = new Date(),
  } = input;

  const hostLocal = utcToHostLocal(date, hostTz);
  const dow = hostLocal.getDay();

  const dateAtMidnightHost = new Date(
    hostLocal.getFullYear(),
    hostLocal.getMonth(),
    hostLocal.getDate(),
  );
  const hostDateKey = toDateKey(dateAtMidnightHost);
  const override = dateOverrides.find(
    (item) => normalizeDateKey(item.date) === hostDateKey,
  );
  if (override?.unavailable) return [];

  const dayWindows =
    override && override.startTime != null && override.endTime != null
      ? [
          {
            dayOfWeek: dow,
            startTime: override.startTime,
            endTime: override.endTime,
            priority: override.priority,
          },
        ]
      : availability.filter(
          (a) => a.dayOfWeek === dow && isWindowActiveOn(a, hostDateKey),
        );
  if (dayWindows.length === 0) return [];

  const seen = new Map<number, Slot>();

  for (const window of dayWindows) {
    for (
      let mins = window.startTime;
      mins + duration <= window.endTime;
      mins += granularityMins
    ) {
      const startUtc = hostLocalToUtc(dateAtMidnightHost, mins, hostTz);
      const endUtc = addMinutes(startUtc, duration);

      if (startUtc.getTime() <= now.getTime()) continue;

      const overlaps = bookings.some((b) => {
        const bStart = b.startTime.getTime() - bufferMins * 60_000;
        const bEnd = b.endTime.getTime() + bufferMins * 60_000;
        return startUtc.getTime() < bEnd && endUtc.getTime() > bStart;
      });
      if (overlaps) continue;

      const key = startUtc.getTime();
      const existing = seen.get(key);
      if (!existing || (existing.priority === "BACKUP" && window.priority === "IDEAL")) {
        seen.set(key, { start: startUtc, end: endUtc, priority: window.priority });
      }
    }
  }

  return Array.from(seen.values()).sort(
    (a, b) => a.start.getTime() - b.start.getTime(),
  );
}

export function rankSlots(slots: Slot[]): Slot[] {
  return [...slots].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority === "IDEAL" ? -1 : 1;
    return a.start.getTime() - b.start.getTime();
  });
}

export function hasConflict(
  proposed: { start: Date; end: Date },
  bookings: BookedRange[],
  bufferMins = 0,
): boolean {
  return bookings.some((b) => {
    const bStart = b.startTime.getTime() - bufferMins * 60_000;
    const bEnd = b.endTime.getTime() + bufferMins * 60_000;
    return proposed.start.getTime() < bEnd && proposed.end.getTime() > bStart;
  });
}

function isWindowActiveOn(window: AvailabilityWindow, dateKey: string) {
  const from = normalizeDateKey(window.activeFrom);
  const until = normalizeDateKey(window.activeUntil);
  if (from && dateKey < from) return false;
  if (until && dateKey > until) return false;
  return true;
}

function normalizeDateKey(value: string | Date | null | undefined) {
  if (!value) return null;
  if (value instanceof Date) return toDateKey(value);
  return value.slice(0, 10);
}

function toDateKey(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
