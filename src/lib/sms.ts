// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { formatInTz } from "@/lib/timezone";
import { MARKETING_URL } from "@/lib/urls";

type SmsResult =
  | { ok: true }
  | { ok: false; skipped?: boolean; error: string };

export function hasSmsConfig() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_FROM_NUMBER,
  );
}

export async function sendBookingSmsReminder({
  to,
  guestName,
  hostName,
  eventTitle,
  startTime,
  guestTz,
  cancelToken,
  minutesBefore,
  smsConsentAt,
}: {
  to: string | null;
  guestName: string;
  hostName: string;
  eventTitle: string;
  startTime: Date;
  guestTz: string;
  cancelToken: string;
  minutesBefore: number;
  /** When the guest agreed to texts on the booking form. No consent, no SMS. */
  smsConsentAt: Date | null;
}): Promise<SmsResult> {
  if (!to?.trim()) {
    return { ok: false, skipped: true, error: "Invitee has no phone number." };
  }
  if (!smsConsentAt) {
    return { ok: false, skipped: true, error: "Invitee did not consent to SMS." };
  }
  if (!hasSmsConfig()) {
    return { ok: false, skipped: true, error: "SMS provider is not configured." };
  }

  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const token = process.env.TWILIO_AUTH_TOKEN!;
  const from = process.env.TWILIO_FROM_NUMBER!;
  const timeLabel = formatInTz(startTime, guestTz, "EEE, MMM d 'at' h:mm a zzz");
  const body = [
    `Slotly reminder: ${eventTitle} with ${hostName} is ${formatOffset(minutesBefore)}.`,
    `Time: ${timeLabel}.`,
    `Cancel: ${MARKETING_URL}/booking/cancel/${cancelToken}`,
    guestName ? `For ${guestName}.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        From: from,
        To: to,
        Body: body.slice(0, 1400),
      }),
    },
  );

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return {
      ok: false,
      error: `SMS provider failed with ${res.status}: ${text.slice(0, 240)}`,
    };
  }
  return { ok: true };
}

function formatOffset(minutes: number) {
  if (minutes === 60) return "in 1 hour";
  if (minutes % 60 === 0) return `in ${minutes / 60} hours`;
  return `in ${minutes} minutes`;
}
