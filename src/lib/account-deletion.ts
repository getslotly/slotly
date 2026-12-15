// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { prisma } from "@/lib/prisma";
import { sendAccountDeletionAlert } from "@/lib/email";

// Account deletion is a tracked request with a deadline, completed by an admin
// (see the steps in sendAccountDeletionAlert). Requests live in the audit log as
// action "account.deletion.requested"; an admin marks them "reviewed" when done.

export const DELETION_DEADLINE_DAYS = 30;
export const DELETION_REQUEST_ACTION = "account.deletion.requested";

const DAY_MS = 24 * 60 * 60 * 1000;

export function deletionDueAt(requestedAt: Date) {
  return new Date(requestedAt.getTime() + DELETION_DEADLINE_DAYS * DAY_MS);
}

export function metadataString(metadata: unknown, key: string) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const value = (metadata as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

export function isOpenDeletionRequest(metadata: unknown) {
  const status = metadataString(metadata, "status");
  return status !== "reviewed" && status !== "closed";
}

/** Due date stored on the request, or 30 days after it was made (requests from before this field existed). */
export function requestDueAt(request: { createdAt: Date; metadata: unknown }) {
  const stored = metadataString(request.metadata, "dueAt");
  const parsed = stored ? new Date(stored) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : deletionDueAt(request.createdAt);
}

export function daysLeft(dueAt: Date, now = new Date()) {
  return Math.ceil((dueAt.getTime() - now.getTime()) / DAY_MS);
}

/**
 * Who gets deletion alerts: ADMIN_ALERT_EMAILS (comma-separated) plus every SUPER_ADMIN user.
 */
export async function deletionAlertRecipients() {
  const fromEnv = (process.env.ADMIN_ALERT_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  const admins = await prisma.user.findMany({
    where: { role: "SUPER_ADMIN" },
    select: { email: true },
  });
  return [...new Set([...fromEnv, ...admins.map((admin) => admin.email.toLowerCase())])];
}

/** Daily: remind admins about every open request until it is marked reviewed. */
export async function processDeletionReminders(now = new Date()) {
  const requests = await prisma.auditLog.findMany({
    where: { action: DELETION_REQUEST_ACTION },
    orderBy: { createdAt: "asc" },
    include: { user: { select: { id: true, email: true, name: true } } },
  });
  const open = requests.filter((request) => isOpenDeletionRequest(request.metadata));
  if (open.length === 0) return { open: 0, reminded: 0 };

  const recipients = await deletionAlertRecipients();
  if (recipients.length === 0) {
    console.error("[account-deletion] open requests but no alert recipients configured");
    return { open: open.length, reminded: 0, error: "no recipients" };
  }

  let reminded = 0;
  for (const request of open) {
    const dueAt = requestDueAt(request);
    await sendAccountDeletionAlert({
      to: recipients,
      account: request.user ?? {
        id: request.targetId ?? "unknown",
        email: "(user row already deleted)",
        name: null,
      },
      requestedAt: request.createdAt,
      dueAt,
      reminder: { daysLeft: daysLeft(dueAt, now) },
    });
    reminded += 1;
  }
  return { open: open.length, reminded };
}
