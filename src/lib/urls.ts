// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

function trimTrailingSlash(s: string) {
  return s.endsWith("/") ? s.slice(0, -1) : s;
}

export const MARKETING_URL = trimTrailingSlash(
  process.env.NEXT_PUBLIC_MARKETING_URL ?? "http://localhost:3000",
);

export const BOOKING_URL = trimTrailingSlash(
  process.env.NEXT_PUBLIC_BOOKING_URL ?? "http://localhost:3000",
);

export const MARKETING_HOST = new URL(MARKETING_URL).host;
export const BOOKING_HOST = new URL(BOOKING_URL).host;

/** Booking host without port, lowercased (e.g. "slotly.to"). */
export const BOOKING_HOSTNAME = BOOKING_HOST.split(":")[0].toLowerCase();

/** True for the booking host itself or any subdomain of it. */
export function isBookingHostOrSubdomain(host: string): boolean {
  const bare = host.split(":")[0].toLowerCase();
  return bare === BOOKING_HOSTNAME || bare.endsWith(`.${BOOKING_HOSTNAME}`);
}

export function bookingLink(username: string, slug?: string): string {
  return slug
    ? `${BOOKING_URL}/${username}/${slug}`
    : `${BOOKING_URL}/${username}`;
}

export function embedLink(username: string, slug: string): string {
  return `${BOOKING_URL}/embed/${username}/${slug}`;
}

export function displayBookingHost(): string {
  return new URL(BOOKING_URL).host;
}

export function displayBookingPath(username: string, slug?: string): string {
  const host = displayBookingHost();
  return slug ? `${host}/${username}/${slug}` : `${host}/${username}`;
}

const SLOTLY_TO_PUBLIC_PATHS: RegExp[] = [
  /^\/booking\/success\/?$/,
  /^\/api\/slots(?:\/week)?\/?$/,
  /^\/api\/bookings\/?$/,
  /^\/api\/team-slots\/week\/?$/,
  /^\/api\/team-bookings\/?$/,
  /^\/embed\/[^/]+\/[^/]+\/?$/,
  /^\/team\/[^/]+\/[^/]+\/?$/,
  /^\/[^/]+\/?$/,
  /^\/[^/]+\/[^/]+\/?$/,
];

const SLOTLY_TO_BLOCKED_FIRST_SEGMENTS = new Set([
  "dashboard",
  "login",
  "auth",
  "api",
  "_next",
  "embed",
  "icon.svg",
  "logo.svg",
  "opengraph-image",
  "twitter-image",
  "favicon.ico",
  "booking",
]);

export function isPublicBookingPath(pathname: string): boolean {
  const firstSegment = pathname.split("/").filter(Boolean)[0];
  if (firstSegment && SLOTLY_TO_BLOCKED_FIRST_SEGMENTS.has(firstSegment)) {
    return (
      /^\/booking\/success\/?$/.test(pathname) ||
      /^\/api\/slots(?:\/week)?\/?$/.test(pathname) ||
      /^\/api\/bookings\/?$/.test(pathname) ||
      /^\/api\/team-slots\/week\/?$/.test(pathname) ||
      /^\/api\/team-bookings\/?$/.test(pathname) ||
      // The mobile app calls the API on the booking domain. A redirect to the marketing domain
      // would drop its Authorization header (cross-origin), so serve these routes here too.
      // They authenticate with a bearer token only, never cookies.
      /^\/api\/mobile(?:\/|$)/.test(pathname) ||
      /^\/embed\/[^/]+\/[^/]+\/?$/.test(pathname)
    );
  }
  return SLOTLY_TO_PUBLIC_PATHS.some((re) => re.test(pathname));
}

export const DUAL_DOMAIN_MODE = MARKETING_HOST !== BOOKING_HOST;

export function isBookingDomain(host: string | null | undefined): boolean {
  if (!DUAL_DOMAIN_MODE) return false;
  if (!host) return false;
  return isBookingHostOrSubdomain(host);
}
