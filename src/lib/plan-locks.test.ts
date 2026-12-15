// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// These tests cover the hosted service's plans. Self-hosted installs pass every plan check (see plans.test.ts).
beforeEach(() => {
  process.env.NEXT_PUBLIC_HOSTED = "true";
});
afterAll(() => {
  delete process.env.NEXT_PUBLIC_HOSTED;
});

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  eventTypeFindFirst: vi.fn(),
  eventTypeCreate: vi.fn(),
  customQuestionCount: vi.fn(),
  teamFindUnique: vi.fn(),
  teamCreate: vi.fn(),
  membershipFindFirst: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    eventType: {
      findFirst: mocks.eventTypeFindFirst,
      findMany: vi.fn(async () => []),
      create: mocks.eventTypeCreate,
    },
    customQuestion: { count: mocks.customQuestionCount },
    team: { findUnique: mocks.teamFindUnique, create: mocks.teamCreate },
    teamMembership: { findFirst: mocks.membershipFindFirst },
  },
}));
vi.mock("@/lib/auth", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/lib/mobile-auth", () => ({
  requireMobileUser: mocks.requireUser,
  mobileAuthErrorResponse: () => new Response(null, { status: 401 }),
}));
vi.mock("@/lib/audit-log", () => ({ logAuditEvent: vi.fn(async () => {}) }));
vi.mock("@/lib/team-calendar-sync", () => ({
  syncTeamCalendarEventToConnectedCalendars: vi.fn(async () => {}),
}));

const freeUser = { id: "u-free", plan: "FREE", role: "USER", username: "free" };
const question = { label: "Company?", type: "TEXT" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ranked availability", () => {
  it("is saved as Ideal on Free and kept as chosen on paid plans", async () => {
    const { availabilityPriorityFor } = await import("@/lib/plans");
    expect(availabilityPriorityFor({ plan: "FREE", role: "USER" }, "BACKUP")).toBe("IDEAL");
    expect(availabilityPriorityFor({ plan: "PRO", role: "USER" }, "BACKUP")).toBe("BACKUP");
    expect(availabilityPriorityFor({ plan: "TEAM", role: "USER" }, "BACKUP")).toBe("BACKUP");
    expect(availabilityPriorityFor({ plan: "FREE", role: "SUPER_ADMIN" }, "BACKUP")).toBe(
      "BACKUP",
    );
  });
});

describe("custom questions", () => {
  it("can't be added to a new event type on Free", async () => {
    mocks.requireUser.mockResolvedValue(freeUser);
    const { POST } = await import("@/app/api/event-types/route");
    const res = await POST(
      new Request("https://slotly.test/api/event-types", {
        method: "POST",
        body: JSON.stringify({
          title: "Intro call",
          slug: "intro-call",
          duration: 30,
          customQuestions: [question],
        }),
      }),
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/Standard and up/);
    expect(mocks.eventTypeCreate).not.toHaveBeenCalled();
  });

  it("can be kept and edited on Free when they already existed, but not added to", async () => {
    mocks.requireUser.mockResolvedValue(freeUser);
    mocks.eventTypeFindFirst.mockResolvedValue({
      id: "et-1",
      userId: freeUser.id,
      collectPayment: false,
      requiresApproval: false,
      paymentAmountCents: null,
      promoCode: null,
      promoPercentOff: null,
      promoAmountOffCents: null,
      useCustomAvailability: false,
      managedTemplateId: null,
      managedLockedFields: [],
    });
    mocks.customQuestionCount.mockResolvedValue(1);
    const { PATCH } = await import("@/app/api/event-types/[id]/route");
    const patch = (customQuestions: unknown[]) =>
      PATCH(
        new Request("https://slotly.test/api/event-types/et-1", {
          method: "PATCH",
          body: JSON.stringify({ customQuestions }),
        }),
        { params: Promise.resolve({ id: "et-1" }) },
      );

    const added = await patch([question, { label: "Role?", type: "TEXT" }]);
    expect(added.status).toBe(403);

    // Editing the one existing question passes the plan check (the request then
    // fails later in this test only because the database write isn't mocked).
    const kept = await patch([{ ...question, label: "Company name?" }]).catch(
      (error: unknown) => error,
    );
    expect(kept instanceof Response ? kept.status : 0).not.toBe(403);
    expect(mocks.customQuestionCount).toHaveBeenCalled();
  });
});

describe("recurring team events", () => {
  it("are refused when the team owner is not on the Team plan", async () => {
    mocks.requireUser.mockResolvedValue(freeUser);
    mocks.membershipFindFirst.mockResolvedValue({ id: "m-1", role: "OWNER" });
    mocks.teamFindUnique.mockResolvedValue({ owner: { plan: "PRO", role: "USER" } });
    const { POST } = await import("@/app/api/teams/[id]/calendar-events/route");
    const res = await POST(
      new Request("https://slotly.test/api/teams/t-1/calendar-events", {
        method: "POST",
        body: JSON.stringify({
          title: "Standup",
          startTime: "2027-01-04T15:00:00.000Z",
          endTime: "2027-01-04T15:15:00.000Z",
          occurrences: [
            { startTime: "2027-01-04T15:00:00.000Z", endTime: "2027-01-04T15:15:00.000Z" },
            { startTime: "2027-01-05T15:00:00.000Z", endTime: "2027-01-05T15:15:00.000Z" },
          ],
        }),
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/Team plan/);
  });
});

describe("team creation", () => {
  it("is refused over the mobile API without the Team plan", async () => {
    mocks.requireUser.mockResolvedValue(freeUser);
    const { POST } = await import("@/app/api/mobile/teams/route");
    const res = await POST(
      new Request("https://slotly.test/api/mobile/teams", {
        method: "POST",
        body: JSON.stringify({ name: "My team" }),
      }),
    );
    expect(res.status).toBe(403);
    expect(mocks.teamCreate).not.toHaveBeenCalled();
  });
});
