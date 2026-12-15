// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { format } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

/** Calendar-date key ("2026-12-14") for a day column, from the date as the browser shows it. */
export function dayKey(day: Date): string {
  return format(day, "yyyy-MM-dd");
}

/**
 * Re-files slots under the date they fall on in the guest's time zone, which is what the booking
 * page's day columns show. The API files them by the host's date, which differs across time zones
 * (a Chicago host's Monday 6 PM is a Tokyo guest's Tuesday morning).
 */
export function groupSlotsByGuestDay<T extends { start: string }>(
  slotsByDay: Record<string, T[]>,
  guestTz: string,
): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const slots of Object.values(slotsByDay)) {
    for (const slot of slots) {
      const key = formatInTimeZone(new Date(slot.start), guestTz, "yyyy-MM-dd");
      (out[key] ??= []).push(slot);
    }
  }
  for (const slots of Object.values(out)) {
    slots.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  }
  return out;
}
