// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  AvailabilityPutSchema,
  serializeAvailability,
  validateAvailabilityPayload,
} from "@/lib/api-availability";
import { availabilityPriorityFor } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const [availability, overrides] = await Promise.all([
    prisma.availability.findMany({
      where: { userId: user.id },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    }),
    prisma.dateOverride.findMany({
      where: { userId: user.id },
      orderBy: { date: "asc" },
    }),
  ]);

  return NextResponse.json({
    data: serializeAvailability({
      timezone: user.timezone,
      availability,
      overrides,
    }),
  });
}

export async function PUT(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = AvailabilityPutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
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
        .filter((day) => day.enabled)
        .flatMap((day) =>
          day.blocks.map((block) => ({
            userId: user.id,
            dayOfWeek: day.dayOfWeek,
            startTime: block.startTime,
            endTime: block.endTime,
            priority: availabilityPriorityFor(user, block.priority),
            activeFrom: activeFrom ? new Date(`${activeFrom}T00:00:00Z`) : null,
            activeUntil: activeUntil
              ? new Date(`${activeUntil}T00:00:00Z`)
              : null,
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

  const [availability, overrides] = await Promise.all([
    prisma.availability.findMany({
      where: { userId: user.id },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    }),
    prisma.dateOverride.findMany({
      where: { userId: user.id },
      orderBy: { date: "asc" },
    }),
  ]);

  return NextResponse.json({
    data: serializeAvailability({
      timezone: parsed.data.timezone,
      availability,
      overrides,
    }),
  });
}
