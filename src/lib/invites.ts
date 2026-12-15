// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

export const INVITE_TTL_DAYS = 14;

export function generateInviteToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function computeInviteExpiry(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setDate(d.getDate() + INVITE_TTL_DAYS);
  return d;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function claimPendingInvitesForUser(
  userId: string,
  email: string,
): Promise<number> {
  const normalized = normalizeEmail(email);
  const now = new Date();
  const pending = await prisma.teamInvite.findMany({
    where: {
      email: { equals: normalized, mode: "insensitive" },
      acceptedAt: null,
      expiresAt: { gt: now },
    },
  });
  if (pending.length === 0) return 0;

  let claimed = 0;
  for (const invite of pending) {
    try {
      await prisma.$transaction([
        prisma.teamMembership.upsert({
          where: {
            teamId_userId: {
              teamId: invite.teamId,
              userId,
            },
          },
          create: {
            teamId: invite.teamId,
            userId,
            role: invite.role,
          },
          update: {
            active: true,
            deactivatedAt: null,
            schedulingEnabled: true,
            role: invite.role,
          },
        }),
        prisma.teamInvite.update({
          where: { id: invite.id },
          data: { acceptedAt: now },
        }),
      ]);
      claimed += 1;
    } catch {
      // Already a member, or any other failure — skip and continue.
    }
  }
  return claimed;
}
