// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { hostLocalToUtc } from "@/lib/timezone";

export type ParsedDateParam = Date | null | "invalid";

type DateBound = "start" | "end";

export function parseHostDateParam(
  value: string | null | undefined,
  bound: DateBound,
  timeZone: string,
): ParsedDateParam {
  const parts = parseDateParts(value);
  if (!parts) return null;
  if (parts === "invalid") return "invalid";

  const date = new Date(parts.year, parts.month - 1, parts.day);
  if (
    date.getFullYear() !== parts.year ||
    date.getMonth() !== parts.month - 1 ||
    date.getDate() !== parts.day
  ) {
    return "invalid";
  }

  return hostLocalToUtc(date, bound === "start" ? 0 : 1439, timeZone);
}

export function parseUtcDateParam(
  value: string | null | undefined,
  bound: DateBound,
): ParsedDateParam {
  const parts = parseDateParts(value);
  if (!parts) return null;
  if (parts === "invalid") return "invalid";

  const date = new Date(
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      bound === "start" ? 0 : 23,
      bound === "start" ? 0 : 59,
      bound === "start" ? 0 : 59,
      bound === "start" ? 0 : 999,
    ),
  );
  if (
    date.getUTCFullYear() !== parts.year ||
    date.getUTCMonth() !== parts.month - 1 ||
    date.getUTCDate() !== parts.day
  ) {
    return "invalid";
  }

  return date;
}

export function parseUtcDateTimeParam(
  value: string | null | undefined,
  bound: DateBound,
): ParsedDateParam {
  const clean = value?.trim();
  if (!clean) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return parseUtcDateParam(clean, bound);
  }

  const datePrefix = /^(\d{4})-(\d{2})-(\d{2})T/.exec(clean);
  if (datePrefix && !isValidDateParts({
    day: Number(datePrefix[3]),
    month: Number(datePrefix[2]),
    year: Number(datePrefix[1]),
  })) {
    return "invalid";
  }

  const parsed = new Date(clean);
  if (Number.isNaN(parsed.getTime())) return "invalid";
  return parsed;
}

function parseDateParts(value: string | null | undefined) {
  const clean = value?.trim();
  if (!clean) return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return "invalid" as const;

  return {
    day: Number(match[3]),
    month: Number(match[2]),
    year: Number(match[1]),
  };
}

function isValidDateParts(parts: { day: number; month: number; year: number }) {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return (
    date.getUTCFullYear() === parts.year &&
    date.getUTCMonth() === parts.month - 1 &&
    date.getUTCDate() === parts.day
  );
}
