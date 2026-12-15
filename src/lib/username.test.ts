// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it } from "vitest";
import {
  handleVariants,
  isReservedUsername,
  signupHandleCandidates,
  validateUsername,
} from "@/lib/username";

describe("reserved handles", () => {
  it.each([
    // app routes and support words
    "support", "billing", "admin", "login", "status",
    // separators and case
    "Sup-port", "bill_ing", "log.in",
    // look-alike digits: 0→o, 1→l/i, 3→e, 4→a, 5→s, 7→t
    "supp0rt", "1ogin", "adm1n", "b1lling", "s3curity", "5upport", "s7atus", "p4ypal",
    // Slotly's own name anywhere
    "slotly", "getslotly", "slotly-support", "team-slotly", "sl0tly", "s1otly-hq",
    // brands, alone or with an impersonation word on either side
    "paypal", "google", "apple", "microsoft", "stripe", "amazon", "venmo", "zelle", "irs", "bank",
    "wellsfargo", "wells-fargo", "chase", "paypal-support", "support-paypal", "chase-secure",
    "amazon-refunds", "irs-payments", "bank-of-america", "capital-one-support", "amex",
    // prefixes
    "official", "official-anything", "verify", "verify-your-account", "verification-team",
    "secure", "secure-login", "secure-paypal", "account", "account-verify", "accounts-billing",
  ])("blocks %s", (handle) => {
    expect(isReservedUsername(handle)).toBe(true);
  });

  it.each([
    "maya", "jordan-lee", "anna1", "chase-smith", "chase-2", "apple-pie-bakery", "bankston",
    "secure-plumbing", "accounting-pros", "account-ant", "googly-eyes", "help-desk-hero",
    "new-york-dental", "support-2", "maya-3",
  ])("allows %s", (handle) => {
    expect(isReservedUsername(handle)).toBe(false);
  });

  it("explains a reserved handle when someone tries to change to it", () => {
    expect(validateUsername("PayPal-Support")).toEqual({ ok: false, reason: "That handle is reserved." });
    expect(validateUsername("secure-plumbing")).toEqual({ ok: true, username: "secure-plumbing" });
  });

  it("expands every digit look-alike", () => {
    expect(handleVariants("S-1.0")).toEqual(expect.arrayContaining(["s10", "slo", "sio"]));
  });
});

describe("sign-up handles", () => {
  it("uses the name when it is free", () => {
    expect(signupHandleCandidates("maya", "user-1234abcd")[0]).toBe("maya");
  });

  it("never offers a reserved handle and starts numbering at 2", () => {
    const candidates = signupHandleCandidates("support", "user-1234abcd");
    expect(candidates[0]).toBe("support-2");
    expect(candidates).not.toContain("support");
    expect(candidates.every((handle) => !isReservedUsername(handle))).toBe(true);
  });

  it("falls back to user-<id> when every numbered form is reserved", () => {
    expect(signupHandleCandidates("official-paypal", "user-1234abcd")).toEqual(["user-1234abcd"]);
  });

  it("ends with the fallback so collisions can still be resolved", () => {
    const candidates = signupHandleCandidates("maya", "user-1234abcd");
    expect(candidates.at(-1)).toBe("user-1234abcd");
    expect(candidates).toHaveLength(11);
  });
});
