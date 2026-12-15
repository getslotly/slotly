// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { beforeEach, describe, expect, it, vi } from "vitest";

const resolveByToken = vi.fn();
vi.mock("@/lib/booking-approval", () => ({
  BookingApprovalError: class BookingApprovalError extends Error {},
  resolvePendingBookingApprovalByToken: (...args: unknown[]) => resolveByToken(...args),
}));
vi.mock("@/lib/route-rate-limit", () => ({ rateLimitOrResponse: async () => null }));

function post(fields: Record<string, string>) {
  const body = new URLSearchParams(fields);
  return new Request("http://localhost/api/booking-approvals", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
}

beforeEach(() => {
  resolveByToken.mockReset();
});

describe("booking approval from email", () => {
  it("has no GET handler that changes a booking: the email link opens a confirmation page", async () => {
    const route = await import("@/app/api/booking-approvals/route");
    expect("GET" in route).toBe(false);
  });

  it("approves only on POST, then sends the host to their bookings", async () => {
    const { POST } = await import("@/app/api/booking-approvals/route");
    const res = await POST(post({ token: "tok", action: "approve" }));
    expect(resolveByToken).toHaveBeenCalledWith({ token: "tok", action: "approve", reason: null });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("/dashboard/bookings?approval=");
  });

  it("declines with the email reason", async () => {
    const { POST } = await import("@/app/api/booking-approvals/route");
    await POST(post({ token: "tok", action: "decline" }));
    expect(resolveByToken).toHaveBeenCalledWith({
      token: "tok",
      action: "decline",
      reason: "Declined from email",
    });
  });

  it("ignores an unknown action or a missing token", async () => {
    const { POST } = await import("@/app/api/booking-approvals/route");
    const bad = await POST(post({ token: "tok", action: "delete" }));
    await POST(post({ action: "approve" }));
    expect(resolveByToken).not.toHaveBeenCalled();
    expect(bad.headers.get("location")).toContain("approval_error=");
  });
});
