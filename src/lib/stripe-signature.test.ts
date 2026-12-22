// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC
import { createHmac } from "crypto";
import { describe, expect, it } from "vitest";
import { verifyStripeSignature } from "@/lib/stripe-signature";

const body = '{"id":"evt_test","type":"customer.subscription.created"}';
const nowSeconds = () => Math.floor(Date.now() / 1000);
const t = String(nowSeconds());
const sign = (secret: string, timestamp = t) =>
  createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
const NEW = "whsec_new_secret_for_tests";
const OLD = "whsec_old_secret_for_tests";

describe("verifyStripeSignature", () => {
  it("accepts a single matching signature", () => {
    expect(verifyStripeSignature(body, `t=${t},v1=${sign(NEW)}`, NEW)).toBe(true);
  });

  it("accepts either signature while a secret is being rolled, in any order", () => {
    const header = `t=${t},v1=${sign(NEW)},v1=${sign(OLD)}`;
    expect(verifyStripeSignature(body, header, NEW)).toBe(true);
    expect(verifyStripeSignature(body, header, OLD)).toBe(true);
    expect(verifyStripeSignature(body, `t=${t},v1=${sign(OLD)},v1=${sign(NEW)}`, NEW)).toBe(true);
  });

  it("rejects a signature older than 5 minutes", () => {
    const oldT = String(nowSeconds() - 301);
    expect(verifyStripeSignature(body, `t=${oldT},v1=${sign(NEW, oldT)}`, NEW)).toBe(false);
  });

  it("rejects a wrong secret, a changed body, and malformed headers", () => {
    const header = `t=${t},v1=${sign(NEW)},v1=${sign(OLD)}`;
    expect(verifyStripeSignature(body, header, "whsec_someone_else")).toBe(false);
    expect(verifyStripeSignature(body + " ", header, NEW)).toBe(false);
    expect(verifyStripeSignature(body, `v1=${sign(NEW)}`, NEW)).toBe(false);
    expect(verifyStripeSignature(body, `t=${t}`, NEW)).toBe(false);
    expect(verifyStripeSignature(body, `t=${t},v1=zz`, NEW)).toBe(false);
    expect(verifyStripeSignature(body, `t=abc,v1=${sign(NEW, "abc")}`, NEW)).toBe(false);
  });
});
