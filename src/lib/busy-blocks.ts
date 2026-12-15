// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

export type BusyBlock = {
  start: Date;
  end: Date;
  title: string;
};

export function subtractBusyBlocks(
  slots: { start: Date; end: Date; priority: "IDEAL" | "BACKUP" }[],
  busy: BusyBlock[],
) {
  const mutual: typeof slots = [];
  const conflict: typeof slots = [];
  for (const s of slots) {
    const overlap = busy.some(
      (b) =>
        s.start.getTime() < b.end.getTime() &&
        s.end.getTime() > b.start.getTime(),
    );
    if (overlap) conflict.push(s);
    else mutual.push(s);
  }
  return { mutual, conflict };
}
