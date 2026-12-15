// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { addDays, addMinutes, startOfDay } from "date-fns";
import { fromZonedTime } from "date-fns-tz";
export { subtractBusyBlocks } from "./busy-blocks";

export type MockBusyBlock = {
  start: Date;
  end: Date;
  title: string;
};

const BLOCKS_PER_DOW: Record<number, Array<{ start: number; end: number; title: string }>> = {
  1: [
    { start: 9 * 60, end: 9 * 60 + 30, title: "Standup" },
    { start: 12 * 60, end: 13 * 60, title: "Lunch hold" },
    { start: 15 * 60, end: 16 * 60, title: "1:1 with Priya" },
  ],
  2: [
    { start: 9 * 60, end: 9 * 60 + 30, title: "Standup" },
    { start: 11 * 60, end: 12 * 60, title: "Design review" },
    { start: 12 * 60, end: 13 * 60, title: "Lunch hold" },
  ],
  3: [
    { start: 9 * 60, end: 9 * 60 + 30, title: "Standup" },
    { start: 10 * 60, end: 11 * 60, title: "Eng sync" },
    { start: 12 * 60, end: 13 * 60, title: "Lunch hold" },
    { start: 14 * 60, end: 15 * 60, title: "Customer call" },
  ],
  4: [
    { start: 9 * 60, end: 9 * 60 + 30, title: "Standup" },
    { start: 12 * 60, end: 13 * 60, title: "Lunch hold" },
    { start: 16 * 60, end: 17 * 60, title: "Demo prep" },
  ],
  5: [
    { start: 12 * 60, end: 13 * 60, title: "Lunch hold" },
    { start: 13 * 60, end: 14 * 60, title: "Weekly review" },
  ],
};

export function generateMockGuestCalendar(
  weekStart: Date,
  guestTz: string,
): MockBusyBlock[] {
  const blocks: MockBusyBlock[] = [];
  for (let i = 0; i < 7; i++) {
    const dateInTz = startOfDay(addDays(weekStart, i));
    const dow = dateInTz.getDay();
    const dayBlocks = BLOCKS_PER_DOW[dow] ?? [];
    for (const b of dayBlocks) {
      const y = dateInTz.getFullYear();
      const m = String(dateInTz.getMonth() + 1).padStart(2, "0");
      const d = String(dateInTz.getDate()).padStart(2, "0");
      const sh = String(Math.floor(b.start / 60)).padStart(2, "0");
      const sm = String(b.start % 60).padStart(2, "0");
      const startUtc = fromZonedTime(`${y}-${m}-${d}T${sh}:${sm}:00`, guestTz);
      const endUtc = addMinutes(startUtc, b.end - b.start);
      blocks.push({ start: startUtc, end: endUtc, title: b.title });
    }
  }
  return blocks;
}
