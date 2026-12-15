// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";
import { BOOKING_URL } from "@/lib/urls";

const MobileEventTypePatchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  slug: z.string().trim().min(1).max(80).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  duration: z.number().int().min(5).max(480).optional(),
  bufferMins: z.number().int().min(0).max(120).optional(),
  minNoticeMins: z.number().int().min(0).max(10080).optional(),
  bookingWindowDays: z.number().int().min(1).max(365).optional(),
  locationType: z
    .enum(["NONE", "GOOGLE_MEET", "ZOOM", "PHONE", "CUSTOM"])
    .optional(),
  locationDetails: z.string().trim().max(240).optional().or(z.literal("")),
  active: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = MobileEventTypePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid event type input." },
      { status: 400 },
    );
  }

  const existing = await prisma.eventType.findFirst({
    where: { id, userId: user.id },
    select: { id: true, slug: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Event type not found." }, { status: 404 });
  }

  const data = parsed.data;
  const nextSlug = data.slug === undefined ? undefined : slugify(data.slug);
  if (data.slug !== undefined && !nextSlug) {
    return NextResponse.json({ error: "Invalid booking URL slug." }, { status: 400 });
  }

  try {
    const eventType = await prisma.eventType.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
        ...(data.description !== undefined
          ? { description: data.description || null }
          : {}),
        ...(data.duration !== undefined ? { duration: data.duration } : {}),
        ...(data.bufferMins !== undefined ? { bufferMins: data.bufferMins } : {}),
        ...(data.minNoticeMins !== undefined
          ? { minNoticeMins: data.minNoticeMins }
          : {}),
        ...(data.bookingWindowDays !== undefined
          ? { bookingWindowDays: data.bookingWindowDays }
          : {}),
        ...(data.locationType !== undefined ? { locationType: data.locationType } : {}),
        ...(data.locationDetails !== undefined
          ? { locationDetails: data.locationDetails || null }
          : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
      },
      select: eventTypeSelect,
    });

    return NextResponse.json({ data: serializeEventType(eventType, user.username) });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "You already have an event type with that booking URL slug." },
        { status: 409 },
      );
    }

    return NextResponse.json({ error: "Failed to update event type." }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const { id } = await params;
  const existing = await prisma.eventType.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Event type not found." }, { status: 404 });
  }

  await prisma.eventType.delete({ where: { id } });
  return NextResponse.json({ data: { id } });
}

const eventTypeSelect = {
  id: true,
  title: true,
  description: true,
  slug: true,
  duration: true,
  bufferMins: true,
  minNoticeMins: true,
  bookingWindowDays: true,
  locationType: true,
  locationDetails: true,
  bookingPageAccent: true,
  active: true,
  createdAt: true,
  _count: { select: { bookings: true } },
} satisfies Prisma.EventTypeSelect;

type EventTypeRecord = Prisma.EventTypeGetPayload<{ select: typeof eventTypeSelect }>;

function serializeEventType(eventType: EventTypeRecord, username: string) {
  return {
    id: eventType.id,
    title: eventType.title,
    description: eventType.description,
    slug: eventType.slug,
    duration: eventType.duration,
    bufferMins: eventType.bufferMins,
    minNoticeMins: eventType.minNoticeMins,
    bookingWindowDays: eventType.bookingWindowDays,
    locationType: eventType.locationType,
    locationDetails: eventType.locationDetails,
    bookingPageAccent: eventType.bookingPageAccent,
    active: eventType.active,
    bookingsCount: eventType._count.bookings,
    bookingUrl: `${BOOKING_URL}/${username}/${eventType.slug}`,
    createdAt: eventType.createdAt.toISOString(),
  };
}
