// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { beforeEach, describe, expect, it, vi } from "vitest";

const processBookingReminders = vi.fn(async () => ({ sent: 0 }));
vi.mock("@/lib/workflows", () => ({ processBookingReminders: (...a: unknown[]) => processBookingReminders(...(a as [])) }));
vi.mock("@/lib/cron-auth", () => ({ authorizeCron: () => null }));

beforeEach(() => processBookingReminders.mockClear());

// The job runs every 10 minutes; a window longer than that keeps a late run from skipping bookings.
describe("reminder job window", () => {
  it("looks 15 minutes ahead when Vercel Cron calls it", async () => {
    const { GET } = await import("@/app/api/workflows/reminders/route");
    await GET(new Request("http://localhost/api/workflows/reminders"));
    expect(processBookingReminders).toHaveBeenCalledWith(expect.objectContaining({ windowMinutes: 15 }));
  });

  it("looks 15 minutes ahead for the README's cron line and the Docker scheduler (POST, no body)", async () => {
    const { POST } = await import("@/app/api/workflows/reminders/route");
    await POST(new Request("http://localhost/api/workflows/reminders", { method: "POST" }));
    expect(processBookingReminders).toHaveBeenCalledWith(expect.objectContaining({ windowMinutes: 15 }));
  });
});
