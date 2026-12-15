// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

// Paid plans that collect a waitlist until Stripe billing is live.
export const WAITLIST_PLANS = ["standard", "team"] as const;
export type WaitlistPlan = (typeof WAITLIST_PLANS)[number];

export const WAITLIST_CTA = "Coming soon — join the waitlist";

export function waitlistPlan(value: string | null | undefined): WaitlistPlan {
  return value === "team" ? "team" : "standard";
}
