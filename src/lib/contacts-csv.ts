// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Contact } from "@prisma/client";
import { csvCell } from "@/lib/csv";

export type ContactCsvRow = {
  name: string;
  email: string;
  phone: string;
  company: string;
  notes: string;
};

const headers: Array<keyof ContactCsvRow> = [
  "name",
  "email",
  "phone",
  "company",
  "notes",
];

export function serializeContactsCsv(contacts: Contact[]) {
  const rows = contacts.map((contact) =>
    headers
      .map((header) => csvCell(String(contact[header] ?? "")))
      .join(","),
  );
  return [headers.join(","), ...rows].join("\n");
}

export function parseContactsCsv(input: string) {
  const rows = parseCsv(input);
  if (rows.length === 0) return [];

  const headerRow = rows[0].map((cell) => normalizeHeader(cell));
  const indexes = Object.fromEntries(
    headers.map((header) => [header, headerRow.indexOf(header)]),
  ) as Record<keyof ContactCsvRow, number>;

  if (indexes.name === -1) {
    throw new Error("CSV needs a name column.");
  }

  return rows
    .slice(1)
    .map((row) => ({
      name: cell(row, indexes.name).slice(0, 120),
      email: cell(row, indexes.email).toLowerCase().slice(0, 160),
      phone: cell(row, indexes.phone).slice(0, 40),
      company: cell(row, indexes.company).slice(0, 120),
      notes: cell(row, indexes.notes).slice(0, 1000),
    }))
    .filter((row) => row.name);
}

function cell(row: string[], index: number) {
  if (index < 0) return "";
  return (row[index] ?? "").trim();
}

function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "");
}

function parseCsv(input: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cellValue = "";
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const next = input[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        cellValue += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(cellValue);
      cellValue = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cellValue);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cellValue = "";
      continue;
    }

    cellValue += char;
  }

  row.push(cellValue);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}
