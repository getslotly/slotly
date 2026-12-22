// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC
import { createHmac, timingSafeEqual } from "crypto";

// Stripe's official libraries default to a 5 minute timestamp tolerance.
const TOLERANCE_SECONDS = 300;

/**
 * Checks a Stripe-Signature header ("t=…,v1=…,v1=…"). While a signing secret is being
 * rolled, Stripe sends one v1 signature per active secret, so every v1 must be tried.
 */
export function verifyStripeSignature(rawBody: string, signatureHeader: string, secret: string) {
  let timestamp: string | undefined;
  const signatures: string[] = [];
  for (const part of signatureHeader.split(",")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === "t") timestamp = value;
    else if (key === "v1" && value) signatures.push(value);
  }
  if (!timestamp || signatures.length === 0) return false;

  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds) > TOLERANCE_SECONDS) return false;

  const expected = Buffer.from(
    createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex"),
    "hex",
  );
  return signatures.some((signature) => {
    const incoming = Buffer.from(signature, "hex");
    return incoming.length === expected.length && timingSafeEqual(expected, incoming);
  });
}
