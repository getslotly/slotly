// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  userUpdate: vi.fn(),
  userCreate: vi.fn(),
  userCreateMany: vi.fn(),
  queryRaw: vi.fn(),
  generateLink: vi.fn(),
  updateUserById: vi.fn(),
  verifyOtp: vi.fn(),
  samlProfile: { email: "victim@acme.test" } as Record<string, unknown>,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findFirst: mocks.findFirst,
      findUnique: mocks.findUnique,
      update: mocks.userUpdate,
      create: mocks.userCreate,
      createMany: mocks.userCreateMany,
    },
    $queryRaw: mocks.queryRaw,
  },
}));
vi.mock("@/lib/audit-log", () => ({ logAuditEvent: vi.fn(async () => {}) }));
vi.mock("@/lib/invites", () => ({ claimPendingInvitesForUser: vi.fn(async () => {}) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: { admin: { generateLink: mocks.generateLink, updateUserById: mocks.updateUserById } },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { verifyOtp: mocks.verifyOtp, getUser: vi.fn() } }),
}));
vi.mock("@node-saml/node-saml", () => ({
  ValidateInResponseTo: { never: "never" },
  SAML: class {
    async validatePostResponseAsync() {
      return { profile: mocks.samlProfile, loggedOut: false };
    }
  },
}));

const ssoConfig = {
  id: "owner-1",
  ssoDomain: "acme.test",
  ssoProviderName: "Okta",
  ssoEntityId: "https://idp.acme.test",
  ssoSignOnUrl: "https://idp.acme.test/sso",
  ssoCertificate: "MIIBfakecert",
  ssoEnabled: true,
  ssoEnforced: false,
};

function samlPost() {
  const relay = Buffer.from(JSON.stringify({ domain: "acme.test", next: "/dashboard", nonce: "n" })).toString(
    "base64url",
  );
  const form = new FormData();
  form.set("SAMLResponse", "signed-response");
  form.set("RelayState", relay);
  return new Request("https://getslotly.io/api/auth/saml/callback", { method: "POST", body: form });
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_MARKETING_URL", "https://getslotly.io");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.doUnmock("@/lib/auth");
});

describe("SSO switched off (SSO_ENABLED unset)", () => {
  it("refuses setup with a contact-us message, even for a super admin", async () => {
    vi.doMock("@/lib/auth", () => ({ requireUser: mocks.requireUser }));
    mocks.requireUser.mockResolvedValue({ id: "a1", plan: "TEAM", role: "SUPER_ADMIN" });
    const { POST, PATCH } = await import("@/app/api/settings/sso/route");

    for (const handler of [POST, PATCH]) {
      const res = await handler(new Request("https://getslotly.io/api/settings/sso", { method: "POST", body: "{}" }));
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: "Contact us for Enterprise SSO." });
    }
  });

  it("refuses every sign-in step and never looks up a config", async () => {
    const discovery = await import("@/app/api/auth/sso/discovery/route");
    const start = await import("@/app/api/auth/sso/start/route");
    const callback = await import("@/app/api/auth/saml/callback/route");
    const metadata = await import("@/app/saml/metadata/route");

    const found = await discovery.GET(new Request("https://getslotly.io/api/auth/sso/discovery?email=a@acme.test"));
    expect(await found.json()).toEqual({ sso: null });
    expect((await start.GET(new Request("https://getslotly.io/api/auth/sso/start?domain=acme.test"))).status).toBe(404);
    const signIn = await callback.POST(samlPost());
    expect(signIn.headers.get("location")).toBe("https://getslotly.io/login?error=sso_disabled");
    expect((await metadata.GET()).status).toBe(404);

    const { findEnabledSsoConfig } = await import("@/lib/sso");
    expect(await findEnabledSsoConfig("acme.test")).toBeNull();
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expect(mocks.generateLink).not.toHaveBeenCalled();
  });
});

