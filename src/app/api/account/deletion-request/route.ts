// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";
import {
  DELETION_REQUEST_ACTION,
  deletionAlertRecipients,
  deletionDueAt,
  isOpenDeletionRequest,
  requestDueAt,
} from "@/lib/account-deletion";
import { sendAccountDeletionAlert, sendAccountDeletionReceipt } from "@/lib/email";

function dueMessage(dueAt: Date) {
  const due = dueAt.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  return `Your deletion request has been received. We will delete your account and its data by ${due} and email you when it is done.`;
}

export async function POST() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // One open request per account: repeat clicks don't send repeat alerts.
  const previous = await prisma.auditLog.findMany({
    where: { action: DELETION_REQUEST_ACTION, userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  const open = previous.find((request) => isOpenDeletionRequest(request.metadata));
  if (open) {
    return NextResponse.json({ ok: true, message: dueMessage(requestDueAt(open)) });
  }

  const requestedAt = new Date();
  const dueAt = deletionDueAt(requestedAt);
  await logAuditEvent({
    action: DELETION_REQUEST_ACTION,
    userId: user.id,
    actorId: user.id,
    targetType: "user",
    targetId: user.id,
    metadata: { status: "review_required", dueAt: dueAt.toISOString() },
  });

  const recipients = await deletionAlertRecipients();
  if (recipients.length === 0) {
    console.error("[account-deletion] request recorded but no alert recipients configured", {
      userId: user.id,
    });
  } else {
    await sendAccountDeletionAlert({
      to: recipients,
      account: { id: user.id, email: user.email, name: user.name },
      requestedAt,
      dueAt,
    });
  }
  await sendAccountDeletionReceipt({ to: user.email, name: user.name, dueAt });

  return NextResponse.json({ ok: true, message: dueMessage(dueAt) });
}
