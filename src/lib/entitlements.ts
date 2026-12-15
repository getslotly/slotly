// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { UserPlan } from "@prisma/client";

/**
 * Email domains whose users are automatically granted the Team plan.
 * Configure with PREMIUM_EMAIL_DOMAINS (comma-separated, e.g. "example.org,acme.com").
 * Empty by default.
 */
function premiumEmailDomains(): Set<string> {
  return new Set(
    (process.env.PREMIUM_EMAIL_DOMAINS ?? "")
      .split(",")
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function planForEmail(email: string): UserPlan {
  const domain = email.split("@")[1]?.toLowerCase();
  return domain && premiumEmailDomains().has(domain) ? "TEAM" : "FREE";
}

export function hasPremiumDomain(email: string): boolean {
  return planForEmail(email) !== "FREE";
}
