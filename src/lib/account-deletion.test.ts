// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/email", () => ({ sendAccountDeletionAlert: vi.fn() }));

const { daysLeft, deletionDueAt, isOpenDeletionRequest, requestDueAt } = await import(
  "@/lib/account-deletion"
);

describe("account deletion requests", () => {
  const requestedAt = new Date("2026-12-13T12:00:00Z");

  it("is due 30 days after the request", () => {
    expect(deletionDueAt(requestedAt).toISOString()).toBe("2027-01-12T12:00:00.000Z");
  });

  it("uses the stored due date, falling back to 30 days for older requests", () => {
    expect(requestDueAt({ createdAt: requestedAt, metadata: { dueAt: "2027-01-01T00:00:00.000Z" } }).toISOString())
      .toBe("2027-01-01T00:00:00.000Z");
    expect(requestDueAt({ createdAt: requestedAt, metadata: { status: "review_required" } }).toISOString())
      .toBe("2027-01-12T12:00:00.000Z");
  });

  it("stays open until marked reviewed or closed", () => {
    expect(isOpenDeletionRequest({ status: "review_required" })).toBe(true);
    expect(isOpenDeletionRequest(null)).toBe(true);
    expect(isOpenDeletionRequest({ status: "reviewed" })).toBe(false);
    expect(isOpenDeletionRequest({ status: "closed" })).toBe(false);
  });

  it("counts days left, negative when overdue", () => {
    const due = deletionDueAt(requestedAt);
    expect(daysLeft(due, requestedAt)).toBe(30);
    expect(daysLeft(due, new Date("2027-01-14T12:00:00Z"))).toBe(-2);
  });
});
