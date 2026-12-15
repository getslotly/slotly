// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { availabilityPriorityFor } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

const AvailabilityBlockSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.number().int().min(0).max(1439),
  endTime: z.number().int().min(1).max(1440),
  priority: z.enum(["IDEAL", "BACKUP"]).default("IDEAL"),
  activeFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  activeUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

const AvailabilityWriteSchema = z.object({
  blocks: z.array(AvailabilityBlockSchema).max(56),
});

export async function GET(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const blocks = await prisma.availability.findMany({
    where: { userId: user.id },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    select: {
      id: true,
      dayOfWeek: true,
      startTime: true,
      endTime: true,
      priority: true,
      activeFrom: true,
      activeUntil: true,
    },
  });

  return NextResponse.json({
    data: {
      timezone: user.timezone,
      blocks: blocks.map(serializeAvailabilityBlock),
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
  const parsed = AvailabilityWriteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid availability input." },
      { status: 400 },
    );
  }

  const error = validateAvailabilityBlocks(parsed.data.blocks);
  if (error) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const blocks = await prisma.$transaction(async (tx) => {
    await tx.availability.deleteMany({ where: { userId: user.id } });
    if (parsed.data.blocks.length) {
      await tx.availability.createMany({
        data: parsed.data.blocks.map((block) => ({
          userId: user.id,
          dayOfWeek: block.dayOfWeek,
          startTime: block.startTime,
          endTime: block.endTime,
          priority: availabilityPriorityFor(user, block.priority),
          activeFrom: block.activeFrom ? dateKeyToNoonUtc(block.activeFrom) : null,
          activeUntil: block.activeUntil ? dateKeyToNoonUtc(block.activeUntil) : null,
        })),
      });
    }

    return tx.availability.findMany({
      where: { userId: user.id },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      select: {
        id: true,
        dayOfWeek: true,
        startTime: true,
        endTime: true,
        priority: true,
        activeFrom: true,
        activeUntil: true,
      },
    });
  });

  return NextResponse.json({
    data: {
      timezone: user.timezone,
      blocks: blocks.map(serializeAvailabilityBlock),
    },
  });
}

function validateAvailabilityBlocks(
  blocks: Array<z.infer<typeof AvailabilityBlockSchema>>,
) {
  const byDay = new Map<
    number,
    Array<{
      startTime: number;
      endTime: number;
      activeFrom?: string | null;
      activeUntil?: string | null;
    }>
  >();
  for (const block of blocks) {
    if (block.endTime <= block.startTime) {
      return "End time must be after start time.";
    }
    if (block.startTime % 30 !== 0 || block.endTime % 30 !== 0) {
      return "Availability must use 30-minute increments.";
    }
    if (block.activeFrom && block.activeUntil && block.activeUntil < block.activeFrom) {
      return "Availability end date must be after the start date.";
    }
    const dayBlocks = byDay.get(block.dayOfWeek) ?? [];
    dayBlocks.push(block);
    byDay.set(block.dayOfWeek, dayBlocks);
  }

  for (const dayBlocks of byDay.values()) {
    const sorted = [...dayBlocks].sort((a, b) => a.startTime - b.startTime);
    for (let index = 1; index < sorted.length; index += 1) {
      const current = sorted[index];
      const previous = sorted[index - 1];
      if (
        current.startTime < previous.endTime &&
        dateRangesOverlap(current, previous)
      ) {
        return "Availability blocks cannot overlap.";
      }
    }
  }

  return null;
}

function dateRangesOverlap(
  a: { activeFrom?: string | null; activeUntil?: string | null },
  b: { activeFrom?: string | null; activeUntil?: string | null },
) {
  const aStart = a.activeFrom ?? "0000-01-01";
  const aEnd = a.activeUntil ?? "9999-12-31";
  const bStart = b.activeFrom ?? "0000-01-01";
  const bEnd = b.activeUntil ?? "9999-12-31";
  return aStart <= bEnd && bStart <= aEnd;
}

function serializeAvailabilityBlock(block: {
  id: string;
  dayOfWeek: number;
  startTime: number;
  endTime: number;
  priority: string;
  activeFrom: Date | null;
  activeUntil: Date | null;
}) {
  return {
    id: block.id,
    dayOfWeek: block.dayOfWeek,
    startTime: block.startTime,
    endTime: block.endTime,
    priority: block.priority,
    activeFrom: block.activeFrom ? block.activeFrom.toISOString().slice(0, 10) : null,
    activeUntil: block.activeUntil ? block.activeUntil.toISOString().slice(0, 10) : null,
  };
}

function dateKeyToNoonUtc(value: string) {
  return new Date(`${value}T12:00:00Z`);
}
