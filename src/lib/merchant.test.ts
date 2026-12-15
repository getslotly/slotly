// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, describe, expect, it, vi } from "vitest";
import { merchant, merchantFooterLine, resolveMerchant } from "@/lib/merchant";
import { chargeAuthorization } from "@/lib/billing-trial";

const charge = { subtotalCents: 1000, taxCents: 0, totalCents: 1000 };

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("merchant", () => {
  it("names the hosted company only on the hosted deployment", () => {
    expect(resolveMerchant({ hosted: true }).name).toBe("AZR Tech-Solutions, LLC");
    expect(resolveMerchant({ hosted: false })).toEqual({ name: null, address: null, supportEmail: null });
  });

  it("uses a self-hoster's own details and ignores blank values", () => {
    const m = resolveMerchant({ hosted: false, name: " Acme Clinic ", address: "  ", supportEmail: "help@acme.test" });
    expect(m).toEqual({ name: "Acme Clinic", address: null, supportEmail: "help@acme.test" });
    expect(merchantFooterLine(m)).toBe("Acme Clinic • help@acme.test");
    expect(merchantFooterLine(resolveMerchant({ hosted: false }))).toBeNull();
  });

  it("never bills a self-hosted install's customers in the hosted company's name", () => {
    vi.stubEnv("NEXT_PUBLIC_HOSTED", "");
    expect(merchant().name).toBeNull();
    expect(chargeAuthorization(charge, null, "UTC")).toBe(
      "I authorize the operator of this site to charge US $10.00 starting today and monthly until I cancel, as described above.",
    );
    vi.stubEnv("BILLING_COMPANY_NAME", "Acme Clinic");
    expect(chargeAuthorization(charge, null, "UTC")).toContain("I authorize Acme Clinic to charge US $10.00");
  });
});
