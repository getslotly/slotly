// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// These tests cover the hosted service's plans. Self-hosted installs pass every plan check (see plans.test.ts).
beforeEach(() => {
  process.env.NEXT_PUBLIC_HOSTED = "true";
});
afterAll(() => {
  delete process.env.NEXT_PUBLIC_HOSTED;
});

const mocks = vi.hoisted(() => ({
  requireMobileUser: vi.fn(),
  lookup: vi.fn(),
  bookingFindFirst: vi.fn(),
  teamFindFirst: vi.fn(),
  teamFindUnique: vi.fn(),
  membershipCount: vi.fn(),
  inviteCount: vi.fn(),
  calendarEventCreate: vi.fn(),
  manageableBookingWhere: vi.fn(),
}));

vi.mock("dns/promises", () => ({ lookup: mocks.lookup }));
vi.mock("@/lib/mobile-auth", () => ({
  requireMobileUser: mocks.requireMobileUser,
  mobileAuthErrorResponse: () => new Response(null, { status: 401 }),
}));
vi.mock("@/lib/dashboard-schedule", () => ({
  manageableBookingWhere: mocks.manageableBookingWhere,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    booking: { findFirst: mocks.bookingFindFirst },
    team: { findFirst: mocks.teamFindFirst, findUnique: mocks.teamFindUnique },
    teamMembership: { count: mocks.membershipCount },
    teamInvite: { count: mocks.inviteCount },
    teamCalendarEvent: { create: mocks.calendarEventCreate },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  },
}));
vi.mock("@/lib/audit-log", () => ({
  logAuditEvent: vi.fn(async () => {}),
  emailDomain: () => "example.com",
}));
vi.mock("@/lib/email", () => ({ sendTeamInvite: vi.fn(), buildInviteAcceptUrl: vi.fn() }));
vi.mock("@/lib/team-calendar-sync", () => ({
  syncTeamCalendarEventToConnectedCalendars: vi.fn(async () => {}),
}));

const member = { id: "u-member", plan: "TEAM", role: "USER", email: "m@example.com" };

beforeAll(async () => {
  // Cold imports of the route modules can be slow on a busy machine.
  await import("@/app/api/mobile/bookings/[id]/cancel/route");
  await import("@/app/api/mobile/calendar/route");
}, 60_000);

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.WEBHOOK_ALLOW_PRIVATE_URLS;
});

describe("mobile booking changes (M1)", () => {
  it("only find bookings the user may manage, not every team booking they can see", async () => {
    const scope = { OR: [{ eventType: { userId: member.id } }] };
    mocks.requireMobileUser.mockResolvedValue(member);
    mocks.manageableBookingWhere.mockResolvedValue(scope);
    mocks.bookingFindFirst.mockResolvedValue(null);
    const { POST } = await import("@/app/api/mobile/bookings/[id]/cancel/route");
    const res = await POST(
      new Request("https://slotly.test/api/mobile/bookings/b-1/cancel", {
        method: "POST",
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: "b-1" }) },
    );
    expect(res.status).toBe(404);
    expect(mocks.manageableBookingWhere).toHaveBeenCalledWith(member.id);
    expect(mocks.bookingFindFirst.mock.calls[0][0].where).toEqual({ id: "b-1", ...scope });
  });
});

describe("seat limit on reactivation (M2)", () => {
  it("refuses to switch a member back on when the owner's seats are full", async () => {
    const { reactivationSeatError } = await import("@/lib/team-invite-create");
    mocks.teamFindUnique.mockResolvedValue({ owner: { plan: "PRO", role: "USER", teamSeats: null } });
    mocks.membershipCount.mockResolvedValue(2);
    mocks.inviteCount.mockResolvedValue(1);
    expect(await reactivationSeatError("t-1")).toMatch(/3-seat plan limit/);

    mocks.inviteCount.mockResolvedValue(0);
    expect(await reactivationSeatError("t-1")).toBeNull();
  });
});

describe("webhook addresses (M3)", () => {
  it("accept only public https URLs when saved", async () => {
    const { webhookUrlError } = await import("@/lib/webhook-url");
    expect(webhookUrlError("https://hooks.example.com/slotly")).toBeNull();
    for (const url of [
      "http://hooks.example.com/slotly",
      "https://localhost/x",
      "https://169.254.169.254/latest/meta-data",
      "https://10.0.0.5/x",
      "https://192.168.1.10/x",
      "https://[::1]/x",
      "https://[::ffff:127.0.0.1]/x",
      "https://db.internal/x",
    ]) {
      expect(webhookUrlError(url), url).not.toBeNull();
    }
  });

  it("refuse to send when a public name now resolves to a private address", async () => {
    const { assertPublicWebhookTarget } = await import("@/lib/webhook-url");
    mocks.lookup.mockResolvedValue([{ address: "10.1.2.3", family: 4 }]);
    await expect(assertPublicWebhookTarget("https://hooks.example.com/x")).rejects.toThrow(
      /public internet address/,
    );
    mocks.lookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    await expect(assertPublicWebhookTarget("https://hooks.example.com/x")).resolves.toBeUndefined();
  });

  it("can be relaxed for a private test install", async () => {
    process.env.WEBHOOK_ALLOW_PRIVATE_URLS = "true";
    const { webhookUrlError } = await import("@/lib/webhook-url");
    expect(webhookUrlError("http://localhost:4000/hook")).toBeNull();
  });
});

describe("mobile recurring team events (M4)", () => {
  it("need the team owner on the Team plan", async () => {
    mocks.requireMobileUser.mockResolvedValue(member);
    mocks.teamFindFirst.mockResolvedValue({
      id: "t-1",
      name: "Team",
      owner: { plan: "PRO", role: "USER" },
    });
    const { POST } = await import("@/app/api/mobile/calendar/route");
    const res = await POST(
      new Request("https://slotly.test/api/mobile/calendar", {
        method: "POST",
        body: JSON.stringify({
          teamId: "t-1",
          title: "Standup",
          startTime: "2027-01-04T15:00:00.000Z",
          endTime: "2027-01-04T15:30:00.000Z",
          recurrenceFrequency: "DAILY",
          recurrenceCount: 5,
        }),
      }),
    );
    expect(res.status).toBe(403);
    expect(mocks.calendarEventCreate).not.toHaveBeenCalled();
  });
});
