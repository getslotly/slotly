// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { BellRing, Loader2, Mail, MessageSquare, Plus, Send, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

type ReminderRule = {
  id: string;
  type:
    | "EMAIL_REMINDER"
    | "SMS_REMINDER"
    | "HOST_EMAIL_REMINDER"
    | "EMAIL_FOLLOW_UP";
  offsetMinutes: number;
  enabled: boolean;
};

export function ReminderWorkflowsCard({
  initialRules,
  initialUsesDefaults = false,
  endpoint = "/api/workflows",
  title = "Reminder workflows",
  description = "Automatically remind invitees before confirmed meetings. Email reminders include full meeting management links; SMS reminders send a shorter mobile prompt when a phone number is available.",
  showDefaultToggle = false,
  smsAvailable = true,
}: {
  initialRules: ReminderRule[];
  initialUsesDefaults?: boolean;
  endpoint?: string;
  title?: string;
  description?: string;
  showDefaultToggle?: boolean;
  /** Hide SMS rules and the SMS option when this deployment has no SMS provider. */
  smsAvailable?: boolean;
}) {
  const [rules, setRules] = useState(initialRules);
  const [usesDefaults, setUsesDefaults] = useState(initialUsesDefaults);
  const [savingRuleId, setSavingRuleId] = useState<string | null>(null);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newType, setNewType] =
    useState<ReminderRule["type"]>("EMAIL_REMINDER");
  const [newAmount, setNewAmount] = useState(2);
  const [newUnit, setNewUnit] = useState<"minutes" | "hours" | "days">("hours");
  const [error, setError] = useState<string | null>(null);

  async function saveRules(next: ReminderRule[], savingId: string | null = null) {
    setRules(next);
    setSavingRuleId(savingId);
    setError(null);

    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(showDefaultToggle ? { usesDefaults: false } : {}),
        reminders: next.map((rule) => ({
          type: rule.type,
          offsetMinutes: rule.offsetMinutes,
          enabled: rule.enabled,
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSavingRuleId(null);
    setAdding(false);
    if (!res.ok) {
      setRules(rules);
      setError(data.error ?? "Could not update reminders.");
      return;
    }
    setRules(data.reminders ?? next);
    setUsesDefaults(Boolean(data.usesDefaults));
  }

  async function toggleRule(target: ReminderRule, enabled: boolean) {
    const next = rules.map((rule) =>
      rule.id === target.id ? { ...rule, enabled } : rule,
    );
    await saveRules(next, target.id);
  }

  async function removeRule(target: ReminderRule) {
    if (rules.length <= 1) {
      setError("Keep at least one workflow rule.");
      return;
    }
    await saveRules(
      rules.filter((rule) => rule.id !== target.id),
      target.id,
    );
  }

  async function addRule() {
    const offsetMinutes = newAmount * unitToMinutes(newUnit);
    if (offsetMinutes < 5 || offsetMinutes > 30 * 24 * 60) {
      setError("Choose a timing between 5 minutes and 30 days.");
      return;
    }
    if (
      rules.some(
        (rule) => rule.type === newType && rule.offsetMinutes === offsetMinutes,
      )
    ) {
      setError("That workflow timing already exists.");
      return;
    }
    if (rules.length >= 8) {
      setError("You can keep up to 8 workflow rules.");
      return;
    }
    setAdding(true);
    await saveRules([
      ...rules,
      {
        id: `new-${newType}-${offsetMinutes}`,
        type: newType,
        offsetMinutes,
        enabled: true,
      },
    ]);
  }

  async function toggleDefaults(checked: boolean) {
    setUsesDefaults(checked);
    setSavingDefaults(true);
    setError(null);

    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        checked
          ? { usesDefaults: true }
          : {
              usesDefaults: false,
              reminders: rules.map((rule) => ({
                type: rule.type,
                offsetMinutes: rule.offsetMinutes,
                enabled: rule.enabled,
              })),
            },
      ),
    });
    const data = await res.json().catch(() => ({}));
    setSavingDefaults(false);
    if (!res.ok) {
      setUsesDefaults(!checked);
      setError(data.error ?? "Could not update reminder defaults.");
      return;
    }
    setRules(data.reminders ?? rules);
    setUsesDefaults(Boolean(data.usesDefaults));
  }

  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
          <BellRing className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold tracking-tight">
            {title}
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {description}
          </p>
        </div>
      </div>

      {showDefaultToggle ? (
        <div className="mt-5 flex items-center justify-between gap-4 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] px-4 py-3">
          <div>
            <p className="text-sm font-medium text-slate-900">
              Use account defaults
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Turn this off to customize reminders for this event type.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {savingDefaults ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#315CF6]" />
            ) : null}
            <Switch
              checked={usesDefaults}
              onCheckedChange={toggleDefaults}
              aria-label="Use account default reminders"
            />
          </div>
        </div>
      ) : null}

      <div className="mt-5 divide-y divide-[#DCE8FF] rounded-lg border border-[#DCE8FF]">
        {rules
          .filter((rule) => smsAvailable || rule.type !== "SMS_REMINDER")
          .map((rule) => (
          <div
            key={rule.id}
            className="flex items-center justify-between gap-4 px-4 py-3"
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid h-8 w-8 place-items-center rounded-md bg-[#EEF4FF] text-[#315CF6]">
                {rule.type === "SMS_REMINDER" ? (
                  <MessageSquare className="h-4 w-4" />
                ) : rule.type === "HOST_EMAIL_REMINDER" ? (
                  <UserRound className="h-4 w-4" />
                ) : rule.type === "EMAIL_FOLLOW_UP" ? (
                  <Send className="h-4 w-4" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
              </span>
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {formatRuleTitle(rule)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {rule.type === "SMS_REMINDER"
                    ? "Requires invitee phone numbers and Twilio environment variables."
                    : rule.type === "HOST_EMAIL_REMINDER"
                      ? "Sent to the host before the meeting starts."
                    : rule.type === "EMAIL_FOLLOW_UP"
                      ? "Sent after the meeting to keep the conversation moving."
                    : "Sent to the invitee with cancel and reschedule links."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {savingRuleId === rule.id ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#315CF6]" />
              ) : null}
              <button
                type="button"
                onClick={() => removeRule(rule)}
                disabled={usesDefaults && showDefaultToggle}
                className="grid h-8 w-8 place-items-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:pointer-events-none disabled:opacity-40"
                title="Remove workflow"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <Switch
                checked={rule.enabled}
                onCheckedChange={(checked) => toggleRule(rule, checked)}
                disabled={usesDefaults && showDefaultToggle}
                aria-label={`Toggle ${formatRuleTitle(rule)}`}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-3 rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] p-3 md:grid-cols-[minmax(0,1.2fr)_6rem_8rem_auto]">
        <Select
          value={newType}
          onValueChange={(value) => setNewType(value as ReminderRule["type"])}
          disabled={usesDefaults && showDefaultToggle}
        >
          <SelectTrigger className="bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="EMAIL_REMINDER">Email reminder</SelectItem>
            {smsAvailable ? (
              <SelectItem value="SMS_REMINDER">SMS reminder</SelectItem>
            ) : null}
            <SelectItem value="HOST_EMAIL_REMINDER">Host email reminder</SelectItem>
            <SelectItem value="EMAIL_FOLLOW_UP">Email follow-up</SelectItem>
          </SelectContent>
        </Select>
        <Input
          type="number"
          min={1}
          max={30}
          value={newAmount}
          disabled={usesDefaults && showDefaultToggle}
          onChange={(event) => setNewAmount(Number(event.target.value))}
          className="bg-white"
          aria-label="Workflow timing amount"
        />
        <Select
          value={newUnit}
          onValueChange={(value) =>
            setNewUnit(value as "minutes" | "hours" | "days")
          }
          disabled={usesDefaults && showDefaultToggle}
        >
          <SelectTrigger className="bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="minutes">Minutes</SelectItem>
            <SelectItem value="hours">Hours</SelectItem>
            <SelectItem value="days">Days</SelectItem>
          </SelectContent>
        </Select>
        <Button
          type="button"
          onClick={addRule}
          disabled={(usesDefaults && showDefaultToggle) || adding}
        >
          {adding ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Add
        </Button>
      </div>


      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
    </section>
  );
}

function unitToMinutes(unit: "minutes" | "hours" | "days") {
  if (unit === "days") return 24 * 60;
  if (unit === "hours") return 60;
  return 1;
}

function formatOffset(minutes: number) {
  if (minutes === 60) return "1 hour before";
  if (minutes % 60 === 0) return `${minutes / 60} hours before`;
  return `${minutes} minutes before`;
}

function formatRuleTitle(rule: ReminderRule) {
  if (rule.type === "EMAIL_FOLLOW_UP") {
    if (rule.offsetMinutes === 24 * 60) return "Email follow-up · 24 hours after";
    if (rule.offsetMinutes % 60 === 0) {
      return `Email follow-up · ${rule.offsetMinutes / 60} hours after`;
    }
    return `Email follow-up · ${rule.offsetMinutes} minutes after`;
  }
  if (rule.type === "HOST_EMAIL_REMINDER") {
    return `Host email · ${formatOffset(rule.offsetMinutes)}`;
  }
  return `${rule.type === "SMS_REMINDER" ? "SMS" : "Email"} · ${formatOffset(
    rule.offsetMinutes,
  )}`;
}
