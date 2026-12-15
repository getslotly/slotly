// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it } from "vitest";
import { computeAvailableSlots, rankSlots, hasConflict } from "./availability";
import { generateMockGuestCalendar, subtractBusyBlocks } from "./mock-guest-calendar";

const HOST_TZ = "America/Los_Angeles";

function ymd(date: string) {
  return new Date(date + "T12:00:00Z");
}

describe("computeAvailableSlots", () => {
  it("returns no slots when no availability exists for that weekday", () => {
    const out = computeAvailableSlots({
      date: ymd("2026-06-07"),
      hostTz: HOST_TZ,
      duration: 30,
      availability: [
        { dayOfWeek: 1, startTime: 9 * 60, endTime: 17 * 60, priority: "IDEAL" },
      ],
      bookings: [],
      now: ymd("2026-06-01"),
    });
    expect(out).toEqual([]);
  });

  it("respects existing bookings", () => {
    const date = ymd("2026-06-08");
    const slots = computeAvailableSlots({
      date,
      hostTz: HOST_TZ,
      duration: 30,
      availability: [
        { dayOfWeek: 1, startTime: 9 * 60, endTime: 11 * 60, priority: "IDEAL" },
      ],
      bookings: [
        {
          startTime: new Date("2026-06-08T16:30:00Z"),
          endTime: new Date("2026-06-08T17:30:00Z"),
        },
      ],
      now: ymd("2026-06-01"),
    });
    const isoStarts = slots.map((s) => s.start.toISOString());
    expect(isoStarts).not.toContain("2026-06-08T16:30:00.000Z");
    expect(isoStarts).not.toContain("2026-06-08T17:00:00.000Z");
    expect(isoStarts).toContain("2026-06-08T16:00:00.000Z");
  });

  it("tags priority and prefers IDEAL when windows overlap", () => {
    const date = ymd("2026-06-08");
    const slots = computeAvailableSlots({
      date,
      hostTz: HOST_TZ,
      duration: 30,
      availability: [
        { dayOfWeek: 1, startTime: 9 * 60, endTime: 12 * 60, priority: "BACKUP" },
        { dayOfWeek: 1, startTime: 10 * 60, endTime: 11 * 60, priority: "IDEAL" },
      ],
      bookings: [],
      now: ymd("2026-06-01"),
    });
    const at10 = slots.find(
      (s) => s.start.toISOString() === "2026-06-08T17:00:00.000Z",
    );
    const at9 = slots.find(
      (s) => s.start.toISOString() === "2026-06-08T16:00:00.000Z",
    );
    expect(at10?.priority).toBe("IDEAL");
    expect(at9?.priority).toBe("BACKUP");
  });

  it("only shows slots inside an availability rule date range", () => {
    const availability = [
      {
        dayOfWeek: 1,
        startTime: 9 * 60,
        endTime: 10 * 60,
        priority: "IDEAL" as const,
        activeFrom: "2026-06-08",
        activeUntil: "2026-06-22",
      },
    ];

    expect(
      computeAvailableSlots({
        date: ymd("2026-06-01"),
        hostTz: HOST_TZ,
        duration: 30,
        availability,
        bookings: [],
        now: ymd("2026-05-01"),
      }),
    ).toEqual([]);

    expect(
      computeAvailableSlots({
        date: ymd("2026-06-08"),
        hostTz: HOST_TZ,
        duration: 30,
        availability,
        bookings: [],
        now: ymd("2026-05-01"),
      }),
    ).toHaveLength(3);

    expect(
      computeAvailableSlots({
        date: ymd("2026-06-29"),
        hostTz: HOST_TZ,
        duration: 30,
        availability,
        bookings: [],
        now: ymd("2026-05-01"),
      }),
    ).toEqual([]);
  });
});

