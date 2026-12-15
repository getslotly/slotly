// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createCheckoutSession } = await import("@/lib/stripe");

const fetchMock = vi.fn();

function sentBody(): URLSearchParams {
  const init = fetchMock.mock.calls[0][1] as RequestInit;
  return new URLSearchParams(String(init.body));
}

const args = {
  customerId: "cus_1",
  priceId: "price_1",
  successUrl: "https://example.com/ok",
  cancelUrl: "https://example.com/no",
  userId: "user_1",
};

describe("subscription checkout tax", () => {
  beforeEach(() => {
    vi.stubEnv("STRIPE_SECRET_KEY", ["sk", "test", "unit"].join("_"));
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "cs_1", url: "https://checkout" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("turns on Stripe Tax using the address saved before checkout, which Stripe's page can't change", async () => {
    await createCheckoutSession(args);
    const body = sentBody();
    expect(body.get("automatic_tax[enabled]")).toBe("true");
    expect(body.get("customer_update[address]")).toBe("never");
    expect(body.has("billing_address_collection")).toBe(false);
  });

  it("leaves tax out when STRIPE_AUTOMATIC_TAX is false", async () => {
    vi.stubEnv("STRIPE_AUTOMATIC_TAX", "false");
    await createCheckoutSession({ ...args, seats: { quantity: 3, maxSeats: 25 } });
    const body = sentBody();
    expect(body.has("automatic_tax[enabled]")).toBe(false);
    expect(body.has("tax_id_collection[enabled]")).toBe(false);
    expect(body.get("line_items[0][quantity]")).toBe("3");
  });
});
