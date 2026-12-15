// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, describe, expect, it, vi } from "vitest";

const processTrialReminders = vi.hoisted(() => vi.fn(async () => ({ sent: 0 })));
vi.mock("@/lib/billing-emails", () => ({ processTrialReminders }));

import { GET, POST } from "./route";

const SECRET = "unit-test-only-cron-secret-aaaaaaaaaaaaaaaa";
const original = process.env.CRON_SECRET;
afterEach(() => {
  process.env.CRON_SECRET = original;
  processTrialReminders.mockClear();
});

const req = (headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/workflows/billing-reminders", { method: "POST", headers });

describe("POST /api/workflows/billing-reminders", () => {
  it("fails closed when CRON_SECRET is unset, for GET and POST", async () => {
    delete process.env.CRON_SECRET;
    expect((await GET(req())).status).toBe(503);
    expect((await POST(req())).status).toBe(503);
    expect(processTrialReminders).not.toHaveBeenCalled();
  });

  it("rejects a wrong secret and runs with the right one", async () => {
    process.env.CRON_SECRET = SECRET;
    expect((await POST(req({ authorization: "Bearer nope" }))).status).toBe(401);
    expect(processTrialReminders).not.toHaveBeenCalled();
    expect((await POST(req({ authorization: `Bearer ${SECRET}` }))).status).toBe(200);
    expect(processTrialReminders).toHaveBeenCalledTimes(1);
  });
});
