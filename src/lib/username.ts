// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

// App routes and support words: blocked as exact handles (after look-alike normalization).
const SYSTEM_HANDLES = new Set([
  "admin",
  "administrator",
  "api",
  "app",
  "auth",
  "billing",
  "blog",
  "booking",
  "bookings",
  "changelog",
  "contact",
  "customers",
  "dashboard",
  "dev",
  "developer",
  "developers",
  "docs",
  "favicon",
  "favicon.ico",
  "feed",
  "help",
  "hello",
  "home",
  "host",
  "info",
  "legal",
  "login",
  "mail",
  "me",
  "new",
  "news",
  "owner",
  "press",
  "pricing",
  "privacy",
  "public",
  "reset-password",
  "root",
  "security",
  "settings",
  "signin",
  "signup",
  "slotly",
  "slug",
  "static",
  "status",
  "support",
  "system",
  "team",
  "teams",
  "terms",
  "test",
  "user",
  "users",
  "www",
]);

const FORMAT = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])?$/;

export type UsernameValidation =
  | { ok: true; username: string }
  | { ok: false; reason: string };

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function validateUsername(input: string): UsernameValidation {
  const username = normalizeUsername(input);
  if (username.length < 3)
    return { ok: false, reason: "Must be at least 3 characters." };
  if (username.length > 30)
    return { ok: false, reason: "Must be 30 characters or fewer." };
  if (!FORMAT.test(username))
    return {
      ok: false,
      reason: "Only lowercase letters, digits, and hyphens. Can't start or end with a hyphen.",
    };
  if (username.includes("--"))
    return { ok: false, reason: "Hyphens can't appear consecutively." };
  if (isReservedUsername(username))
    return { ok: false, reason: "That handle is reserved." };
  return { ok: true, username };
}

// Booking links live at slotly.to/<handle>, so a handle must not pass for Slotly itself, a payment or
// tech brand, a bank or a government agency. Checks run on every look-alike spelling (see handleVariants).

/** Anything containing these is blocked (Slotly's own name, including getslotly, slotlyhq, sl0tly…). */
const OWN_BRAND = ["slotly"];

/** Blocked as the whole handle, or combined with an IMPERSONATION_WORDS word (paypal-support, verify-chase). */
const PROTECTED_BRANDS = [
  "paypal", "google", "gmail", "apple", "icloud", "microsoft", "outlook", "stripe", "amazon", "venmo",
  "zelle", "cashapp", "coinbase", "irs", "bank", "wellsfargo", "chase", "facebook", "instagram",
  "netflix", "docusign", "usps", "fedex", "bankofamerica", "citibank", "capitalone", "amex",
  "americanexpress", "usbank",
];

/** Words that turn a brand or a prefix into an impersonation handle. */
const IMPERSONATION_WORDS = [
  "support", "help", "helpdesk", "desk", "care", "customer", "customercare", "customerservice",
  "service", "services", "team", "admin", "official", "hq", "login", "signin", "secure", "security",
  "verify", "verification", "account", "accounts", "billing", "payment", "payments", "pay", "refund",
  "refunds", "fraud", "alert", "alerts", "online", "app", "us", "usa",
];

/** Blocked as a prefix of anything ("official-anything", "verifyyouraccount"). */
const BLOCKED_PREFIXES = ["official", "verify", "verification"];

/**
 * Blocked as the whole handle, or followed by a brand, system or impersonation word ("secure-login",
 * "account-paypal"). Not blocked before ordinary words, so "secure-plumbing" and "accounting-pros" stay free.
 */
const GUARDED_PREFIXES = ["secure", "account", "accounts"];

const LOOKALIKES: Record<string, string[]> = {
  "0": ["o"],
  "1": ["l", "i"],
  "3": ["e"],
  "4": ["a"],
  "5": ["s"],
  "7": ["t"],
};

/** Lowercase, drop separators, and expand digit look-alikes: "Sup-p0rt" -> ["support"]. */
export function handleVariants(input: string): string[] {
  const compact = input.trim().toLowerCase().replace(/[-_.\s]/g, "");
  let variants = [""];
  for (const char of compact) {
    const options = LOOKALIKES[char] ? [char, ...LOOKALIKES[char]] : [char];
    variants = variants.flatMap((prefix) => options.map((option) => prefix + option));
    if (variants.length > 256) variants = variants.slice(0, 256);
  }
  return [...new Set(variants)];
}

const SYSTEM_COMPACT = new Set([...SYSTEM_HANDLES].map((handle) => handle.replace(/[-_.]/g, "")));
const SENSITIVE_WORDS = new Set([...IMPERSONATION_WORDS, ...PROTECTED_BRANDS, ...SYSTEM_COMPACT]);

function isReservedVariant(handle: string): boolean {
  if (SYSTEM_COMPACT.has(handle)) return true;
  if (OWN_BRAND.some((brand) => handle.includes(brand))) return true;
  if (BLOCKED_PREFIXES.some((prefix) => handle.startsWith(prefix))) return true;
  for (const prefix of GUARDED_PREFIXES) {
    if (handle === prefix) return true;
    if (handle.startsWith(prefix) && SENSITIVE_WORDS.has(handle.slice(prefix.length))) return true;
  }
  for (const brand of PROTECTED_BRANDS) {
    if (handle === brand) return true;
    if (handle.startsWith(brand) && IMPERSONATION_WORDS.includes(handle.slice(brand.length))) return true;
    if (handle.endsWith(brand) && IMPERSONATION_WORDS.includes(handle.slice(0, -brand.length))) return true;
  }
  return false;
}

export function isReservedUsername(input: string): boolean {
  return handleVariants(input).some(isReservedVariant);
}

/**
 * The handle a new account gets: its name, or name-2, name-3… if that one is reserved or taken.
 * Ends with user-<id>, used when every numbered form is reserved (e.g. "official-…") or taken.
 */
export function signupHandleCandidates(base: string, fallback: string, count = 10): string[] {
  const candidates: string[] = [];
  for (let n = 1; candidates.length < count && n <= count + 1; n += 1) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    if (!isReservedUsername(candidate)) candidates.push(candidate);
  }
  return [...candidates, fallback];
}
