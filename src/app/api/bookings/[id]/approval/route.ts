// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import {
  BookingApprovalError,
  resolvePendingBookingApproval,
} from "@/lib/booking-approval";

const ApprovalSchema = z.object({
  action: z.enum(["approve", "decline"]),
  reason: z.string().max(500).optional(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const parsed = ApprovalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid approval action." }, { status: 400 });
  }

  try {
    const updated = await resolvePendingBookingApproval({
      bookingId: id,
      userId: user.id,
      actorId: user.id,
      action: parsed.data.action,
      reason: parsed.data.reason,
      source: "dashboard",
    });
    return NextResponse.json({
      ok: true,
      booking: { id: updated.id, status: updated.status },
    });
  } catch (error) {
    if (error instanceof BookingApprovalError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Unable to update booking approval." },
      { status: 500 },
    );
  }
}
