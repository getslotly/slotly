// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { logAuditEvent } from "@/lib/audit-log";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";

export async function POST(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  await logAuditEvent({
    action: "account.deletion.requested",
    userId: user.id,
    actorId: user.id,
    targetType: "user",
    targetId: user.id,
    metadata: { source: "mobile", status: "review_required" },
  });

  return NextResponse.json({
    data: {
      requested: true,
      message:
        "Your deletion request has been recorded. Slotly support will review it before removing account data.",
    },
  });
}
