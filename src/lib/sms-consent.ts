// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

// SMS consent wording shown on booking forms. When the wording changes, bump SMS_CONSENT_VERSION
// and keep the old text in SMS_CONSENT_HISTORY, so each stored booking.smsConsentVersion still
// maps to the exact words the guest agreed to.

export const SMS_CONSENT_VERSION = "2026-12-13";

export function smsConsentText(hostName: string) {
  return `Text me about this booking (confirmation, reminders and changes) from ${hostName} via Slotly. Message and data rates may apply. Message frequency varies. Reply STOP to opt out, HELP for help. Consent is not a condition of booking.`;
}

export const SMS_CONSENT_HISTORY: Record<string, (hostName: string) => string> = {
  [SMS_CONSENT_VERSION]: smsConsentText,
};

/** Consent counts only when the guest ticked the box and gave a phone number. */
export function smsConsentRecord(consent: boolean | undefined, phone: string | null | undefined, now = new Date()) {
  if (!consent || !phone?.trim()) {
    return { smsConsentAt: null, smsConsentVersion: null };
  }
  return { smsConsentAt: now, smsConsentVersion: SMS_CONSENT_VERSION };
}
