// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it } from "vitest";
import {
  parseHostDateParam,
  parseUtcDateParam,
  parseUtcDateTimeParam,
} from "@/lib/date-params";

describe("date param parsing", () => {
  it("treats blank values as omitted", () => {
    expect(parseUtcDateParam(null, "start")).toBeNull();
    expect(parseUtcDateParam("", "end")).toBeNull();
    expect(parseHostDateParam("   ", "start", "America/Chicago")).toBeNull();
  });

  it("parses UTC date-only params at day boundaries", () => {
    expect(parseUtcDateParam("2026-06-18", "start")).toEqual(
      new Date("2026-06-18T00:00:00.000Z"),
    );
    expect(parseUtcDateParam("2026-06-18", "end")).toEqual(
      new Date("2026-06-18T23:59:59.999Z"),
    );
  });

  it("parses host-local date params in the requested timezone", () => {
    expect(
      parseHostDateParam("2026-06-18", "start", "America/Chicago"),
    ).toEqual(new Date("2026-06-18T05:00:00.000Z"));
    expect(
      parseHostDateParam("2026-12-18", "start", "America/Chicago"),
    ).toEqual(new Date("2026-12-18T06:00:00.000Z"));
  });

  it("rejects malformed and impossible calendar dates", () => {
    expect(parseUtcDateParam("2026/06/18", "start")).toBe("invalid");
    expect(parseUtcDateParam("2026-02-31", "start")).toBe("invalid");
    expect(parseHostDateParam("2026-04-31", "end", "America/Chicago")).toBe(
      "invalid",
    );
  });

  it("parses UTC date-time export params while rejecting impossible date prefixes", () => {
    expect(parseUtcDateTimeParam("2026-06-18T14:30:00.000Z", "start")).toEqual(
      new Date("2026-06-18T14:30:00.000Z"),
    );
    expect(parseUtcDateTimeParam("2026-06-18", "end")).toEqual(
      new Date("2026-06-18T23:59:59.999Z"),
    );
    expect(parseUtcDateTimeParam("2026-02-31T14:30:00.000Z", "start")).toBe(
      "invalid",
    );
  });
});
