// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import {
  BookingApprovalError,
  resolvePendingBookingApprovalByToken,
} from "@/lib/booking-approval";
import { MARKETING_URL } from "@/lib/urls";

type Params = { params: Promise<{ token: string; action: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { token, action: rawAction } = await params;
  const action = rawAction.toLowerCase();
  if (action !== "approve" && action !== "decline") {
    return redirectToBookings("Invalid approval action.");
  }

  try {
    await resolvePendingBookingApprovalByToken({
      token,
      action,
      reason: action === "decline" ? "Declined from email" : null,
    });
    return redirectToBookings(
      action === "approve"
        ? "Booking request approved."
        : "Booking request declined.",
      "success",
    );
  } catch (error) {
    const message =
      error instanceof BookingApprovalError
        ? error.message
        : "Unable to update booking request.";
    return redirectToBookings(message);
  }
}

function redirectToBookings(message: string, type: "success" | "error" = "error") {
  const url = new URL("/dashboard/bookings", MARKETING_URL);
  url.searchParams.set(type === "success" ? "approval" : "approval_error", message);
  return NextResponse.redirect(url);
}