describe("SSO switched on (defences for when it returns)", () => {
  beforeEach(() => vi.stubEnv("SSO_ENABLED", "true"));

  it("serves the SAML metadata only when switched on", async () => {
    const { GET } = await import("@/app/saml/metadata/route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/samlmetadata+xml");
    expect(await res.text()).toContain("<EntityDescriptor");
  });

  it("refuses gmail.com and other public providers as an SSO domain", async () => {
    vi.doMock("@/lib/auth", () => ({ requireUser: mocks.requireUser }));
    mocks.requireUser.mockResolvedValue({ id: "t1", plan: "TEAM", role: "USER" });
    const { POST } = await import("@/app/api/settings/sso/route");

    for (const domain of ["gmail.com", "Outlook.com", "yahoo.co.jp", "icloud.com"]) {
      const res = await POST(
        new Request("https://getslotly.io/api/settings/sso", {
          method: "POST",
          body: JSON.stringify({
            domain,
            providerName: "Mine",
            entityId: "https://idp.example.test",
            signOnUrl: "https://idp.example.test/sso",
            certificate: "MIIB" + "A".repeat(120),
            enabled: true,
            enforced: false,
          }),
        }),
      );
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/not a public email provider/);
    }
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it("decides: create new, sign in to its own accounts, refuse pre-existing ones", async () => {
    const { ssoSignInDecision } = await import("@/lib/sso");
    const config = { ssoDomain: "acme.test" };
    expect(ssoSignInDecision(null, config)).toBe("create");
    expect(ssoSignInDecision({ id: "u", ssoDomain: "acme.test" }, config)).toBe("sign-in");
    expect(ssoSignInDecision({ id: "u", ssoDomain: null }, config)).toBe("refuse");
    expect(ssoSignInDecision({ id: "u", ssoDomain: "other.test" }, config)).toBe("refuse");
  });

  it("cannot sign in to an account that existed before the SSO setup", async () => {
    mocks.findFirst.mockResolvedValue(ssoConfig);
    mocks.queryRaw.mockResolvedValue([{ id: "victim-id", sso_domain: null }]);
    const { POST } = await import("@/app/api/auth/saml/callback/route");

    const res = await POST(samlPost());

    expect(res.headers.get("location")).toBe("https://getslotly.io/login?error=sso_account_exists");
    expect(mocks.generateLink).not.toHaveBeenCalled();
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });

  it("marks an account it creates, so only that SSO setup can sign in to it later", async () => {
    mocks.findFirst.mockResolvedValue(ssoConfig);
    mocks.queryRaw.mockResolvedValue([]);
    mocks.generateLink.mockResolvedValue({
      data: { user: { id: "new-id" }, properties: { hashed_token: "hash" } },
      error: null,
    });
    mocks.updateUserById.mockResolvedValue({ error: null });
    mocks.verifyOtp.mockResolvedValue({ data: { user: { id: "new-id" } }, error: null });
    const { POST } = await import("@/app/api/auth/saml/callback/route");

    const res = await POST(samlPost());

    expect(mocks.updateUserById).toHaveBeenCalledWith("new-id", { app_metadata: { sso_domain: "acme.test" } });
    expect(mocks.verifyOtp).toHaveBeenCalled();
    expect(res.headers.get("location")).toBe("https://getslotly.io/dashboard");
  });
});

describe("email-domain plan grant", () => {
  const base = { id: "11111111-aaaa", email: "someone@example.org", app_metadata: {}, user_metadata: {} };
  // The premium domain comes from the environment (PREMIUM_EMAIL_DOMAINS), never from code.
  beforeEach(() => vi.stubEnv("PREMIUM_EMAIL_DOMAINS", "example.org"));
  // The first load of the real @/lib/auth (next/headers, Supabase) is slow to transform: about 2 s
  // normally and over 20 s on a busy machine. Do it once here with its own timeout, so each test's
  // 5 s limit covers only the plan logic. vi.resetModules() still gives every test a fresh module.
  beforeAll(async () => {
    await import("@/lib/auth");
  }, 60_000);

  it("gives an unconfirmed premium-domain address Free", async () => {
    const { emailDomainPlan } = await import("@/lib/auth");
    expect(emailDomainPlan({ ...base, email_confirmed_at: undefined })).toBe("FREE");
    expect(emailDomainPlan({ ...base, email_confirmed_at: "2026-12-13T00:00:00Z" })).toBe("TEAM");
    expect(
      emailDomainPlan({ ...base, email_confirmed_at: "2026-12-13T00:00:00Z", app_metadata: { sso_domain: "example.org" } }),
    ).toBe("FREE");
  });

  it("creates an unconfirmed account on Free", async () => {
    mocks.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: base.id, plan: "FREE" });
    mocks.userCreateMany.mockResolvedValue({ count: 1 });
    const { getOrCreateUserFromAuthUser } = await import("@/lib/auth");

    await getOrCreateUserFromAuthUser({ ...base, email_confirmed_at: undefined } as never);

    expect(mocks.userCreateMany.mock.calls[0][0].data[0].plan).toBe("FREE");
  });

  it("upgrades on a later sign-in once the address is confirmed, and never touches a paid plan", async () => {
    const { getOrCreateUserFromAuthUser } = await import("@/lib/auth");
    const confirmed = { ...base, email_confirmed_at: "2026-12-13T00:00:00Z" } as never;

    mocks.findUnique.mockResolvedValue({ id: base.id, plan: "FREE" });
    mocks.userUpdate.mockResolvedValue({ id: base.id, plan: "TEAM" });
    expect((await getOrCreateUserFromAuthUser(confirmed)).plan).toBe("TEAM");
    expect(mocks.userUpdate).toHaveBeenCalledWith({ where: { id: base.id }, data: { plan: "TEAM" } });

    mocks.userUpdate.mockClear();
    mocks.findUnique.mockResolvedValue({ id: base.id, plan: "PRO" });
    expect((await getOrCreateUserFromAuthUser(confirmed)).plan).toBe("PRO");
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it("creates a confirmed premium-domain sign-up on Team", async () => {
    mocks.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: base.id, plan: "TEAM" });
    mocks.userCreateMany.mockResolvedValue({ count: 1 });
    const { getOrCreateUserFromAuthUser } = await import("@/lib/auth");

    await getOrCreateUserFromAuthUser({ ...base, email_confirmed_at: "2026-12-13T00:00:00Z" } as never);

    expect(mocks.userCreateMany.mock.calls[0][0].data[0].plan).toBe("TEAM");
  });

  it("creates an SSO account on Free even with a confirmed premium-domain email", async () => {
    mocks.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: base.id, plan: "FREE" });
    mocks.userCreateMany.mockResolvedValue({ count: 1 });
    const { getOrCreateUserFromAuthUser } = await import("@/lib/auth");

    await getOrCreateUserFromAuthUser({
      ...base,
      email_confirmed_at: "2026-12-13T00:00:00Z",
      app_metadata: { sso_domain: "example.org" },
    } as never);

    expect(mocks.userCreateMany.mock.calls[0][0].data[0].plan).toBe("FREE");
  });

  it("keeps an existing SSO account on Free, and leaves a Team account alone", async () => {
    const { getOrCreateUserFromAuthUser } = await import("@/lib/auth");

    mocks.findUnique.mockResolvedValue({ id: base.id, plan: "FREE" });
    const sso = { ...base, email_confirmed_at: "2026-12-13T00:00:00Z", app_metadata: { sso_domain: "example.org" } };
    expect((await getOrCreateUserFromAuthUser(sso as never)).plan).toBe("FREE");

    mocks.findUnique.mockResolvedValue({ id: base.id, plan: "TEAM" });
    expect((await getOrCreateUserFromAuthUser({ ...base, email_confirmed_at: "2026-12-13T00:00:00Z" } as never)).plan).toBe(
      "TEAM",
    );
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it("grants nothing when PREMIUM_EMAIL_DOMAINS is unset", async () => {
    vi.stubEnv("PREMIUM_EMAIL_DOMAINS", "");
    const { emailDomainPlan } = await import("@/lib/auth");
    expect(emailDomainPlan({ ...base, email_confirmed_at: "2026-12-13T00:00:00Z" })).toBe("FREE");
  });

  it("never assigns a reserved handle at sign-up", async () => {
    mocks.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: base.id, plan: "FREE" });
    mocks.userCreateMany.mockResolvedValue({ count: 1 });
    const { getOrCreateUserFromAuthUser } = await import("@/lib/auth");
    const { isReservedUsername } = await import("@/lib/username");

    await getOrCreateUserFromAuthUser({
      ...base,
      email: "someone@other.test",
      email_confirmed_at: "2026-12-13T00:00:00Z",
      user_metadata: { full_name: "Support" },
    } as never);

    const username = mocks.userCreateMany.mock.calls[0][0].data[0].username;
    expect(username).not.toBe("support");
    expect(isReservedUsername(username)).toBe(false);
  });
});
