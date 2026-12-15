// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it } from "vitest";
import { computeAvailableSlots } from "./availability";
import { dayKey, groupSlotsByGuestDay } from "./slot-days";

describe("week view day placement", () => {
  // A Chicago host free Mondays 5-7 PM. 2026-12-14 is a Monday.
  const mondayEvening = [{ dayOfWeek: 1, startTime: 17 * 60, endTime: 19 * 60, priority: "IDEAL" as const }];

  it("anchoring a day at noon UTC gives the host's own date, so Monday's slots land on Monday", () => {
    const slots = computeAvailableSlots({
      date: new Date("2026-12-14T12:00:00Z"),
      hostTz: "America/Chicago",
      duration: 30,
      granularityMins: 30,
      availability: mondayEvening,
      bookings: [],
      now: new Date("2026-12-01T00:00:00Z"),
    });
    expect(slots[0]?.start.toISOString()).toBe("2026-12-14T23:00:00.000Z"); // Mon 5:00 PM in Chicago
  });

  it("midnight UTC is Sunday evening in Chicago, which is how the days came out one off", () => {
    const slots = computeAvailableSlots({
      date: new Date("2026-12-14T00:00:00Z"),
      hostTz: "America/Chicago",
      duration: 30,
      granularityMins: 30,
      availability: mondayEvening,
      bookings: [],
      now: new Date("2026-12-01T00:00:00Z"),
    });
    expect(slots).toEqual([]);
  });

  it("files slots under the guest's date, not the host's", () => {
    const byHostDay = {
      "2026-12-14": [
        { start: "2026-12-14T23:00:00.000Z" }, // Mon 5 PM Chicago = Tue 8 AM Tokyo
        { start: "2026-12-15T00:00:00.000Z" }, // Mon 6 PM Chicago = Tue 9 AM Tokyo
      ],
    };
    expect(Object.keys(groupSlotsByGuestDay(byHostDay, "America/Chicago"))).toEqual(["2026-12-14"]);
    expect(Object.keys(groupSlotsByGuestDay(byHostDay, "Asia/Tokyo"))).toEqual(["2026-12-15"]);
    expect(groupSlotsByGuestDay(byHostDay, "America/Chicago")["2026-12-14"]).toHaveLength(2);
  });

  it("names a column by the date shown, whatever the browser's offset from UTC", () => {
    expect(dayKey(new Date(2026, 11, 14))).toBe("2026-12-14");
  });
});
