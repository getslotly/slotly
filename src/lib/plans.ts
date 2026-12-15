// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { UserPlan, UserRole } from "@prisma/client";

/**
 * Plans only apply on the hosted service (getslotly.io, NEXT_PUBLIC_HOSTED=true).
 * A self-hosted install includes every feature for every account. Read at call
 * time, not module load, so tests can switch it.
 */
export function isSelfHosted(): boolean {
  return process.env.NEXT_PUBLIC_HOSTED !== "true";
}

/** Super admins and self-hosted installs pass every plan check. */
function unlocked(user: { role: UserRole }): boolean {
  return isSelfHosted() || user.role === "SUPER_ADMIN";
}

export function canUseBranding(user: {
  plan: UserPlan;
  role: UserRole;
}): boolean {
  return unlocked(user) || user.plan === "PRO" || user.plan === "TEAM";
}

export function canUsePaidBookings(user: {
  plan: UserPlan;
  role: UserRole;
}): boolean {
  return unlocked(user) || user.plan === "PRO" || user.plan === "TEAM";
}

export function canUseCustomDomain(user: {
  plan: UserPlan;
  role: UserRole;
}): boolean {
  return unlocked(user) || user.plan === "PRO" || user.plan === "TEAM";
}

export function canUseAdvancedScheduling(user: {
  plan: UserPlan;
  role: UserRole;
}): boolean {
  return unlocked(user) || user.plan === "PRO" || user.plan === "TEAM";
}

export function canUseCalendarIntegrations(user: {
  plan: UserPlan;
  role: UserRole;
}): boolean {
  return unlocked(user) || user.plan === "PRO" || user.plan === "TEAM";
}

export function canUseDeveloperPlatform(user: {
  plan: UserPlan;
  role: UserRole;
}): boolean {
  return unlocked(user) || user.plan === "PRO" || user.plan === "TEAM";
}

export function canUseSso(user: {
  plan: UserPlan;
  role: UserRole;
}): boolean {
  // Off for everyone (no super-admin exception) until Enterprise SSO with domain verification exists.
  // This switch stays on self-hosted installs too: it is a safety control, not a plan limit.
  if (process.env.SSO_ENABLED !== "true") return false;
  return unlocked(user) || user.plan === "TEAM";
}

export function canUseScim(user: {
  plan: UserPlan;
  role: UserRole;
}): boolean {
  return unlocked(user) || user.plan === "TEAM";
}

/** Most seats one Team subscription can buy; larger organizations go to Enterprise. */
export const TEAM_MAX_SEATS = 25;

/** Clamp a requested seat count to 1..TEAM_MAX_SEATS. */
export function clampTeamSeats(value: unknown): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, TEAM_MAX_SEATS);
}

export function teamSeatLimit(user: {
  plan: UserPlan;
  role: UserRole;
  teamSeats?: number | null;
}): number {
  if (unlocked(user)) return Number.POSITIVE_INFINITY;
  // Paid Team: the seats bought. Team granted without a subscription (e.g. premium email domain): the plan maximum.
  if (user.plan === "TEAM") return user.teamSeats ? clampTeamSeats(user.teamSeats) : TEAM_MAX_SEATS;
  if (user.plan === "PRO") return 3;
  return 1;
}

export function teamSeatLimitLabel(user: {
  plan: UserPlan;
  role: UserRole;
  teamSeats?: number | null;
}): string {
  const limit = teamSeatLimit(user);
  return Number.isFinite(limit) ? String(limit) : "unlimited";
}

/**
 * Ranked (Ideal/Backup) availability is a Standard-and-up feature. Without it every
 * saved block or override is Ideal, so all open hours are offered equally.
 */
export function availabilityPriorityFor<P extends string>(
  user: { plan: UserPlan; role: UserRole },
  priority: P,
): P | "IDEAL" {
  return canUseAdvancedScheduling(user) ? priority : "IDEAL";
}
