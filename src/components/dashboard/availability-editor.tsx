// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { CalendarX2, Plus, Sparkles, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getCommonTimezones } from "@/lib/timezone";
import { cn, minutesToTime } from "@/lib/utils";

const DAYS = [
  { dow: 0, label: "Sunday" },
  { dow: 1, label: "Monday" },
  { dow: 2, label: "Tuesday" },
  { dow: 3, label: "Wednesday" },
  { dow: 4, label: "Thursday" },
  { dow: 5, label: "Friday" },
  { dow: 6, label: "Saturday" },
];

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => i * 30);

export type DayState = {
  enabled: boolean;
  blocks: AvailabilityBlockState[];
};

export type AvailabilityBlockState = {
  id: string;
  startTime: number;
  endTime: number;
  priority: "IDEAL" | "BACKUP";
};

export type OverrideState = {
  date: string;
  unavailable: boolean;
  startTime: number;
  endTime: number;
  priority: "IDEAL" | "BACKUP";
  note: string;
};

export function AvailabilityEditor({
  initialDays,
  initialOverrides,
  initialTimezone,
  initialActiveFrom,
  initialActiveUntil,
  canRankAvailability = true,
}: {
  initialDays: Record<number, DayState>;
  initialOverrides: OverrideState[];
  initialTimezone: string;
  initialActiveFrom: string | null;
  initialActiveUntil: string | null;
  /** Ideal/backup ranking is a Standard-and-up feature; without it every block is Ideal. */
  canRankAvailability?: boolean;
}) {
  const [days, setDays] = useState(initialDays);
  const [overrides, setOverrides] = useState(initialOverrides);
  const [timezone, setTimezone] = useState(initialTimezone);
  const [activeFrom, setActiveFrom] = useState(initialActiveFrom ?? "");
  const [activeUntil, setActiveUntil] = useState(initialActiveUntil ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const dateRangeInvalid =
    activeFrom.length > 0 && activeUntil.length > 0 && activeUntil < activeFrom;
  const invalidDayMessages = DAYS.flatMap(({ dow, label }) => {
    const day = days[dow];
    if (!day.enabled) return [];
    const sorted = [...day.blocks].sort((a, b) => a.startTime - b.startTime);
    const messages: string[] = [];
    sorted.forEach((block, index) => {
      if (block.endTime <= block.startTime) {
        messages.push(`${label} has a block where the end time is not after the start time.`);
      }
      if (index > 0 && block.startTime < sorted[index - 1].endTime) {
        messages.push(`${label} has overlapping availability blocks.`);
      }
    });
    return messages;
  });
  const hasInvalidDays = invalidDayMessages.length > 0;

  function updateDay(dow: number, patch: Partial<DayState>) {
    setDays((d) => ({ ...d, [dow]: { ...d[dow], ...patch } }));
    setSaved(false);
  }

  function updateBlock(
    dow: number,
    blockId: string,
    patch: Partial<AvailabilityBlockState>,
  ) {
    setDays((current) => ({
      ...current,
      [dow]: {
        ...current[dow],
        blocks: current[dow].blocks.map((block) =>
          block.id === blockId ? { ...block, ...patch } : block,
        ),
      },
    }));
    setSaved(false);
  }

  function addBlock(dow: number) {
    setDays((current) => {
      const blocks = current[dow].blocks;
      const lastBlock = blocks.at(-1);
      const startTime = lastBlock ? Math.min(lastBlock.endTime + 30, 21 * 60) : 9 * 60;
      const endTime = Math.min(startTime + 60, 23 * 60 + 30);
      return {
        ...current,
        [dow]: {
          ...current[dow],
          enabled: true,
          blocks: [
            ...blocks,
            {
              id: makeBlockId(),
              startTime,
              endTime: endTime > startTime ? endTime : startTime + 30,
              priority: canRankAvailability
                ? (lastBlock?.priority ?? "IDEAL")
                : "IDEAL",
            },
          ],
        },
      };
    });
    setSaved(false);
  }

  function removeBlock(dow: number, blockId: string) {
    setDays((current) => {
      const nextBlocks = current[dow].blocks.filter((block) => block.id !== blockId);
      return {
        ...current,
        [dow]: {
          ...current[dow],
          enabled: nextBlocks.length > 0,
          blocks: nextBlocks,
        },
      };
    });
    setSaved(false);
  }

  function updateOverride(index: number, patch: Partial<OverrideState>) {
    setOverrides((items) =>
      items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
    setSaved(false);
  }

  function addOverride() {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    setOverrides((items) => [
      ...items,
      {
        date: date.toISOString().slice(0, 10),
        unavailable: true,
        startTime: 9 * 60,
        endTime: 17 * 60,
        priority: "IDEAL",
        note: "",
      },
    ]);
    setSaved(false);
  }

  async function save() {
    if (dateRangeInvalid) return;
    setSaving(true);
    const payload = {
      timezone,
      activeFrom: activeFrom || null,
      activeUntil: activeUntil || null,
      days: DAYS.map(({ dow }) => ({
        dayOfWeek: dow,
        enabled: days[dow].enabled,
        blocks: days[dow].blocks.map((block) => ({
          startTime: block.startTime,
          endTime: block.endTime,
          priority: canRankAvailability ? block.priority : "IDEAL",
        })),
      })),
      overrides: overrides
        .filter((override) => override.date)
        .map((override) => ({
          date: override.date,
          unavailable: override.unavailable,
          startTime: override.unavailable ? null : override.startTime,
          endTime: override.unavailable ? null : override.endTime,
          priority: canRankAvailability ? override.priority : "IDEAL",
          note: override.note || null,
        })),
    };
    const res = await fetch("/api/availability", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSaving(false);
    if (res.ok) setSaved(true);
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <label className="text-sm font-medium">Time zone</label>
        <Select value={timezone} onValueChange={setTimezone}>
          <SelectTrigger className="max-w-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {getCommonTimezones().map((tz) => (
              <SelectItem key={tz} value={tz}>
                {tz.replace("_", " ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border border-[#DCE8FF] bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-950">
              Repeating schedule
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              These weekly hours repeat until the optional end date.
            </p>
            {canRankAvailability ? null : (
              <p className="mt-1 text-xs text-muted-foreground">
                Ranking hours as Ideal or Backup is available on Standard and up.
              </p>
            )}
          </div>
          <span className="mt-1 inline-flex w-fit rounded-full bg-[#EEF4FF] px-2.5 py-1 text-xs font-medium text-[#315CF6]">
            Repeats weekly
          </span>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="space-y-2 text-sm font-medium">
            Start date
            <Input
              type="date"
              value={activeFrom}
              onChange={(event) => {
                setActiveFrom(event.target.value);
                setSaved(false);
              }}
            />
          </label>
          <label className="space-y-2 text-sm font-medium">
            End date
            <Input
              type="date"
              value={activeUntil}
              onChange={(event) => {
                setActiveUntil(event.target.value);
                setSaved(false);
              }}
            />
          </label>
        </div>
        {dateRangeInvalid && (
          <p className="mt-3 text-sm text-red-600">
            End date must be on or after the start date.
          </p>
        )}
      </div>

      <div className="rounded-lg border border-[#DCE8FF] bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-950">
              Date overrides
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Block holidays or set custom hours for one specific date.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addOverride}>
            <Plus className="h-4 w-4" />
            Add date
          </Button>
        </div>

        <div className="mt-5 space-y-3">
          {overrides.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-5 text-center text-sm text-muted-foreground">
              No date overrides yet.
            </p>
          ) : (
            overrides.map((override, index) => (
              <div
                key={`${override.date}-${index}`}
                className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3"
              >
                <div className="grid gap-3 lg:grid-cols-[160px_180px_1fr_auto]">
                  <Input
                    type="date"
                    value={override.date}
                    onChange={(event) =>
                      updateOverride(index, { date: event.target.value })
                    }
                  />
                  <Select
                    value={override.unavailable ? "blocked" : "custom"}
                    onValueChange={(value) =>
                      updateOverride(index, { unavailable: value === "blocked" })
                    }
                  >
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="blocked">Blocked all day</SelectItem>
                      <SelectItem value="custom">Custom hours</SelectItem>
                    </SelectContent>
                  </Select>
                  {override.unavailable ? (
                    <div className="flex min-h-9 items-center gap-2 rounded-md border border-dashed border-[#AFC7FF] bg-white px-3 text-sm text-muted-foreground">
                      <CalendarX2 className="h-4 w-4" />
                      No booking slots on this date
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <TimeSelect
                        value={override.startTime}
                        onChange={(value) =>
                          updateOverride(index, { startTime: value })
                        }
                      />
                      <span className="text-sm text-muted-foreground">to</span>
                      <TimeSelect
                        value={override.endTime}
                        onChange={(value) =>
                          updateOverride(index, { endTime: value })
                        }
                      />
                      {canRankAvailability ? (
                        <PriorityToggle
                          value={override.priority}
                          onChange={(value) =>
                            updateOverride(index, { priority: value })
                          }
                        />
                      ) : null}
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => {
                      setOverrides((items) =>
                        items.filter((_, i) => i !== index),
                      );
                      setSaved(false);
                    }}
                    aria-label="Remove override"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <Input
                  className="mt-3 bg-white"
                  value={override.note}
                  onChange={(event) =>
                    updateOverride(index, { note: event.target.value })
                  }
                  placeholder="Optional note, e.g. Eid holiday, conference day"
                  maxLength={160}
                />
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-lg border border-[#DCE8FF]">
        {DAYS.map(({ dow, label }, i) => {
          const day = days[dow];
          return (
            <div
              key={dow}
              className={`grid gap-4 px-5 py-4 lg:grid-cols-[150px_1fr_auto] ${
                i !== 0 ? "border-t border-[#DCE8FF]" : ""
              }`}
            >
              <div className="flex items-center gap-3">
                <Switch
                  checked={day.enabled}
                  onCheckedChange={(v) =>
                    updateDay(dow, {
                      enabled: v,
                      blocks:
                        v && day.blocks.length === 0
                          ? [defaultBlock(dow, canRankAvailability)]
                          : day.blocks,
                    })
                  }
                />
                <span className="text-sm font-medium">{label}</span>
              </div>
              {day.enabled ? (
                <div className="space-y-2">
                  {day.blocks.map((block) => (
                    <div
                      key={block.id}
                      className="flex flex-wrap items-center gap-2 rounded-md border border-[#DCE8FF] bg-[#F8FBFF] p-2"
                    >
                      <TimeSelect
                        value={block.startTime}
                        onChange={(v) =>
                          updateBlock(dow, block.id, { startTime: v })
                        }
                      />
                      <span className="text-sm text-muted-foreground">to</span>
                      <TimeSelect
                        value={block.endTime}
                        onChange={(v) =>
                          updateBlock(dow, block.id, { endTime: v })
                        }
                      />
                      {canRankAvailability ? (
                        <PriorityToggle
                          value={block.priority}
                          onChange={(v) =>
                            updateBlock(dow, block.id, { priority: v })
                          }
                        />
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => removeBlock(dow, block.id)}
                        aria-label={`Remove ${label} time block`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">
                  Unavailable
                </span>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addBlock(dow)}
                className="w-fit"
              >
                <Plus className="h-4 w-4" />
                Add hours
              </Button>
            </div>
          );
        })}
      </div>

      {hasInvalidDays && (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p className="font-medium">Please fix your weekly hours.</p>
          <ul className="mt-2 list-inside list-disc space-y-1">
            {[...new Set(invalidDayMessages)].map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-md border border-dashed border-[#AFC7FF] bg-[#EEF4FF]/60 p-4 text-xs text-slate-600">
        <p className="flex items-center gap-1.5 font-medium text-[#315CF6]">
          <Sparkles className="h-3.5 w-3.5" /> Ranked availability
        </p>
        <p className="mt-1.5 leading-relaxed">
          Mark days as <span className="font-medium text-[#315CF6]">Ideal</span>{" "}
          when you're sharpest and{" "}
          <span className="font-medium text-[#315CF6]">Backup</span> when you'd
          take a meeting but prefer not to. Slotly shows ideal windows first on
          your public page.
        </p>
      </div>

      <div className="flex items-center justify-end gap-3">
        {saved && (
          <span className="text-sm text-muted-foreground">Saved ✓</span>
        )}
        <Button onClick={save} disabled={saving || dateRangeInvalid || hasInvalidDays}>
          {saving ? "Saving…" : "Save availability"}
        </Button>
      </div>
    </div>
  );
}

function defaultBlock(
  dow: number,
  canRankAvailability: boolean,
): AvailabilityBlockState {
  return {
    id: makeBlockId(),
    startTime: 9 * 60,
    endTime: 17 * 60,
    priority: canRankAvailability && dow === 5 ? "BACKUP" : "IDEAL",
  };
}

function makeBlockId() {
  return Math.random().toString(36).slice(2, 10);
}

function TimeSelect({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger className="w-28">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TIME_OPTIONS.map((m) => (
          <SelectItem key={m} value={String(m)}>
            {minutesToTime(m)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function PriorityToggle({
  value,
  onChange,
}: {
  value: "IDEAL" | "BACKUP";
  onChange: (v: "IDEAL" | "BACKUP") => void;
}) {
  return (
    <div className="inline-flex items-center rounded-md border border-[#DCE8FF] bg-background p-0.5 text-xs">
      <button
        type="button"
        onClick={() => onChange("IDEAL")}
        className={cn(
          "rounded-[5px] px-2.5 py-1 transition-colors",
          value === "IDEAL"
            ? "bg-[#315CF6]/10 font-medium text-[#315CF6]"
            : "text-slate-600 hover:text-[#315CF6]",
        )}
      >
        Ideal
      </button>
      <button
        type="button"
        onClick={() => onChange("BACKUP")}
        className={cn(
          "rounded-[5px] px-2.5 py-1 transition-colors",
          value === "BACKUP"
            ? "bg-[#EEF4FF] font-medium text-[#315CF6]"
            : "text-slate-600 hover:text-[#315CF6]",
        )}
      >
        Backup
      </button>
    </div>
  );
}
