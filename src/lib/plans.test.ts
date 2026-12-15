// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it, vi } from "vitest";
import {
  canUseAdvancedScheduling,
  canUseBranding,
  canUseCalendarIntegrations,
  canUseCustomDomain,
  canUseDeveloperPlatform,
  canUsePaidBookings,
  canUseScim,
  canUseSso,
  clampTeamSeats,
  teamSeatLimit,
} from "./plans";

const freeUser = { plan: "FREE" as const, role: "USER" as const };
const proUser = { plan: "PRO" as const, role: "USER" as const };
const teamUser = { plan: "TEAM" as const, role: "USER" as const };
const superAdmin = { plan: "FREE" as const, role: "SUPER_ADMIN" as const };

describe("plan gates", () => {
  it("keeps paid solo features behind Standard, Team, or super admin access", () => {
    const paidGates = [
      canUseAdvancedScheduling,
      canUseBranding,
      canUseCalendarIntegrations,
      canUseCustomDomain,
      canUseDeveloperPlatform,
      canUsePaidBookings,
    ];

    for (const gate of paidGates) {
      expect(gate(freeUser)).toBe(false);
      expect(gate(proUser)).toBe(true);
      expect(gate(teamUser)).toBe(true);
      expect(gate(superAdmin)).toBe(true);
    }
  });

  it("keeps SSO off for everyone, super admins included, unless SSO_ENABLED is set", () => {
    vi.stubEnv("SSO_ENABLED", "");
    for (const user of [freeUser, proUser, teamUser, superAdmin]) expect(canUseSso(user)).toBe(false);
    vi.unstubAllEnvs();
  });

  it("limits SSO and SCIM to Team or super admin access", () => {
    vi.stubEnv("SSO_ENABLED", "true");
    expect(canUseSso(freeUser)).toBe(false);
    expect(canUseSso(proUser)).toBe(false);
    expect(canUseSso(teamUser)).toBe(true);
    expect(canUseSso(superAdmin)).toBe(true);
    vi.unstubAllEnvs();

    expect(canUseScim(freeUser)).toBe(false);
    expect(canUseScim(proUser)).toBe(false);
    expect(canUseScim(teamUser)).toBe(true);
    expect(canUseScim(superAdmin)).toBe(true);
  });

  it("keeps team seat limits aligned to the active plan", () => {
    expect(teamSeatLimit(freeUser)).toBe(1);
    expect(teamSeatLimit(proUser)).toBe(3);
    expect(teamSeatLimit(teamUser)).toBe(25);
    expect(teamSeatLimit(superAdmin)).toBe(Number.POSITIVE_INFINITY);
  });

  it("limits a paid Team account to the seats it bought, and a granted Team account to 25", () => {
    expect(teamSeatLimit({ ...teamUser, teamSeats: 4 })).toBe(4);
    expect(teamSeatLimit({ ...teamUser, teamSeats: null })).toBe(25);
    expect(teamSeatLimit({ ...teamUser, teamSeats: 999 })).toBe(25);
    expect(teamSeatLimit({ ...proUser, teamSeats: 10 })).toBe(3);
    expect(teamSeatLimit({ ...freeUser, teamSeats: 10 })).toBe(1);
  });

  it("clamps requested seat counts to 1..25", () => {
    expect(clampTeamSeats("7")).toBe(7);
    expect(clampTeamSeats(0)).toBe(1);
    expect(clampTeamSeats(-3)).toBe(1);
    expect(clampTeamSeats("abc")).toBe(1);
    expect(clampTeamSeats(2.9)).toBe(2);
    expect(clampTeamSeats(500)).toBe(25);
  });
});
