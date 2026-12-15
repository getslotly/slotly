// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

/**
 * Returns `value` only if it is a same-origin relative path (e.g. "/dashboard?tab=1"),
 * otherwise `fallback`. Use for every user-supplied redirect target (`next`, `returnTo`, …).
 *
 * Rejects absolute URLs, protocol-relative ("//evil.com"), backslash tricks ("/\evil.com"),
 * userinfo tricks when concatenated to an origin ("@evil.com"), "javascript:" and control characters.
 * Safe to import from client components.
 */
export function safeRelativePath(
  value: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!value || value.length > 2000) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;

  const base = "http://same-origin.invalid";
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return fallback;
  }
  if (url.origin !== base) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
