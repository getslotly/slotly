// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { ensureDefaultOrganization } from "@/lib/organizations";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

const LocationTypeSchema = z.enum(["NONE", "GOOGLE_MEET", "ZOOM", "PHONE", "CUSTOM"]);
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
  title: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional().default(""),
  duration: z.number().int().min(5).max(480).default(30),
  bufferMins: z.number().int().min(0).max(120).default(0),
  minNoticeMins: z.number().int().min(0).max(10080).default(60),
  bookingWindowDays: z.number().int().min(1).max(365).default(60),
  locationType: LocationTypeSchema.default("NONE"),
  locationDetails: z.string().trim().max(240).optional().default(""),
  requiresApproval: z.boolean().default(false),
  lockedFields: z.array(LockedFieldSchema).default(["duration", "minNoticeMins"]),
});

const templateInclude = {
  organization: { select: { id: true, name: true } },
};

export async function GET(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const defaultOrganization = await ensureDefaultOrganization(user);
  const organizations = await prisma.organization.findMany({
    where: { ownerId: user.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  const organizationOptions = organizations.length > 0 ? organizations : [defaultOrganization];
  const organizationIds = organizationOptions.map((organization) => organization.id);

  const templates = await prisma.managedEventTemplate.findMany({
    where: { organizationId: { in: organizationIds } },
    include: templateInclude,
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({
    data: {
      organizations: organizationOptions,
      templates: templates.map(serializeManagedTemplate),
    },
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
    return NextResponse.json({ error: "Invalid URL slug." }, { status: 400 });
  }

  try {
    const template = await prisma.managedEventTemplate.create({
      data: {
        organizationId: organization.id,
        createdById: user.id,
        title: parsed.data.title,
        slug,
        description: parsed.data.description || null,
        duration: parsed.data.duration,
        bufferMins: parsed.data.bufferMins,
        minNoticeMins: parsed.data.minNoticeMins,
        bookingWindowDays: parsed.data.bookingWindowDays,
        cancelNoticeMins: 0,
        rescheduleNoticeMins: 0,
        slotIntervalMins: 15,
        locationType: parsed.data.locationType,
        locationDetails:
          parsed.data.locationType === "NONE"
            ? null
            : parsed.data.locationDetails || null,
        bookingPageAccent: "#315CF6",
        requiresApproval: parsed.data.requiresApproval,
        lockedFields: parsed.data.lockedFields,
      },
      include: templateInclude,
    });

    return NextResponse.json({ data: serializeManagedTemplate(template) }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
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

function serializeManagedTemplate(template: ManagedTemplateSource) {
  return {
    id: template.id,
    organizationId: template.organizationId,
    title: template.title,
    slug: template.slug,
    description: template.description,
    duration: template.duration,
    bufferMins: template.bufferMins,
    minNoticeMins: template.minNoticeMins,
    bookingWindowDays: template.bookingWindowDays,
    cancelNoticeMins: template.cancelNoticeMins,
    rescheduleNoticeMins: template.rescheduleNoticeMins,
    slotIntervalMins: template.slotIntervalMins,
    locationType: template.locationType,
    locationDetails: template.locationDetails,
    bookingPageAccent: template.bookingPageAccent,
    requiresApproval: template.requiresApproval,
    lockedFields: template.lockedFields,
    active: template.active,
    organization: template.organization,
    createdAt: template.createdAt.toISOString(),
    updatedAt: template.updatedAt.toISOString(),
  };
}

type ManagedTemplateSource = {
  id: string;
  organizationId: string;
  title: string;
  slug: string;
  description: string | null;
  duration: number;
  bufferMins: number;
  minNoticeMins: number;
  bookingWindowDays: number;
  cancelNoticeMins: number;
  rescheduleNoticeMins: number;
  slotIntervalMins: number;
  locationType: string;
  locationDetails: string | null;
  bookingPageAccent: string | null;
  requiresApproval: boolean;
  lockedFields: string[];
  active: boolean;
  organization: { id: string; name: string };
  createdAt: Date;
  updatedAt: Date;
};
