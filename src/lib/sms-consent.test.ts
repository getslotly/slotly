// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterEach, describe, expect, it, vi } from "vitest";
import { SMS_CONSENT_HISTORY, SMS_CONSENT_VERSION, smsConsentRecord } from "@/lib/sms-consent";
import { sendBookingSmsReminder } from "@/lib/sms";

describe("smsConsentRecord", () => {
  const now = new Date("2026-12-13T12:00:00Z");

  it("records consent with the current wording version when ticked and a phone is given", () => {
    expect(smsConsentRecord(true, "+1 512 555 0100", now)).toEqual({
      smsConsentAt: now,
      smsConsentVersion: SMS_CONSENT_VERSION,
    });
  });

  it("records nothing when the box is not ticked or no phone is given", () => {
    const none = { smsConsentAt: null, smsConsentVersion: null };
    expect(smsConsentRecord(false, "+1 512 555 0100", now)).toEqual(none);
    expect(smsConsentRecord(undefined, "+1 512 555 0100", now)).toEqual(none);
    expect(smsConsentRecord(true, "   ", now)).toEqual(none);
    expect(smsConsentRecord(true, null, now)).toEqual(none);
  });

  it("keeps the wording for every stored version", () => {
    expect(SMS_CONSENT_HISTORY[SMS_CONSENT_VERSION]("Maya")).toContain("Reply STOP to opt out");
  });
});

describe("sendBookingSmsReminder", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const base = {
    to: "+15125550100",
    guestName: "Jordan",
    hostName: "Maya",
    eventTitle: "Intro call",
    startTime: new Date("2026-12-14T15:00:00Z"),
    guestTz: "America/Chicago",
    cancelToken: "tok",
    minutesBefore: 60,
  };

  it("sends nothing without recorded consent, even when Twilio is configured", async () => {
    vi.stubEnv("TWILIO_ACCOUNT_SID", "AC_test");
    vi.stubEnv("TWILIO_AUTH_TOKEN", "test");
    vi.stubEnv("TWILIO_FROM_NUMBER", "+15125550199");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendBookingSmsReminder({ ...base, smsConsentAt: null });

    expect(result).toEqual({ ok: false, skipped: true, error: "Invitee did not consent to SMS." });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
