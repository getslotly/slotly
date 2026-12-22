// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const resendSend = vi.hoisted(() => vi.fn());

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: resendSend };
  },
}));

beforeEach(() => {
  vi.resetModules();
  resendSend.mockReset();
  resendSend.mockResolvedValue({ data: { id: "email_123" }, error: null });
  vi.stubEnv("RESEND_API_KEY", undefined);
  vi.stubEnv("NODE_ENV", "test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("email logging", () => {
  it("masks the recipient in the mock log and never logs the raw address", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const { sendProductionTestEmail } = await import("./email");
    const res = await sendProductionTestEmail({ to: "jane@example.com", name: "Jane" });
    expect(res).toEqual({ ok: true, mocked: true });
    expect(log).toHaveBeenCalledWith(
      "[email:mock]",
      expect.objectContaining({ to: "j***@example.com" }),
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain("jane@example.com");
  });

  it("logs only a masked recipient and message id after sending", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("NODE_ENV", "production");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const { sendProductionTestEmail } = await import("./email");
    const res = await sendProductionTestEmail({ to: "jane@example.com", name: "Jane" });
    expect(res).toEqual({ ok: true, id: "email_123" });
    expect(log).toHaveBeenCalledWith("[email:sent]", { to: "j***@example.com", id: "email_123" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("jane@example.com");
  });

  it("does not log the mock body in production when the provider is missing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const { sendProductionTestEmail } = await import("./email");
    const res = await sendProductionTestEmail({ to: "jane@example.com", name: "Jane" });
    expect(res.ok).toBe(false);
    expect(error).toHaveBeenCalledWith(
      "[email:provider-missing]",
      expect.objectContaining({ to: "j***@example.com" }),
    );
    expect(log).not.toHaveBeenCalled();
    expect(JSON.stringify(error.mock.calls)).not.toContain("jane@example.com");
  });
});
