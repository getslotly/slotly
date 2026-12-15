// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomBytes } from "crypto";

/** A 32-byte cryptographically random token, base64url-encoded (43 characters). */
export function secureToken(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * The secret links of a new booking: cancel, reschedule and the host's approve/decline link.
 * Each one alone is enough to act on the booking, so each is independently random.
 */
export function bookingTokens(): { cancelToken: string; rescheduleToken: string; approvalToken: string } {
  return { cancelToken: secureToken(), rescheduleToken: secureToken(), approvalToken: secureToken() };
}
