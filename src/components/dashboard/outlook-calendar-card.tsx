// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Loader2, Plug, RefreshCw, ShieldCheck, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

type Props = {
  configured: boolean;
  connection:
    | {
        microsoftEmail: string;
        canCreateEvents: boolean;
        lastSyncedAt: Date | null;
        syncEnabled: boolean;
        checkConflictsEnabled: boolean;
        writeEventsEnabled: boolean;
        primaryCalendarId: string | null;
        conflictCalendarIds: string[];
      }
    | null;
};

type ProviderCalendar = {
  id: string;
  name: string;
  primary: boolean;
  canWrite: boolean;
};

function formatLastSync(d: Date | null): string {
  if (!d) return "Never";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function OutlookCalendarCard({ configured, connection }: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const [disconnecting, setDisconnecting] = useState(false);
  const [preferences, setPreferences] = useState(
    connection
      ? {
          checkConflictsEnabled: connection.checkConflictsEnabled,
          writeEventsEnabled: connection.writeEventsEnabled,
          primaryCalendarId: connection.primaryCalendarId,
          conflictCalendarIds: connection.conflictCalendarIds,
        }
      : null,
  );
  const [savingPreference, setSavingPreference] = useState<string | null>(null);
  const [calendars, setCalendars] = useState<ProviderCalendar[]>([]);
  const [loadingCalendars, setLoadingCalendars] = useState(false);

  const banner = (() => {
    const flag = params.get("outlook");
    if (flag === "connected") {
      return {
        kind: "ok" as const,
        msg: "Outlook Calendar connected. Slotly can use Microsoft busy times and create calendar invites.",
      };
    }
    if (flag?.startsWith("error") || flag?.startsWith("exchange_failed")) {
      return {
        kind: "err" as const,
        msg: "Outlook connection failed. Please check Microsoft OAuth settings and try again.",
      };
    }
    return null;
  })();

  async function disconnect() {
    if (!confirm("Disconnect Outlook Calendar? Slotly will stop checking your Microsoft busy times.")) return;
    setDisconnecting(true);
    const res = await fetch("/api/integrations/outlook/disconnect", {
      method: "POST",
    });
    setDisconnecting(false);
    if (res.ok) router.refresh();
  }

  async function updatePreference(
    key: "checkConflictsEnabled" | "writeEventsEnabled",
    checked: boolean,
  ) {
    if (!preferences) return;
    const next = { ...preferences, [key]: checked };
    setPreferences(next);
    setSavingPreference(key);
    const res = await fetch("/api/integrations/calendar-preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "outlook", ...next }),
    });
    setSavingPreference(null);
    if (!res.ok) {
      setPreferences(preferences);
      return;
    }
    const data = await res.json().catch(() => ({}));
    setPreferences(data.preferences ?? next);
    router.refresh();
  }

  async function saveCalendarSelection(next: {
    primaryCalendarId?: string | null;
    conflictCalendarIds?: string[];
  }) {
    if (!preferences) return;
    const updated = { ...preferences, ...next };
    setPreferences(updated);
    setSavingPreference("calendarSelection");
    const res = await fetch("/api/integrations/calendar-preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "outlook", ...updated }),
    });
    setSavingPreference(null);
    if (!res.ok) {
      setPreferences(preferences);
      return;
    }
    const data = await res.json().catch(() => ({}));
    setPreferences(data.preferences ?? updated);
    router.refresh();
  }

  async function loadCalendars() {
    setLoadingCalendars(true);
    const res = await fetch("/api/integrations/calendars?provider=outlook");
    setLoadingCalendars(false);
    if (!res.ok) return;
    const data = await res.json().catch(() => ({}));
    setCalendars(data.calendars ?? []);
  }

  return (
    <section className="space-y-4 rounded-lg border border-[#DCE8FF] bg-white p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#EEF4FF]">
          <CalendarDays className="h-5 w-5 text-[#315CF6]" />
        </div>
        <div className="flex-1">
          <h2 className="text-base font-semibold">Outlook Calendar</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Block out Microsoft 365 busy times and create Outlook calendar
            invites for confirmed Slotly bookings.
          </p>
        </div>
      </div>

      {banner && (
        <div
          className={
            banner.kind === "ok"
              ? "rounded-md border border-[#315CF6]/30 bg-[#315CF6]/10 px-3 py-2 text-xs text-[#315CF6]"
              : "rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
          }
        >
          {banner.msg}
        </div>
      )}

      {!configured && (
        <div className="rounded-md border border-[#EA580C]/30 bg-[#FFF7ED] px-3 py-2">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
            <p className="text-sm leading-6 text-[#9A3412]">
              Add <code>MICROSOFT_CLIENT_ID</code> and{" "}
              <code>MICROSOFT_CLIENT_SECRET</code> before connecting Outlook.
            </p>
          </div>
        </div>
      )}

      {connection ? (
        <div className="space-y-3">
          <div className="grid gap-2 rounded-md border border-[#DCE8FF] bg-[#EEF4FF]/70 px-3 py-2 text-sm sm:grid-cols-2">
            <div>
              <span className="text-xs uppercase tracking-wide text-muted-foreground">
                Account
              </span>
              <p className="truncate font-medium">{connection.microsoftEmail}</p>
            </div>
            <div>
              <span className="text-xs uppercase tracking-wide text-muted-foreground">
                Last synced
              </span>
              <p className="font-medium">
                {formatLastSync(connection.lastSyncedAt)}
              </p>
            </div>
          </div>
          {!connection.canCreateEvents && (
            <div className="rounded-md border border-[#EA580C]/30 bg-[#FFF7ED] px-3 py-2 text-xs leading-5 text-[#9A3412]">
              Reconnect Outlook to let Slotly create calendar events. Your
              current connection can still be refreshed only if Microsoft
              granted the required scopes.
            </div>
          )}
          {preferences ? (
            <div className="divide-y divide-[#DCE8FF] rounded-md border border-[#DCE8FF] bg-white">
              <CalendarPreferenceRow
                title="Check Outlook busy times"
                description="Hide booking slots that conflict with this Outlook calendar."
                checked={preferences.checkConflictsEnabled}
                saving={savingPreference === "checkConflictsEnabled"}
                onCheckedChange={(checked) =>
                  updatePreference("checkConflictsEnabled", checked)
                }
              />
              <CalendarPreferenceRow
                title="Write new bookings"
                description="Create Outlook calendar events for confirmed Slotly bookings."
                checked={preferences.writeEventsEnabled}
                saving={savingPreference === "writeEventsEnabled"}
                disabled={!connection.canCreateEvents}
                onCheckedChange={(checked) =>
                  updatePreference("writeEventsEnabled", checked)
                }
              />
              <CalendarSelectionRow
                calendars={calendars}
                conflictCalendarIds={preferences.conflictCalendarIds}
                loading={loadingCalendars}
                primaryCalendarId={preferences.primaryCalendarId}
                saving={savingPreference === "calendarSelection"}
                onLoad={loadCalendars}
                onWriteCalendarChange={(calendarId) =>
                  saveCalendarSelection({ primaryCalendarId: calendarId })
                }
                onToggleConflictCalendar={(calendarId, checked) =>
                  saveCalendarSelection({
                    conflictCalendarIds: checked
                      ? Array.from(
                          new Set([
                            ...preferences.conflictCalendarIds,
                            calendarId,
                          ]),
                        )
                      : preferences.conflictCalendarIds.filter(
                          (id) => id !== calendarId,
                        ),
                  })
                }
              />
            </div>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            {!connection.canCreateEvents && configured && (
              <Button asChild>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- API route: needs a full-page request (OAuth redirect / download) */}
                <a href="/api/integrations/outlook/connect">
                  <Plug className="h-4 w-4" /> Reconnect
                </a>
              </Button>
            )}
            <Button variant="outline" onClick={disconnect} disabled={disconnecting}>
              {disconnecting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Disconnecting...
                </>
              ) : (
                <>
                  <Unplug className="h-4 w-4" /> Disconnect
                </>
              )}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-md border border-dashed border-[#AFC7FF] bg-[#EEF4FF]/60 px-3 py-3">
          <p className="text-sm text-muted-foreground">
            Not connected. Add Outlook to prevent Microsoft calendar conflicts
            and create calendar invites for new bookings.
          </p>
          <Button asChild disabled={!configured}>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- API route: needs a full-page request (OAuth redirect / download) */}
            <a href="/api/integrations/outlook/connect">
              <Plug className="h-4 w-4" /> Connect Outlook
            </a>
          </Button>
        </div>
      )}
    </section>
  );
}

