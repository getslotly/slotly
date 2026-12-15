// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it } from "vitest";
import { safeRelativePath } from "./safe-redirect";

describe("safeRelativePath", () => {
  it("keeps same-origin relative paths", () => {
    expect(safeRelativePath("/dashboard")).toBe("/dashboard");
    expect(safeRelativePath("/invite/abc?x=1#y")).toBe("/invite/abc?x=1#y");
  });

  it("falls back for missing or non-path values", () => {
    expect(safeRelativePath(null)).toBe("/dashboard");
    expect(safeRelativePath("")).toBe("/dashboard");
    expect(safeRelativePath("dashboard", "/x")).toBe("/x");
  });

  it.each([
    "https://evil.example/",
    "//evil.example",
    "/\\evil.example",
    "/\\/evil.example",
    "@evil.example",
    "javascript:alert(1)",
    "/%0d%0aSet-Cookie:x",
    "/\tevil",
    "/\n/evil.example",
    "/\u007fevil",
  ])("rejects %s", (value) => {
    const result = safeRelativePath(value);
    expect(result.startsWith("/")).toBe(true);
    expect(result.startsWith("//")).toBe(false);
    expect(new URL(result, "http://app.test").origin).toBe("http://app.test");
    expect(`http://app.test${result}`.startsWith("http://app.test/")).toBe(true);
  });

  it("falls back for values over 2000 characters", () => {
    expect(safeRelativePath(`/${"a".repeat(2000)}`)).toBe("/dashboard");
  });
});
