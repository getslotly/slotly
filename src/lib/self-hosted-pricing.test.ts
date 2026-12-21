// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const roots = [
  join(process.cwd(), "src/app/dashboard"),
  join(process.cwd(), "src/components/dashboard"),
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

describe("self-hosted dashboard links", () => {
  it("guards every dashboard link to /pricing with IS_HOSTED", () => {
    const unguarded: string[] = [];
    for (const file of roots.flatMap(walk)) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/href="\/pricing/g)) {
        const before = text.slice(Math.max(0, match.index - 300), match.index);
        if (!before.includes("IS_HOSTED")) unguarded.push(file);
      }
    }
    expect(unguarded).toEqual([]);
  });
});
