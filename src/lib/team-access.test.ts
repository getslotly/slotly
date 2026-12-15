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
  requireUser: vi.fn(),
  teamFindUnique: vi.fn(),
  membershipFindFirst: vi.fn(),
  membershipFindMany: vi.fn(),
  membershipCount: vi.fn(),
  membershipCreate: vi.fn(),
  membershipUpdate: vi.fn(),
  membershipUpsert: vi.fn(),
  userFindFirst: vi.fn(),
  userFindUnique: vi.fn(),
  inviteFindFirst: vi.fn(),
  inviteCount: vi.fn(),
  inviteCreate: vi.fn(),
  sendTeamInvite: vi.fn(),
  processBookingReminders: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    team: { findUnique: mocks.teamFindUnique },
    teamMembership: {
      findFirst: mocks.membershipFindFirst,
      findMany: mocks.membershipFindMany,
      count: mocks.membershipCount,
      create: mocks.membershipCreate,
      update: mocks.membershipUpdate,
      upsert: mocks.membershipUpsert,
    },
    user: { findFirst: mocks.userFindFirst, findUnique: mocks.userFindUnique },
    teamInvite: {
      findFirst: mocks.inviteFindFirst,
      count: mocks.inviteCount,
      create: mocks.inviteCreate,
    },
  },
}));
vi.mock("@/lib/auth", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/lib/audit-log", () => ({
  logAuditEvent: vi.fn(async () => {}),
  emailDomain: (email: string) => email.split("@")[1] ?? "",
}));
vi.mock("@/lib/email", () => ({
  sendTeamInvite: mocks.sendTeamInvite,
  buildInviteAcceptUrl: (token: string) => `https://slotly.test/invite/${token}`,
}));

const manager = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "owner@example.test",
  name: "Owner",
  username: "owner",
  plan: "TEAM",
  role: "USER",
};
const victim = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "victim@example.test",
  name: "Victim",
  username: "victimhandle",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireUser.mockResolvedValue(manager);
  mocks.teamFindUnique.mockResolvedValue({
    id: "team-1",
    name: "Attacker team",
    owner: { plan: "TEAM", role: "USER", teamSeats: 5 },
  });
  mocks.membershipCount.mockResolvedValue(1);
  mocks.inviteCount.mockResolvedValue(0);
  mocks.inviteFindFirst.mockResolvedValue(null);
  mocks.inviteCreate.mockImplementation(async ({ data }) => ({
    id: "invite-1",
    ...data,
    acceptedAt: null,
    invitedAt: new Date(),
  }));
  mocks.sendTeamInvite.mockResolvedValue(undefined);
});

describe("adding an existing Slotly user to a team", () => {
  it("sends an invite instead of creating a membership, and never returns their email", async () => {
    mocks.membershipFindFirst.mockImplementation(async ({ where }) =>
      where.userId === manager.id ? { id: "m-1", role: "OWNER" } : null,
    );
    mocks.userFindFirst.mockResolvedValue(victim);

    const { POST } = await import("@/app/api/teams/[id]/members/route");
    const res = await POST(
      new Request("https://slotly.test/api/teams/team-1/members", {
        method: "POST",
        body: JSON.stringify({ identifier: "victimhandle" }),
      }),
      { params: Promise.resolve({ id: "team-1" }) },
    );

    expect(res.status).toBe(202);
    const body = await res.json();
    expect(body).toMatchObject({ invited: true, user: { username: "victimhandle" } });
    expect(JSON.stringify(body)).not.toContain(victim.email);
    expect(mocks.membershipCreate).not.toHaveBeenCalled();
    expect(mocks.membershipUpdate).not.toHaveBeenCalled();
    expect(mocks.membershipUpsert).not.toHaveBeenCalled();
    expect(mocks.inviteCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ teamId: "team-1", email: victim.email }),
      }),
    );
    expect(mocks.sendTeamInvite).toHaveBeenCalledWith(
      expect.objectContaining({ to: victim.email }),
    );
  });

  it("does not send a second invite while one is pending", async () => {
    mocks.membershipFindFirst.mockImplementation(async ({ where }) =>
      where.userId === manager.id ? { id: "m-1", role: "OWNER" } : null,
    );
    mocks.userFindFirst.mockResolvedValue(victim);
    mocks.inviteFindFirst.mockResolvedValue({
      id: "invite-0",
      role: "MEMBER",
      expiresAt: new Date(Date.now() + 86_400_000),
    });

    const { POST } = await import("@/app/api/teams/[id]/members/route");
    const res = await POST(
      new Request("https://slotly.test/api/teams/team-1/members", {
        method: "POST",
        body: JSON.stringify({ identifier: "victimhandle" }),
      }),
      { params: Promise.resolve({ id: "team-1" }) },
    );

    expect(res.status).toBe(202);
    expect((await res.json()).alreadyPending).toBe(true);
    expect(mocks.inviteCreate).not.toHaveBeenCalled();
    expect(mocks.sendTeamInvite).not.toHaveBeenCalled();
  });
});

