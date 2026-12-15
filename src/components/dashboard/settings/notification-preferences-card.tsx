// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { BellRing, Loader2, Mail, MessageSquare, UserRoundCheck } from "lucide-react";
import { Switch } from "@/components/ui/switch";

type Preferences = {
  inviteeEmailNotificationsEnabled: boolean;
  inviteeSmsNotificationsEnabled: boolean;
  hostBookingEmailsEnabled: boolean;
};

const OPTIONS: Array<{
  key: keyof Preferences;
  title: string;
  description: string;
  icon: "mail" | "sms" | "host";
}> = [
  {
    key: "inviteeEmailNotificationsEnabled",
    title: "Invitee email reminders and follow-ups",
    description: "Allow automated reminder and follow-up emails for people who book with you.",
    icon: "mail",
  },
  {
    key: "inviteeSmsNotificationsEnabled",
    title: "Invitee SMS reminders",
    description: "Allow SMS reminders when a booking includes a phone number and SMS is configured.",
    icon: "sms",
  },
  {
    key: "hostBookingEmailsEnabled",
    title: "Host booking emails",
    description: "Receive booking, cancellation, and reschedule notifications as the host.",
    icon: "host",
  },
];

export function NotificationPreferencesCard({
  initialPreferences,
  smsAvailable = true,
}: {
  initialPreferences: Preferences;
  /** Hide the SMS toggle when this deployment has no SMS provider set up. */
  smsAvailable?: boolean;
}) {
  const options = smsAvailable
    ? OPTIONS
    : OPTIONS.filter((option) => option.icon !== "sms");
  const [preferences, setPreferences] = useState(initialPreferences);
  const [savingKey, setSavingKey] = useState<keyof Preferences | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(key: keyof Preferences, enabled: boolean) {
    const next = { ...preferences, [key]: enabled };
    setPreferences(next);
    setSavingKey(key);
    setError(null);

    const res = await fetch("/api/settings/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    const data = await res.json().catch(() => ({}));
    setSavingKey(null);
    if (!res.ok) {
      setPreferences(preferences);
      setError(data.error ?? "Could not update notification preferences.");
      return;
    }
    setPreferences(data.preferences ?? next);
  }

  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
          <BellRing className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            Notification preferences
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Set account-level guardrails for automated booking messages.
          </p>
        </div>
      </div>

      <div className="mt-5 divide-y divide-[#DCE8FF] rounded-lg border border-[#DCE8FF]">
        {options.map((option) => (
          <div
            key={option.key}
            className="flex items-center justify-between gap-4 px-4 py-3"
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid h-8 w-8 place-items-center rounded-md bg-[#EEF4FF] text-[#315CF6]">
                {option.icon === "sms" ? (
                  <MessageSquare className="h-4 w-4" />
                ) : option.icon === "host" ? (
                  <UserRoundCheck className="h-4 w-4" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
              </span>
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {option.title}
                </p>
                <p className="text-xs leading-5 text-muted-foreground">
                  {option.description}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {savingKey === option.key ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#315CF6]" />
              ) : null}
              <Switch
                checked={preferences[option.key]}
                onCheckedChange={(checked) => toggle(option.key, checked)}
                aria-label={`Toggle ${option.title}`}
              />
            </div>
          </div>
        ))}
      </div>

      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
    </section>
  );
}
