// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { z } from "zod";

const emailSchema = z.string().email();

/** Split the "Additional guests" box into addresses: commas, semicolons or new lines separate them. */
export function parseAdditionalGuestEmails(value: string): string[] {
  return value
    .split(/[,\n;]/)
    .map((email) => email.trim())
    .filter(Boolean)
    .slice(0, 10);
}

/**
 * The error to show for the "Additional guests" list, naming the entries that aren't email addresses,
 * or null when every entry is one. Used by the booking form before it sends and by the booking APIs,
 * so a guest sees which field and which entry to fix instead of a bare "Invalid email address".
 */
export function additionalGuestEmailsError(emails: readonly string[]): string | null {
  const invalid = emails.filter((email) => !emailSchema.safeParse(email.trim()).success);
  if (invalid.length === 0) return null;
  const shown = invalid
    .slice(0, 3)
    .map((email) => `"${email.length > 40 ? `${email.slice(0, 40)}…` : email}"`)
    .join(", ");
  const more = invalid.length > 3 ? ` and ${invalid.length - 3} more` : "";
  return invalid.length === 1
    ? `Additional guests: ${shown} isn't an email address.`
    : `Additional guests: ${shown}${more} aren't email addresses.`;
}

/** Schema for the APIs' additionalGuestEmails field: up to 10 addresses, with the error above. */
export const additionalGuestEmailsSchema = z
  .array(z.string().max(320))
  .max(10, "Additional guests: add at most 10 addresses.")
  .superRefine((emails, ctx) => {
    const message = additionalGuestEmailsError(emails);
    if (message) ctx.addIssue({ code: "custom", message });
  });

/** Message for the main guest email field, so it says which field is wrong. */
export const GUEST_EMAIL_ERROR = "Email: enter a valid email address.";
