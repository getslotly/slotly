// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ForbiddenError, requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let admin;
  try {
    admin = await requireSuperAdmin();
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const request = await prisma.auditLog.findFirst({
    where: {
      id,
      action: "account.deletion.requested",
    },
    select: {
      id: true,
      metadata: true,
    },
  });

  if (!request) {
    return NextResponse.json({ error: "Deletion request not found." }, { status: 404 });
  }

  const metadata =
    request.metadata &&
    typeof request.metadata === "object" &&
    !Array.isArray(request.metadata)
      ? (request.metadata as Prisma.JsonObject)
      : {};

  await prisma.auditLog.update({
    where: { id },
    data: {
      metadata: {
        ...metadata,
        status: "reviewed",
        reviewedAt: new Date().toISOString(),
        reviewedBy: admin.id,
      },
    },
  });

  return NextResponse.json({ ok: true });
}