describe("rankSlots", () => {
  it("puts IDEAL ahead of BACKUP, then chronological", () => {
    const slots = [
      { start: new Date("2026-06-08T20:00:00Z"), end: new Date(), priority: "BACKUP" as const },
      { start: new Date("2026-06-08T17:00:00Z"), end: new Date(), priority: "IDEAL" as const },
      { start: new Date("2026-06-08T16:00:00Z"), end: new Date(), priority: "BACKUP" as const },
      { start: new Date("2026-06-08T18:00:00Z"), end: new Date(), priority: "IDEAL" as const },
    ];
    const ranked = rankSlots(slots);
    expect(ranked.map((s) => s.priority)).toEqual([
      "IDEAL",
      "IDEAL",
      "BACKUP",
      "BACKUP",
    ]);
    expect(ranked[0].start.toISOString()).toBe("2026-06-08T17:00:00.000Z");
    expect(ranked[2].start.toISOString()).toBe("2026-06-08T16:00:00.000Z");
  });
});

describe("hasConflict", () => {
  it("detects exact and partial overlaps", () => {
    const existing = [
      {
        startTime: new Date("2026-06-08T17:00:00Z"),
        endTime: new Date("2026-06-08T17:30:00Z"),
      },
    ];
    expect(
      hasConflict(
        {
          start: new Date("2026-06-08T17:15:00Z"),
          end: new Date("2026-06-08T17:45:00Z"),
        },
        existing,
      ),
    ).toBe(true);
    expect(
      hasConflict(
        {
          start: new Date("2026-06-08T17:30:00Z"),
          end: new Date("2026-06-08T18:00:00Z"),
        },
        existing,
      ),
    ).toBe(false);
  });
});

describe("smart-overlay across DST transitions", () => {
  it("hides slots that conflict with guest busy blocks on the DST spring-forward day", () => {
    const date = ymd("2026-03-08");
    const hostSlots = computeAvailableSlots({
      date,
      hostTz: HOST_TZ,
      duration: 30,
      availability: [
        { dayOfWeek: 0, startTime: 9 * 60, endTime: 17 * 60, priority: "IDEAL" },
      ],
      bookings: [],
      now: ymd("2026-03-01"),
    });
    expect(hostSlots.length).toBeGreaterThan(0);

    const guestTz = "America/New_York";
    const weekStart = new Date("2026-03-08T00:00:00Z");
    const busy = generateMockGuestCalendar(weekStart, guestTz);

    const { mutual, conflict } = subtractBusyBlocks(
      hostSlots.map((s) => ({ start: s.start, end: s.end, priority: s.priority })),
      busy,
    );

    expect(mutual.length + conflict.length).toBe(hostSlots.length);

    for (const slot of mutual) {
      for (const b of busy) {
        const overlaps =
          slot.start.getTime() < b.end.getTime() &&
          slot.end.getTime() > b.start.getTime();
        expect(overlaps).toBe(false);
      }
    }
  });

  it("hides slots that conflict on the DST fall-back day (host LA, guest London)", () => {
    const date = ymd("2026-11-01");
    const hostSlots = computeAvailableSlots({
      date,
      hostTz: HOST_TZ,
      duration: 30,
      availability: [
        { dayOfWeek: 0, startTime: 9 * 60, endTime: 17 * 60, priority: "IDEAL" },
      ],
      bookings: [],
      now: ymd("2026-10-01"),
    });

    const guestTz = "Europe/London";
    const weekStart = new Date("2026-11-01T00:00:00Z");
    const busy = generateMockGuestCalendar(weekStart, guestTz);

    const { mutual } = subtractBusyBlocks(
      hostSlots.map((s) => ({ start: s.start, end: s.end, priority: s.priority })),
      busy,
    );

    for (const slot of mutual) {
      for (const b of busy) {
        const overlaps =
          slot.start.getTime() < b.end.getTime() &&
          slot.end.getTime() > b.start.getTime();
        expect(overlaps).toBe(false);
      }
    }
  });
});
