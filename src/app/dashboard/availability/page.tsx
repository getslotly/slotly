// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { requireUser } from "@/lib/auth";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import {
  AvailabilityEditor,
  type DayState,
  type OverrideState,
} from "@/components/dashboard/availability-editor";

export default async function AvailabilityPage() {
  const user = await requireUser();
  const rows = await prisma.availability.findMany({
    where: { userId: user.id },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });
  const overrides = await prisma.dateOverride.findMany({
    where: { userId: user.id },
    orderBy: { date: "asc" },
  });

  const byDay = rows.reduce<Map<number, typeof rows>>((map, row) => {
    const current = map.get(row.dayOfWeek) ?? [];
    current.push(row);
    map.set(row.dayOfWeek, current);
    return map;
  }, new Map());
  const firstRangeRow = rows.find((r) => r.activeFrom || r.activeUntil);
  const initialDays: Record<number, DayState> = {};
  for (let dow = 0; dow < 7; dow++) {
    const dayRows = byDay.get(dow) ?? [];
    const isWeekday = dow >= 1 && dow <= 5;
    initialDays[dow] = dayRows.length > 0
      ? {
          enabled: true,
          blocks: dayRows.map((row) => ({
            id: row.id,
            startTime: row.startTime,
            endTime: row.endTime,
            priority: row.priority,
          })),
        }
      : {
          enabled: isWeekday,
          blocks: isWeekday
            ? [
                {
                  id: `default-${dow}`,
                  startTime: 9 * 60,
                  endTime: 17 * 60,
                  priority: dow === 5 ? "BACKUP" : "IDEAL",
                },
              ]
            : [],
        };
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Availability</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Slotly only offers slots inside the hours you set here. Mark days
          you'd rather avoid as Backup — guests see your Ideal windows first.
        </p>
      </div>
      <AvailabilityEditor
        canRankAvailability={canUseAdvancedScheduling(user)}
        initialDays={initialDays}
        initialOverrides={overrides.map((override): OverrideState => ({
          date: toDateInput(override.date) ?? "",
          unavailable: override.unavailable,
          startTime: override.startTime ?? 9 * 60,
          endTime: override.endTime ?? 17 * 60,
          priority: override.priority,
          note: override.note ?? "",
        }))}
        initialTimezone={user.timezone}
        initialActiveFrom={toDateInput(firstRangeRow?.activeFrom)}
        initialActiveUntil={toDateInput(firstRangeRow?.activeUntil)}
      />
    </div>
  );
}

function toDateInput(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 10) : null;
}
