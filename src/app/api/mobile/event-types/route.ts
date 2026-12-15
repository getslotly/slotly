// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";
import { BOOKING_URL } from "@/lib/urls";

const MobileEventTypeSchema = z.object({
  title: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(80).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  duration: z.number().int().min(5).max(480).default(30),
  bufferMins: z.number().int().min(0).max(120).default(0),
  minNoticeMins: z.number().int().min(0).max(10080).default(60),
  bookingWindowDays: z.number().int().min(1).max(365).default(60),
  locationType: z
    .enum(["NONE", "GOOGLE_MEET", "ZOOM", "PHONE", "CUSTOM"])
    .default("NONE"),
  locationDetails: z.string().trim().max(240).optional().or(z.literal("")),
});

export async function GET(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const eventTypes = await prisma.eventType.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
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
    },
  });

  return NextResponse.json({
    data: eventTypes.map((eventType) => serializeEventType(eventType, user.username)),
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = MobileEventTypeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid event type input." },
      { status: 400 },
    );
  }

  const slug = slugify(parsed.data.slug || parsed.data.title);
  if (!slug) {
    return NextResponse.json({ error: "Invalid booking URL slug." }, { status: 400 });
  }

  try {
    const eventType = await prisma.eventType.create({
      data: {
        userId: user.id,
        title: parsed.data.title,
        slug,
        description: parsed.data.description || null,
        duration: parsed.data.duration,
        bufferMins: parsed.data.bufferMins,
        minNoticeMins: parsed.data.minNoticeMins,
        bookingWindowDays: parsed.data.bookingWindowDays,
        locationType: parsed.data.locationType,
        locationDetails: parsed.data.locationDetails || null,
        bookingPageAccent: "#315CF6",
      },
      select: {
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
      },
    });

    return NextResponse.json(
      { data: serializeEventType(eventType, user.username) },
      { status: 201 },
    );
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

    return NextResponse.json({ error: "Failed to create event type." }, { status: 500 });
  }
}

type EventTypeRecord = {
  id: string;
  title: string;
  description: string | null;
  slug: string;
  duration: number;
  bufferMins: number;
  minNoticeMins: number;
  bookingWindowDays: number;
  locationType: string;
  locationDetails: string | null;
  bookingPageAccent: string | null;
  active: boolean;
  createdAt: Date;
  _count: { bookings: number };
};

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
