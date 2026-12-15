// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC
import { afterEach, describe, expect, it, vi } from "vitest";
import { afterCancelUrl, createBillingPortalSession } from "@/lib/stripe";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function captureStripeBody() {
  vi.stubEnv("STRIPE_SECRET_KEY", "rk_test_portal_unit_test");
  const fetchMock = vi.fn(async () =>
    new Response(JSON.stringify({ url: "https://billing.stripe.com/p/session/x" }), { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return () => new URLSearchParams(String((fetchMock.mock.calls[0] as unknown[])[1] && ((fetchMock.mock.calls[0] as unknown[])[1] as RequestInit).body));
}

describe("billing portal cancel flow", () => {
  it("sends people back to Slotly after they confirm a cancellation", async () => {
    const body = captureStripeBody();
    await createBillingPortalSession({
      customerId: "cus_1",
      returnUrl: "https://getslotly.io/dashboard/settings",
      cancelSubscriptionId: "sub_1",
    });
    const sent = body();
    expect(sent.get("flow_data[type]")).toBe("subscription_cancel");
    expect(sent.get("flow_data[after_completion][type]")).toBe("redirect");
    expect(sent.get("flow_data[after_completion][redirect][return_url]")).toBe(
      "https://getslotly.io/dashboard/settings?billing=canceled",
    );
    expect(sent.get("return_url")).toBe("https://getslotly.io/dashboard/settings");
  });

  it("leaves the general Manage billing portal unchanged", async () => {
    const body = captureStripeBody();
    await createBillingPortalSession({
      customerId: "cus_1",
      returnUrl: "https://getslotly.io/dashboard/settings",
    });
    const sent = body();
    expect(sent.get("flow_data[type]")).toBeNull();
    expect(sent.get("flow_data[after_completion][type]")).toBeNull();
  });

  it("keeps existing query parameters", () => {
    expect(afterCancelUrl("https://x.test/a?tab=billing")).toBe("https://x.test/a?tab=billing&billing=canceled");
  });
});
