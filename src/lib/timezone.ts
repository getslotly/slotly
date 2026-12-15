// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { fromZonedTime, toZonedTime, formatInTimeZone } from "date-fns-tz";

export function hostLocalToUtc(
  date: Date,
  minutesOfDay: number,
  hostTz: string,
): Date {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const h = String(Math.floor(minutesOfDay / 60)).padStart(2, "0");
  const min = String(minutesOfDay % 60).padStart(2, "0");
  return fromZonedTime(`${y}-${m}-${d}T${h}:${min}:00`, hostTz);
}

export function utcToHostLocal(utc: Date, hostTz: string): Date {
  return toZonedTime(utc, hostTz);
}

export function formatInTz(utc: Date, tz: string, fmt: string): string {
  return formatInTimeZone(utc, tz, fmt);
}

export function getCommonTimezones(): string[] {
  return [
    "UTC",
    "America/Los_Angeles",
    "America/Denver",
    "America/Chicago",
    "America/New_York",
    "America/Sao_Paulo",
    "Europe/London",
    "Europe/Berlin",
    "Europe/Paris",
    "Africa/Cairo",
    "Asia/Dubai",
    "Asia/Kolkata",
    "Asia/Singapore",
    "Asia/Tokyo",
    "Australia/Sydney",
    "Pacific/Auckland",
  ];
}

/** True if `tz` is an IANA time zone this runtime understands (e.g. "America/Chicago"). */
export function isValidTimezone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length === 0 || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Cookie the login page sets with the browser's time zone, read once when the account is created. */
export const SIGNUP_TZ_COOKIE = "slotly_signup_tz";
