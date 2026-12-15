// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  OneOffLinkPatchSchema,
  serializeOneOffLink,
} from "@/lib/api-one-off-links";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

const includeEventType = {
  eventType: { select: { id: true, title: true, slug: true, duration: true } },
};

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const { id } = await params;
  const link = await prisma.oneOffLink.findFirst({
    where: { id, userId: user.id },
    include: includeEventType,
  });
  if (!link) {
    return NextResponse.json(
      { error: "One-off link not found." },
      { status: 404 },
    );
  }
  return NextResponse.json({ data: serializeOneOffLink(link) });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }
  if (!canUseAdvancedScheduling(user)) {
    return NextResponse.json(
      { error: "One-off links require a Standard or Team plan." },
      { status: 402 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = OneOffLinkPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }
  const update = {
    label: parsed.data.label,
    maxUses: parsed.data.maxUses,
    status: parsed.data.status,
    expiresAt:
      parsed.data.expiresAt === undefined
        ? undefined
        : parsed.data.expiresAt
          ? new Date(parsed.data.expiresAt)
          : null,
  };
  if (Object.values(update).every((value) => value === undefined)) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  const { id } = await params;
  const existing = await prisma.oneOffLink.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "One-off link not found." },
      { status: 404 },
    );
  }

  const link = await prisma.oneOffLink.update({
    where: { id },
    data: update,
    include: includeEventType,
  });
  return NextResponse.json({ data: serializeOneOffLink(link) });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const { id } = await params;
  const result = await prisma.oneOffLink.deleteMany({
    where: { id, userId: user.id },
  });
  if (result.count === 0) {
    return NextResponse.json(
      { error: "One-off link not found." },
      { status: 404 },
    );
  }
  return NextResponse.json({ data: { id, deleted: true } });
}
