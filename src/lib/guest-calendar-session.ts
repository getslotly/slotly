// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { readStrongSecret } from "@/lib/secrets";

export const GUEST_CALENDAR_COOKIE = "slotly_guest_calendar";
const MAX_AGE_SECONDS = 60 * 30;

export type GuestCalendarSession = {
  provider: "google" | "outlook";
  email: string;
  accessToken: string;
  expiresAt: number;
};

export function guestCalendarCookieMaxAge() {
  return MAX_AGE_SECONDS;
}

export function sealGuestCalendarSession(session: GuestCalendarSession) {
  const iv = randomBytes(12);
  const key = encryptionKey();
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify(session);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function openGuestCalendarSession(value?: string | null) {
  if (!value) return null;
  try {
    const [ivRaw, tagRaw, encryptedRaw] = value.split(".");
    if (!ivRaw || !tagRaw || !encryptedRaw) return null;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      encryptionKey(),
      Buffer.from(ivRaw, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagRaw, "base64url"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedRaw, "base64url")),
      decipher.final(),
    ]);
    const parsed = JSON.parse(decrypted.toString("utf8")) as GuestCalendarSession;
    if (
      (parsed.provider !== "google" && parsed.provider !== "outlook") ||
      !parsed.accessToken ||
      !parsed.expiresAt
    ) {
      return null;
    }
    if (parsed.expiresAt <= Date.now() + 15_000) return null;
    return parsed;
  } catch {
    return null;
  }
}

function encryptionKey() {
  // Dedicated secret only: never reuse other credentials as an encryption key.
  const secret = readStrongSecret("GUEST_CALENDAR_COOKIE_SECRET");
  if (!secret) {
    throw new Error(
      "Set GUEST_CALENDAR_COOKIE_SECRET to a random value of at least 32 characters (openssl rand -base64 48).",
    );
  }
  return createHash("sha256").update(secret).digest();
}
