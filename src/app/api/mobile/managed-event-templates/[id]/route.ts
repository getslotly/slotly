// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";

const PatchSchema = z.object({
  active: z.boolean().optional(),
});

const templateInclude = {
  organization: { select: { id: true, name: true } },
};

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

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }
  if (parsed.data.active === undefined) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  const { id } = await params;
  const existing = await prisma.managedEventTemplate.findFirst({
    where: { id, organization: { ownerId: user.id } },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Managed event template not found." },
      { status: 404 },
    );
  }

  const template = await prisma.managedEventTemplate.update({
    where: { id },
    data: { active: parsed.data.active },
    include: templateInclude,
  });

  return NextResponse.json({ data: serializeManagedTemplate(template) });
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
  const result = await prisma.managedEventTemplate.deleteMany({
    where: { id, organization: { ownerId: user.id } },
  });
  if (result.count === 0) {
    return NextResponse.json(
      { error: "Managed event template not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({ data: { id, deleted: true } });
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
