// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it } from "vitest";
import { bookingTokens, secureToken } from "@/lib/secure-token";

describe("secure tokens for booking and calendar-feed links", () => {
  it("encodes 32 random bytes as URL-safe base64", () => {
    const token = secureToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
  });

  it("never repeats", () => {
    const tokens = new Set(Array.from({ length: 1000 }, () => secureToken()));
    expect(tokens.size).toBe(1000);
  });

  it("gives each booking link its own token", () => {
    const { cancelToken, rescheduleToken, approvalToken } = bookingTokens();
    expect(new Set([cancelToken, rescheduleToken, approvalToken]).size).toBe(3);
    for (const token of [cancelToken, rescheduleToken, approvalToken]) {
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
  });
});
