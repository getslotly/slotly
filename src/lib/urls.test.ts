// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it } from "vitest";
import { isPublicBookingPath } from "./urls";

describe("booking-domain public paths", () => {
  it("allows public booking, team booking, embed, slots, and booking API paths", () => {
    expect(isPublicBookingPath("/alex")).toBe(true);
    expect(isPublicBookingPath("/alex/intro-call")).toBe(true);
    expect(isPublicBookingPath("/team/sales/demo")).toBe(true);
    expect(isPublicBookingPath("/embed/alex/intro-call")).toBe(true);
    expect(isPublicBookingPath("/api/slots/week")).toBe(true);
    expect(isPublicBookingPath("/api/team-bookings")).toBe(true);
    expect(isPublicBookingPath("/booking/success")).toBe(true);
    expect(isPublicBookingPath("/api/mobile/me")).toBe(true);
    expect(isPublicBookingPath("/api/mobile/bookings/abc/cancel")).toBe(true);
  });

  it("blocks private app and asset paths on the booking domain", () => {
    expect(isPublicBookingPath("/dashboard")).toBe(false);
    expect(isPublicBookingPath("/login")).toBe(false);
    expect(isPublicBookingPath("/api/account/export")).toBe(false);
    expect(isPublicBookingPath("/api/mobilex")).toBe(false);
    expect(isPublicBookingPath("/_next/static/app.js")).toBe(false);
    expect(isPublicBookingPath("/favicon.ico")).toBe(false);
  });
});
