// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, describe, expect, it } from "vitest";
import { authorizeCron } from "./cron-auth";

// Long enough to pass the strength check; obviously not a real secret.
const SECRET = "unit-test-only-cron-secret-aaaaaaaaaaaaaaaa";
const original = process.env.CRON_SECRET;
afterEach(() => {
  process.env.CRON_SECRET = original;
});

function req(headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/workflows/reminders", { method: "POST", headers });
}

describe("authorizeCron", () => {
  it("fails closed when CRON_SECRET is unset", () => {
    delete process.env.CRON_SECRET;
    expect(authorizeCron(req({ authorization: "Bearer anything" }))?.status).toBe(503);
  });

  it("fails closed on a placeholder or short secret", () => {
    process.env.CRON_SECRET = "replace-with-a-long-random-string-0123456789";
    expect(authorizeCron(req({ authorization: `Bearer ${process.env.CRON_SECRET}` }))?.status).toBe(503);
    process.env.CRON_SECRET = "short";
    expect(authorizeCron(req({ authorization: "Bearer short" }))?.status).toBe(503);
  });

  it("rejects a missing or wrong secret", () => {
    process.env.CRON_SECRET = SECRET;
    expect(authorizeCron(req())?.status).toBe(401);
    expect(authorizeCron(req({ authorization: "Bearer nope" }))?.status).toBe(401);
  });

  it("accepts the bearer header or x-cron-secret", () => {
    process.env.CRON_SECRET = SECRET;
    expect(authorizeCron(req({ authorization: `Bearer ${SECRET}` }))).toBeNull();
    expect(authorizeCron(req({ "x-cron-secret": SECRET }))).toBeNull();
  });
});
