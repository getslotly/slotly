// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { z } from "zod";

export const AvailabilityPutSchema = z.object({
  timezone: z.string().min(1),
  activeFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  activeUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  days: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        enabled: z.boolean(),
        blocks: z
          .array(
            z.object({
              startTime: z.number().int().min(0).max(1440),
              endTime: z.number().int().min(0).max(1440),
              priority: z.enum(["IDEAL", "BACKUP"]).default("IDEAL"),
            }),
          )
          .max(8)
          .default([]),
      }),
    )
    .length(7),
  overrides: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        unavailable: z.boolean(),
        startTime: z.number().int().min(0).max(1440).nullable().optional(),
        endTime: z.number().int().min(0).max(1440).nullable().optional(),
        priority: z.enum(["IDEAL", "BACKUP"]).default("IDEAL"),
        note: z.string().max(160).nullable().optional(),
      }),
    )
    .max(120)
    .default([]),
});

export function validateAvailabilityPayload(
  data: z.infer<typeof AvailabilityPutSchema>,
) {
  for (const day of data.days) {
    if (!day.enabled) continue;
    if (day.blocks.length === 0) {
      return `Day ${day.dayOfWeek} needs at least one time block`;
    }
    const sortedBlocks = [...day.blocks].sort(
      (a, b) => a.startTime - b.startTime,
    );
    for (const [index, block] of sortedBlocks.entries()) {
      if (block.endTime <= block.startTime) {
        return `End time must be after start time on day ${day.dayOfWeek}`;
      }
      if (index > 0 && block.startTime < sortedBlocks[index - 1].endTime) {
        return `Availability blocks overlap on day ${day.dayOfWeek}`;
      }
    }
  }

  for (const override of data.overrides) {
    if (
      !override.unavailable &&
      ((override.startTime ?? null) === null ||
        (override.endTime ?? null) === null ||
        Number(override.endTime) <= Number(override.startTime))
    ) {
      return `Override on ${override.date} needs a valid time range`;
    }
  }

  const activeFrom = data.activeFrom ?? null;
  const activeUntil = data.activeUntil ?? null;
  if (activeFrom && activeUntil && activeUntil < activeFrom) {
    return "End date must be on or after start date";
  }

  return null;
}

export function serializeAvailability({
  timezone,
  availability,
  overrides,
}: {
  timezone: string;
  availability: Array<{
    dayOfWeek: number;
    startTime: number;
    endTime: number;
    priority: string;
    activeFrom: Date | null;
    activeUntil: Date | null;
  }>;
  overrides: Array<{
    date: Date;
    unavailable: boolean;
    startTime: number | null;
    endTime: number | null;
    priority: string;
    note: string | null;
  }>;
}) {
  return {
    timezone,
    days: Array.from({ length: 7 }, (_, dayOfWeek) => {
      const blocks = availability
        .filter((row) => row.dayOfWeek === dayOfWeek)
        .sort((a, b) => a.startTime - b.startTime)
        .map((row) => ({
          startTime: row.startTime,
          endTime: row.endTime,
          priority: row.priority,
          activeFrom: row.activeFrom?.toISOString().slice(0, 10) ?? null,
          activeUntil: row.activeUntil?.toISOString().slice(0, 10) ?? null,
        }));
      return {
        dayOfWeek,
        enabled: blocks.length > 0,
        blocks,
      };
    }),
    overrides: overrides
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .map((override) => ({
        date: override.date.toISOString().slice(0, 10),
        unavailable: override.unavailable,
        startTime: override.startTime,
        endTime: override.endTime,
        priority: override.priority,
        note: override.note,
      })),
  };
}
