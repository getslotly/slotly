// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Contact } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { parseContactsCsv, serializeContactsCsv } from "./contacts-csv";

function contact(fields: Partial<Contact>): Contact {
  return {
    id: "contact-id",
    userId: "user-id",
    name: "",
    email: "",
    phone: "",
    company: "",
    notes: "",
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...fields,
  } as Contact;
}

const rows = [
  {
    name: "Alex Rivera",
    email: "alex@example.com",
    phone: "(555) 010-0100",
    company: "Northwind",
    notes: "Met at conference",
  },
  {
    name: "Sam O'Neil",
    email: "SAM@EXAMPLE.COM",
    phone: "",
    company: 'Acme, "Global"',
    notes: "Line one\nLine two",
  },
];

describe("contacts CSV", () => {
  it("round-trips contacts with commas, quotes and newlines in fields", () => {
    const csv = serializeContactsCsv(rows.map(contact));
    const parsed = parseContactsCsv(csv);
    expect(parsed).toEqual([
      { ...rows[0] },
      { ...rows[1], email: "sam@example.com" },
    ]);
  });

  it("handles a BOM and blank lines", () => {
    const csv = `\uFEFFname,email,notes\n\nJane,jane@example.com,"One, two"\n\n`;
    expect(parseContactsCsv(csv)).toEqual([
      {
        name: "Jane",
        email: "jane@example.com",
        phone: "",
        company: "",
        notes: "One, two",
      },
    ]);
  });

  it("requires a name column and drops rows without a name", () => {
    expect(() => parseContactsCsv("email,phone\na@example.com,123")).toThrow(
      "CSV needs a name column.",
    );
    expect(
      parseContactsCsv("name,email\n,empty@example.com\nKai,kai@example.com"),
    ).toEqual([
      {
        name: "Kai",
        email: "kai@example.com",
        phone: "",
        company: "",
        notes: "",
      },
    ]);
  });
});
