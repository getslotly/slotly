// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it } from "vitest";
import { csvCell, serializeCsv } from "./csv";

describe("csv serialization", () => {
  it("quotes fields and doubles embedded quotes", () => {
    expect(csvCell('Meeting with "Aisha"')).toBe('"Meeting with ""Aisha"""');
  });

  it("escapes spreadsheet formulas after leading whitespace", () => {
    expect(csvCell("=IMPORTXML(\"https://example.com\")")).toBe(
      `"'=IMPORTXML(""https://example.com"")"`,
    );
    expect(csvCell("  +cmd")).toBe('"\'  +cmd"');
    expect(csvCell("-10")).toBe('"\'-10"');
    expect(csvCell("@user")).toBe('"\'@user"');
  });

  it("serializes rows without dropping empty cells", () => {
    expect(
      serializeCsv([
        ["name", "email", "notes"],
        ["Alex", "", "Booked"],
      ]),
    ).toBe('"name","email","notes"\n"Alex","","Booked"');
  });
});
