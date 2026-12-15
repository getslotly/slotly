// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import {
  BookingApprovalError,
  resolvePendingBookingApprovalByToken,
} from "@/lib/booking-approval";
import { rateLimitOrResponse } from "@/lib/route-rate-limit";
import { MARKETING_URL } from "@/lib/urls";

/**
 * Approves or declines a booking request from the confirmation page that the host's email links to
 * (/booking/approval/[token]/[action]). Only this POST changes the booking; opening the link doesn't.
 */
export async function POST(req: Request) {
  const rateLimited = await rateLimitOrResponse(req, {
    scope: "booking-approval",
    limit: 20,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const form = await req.formData().catch(() => null);
  const token = form?.get("token");
  const action = form?.get("action");
  if (typeof token !== "string" || !token || (action !== "approve" && action !== "decline")) {
    return redirectToBookings("Invalid approval link.");
  }

  try {
    await resolvePendingBookingApprovalByToken({
      token,
      action,
      reason: action === "decline" ? "Declined from email" : null,
    });
    return redirectToBookings(
      action === "approve" ? "Booking request approved." : "Booking request declined.",
      "success",
    );
  } catch (error) {
    const message =
      error instanceof BookingApprovalError ? error.message : "Unable to update booking request.";
    return redirectToBookings(message);
  }
}

function redirectToBookings(message: string, type: "success" | "error" = "error") {
  const url = new URL("/dashboard/bookings", MARKETING_URL);
  url.searchParams.set(type === "success" ? "approval" : "approval_error", message);
  // 303 so the browser follows with a GET.
  return NextResponse.redirect(url, 303);
}
