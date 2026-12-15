// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { ensureDefaultOrganization } from "@/lib/organizations";
import { prisma } from "@/lib/prisma";

export async function POST(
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
  const defaultOrganization = await ensureDefaultOrganization(user);
  const ownedOrganizations = await prisma.organization.findMany({
    where: { ownerId: user.id },
    select: { id: true },
  });
  const organizationIds = [
    defaultOrganization.id,
    ...ownedOrganizations.map((organization) => organization.id),
  ];

  const template = await prisma.managedEventTemplate.findFirst({
    where: {
      id,
      active: true,
      organizationId: { in: organizationIds },
    },
  });
  if (!template) {
    return NextResponse.json(
      { error: "Managed event template not found." },
      { status: 404 },
    );
  }

  const slug = await uniqueUserSlug(user.id, template.slug);
  const eventType = await prisma.eventType.create({
    data: {
      userId: user.id,
      managedTemplateId: template.id,
      managedLockedFields: template.lockedFields,
      title: template.title,
      slug,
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
      active: true,
    },
  });

  return NextResponse.json(
    {
      data: {
        id: eventType.id,
        title: eventType.title,
        slug: eventType.slug,
        duration: eventType.duration,
      },
    },
    { status: 201 },
  );
}

async function uniqueUserSlug(userId: string, baseSlug: string) {
  let slug = baseSlug;
  let suffix = 2;
  while (
    await prisma.eventType.findUnique({
      where: { userId_slug: { userId, slug } },
      select: { id: true },
    })
  ) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
  return slug;
}