describe("SCIM tokens", () => {
  it("stop working once the holder is no longer an owner or admin of the team", async () => {
    mocks.userFindUnique.mockResolvedValue({ ...manager, scimTeamId: "team-1" });
    mocks.membershipFindFirst.mockResolvedValue(null);

    const { requireScimOwner } = await import("@/lib/scim");
    await expect(
      requireScimOwner(
        new Request("https://slotly.test/api/scim/v2/Users", {
          headers: { authorization: "Bearer scim_slotly_token" },
        }),
      ),
    ).rejects.toThrow("UNAUTHORIZED");
    expect(mocks.membershipFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          teamId: "team-1",
          userId: manager.id,
          active: true,
          role: { in: ["OWNER", "ADMIN"] },
        }),
      }),
    );
  });

  it("keep working for a current team admin", async () => {
    mocks.userFindUnique.mockResolvedValue({ ...manager, scimTeamId: "team-1" });
    mocks.membershipFindFirst.mockResolvedValue({ id: "m-1" });

    const { requireScimOwner } = await import("@/lib/scim");
    await expect(
      requireScimOwner(
        new Request("https://slotly.test/api/scim/v2/Users", {
          headers: { authorization: "Bearer scim_slotly_token" },
        }),
      ),
    ).resolves.toMatchObject({ id: manager.id });
  });
});

describe("manageableBookingWhere", () => {
  it("covers own bookings and managed teams' event types, never teammates' personal bookings", async () => {
    mocks.membershipFindMany.mockResolvedValue([{ teamId: "team-1" }]);
    const { manageableBookingWhere } = await import("@/lib/dashboard-schedule");
    const where = await manageableBookingWhere(manager.id);

    expect(where.OR).toEqual([
      { eventType: { userId: manager.id } },
      { assignedHostId: manager.id },
      { teamEventType: { team: { organization: { ownerId: manager.id } } } },
      { teamEventType: { teamId: { in: ["team-1"] } } },
    ]);
    expect(mocks.membershipFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ role: { in: ["OWNER", "ADMIN"] } }),
      }),
    );
  });
});

describe("SMS reminders", () => {
  // The first import of @/lib/workflows loads email, SMS and Prisma and can take
  // 20 s on a busy machine; do it once here so the test's own 5 s timeout only
  // covers the plan logic.
  beforeAll(async () => {
    await import("@/lib/workflows");
  }, 60_000);

  it("are switched off when saved by a user without a paid plan", async () => {
    const { enforceSmsPlan } = await import("@/lib/workflows");
    const rules = [
      { type: "SMS_REMINDER", offsetMinutes: 60, enabled: true },
      { type: "EMAIL_REMINDER", offsetMinutes: 60, enabled: true },
    ];
    expect(enforceSmsPlan({ plan: "FREE", role: "USER" }, rules)).toEqual([
      { type: "SMS_REMINDER", offsetMinutes: 60, enabled: false },
      { type: "EMAIL_REMINDER", offsetMinutes: 60, enabled: true },
    ]);
    expect(enforceSmsPlan({ plan: "PRO", role: "USER" }, rules)).toEqual(rules);
  });
});

describe("reminders cron", () => {
  it("accepts Vercel Cron's GET with the cron secret and rejects it without", async () => {
    vi.resetModules();
    vi.doMock("@/lib/workflows", () => ({
      processBookingReminders: mocks.processBookingReminders,
    }));
    mocks.processBookingReminders.mockResolvedValue({ sent: 0 });
    const secret = "unit-test-only-cron-secret-aaaaaaaaaaaaaaaa";
    vi.stubEnv("CRON_SECRET", secret);

    const { GET } = await import("@/app/api/workflows/reminders/route");
    const denied = await GET(new Request("https://slotly.test/api/workflows/reminders"));
    expect(denied.status).toBe(401);
    expect(mocks.processBookingReminders).not.toHaveBeenCalled();

    const ok = await GET(
      new Request("https://slotly.test/api/workflows/reminders", {
        headers: { authorization: `Bearer ${secret}` },
      }),
    );
    expect(ok.status).toBe(200);
    expect(mocks.processBookingReminders).toHaveBeenCalledWith(
      expect.objectContaining({ windowMinutes: 15 }),
    );
    vi.unstubAllEnvs();
    vi.doUnmock("@/lib/workflows");
  });
});
