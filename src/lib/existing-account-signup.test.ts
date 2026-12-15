// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({ default: () => null }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

const { isExistingAccountSignup } = await import("@/app/login/login-client");

describe("isExistingAccountSignup", () => {
  it("is true for Supabase's answer to an already-confirmed email (no identities, no session)", () => {
    expect(isExistingAccountSignup({ user: { identities: [] }, session: null })).toBe(true);
  });

  it("is false for a new sign-up waiting for its confirmation email", () => {
    expect(
      isExistingAccountSignup({ user: { identities: [{ provider: "email" }] }, session: null }),
    ).toBe(false);
  });

  it("is false when sign-up signs the user straight in", () => {
    expect(isExistingAccountSignup({ user: { identities: [] }, session: {} })).toBe(false);
  });

  it("is false when there is no user or identities are not reported", () => {
    expect(isExistingAccountSignup({ user: null, session: null })).toBe(false);
    expect(isExistingAccountSignup({ user: {}, session: null })).toBe(false);
    expect(isExistingAccountSignup({ user: { identities: null }, session: null })).toBe(false);
  });
});
