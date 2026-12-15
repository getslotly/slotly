// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { readStrongSecret } from "@/lib/secrets";
import { hasStripeConfig } from "@/lib/stripe";

/**
 * Which third-party integrations this install has credentials for. Pages hide the
 * connect buttons of the ones that aren't configured, so nobody clicks into an error.
 * Server-only: these read secrets from the environment.
 */
export function isGoogleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET);
}

export function isMicrosoftOAuthConfigured(): boolean {
  return Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET);
}

export function isZoomConfigured(): boolean {
  return Boolean(process.env.ZOOM_CLIENT_ID && process.env.ZOOM_CLIENT_SECRET);
}

/** Stripe Connect, for hosts collecting payment on paid event types. */
export function isStripeConnectConfigured(): boolean {
  return hasStripeConfig();
}

export type GuestCalendarProviders = { google: boolean; outlook: boolean };

/** Guest calendar overlay providers: each needs its OAuth app plus the cookie encryption secret. */
export function guestCalendarProviders(): GuestCalendarProviders {
  const cookieSecret = readStrongSecret("GUEST_CALENDAR_COOKIE_SECRET") !== null;
  return {
    google: cookieSecret && isGoogleOAuthConfigured(),
    outlook: cookieSecret && isMicrosoftOAuthConfigured(),
  };
}
