// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it } from "vitest";
import {
  GUEST_EMAIL_ERROR,
  additionalGuestEmailsError,
  additionalGuestEmailsSchema,
  parseAdditionalGuestEmails,
} from "@/lib/guest-emails";
import { z } from "zod";

describe("parseAdditionalGuestEmails", () => {
  it("splits on commas, semicolons and new lines and drops blanks", () => {
    expect(parseAdditionalGuestEmails("a@example.com, b@example.com;\n\n c@example.com ,")).toEqual([
      "a@example.com",
      "b@example.com",
      "c@example.com",
    ]);
  });

  it("keeps at most 10 entries", () => {
    const many = Array.from({ length: 12 }, (_, i) => `g${i}@example.com`).join(",");
    expect(parseAdditionalGuestEmails(many)).toHaveLength(10);
  });
});

describe("additionalGuestEmailsError", () => {
  it("is null for valid addresses and for an empty list", () => {
    expect(additionalGuestEmailsError([])).toBeNull();
    expect(additionalGuestEmailsError(["a@example.com", " b@example.org "])).toBeNull();
  });

  it("names the field and the entry that isn't an address", () => {
    expect(additionalGuestEmailsError(["This is a Slotly Test"])).toBe(
      'Additional guests: "This is a Slotly Test" isn\'t an email address.',
    );
  });

  it("lists up to three bad entries and counts the rest", () => {
    expect(additionalGuestEmailsError(["ok@example.com", "one", "two", "three", "four", "five"])).toBe(
      'Additional guests: "one", "two", "three" and 2 more aren\'t email addresses.',
    );
  });

  it("shortens a very long entry", () => {
    const message = additionalGuestEmailsError(["x".repeat(60)]);
    expect(message).toContain(`"${"x".repeat(40)}…"`);
  });
});

describe("API schemas", () => {
  const schema = z.object({
    guestEmail: z.string().email(GUEST_EMAIL_ERROR),
    additionalGuestEmails: additionalGuestEmailsSchema.optional(),
  });

  it("accepts a valid booking body", () => {
    expect(schema.safeParse({ guestEmail: "g@example.com", additionalGuestEmails: ["h@example.com"] }).success).toBe(
      true,
    );
    expect(schema.safeParse({ guestEmail: "g@example.com" }).success).toBe(true);
  });

  it("returns the named message for a bad guest list, not a bare 'Invalid email address'", () => {
    const parsed = schema.safeParse({ guestEmail: "g@example.com", additionalGuestEmails: ["This is a Slotly Test"] });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe('Additional guests: "This is a Slotly Test" isn\'t an email address.');
  });

  it("says which field when the main email is wrong", () => {
    const parsed = schema.safeParse({ guestEmail: "not-an-email" });
    expect(parsed.error?.issues[0]?.message).toBe(GUEST_EMAIL_ERROR);
  });

  it("still caps the list at 10", () => {
    const eleven = Array.from({ length: 11 }, (_, i) => `g${i}@example.com`);
    const parsed = schema.safeParse({ guestEmail: "g@example.com", additionalGuestEmails: eleven });
    expect(parsed.success).toBe(false);
  });
});
