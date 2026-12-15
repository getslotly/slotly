// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { MARKETING_URL } from "@/lib/urls";

export const MICROSOFT_GUEST_AUTH_URL =
  "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
export const MICROSOFT_GUEST_TOKEN_URL =
  "https://login.microsoftonline.com/common/oauth2/v2.0/token";
export const MICROSOFT_GRAPH_URL = "https://graph.microsoft.com/v1.0";

export const OUTLOOK_GUEST_SCOPES = [
  "openid",
  "profile",
  "email",
  "User.Read",
  "Calendars.Read",
];

export function guestOutlookRedirectUri(): string {
  return `${MARKETING_URL}/api/guest-calendar/outlook/callback`;
}
