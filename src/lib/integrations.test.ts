// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  guestCalendarProviders,
  isGoogleOAuthConfigured,
  isMicrosoftOAuthConfigured,
  isStripeConnectConfigured,
  isZoomConfigured,
} from "./integrations";

const strongSecret = "k".repeat(48);

function clearIntegrationEnv() {
  for (const name of [
    "GOOGLE_OAUTH_CLIENT_ID",
    "GOOGLE_OAUTH_CLIENT_SECRET",
    "MICROSOFT_CLIENT_ID",
    "MICROSOFT_CLIENT_SECRET",
    "ZOOM_CLIENT_ID",
    "ZOOM_CLIENT_SECRET",
    "STRIPE_SECRET_KEY",
    "GUEST_CALENDAR_COOKIE_SECRET",
  ]) {
    vi.stubEnv(name, "");
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("integration configuration", () => {
  it("reports nothing configured on a fresh install", () => {
    clearIntegrationEnv();
    expect(isGoogleOAuthConfigured()).toBe(false);
    expect(isMicrosoftOAuthConfigured()).toBe(false);
    expect(isZoomConfigured()).toBe(false);
    expect(isStripeConnectConfigured()).toBe(false);
    expect(guestCalendarProviders()).toEqual({ google: false, outlook: false });
  });

  it("needs both the client ID and the secret", () => {
    clearIntegrationEnv();
    vi.stubEnv("MICROSOFT_CLIENT_ID", "client-id");
    expect(isMicrosoftOAuthConfigured()).toBe(false);
    vi.stubEnv("MICROSOFT_CLIENT_SECRET", "client-secret");
    expect(isMicrosoftOAuthConfigured()).toBe(true);
  });

  it("offers a guest calendar provider only with its OAuth app and a strong cookie secret", () => {
    clearIntegrationEnv();
    vi.stubEnv("GOOGLE_OAUTH_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_OAUTH_CLIENT_SECRET", "client-secret");
    expect(guestCalendarProviders()).toEqual({ google: false, outlook: false });

    vi.stubEnv("GUEST_CALENDAR_COOKIE_SECRET", "too-short");
    expect(guestCalendarProviders()).toEqual({ google: false, outlook: false });

    vi.stubEnv("GUEST_CALENDAR_COOKIE_SECRET", strongSecret);
    expect(guestCalendarProviders()).toEqual({ google: true, outlook: false });
  });
});
