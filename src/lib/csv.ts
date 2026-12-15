// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

export function serializeCsv(rows: string[][]) {
  return rows
    .map((row) => row.map((cell) => csvCell(cell)).join(","))
    .join("\n");
}

export function csvCell(value: string) {
  const safeValue = escapeSpreadsheetFormula(value);
  return `"${safeValue.replaceAll('"', '""')}"`;
}

function escapeSpreadsheetFormula(value: string) {
  const trimmedStart = value.trimStart();
  if (!trimmedStart) return value;

  if (/^[=+\-@]/.test(trimmedStart)) {
    return `'${value}`;
  }

  return value;
}
