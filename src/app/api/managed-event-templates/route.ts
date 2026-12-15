// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { ensureDefaultOrganization } from "@/lib/organizations";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

const LocationTypeSchema = z.enum([
  "NONE",
  "GOOGLE_MEET",
  "ZOOM",
  "PHONE",
  "CUSTOM",
]);

const LockedFieldSchema = z.enum([
  "title",
  "description",
  "duration",
  "bufferMins",
  "minNoticeMins",
  "bookingWindowDays",
  "cancelNoticeMins",
  "rescheduleNoticeMins",
  "slotIntervalMins",
  "locationType",
  "requiresApproval",
]);

const CreateSchema = z.object({
  organizationId: z.string().min(1),
  title: z.string().min(1).max(120),
  description: z.string().max(500).optional().default(""),
  slug: z.string().min(1).max(80),
  duration: z.number().int().min(5).max(480),
  bufferMins: z.number().int().min(0).max(120).default(0),
  minNoticeMins: z.number().int().min(0).max(10080).default(60),
  bookingWindowDays: z.number().int().min(1).max(365).default(60),
  cancelNoticeMins: z.number().int().min(0).max(10080).default(0),
  rescheduleNoticeMins: z.number().int().min(0).max(10080).default(0),
  slotIntervalMins: z
    .number()
    .int()
    .refine((value) => [15, 30, 45, 60].includes(value), {
      message: "Start time increment must be 15, 30, 45, or 60 minutes",
    })
    .default(15),
  locationType: LocationTypeSchema.default("NONE"),
  locationDetails: z.string().max(240).optional().default(""),
  bookingPageAccent: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional()
    .default("#315CF6"),
  requiresApproval: z.boolean().default(false),
  lockedFields: z.array(LockedFieldSchema).default([]),
});

export async function GET() {
  try {
    const user = await requireUser();
    const defaultOrganization = await ensureDefaultOrganization(user);
    const organizations = await prisma.organization.findMany({
      where: { ownerId: user.id },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    const organizationIds = new Set([
      defaultOrganization.id,
      ...organizations.map((organization) => organization.id),
    ]);

    const templates = await prisma.managedEventTemplate.findMany({
      where: { organizationId: { in: [...organizationIds] } },
      include: { organization: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ templates });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const organization = await prisma.organization.findFirst({
    where: { id: parsed.data.organizationId, ownerId: user.id },
    select: { id: true },
  });
  if (!organization) {
    return NextResponse.json(
      { error: "Only organization owners can create managed event templates." },
      { status: 403 },
    );
  }

  const slug = slugify(parsed.data.slug);
  if (!slug) {
    return NextResponse.json({ error: "Invalid URL slug" }, { status: 400 });
  }

  try {
    const template = await prisma.managedEventTemplate.create({
      data: {
        organizationId: organization.id,
        createdById: user.id,
        title: parsed.data.title.trim(),
        slug,
        description: parsed.data.description.trim() || null,
        duration: parsed.data.duration,
        bufferMins: parsed.data.bufferMins,
        minNoticeMins: parsed.data.minNoticeMins,
        bookingWindowDays: parsed.data.bookingWindowDays,
        cancelNoticeMins: parsed.data.cancelNoticeMins,
        rescheduleNoticeMins: parsed.data.rescheduleNoticeMins,
        slotIntervalMins: parsed.data.slotIntervalMins,
        locationType: parsed.data.locationType,
        locationDetails:
          parsed.data.locationType === "NONE"
            ? null
            : parsed.data.locationDetails.trim() || null,
        bookingPageAccent: parsed.data.bookingPageAccent,
        requiresApproval: parsed.data.requiresApproval,
        lockedFields: parsed.data.lockedFields,
      },
    });
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This organization already has a managed event with that URL slug." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Could not create managed event template." },
      { status: 500 },
    );
  }
}
