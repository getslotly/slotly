// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

type Member = {
  user: {
    id: string;
    name: string | null;
    username: string;
    email: string;
  };
  active: boolean;
  schedulingEnabled: boolean;
  bookingWeight: number;
};

type EventType = {
  id: string;
  title: string;
  schedulingMode: "ROUND_ROBIN" | "COLLECTIVE";
  active: boolean;
  hosts: Array<{
    userId: string;
    enabled: boolean;
    weight: number;
  }>;
};

type HostDraft = {
  userId: string;
  enabled: boolean;
  weight: number;
};

export function TeamEventTypeManager({
  teamId,
  eventType,
  members,
}: {
  teamId: string;
  eventType: EventType;
  members: Member[];
}) {
  const router = useRouter();
  const eligibleMembers = members.filter(
    (member) => member.active && member.schedulingEnabled,
  );
  const existingHosts = new Map(eventType.hosts.map((host) => [host.userId, host]));
  const [active, setActive] = useState(eventType.active);
  const [schedulingMode, setSchedulingMode] = useState(eventType.schedulingMode);
  const [hosts, setHosts] = useState<HostDraft[]>(() =>
    eligibleMembers.map((member) => {
      const host = existingHosts.get(member.user.id);
      return {
        userId: member.user.id,
        enabled: host?.enabled ?? false,
        weight: host?.weight ?? member.bookingWeight,
      };
    }),
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function updateHost(userId: string, patch: Partial<HostDraft>) {
    setHosts((current) =>
      current.map((host) =>
        host.userId === userId ? { ...host, ...patch } : host,
      ),
    );
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    setError(null);
    const res = await fetch(`/api/teams/${teamId}/event-types`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventTypeId: eventType.id,
        active,
        schedulingMode,
        hosts,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Failed to update team link.");
      return;
    }
    setMessage("Team link updated.");
    router.refresh();
  }

  async function deleteEventType() {
    if (
      !window.confirm(
        `Delete "${eventType.title}"? Existing bookings stay in history, but this team booking link will stop working.`,
      )
    ) {
      return;
    }
    setDeleting(true);
    setMessage(null);
    setError(null);
    const res = await fetch(
      `/api/teams/${teamId}/event-types?eventTypeId=${encodeURIComponent(
        eventType.id,
      )}`,
      { method: "DELETE" },
    );
    const data = await res.json().catch(() => ({}));
    setDeleting(false);
    if (!res.ok) {
      setError(data.error ?? "Failed to delete team link.");
      return;
    }
    setMessage("Team link deleted.");
    router.refresh();
  }

  return (
    <div className="mt-4 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_8rem_8rem]">
        <div className="space-y-1.5">
          <Label className="text-xs">Routing</Label>
          <Select
            value={schedulingMode}
            onValueChange={(value) =>
              setSchedulingMode(value as "ROUND_ROBIN" | "COLLECTIVE")
            }
          >
            <SelectTrigger className="h-8 bg-white text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ROUND_ROBIN">Round-robin</SelectItem>
              <SelectItem value="COLLECTIVE">Collective</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Status</Label>
          <div className="flex h-8 items-center gap-2 rounded-md border border-[#DCE8FF] bg-white px-2">
            <Switch checked={active} onCheckedChange={setActive} />
            <span className="text-xs text-slate-600">
              {active ? "Active" : "Paused"}
            </span>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs opacity-0">Save</Label>
          <Button
            type="button"
            size="sm"
            className="h-8 w-full"
            disabled={
              saving || deleting || hosts.filter((host) => host.enabled).length === 0
            }
            onClick={save}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save
          </Button>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs opacity-0">Delete</Label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 w-full border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={saving || deleting}
            onClick={deleteEventType}
          >
            {deleting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            Delete
          </Button>
        </div>
      </div>

      <div className="mt-3 grid gap-2">
        {eligibleMembers.map((member) => {
          const host = hosts.find((item) => item.userId === member.user.id);
          if (!host) return null;
          return (
            <div
              key={member.user.id}
              className="flex flex-col gap-3 rounded-md border border-[#DCE8FF] bg-white px-3 py-2 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-900">
                  {member.user.name ?? `@${member.user.username}`}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {member.user.email}
                </p>
              </div>
              <div className="flex w-full shrink-0 items-center justify-between gap-2 min-[420px]:w-auto min-[420px]:justify-start">
                {host.enabled ? (
                  <Select
                    value={String(host.weight)}
                    onValueChange={(value) =>
                      updateHost(member.user.id, { weight: Number(value) })
                    }
                  >
                    <SelectTrigger className="h-8 w-20 bg-white text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 10 }, (_, index) => index + 1).map(
                        (weight) => (
                          <SelectItem key={weight} value={String(weight)}>
                            {weight}x
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                ) : null}
                <Switch
                  checked={host.enabled}
                  onCheckedChange={(checked) =>
                    updateHost(member.user.id, { enabled: checked })
                  }
                />
              </div>
            </div>
          );
        })}
      </div>
      {message ? (
        <p className="mt-3 rounded-md border border-[#315CF6]/30 bg-[#315CF6]/10 px-3 py-2 text-xs text-[#315CF6]">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
