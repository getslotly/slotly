// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { GUEST_EMAIL_ERROR, additionalGuestEmailsSchema } from "@/lib/guest-emails";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import { prisma } from "@/lib/prisma";

const StatusSchema = z.enum([
  "PENDING",
  "AWAITING_PAYMENT",
  "CONFIRMED",
  "CANCELLED",
  "RESCHEDULED",
  "NO_SHOW",
]);
const CreateSchema = z.object({
  eventTypeId: z.string().min(1),
  startTime: z.string().datetime(),
  guestName: z.string().min(1).max(120),
  guestEmail: z.string().email(GUEST_EMAIL_ERROR),
  additionalGuestEmails: additionalGuestEmailsSchema.optional(),
  guestTz: z.string().min(1),
  notes: z.string().max(1000).optional(),
  customAnswers: z.record(z.string(), z.string().max(500)).optional(),
  referrer: z.string().max(500).optional(),
  utmSource: z.string().max(120).optional(),
  utmMedium: z.string().max(120).optional(),
  utmCampaign: z.string().max(120).optional(),
  utmTerm: z.string().max(120).optional(),
  utmContent: z.string().max(120).optional(),
});

export async function GET(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const url = new URL(req.url);
  const rawStatus = url.searchParams.get("status");
  const rawLimit = url.searchParams.get("limit");
  const cursor = url.searchParams.get("cursor");
  const limit = rawLimit ? Number(rawLimit) : 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return NextResponse.json(
      { error: "Limit must be an integer between 1 and 100." },
      { status: 400 },
    );
  }
  const status = rawStatus ? StatusSchema.safeParse(rawStatus.toUpperCase()) : null;
  if (status && !status.success) {
    return NextResponse.json({ error: "Invalid status filter." }, { status: 400 });
  }
  if (cursor) {
    const cursorBooking = await prisma.booking.findFirst({
      where: { id: cursor, eventType: { userId: user.id } },
      select: { id: true },
    });
    if (!cursorBooking) {
      return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
    }
  }
  const bookings = await prisma.booking.findMany({
    where: {
      eventType: { userId: user.id },
      ...(status?.success ? { status: status.data } : {}),
    },
    orderBy: [{ startTime: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      eventType: { select: { id: true, title: true, slug: true, duration: true } },
    },
  });
  const page = bookings.slice(0, limit);
  const hasMore = bookings.length > limit;
  const nextCursor = hasMore ? page.at(-1)?.id ?? null : null;

  return NextResponse.json({
    data: page.map((booking) => ({
      id: booking.id,
      eventType: booking.eventType,
      guestName: booking.guestName,
      guestEmail: booking.guestEmail,
      additionalGuestEmails: booking.additionalGuestEmails,
      guestTz: booking.guestTz,
      location: booking.location,
      startTime: booking.startTime.toISOString(),
      endTime: booking.endTime.toISOString(),
      status: booking.status,
      referrer: booking.referrer,
      utmSource: booking.utmSource,
      utmMedium: booking.utmMedium,
      utmCampaign: booking.utmCampaign,
      utmTerm: booking.utmTerm,
      utmContent: booking.utmContent,
      cancelledAt: booking.cancelledAt?.toISOString() ?? null,
      createdAt: booking.createdAt.toISOString(),
    })),
    pagination: {
      limit,
      hasMore,
      nextCursor,
    },
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const eventType = await prisma.eventType.findFirst({
    where: { id: parsed.data.eventTypeId, userId: user.id, active: true },
    select: { slug: true },
  });
  if (!eventType) {
    return NextResponse.json({ error: "Event type not found." }, { status: 404 });
  }

  const res = await fetch(new URL("/api/bookings", req.url), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: user.username,
      slug: eventType.slug,
      startTime: parsed.data.startTime,
      guestName: parsed.data.guestName,
      guestEmail: parsed.data.guestEmail,
      additionalGuestEmails: parsed.data.additionalGuestEmails,
      guestTz: parsed.data.guestTz,
      notes: parsed.data.notes,
      customAnswers: parsed.data.customAnswers,
      referrer: parsed.data.referrer,
      utmSource: parsed.data.utmSource,
      utmMedium: parsed.data.utmMedium,
      utmCampaign: parsed.data.utmCampaign,
      utmTerm: parsed.data.utmTerm,
      utmContent: parsed.data.utmContent,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return NextResponse.json(
      { error: data.error ?? "Booking failed." },
      { status: res.status },
    );
  }

  return NextResponse.json(data, { status: 201 });
}
