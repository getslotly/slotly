// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { secureToken } from "@/lib/secure-token";
import type { UserPlan, UserRole } from "@prisma/client";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { planForEmail } from "@/lib/entitlements";
import { slugify } from "@/lib/utils";
import { signupHandleCandidates } from "@/lib/username";
import { claimPendingInvitesForUser } from "@/lib/invites";
import { cookies } from "next/headers";
import { SIGNUP_TZ_COOKIE, isValidTimezone } from "@/lib/timezone";

export class ForbiddenError extends Error {
  constructor(message = "FORBIDDEN") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function hasRole(role: UserRole, atLeast: UserRole): boolean {
  const ladder: UserRole[] = ["USER", "ADMIN", "SUPER_ADMIN"];
  return ladder.indexOf(role) >= ladder.indexOf(atLeast);
}

export async function requireSuperAdmin() {
  const user = await requireUser();
  if (user.role !== "SUPER_ADMIN") {
    throw new ForbiddenError();
  }
  return user;
}

export async function getSessionUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function requireUser() {
  const authUser = await getSessionUser();
  if (!authUser) throw new Error("UNAUTHORIZED");

  return getOrCreateUserFromAuthUser(authUser);
}

/**
 * The plan an account's email domain grants (e.g. a customer's domain on Team), or FREE. Only for a confirmed
 * address (clicked confirmation link, or Google's verified email), so typing someone else's domain at sign-up
 * gets nothing, even if email confirmation were turned off in Supabase. Never for SSO-created accounts:
 * an SSO setup isn't proof of owning the domain.
 */
export function emailDomainPlan(authUser: Pick<SupabaseUser, "email" | "email_confirmed_at" | "app_metadata">): UserPlan {
  if (!authUser.email || !authUser.email_confirmed_at) return "FREE";
  if (authUser.app_metadata?.sso_domain) return "FREE";
  return planForEmail(authUser.email);
}

export async function getOrCreateUserFromAuthUser(authUser: SupabaseUser) {
  const existing = await prisma.user.findUnique({
    where: { id: authUser.id },
  });
  if (existing) {
    // Confirmed after the account was created: apply the domain's plan now. Only ever upgrades from FREE.
    const domainPlan = existing.plan === "FREE" ? emailDomainPlan(authUser) : "FREE";
    if (domainPlan !== "FREE") {
      return prisma.user.update({ where: { id: existing.id }, data: { plan: domainPlan } });
    }
    return existing;
  }

  const email = authUser.email ?? `${authUser.id}@slotly.local`;
  const name =
    (authUser.user_metadata?.full_name as string | undefined) ??
    (authUser.user_metadata?.name as string | undefined) ??
    email.split("@")[0];
  const image = authUser.user_metadata?.avatar_url as string | undefined;
  const fallbackUsername = `user-${authUser.id.slice(0, 8)}`;
  // Reserved handles (support, billing, paypal, look-alikes…) are skipped, never assigned.
  const candidates = signupHandleCandidates(slugify(name) || fallbackUsername, fallbackUsername);

  const timezone = await signupTimezone();

  let attempt = 0;
  while (attempt < candidates.length) {
    const username = candidates[attempt];
    // ON CONFLICT DO NOTHING: concurrent first requests race to create the same user, and a
    // thrown unique-constraint error would be logged as prisma:error even though it is expected.
    const { count } = await prisma.user.createMany({
      data: [
        {
          id: authUser.id,
          calendarFeedToken: secureToken(),
          email,
          name,
          image,
          username,
          plan: emailDomainPlan(authUser),
          ...(timezone ? { timezone } : {}),
        },
      ],
      skipDuplicates: true,
    });
    const user = await prisma.user.findUnique({ where: { id: authUser.id } });
    if (user) {
      if (count === 1) {
        await claimPendingInvitesForUser(user.id, user.email).catch(() => {});
      }
      return user;
    }
    // Not created and not present: another account holds this username (or email). Try the next.
    attempt += 1;
  }
  throw new Error("Could not provision user record after multiple attempts.");
}

/** The browser time zone the login page recorded, so new hosts don't start on UTC. */
async function signupTimezone(): Promise<string | null> {
  try {
    const value = (await cookies()).get(SIGNUP_TZ_COOKIE)?.value;
    return isValidTimezone(value) ? value : null;
  } catch {
    // cookies() is unavailable outside a request scope.
    return null;
  }
}
