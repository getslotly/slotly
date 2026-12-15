// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import {
  AvailabilityPutSchema,
  validateAvailabilityPayload,
} from "@/lib/api-availability";
import { availabilityPriorityFor } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

export async function GET() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await prisma.availability.findMany({
    where: { userId: user.id },
    orderBy: { dayOfWeek: "asc" },
  });
  return NextResponse.json({ timezone: user.timezone, availability: rows });
}

export async function PUT(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = AvailabilityPutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const validationError = validateAvailabilityPayload(parsed.data);
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }
  const activeFrom = parsed.data.activeFrom ?? null;
  const activeUntil = parsed.data.activeUntil ?? null;

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { timezone: parsed.data.timezone },
    }),
    prisma.availability.deleteMany({ where: { userId: user.id } }),
    prisma.dateOverride.deleteMany({ where: { userId: user.id } }),
    prisma.availability.createMany({
      data: parsed.data.days
        .filter((d) => d.enabled)
        .flatMap((d) =>
          d.blocks.map((block) => ({
            userId: user.id,
            dayOfWeek: d.dayOfWeek,
            startTime: block.startTime,
            endTime: block.endTime,
            priority: availabilityPriorityFor(user, block.priority),
            activeFrom: activeFrom ? new Date(`${activeFrom}T00:00:00Z`) : null,
            activeUntil: activeUntil ? new Date(`${activeUntil}T00:00:00Z`) : null,
          })),
        ),
    }),
    prisma.dateOverride.createMany({
      data: parsed.data.overrides.map((override) => ({
        userId: user.id,
        date: new Date(`${override.date}T00:00:00Z`),
        unavailable: override.unavailable,
        startTime: override.unavailable ? null : override.startTime,
        endTime: override.unavailable ? null : override.endTime,
        priority: availabilityPriorityFor(user, override.priority),
        note: override.note || null,
      })),
    }),
  ]);

  return NextResponse.json({ ok: true });
}