function CalendarSelectionRow({
  calendars,
  conflictCalendarIds,
  loading,
  primaryCalendarId,
  saving,
  onLoad,
  onWriteCalendarChange,
  onToggleConflictCalendar,
}: {
  calendars: ProviderCalendar[];
  conflictCalendarIds: string[];
  loading: boolean;
  primaryCalendarId: string | null;
  saving: boolean;
  onLoad: () => void;
  onWriteCalendarChange: (calendarId: string | null) => void;
  onToggleConflictCalendar: (calendarId: string, checked: boolean) => void;
}) {
  return (
    <div className="space-y-3 px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-900">Calendar selection</p>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
            Choose which Outlook calendars block availability and where new
            bookings are written.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onLoad} disabled={loading}>
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Load
        </Button>
      </div>
      <Select
        value={primaryCalendarId ?? "default"}
        onValueChange={(value) =>
          onWriteCalendarChange(value === "default" ? null : value)
        }
        disabled={saving || calendars.length === 0}
      >
        <SelectTrigger>
          <SelectValue placeholder="Write calendar" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="default">Default calendar</SelectItem>
          {calendars
            .filter((calendar) => calendar.canWrite)
            .map((calendar) => (
              <SelectItem key={calendar.id} value={calendar.id}>
                {calendar.name}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
      {calendars.length > 0 ? (
        <div className="grid gap-2">
          {calendars.map((calendar) => {
            const checked =
              conflictCalendarIds.length === 0
                ? calendar.primary
                : conflictCalendarIds.includes(calendar.id);
            return (
              <label
                key={calendar.id}
                className="flex items-center justify-between gap-3 rounded-md border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-2 text-sm"
              >
                <span className="min-w-0 truncate">
                  {calendar.name}
                  {calendar.primary ? " · default" : ""}
                </span>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={saving}
                  onChange={(event) =>
                    onToggleConflictCalendar(calendar.id, event.target.checked)
                  }
                  className="h-4 w-4 rounded border-[#DCE8FF]"
                />
              </label>
            );
          })}
        </div>
      ) : (
        <p className="rounded-md border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-2 text-xs text-muted-foreground">
          Load calendars to choose specific busy calendars and write destination.
        </p>
      )}
    </div>
  );
}

function CalendarPreferenceRow({
  title,
  description,
  checked,
  saving,
  disabled,
  onCheckedChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  saving: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-3 py-3">
      <div>
        <p className="text-sm font-medium text-slate-900">{title}</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
          {description}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {saving ? <Loader2 className="h-4 w-4 animate-spin text-[#315CF6]" /> : null}
        <Switch
          checked={checked}
          disabled={disabled || saving}
          onCheckedChange={onCheckedChange}
          aria-label={title}
        />
      </div>
    </div>
  );
}
