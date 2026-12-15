// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  ATTACHMENT_BUCKET,
  ATTACHMENT_SIGNED_URL_SECONDS,
  attachmentObjectPath,
} from "@/lib/booking-attachments";
import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";

export const runtime = "nodejs";

type Params = { params: Promise<{ bookingId: string; questionId: string }> };

/**
 * Opens a guest's uploaded file for the booking's host. The calendar event links here; after checking that
 * the signed-in user hosts the booking, this redirects to a signed storage URL that expires in a minute.
 */
export async function GET(req: Request, { params }: Params) {
  const { bookingId, questionId } = await params;

  const authUser = await getSessionUser();
  if (!authUser) {
    const next = new URL(req.url).pathname;
    return NextResponse.redirect(`${MARKETING_URL}/login?next=${encodeURIComponent(next)}`);
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { eventTypeId: true, customAnswers: true, eventType: { select: { userId: true } } },
  });
  // Same answer for "no such booking" and "not your booking".
  if (!booking?.eventType || !booking.eventTypeId || booking.eventType.userId !== authUser.id) {
    return notFound();
  }

  const answers = booking.customAnswers;
  const answer =
    answers && typeof answers === "object" && !Array.isArray(answers)
      ? (answers as Record<string, unknown>)[questionId]
      : undefined;
  const path = typeof answer === "string" ? attachmentObjectPath(answer) : null;
  if (!path || !path.startsWith(`${booking.eventTypeId}/${questionId}/`)) return notFound();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "File storage is not configured." }, { status: 503 });
  }
  const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
  const { data, error } = await supabase.storage
    .from(ATTACHMENT_BUCKET)
    .createSignedUrl(path, ATTACHMENT_SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) return notFound();

  const res = NextResponse.redirect(data.signedUrl);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}

function notFound() {
  return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
}
