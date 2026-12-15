// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  userFindFirst: vi.fn(),
  userUpdate: vi.fn(async (args: unknown) => args),
  subscriptionUpsert: vi.fn(async (args: unknown) => args),
  transaction: vi.fn(async (ops: unknown[]) => ops),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.userFindUnique, findFirst: mocks.userFindFirst, update: mocks.userUpdate, updateMany: vi.fn() },
    subscription: { upsert: mocks.subscriptionUpsert },
    booking: { update: vi.fn(), updateMany: vi.fn() },
    $transaction: mocks.transaction,
  },
}));

// Built at runtime so secret scanners do not mistake this test value for a real key.
const SECRET = ["whsec", "unit", "test", "value"].join("_");

function subscriptionEvent(quantity: number) {
  return JSON.stringify({
    type: "customer.subscription.updated",
    data: {
      object: {
        id: "sub_1",
        customer: "cus_1",
        status: "active",
        metadata: { userId: "u1" },
        items: { data: [{ price: { id: "price_team" }, quantity }] },
      },
    },
  });
}

function signed(body: string, secret = SECRET) {
  const t = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return new Request("https://getslotly.io/api/billing/webhook", {
    method: "POST",
    body,
    headers: { "stripe-signature": `t=${t},v1=${v1}` },
  });
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("STRIPE_TEAM_PRICE_ID", "price_team");
  vi.stubEnv("STRIPE_PRO_PRICE_ID", "price_pro");
  mocks.userFindUnique.mockResolvedValue({ id: "u1" });
});
afterEach(() => vi.unstubAllEnvs());

describe("billing webhook", () => {
  it("refuses every event when STRIPE_WEBHOOK_SECRET is not set, so nobody can fake a paid plan", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    const { POST } = await import("@/app/api/billing/webhook/route");
    const res = await POST(new Request("https://getslotly.io/api/billing/webhook", { method: "POST", body: subscriptionEvent(5) }));
    expect(res.status).toBe(503);
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it("refuses an event signed with the wrong secret", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
    const { POST } = await import("@/app/api/billing/webhook/route");
    const res = await POST(signed(subscriptionEvent(5), "whsec_wrong"));
    expect(res.status).toBe(400);
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it("records the Team seats bought from a signed subscription event", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
    const { POST } = await import("@/app/api/billing/webhook/route");
    const res = await POST(signed(subscriptionEvent(7)));
    expect(res.status).toBe(200);
    expect(mocks.userUpdate).toHaveBeenCalledWith({ where: { id: "u1" }, data: { plan: "TEAM", teamSeats: 7 } });
  });
});
