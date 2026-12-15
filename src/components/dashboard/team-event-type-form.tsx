// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Loader2, Plus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { slugify } from "@/lib/utils";
import { displayBookingHost } from "@/lib/urls";

type TeamMember = {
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

export function TeamEventTypeForm({
  teamId,
  teamSlug,
  members,
}: {
  teamId: string;
  teamSlug: string;
  members: TeamMember[];
}) {
  const router = useRouter();
  const eligibleMembers = useMemo(
    () => members.filter((member) => member.active && member.schedulingEnabled),
    [members],
  );
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [autoSlug, setAutoSlug] = useState(true);
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState(30);
  const [capacity, setCapacity] = useState(1);
  const [schedulingMode, setSchedulingMode] = useState<
    "ROUND_ROBIN" | "COLLECTIVE"
  >("ROUND_ROBIN");
  const [hostUserIds, setHostUserIds] = useState<string[]>(
    eligibleMembers.map((member) => member.user.id),
  );
  const [hostWeights, setHostWeights] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      eligibleMembers.map((member) => [member.user.id, member.bookingWeight]),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function updateTitle(value: string) {
    setTitle(value);
    if (autoSlug) setSlug(slugify(value));
  }

  function toggleHost(userId: string, checked: boolean) {
    setHostUserIds((current) =>
      checked
        ? Array.from(new Set([...current, userId]))
        : current.filter((id) => id !== userId),
    );
    setHostWeights((current) => ({
      ...current,
      [userId]:
        current[userId] ??
        eligibleMembers.find((member) => member.user.id === userId)?.bookingWeight ??
        1,
    }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    const res = await fetch(`/api/teams/${teamId}/event-types`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        slug,
        description,
        duration,
        capacity,
        schedulingMode,
        hostUserIds,
        hostAssignments: hostUserIds.map((userId) => ({
          userId,
          weight: hostWeights[userId] ?? 1,
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Failed to create team event type.");
      return;
    }
    setTitle("");
    setSlug("");
    setAutoSlug(true);
    setDescription("");
    setDuration(30);
    setCapacity(1);
    setSchedulingMode("ROUND_ROBIN");
    setHostUserIds(eligibleMembers.map((member) => member.user.id));
    setHostWeights(
      Object.fromEntries(
        eligibleMembers.map((member) => [member.user.id, member.bookingWeight]),
      ),
    );
    setSuccess(`Created ${data.eventType.title}.`);
    router.refresh();
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-5 rounded-xl border border-[#BFD2FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
          <UsersRound className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            Create team scheduling link
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Build a shared link for round-robin routing or collective availability.
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <Label>Title</Label>
          <Input
            value={title}
            onChange={(event) => updateTitle(event.target.value)}
            placeholder="Team consultation"
            required
          />
        </div>
        <div className="space-y-2">
          <Label>Team URL</Label>
          <div className="flex items-center rounded-md border border-[#DCE8FF] bg-white focus-within:ring-2 focus-within:ring-[#315CF6]/20">
            <span className="inline-flex items-center gap-1 px-3 text-xs text-muted-foreground">
              <Link2 className="h-3 w-3" />
              {displayBookingHost()}/team/{teamSlug}/
            </span>
            <input
              value={slug}
              onChange={(event) => {
                setAutoSlug(false);
                setSlug(slugify(event.target.value));
              }}
              className="h-9 min-w-0 flex-1 bg-transparent pr-3 text-sm outline-none"
              placeholder="consultation"
              required
            />
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <Label>Scheduling mode</Label>
          <Select
            value={schedulingMode}
            onValueChange={(value: "ROUND_ROBIN" | "COLLECTIVE") =>
              setSchedulingMode(value)
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ROUND_ROBIN">Round-robin</SelectItem>
              <SelectItem value="COLLECTIVE">Collective availability</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Duration</Label>
          <Select
            value={String(duration)}
            onValueChange={(value) => setDuration(Number(value))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[15, 30, 45, 60, 90, 120].map((minutes) => (
                <SelectItem key={minutes} value={String(minutes)}>
                  {minutes} minutes
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Slot capacity</Label>
          <Select
            value={String(capacity)}
            onValueChange={(value) => setCapacity(Number(value))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[1, 2, 3, 5, 10, 25, 50, 100].map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {value === 1
                    ? "One invitee per slot"
                    : `${value} invitees per slot`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <Label>Description</Label>
        <Textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Optional public details for guests."
          maxLength={500}
        />
      </div>

      <div className="space-y-2">
        <Label>Hosts</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {eligibleMembers.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-4 text-sm text-muted-foreground">
              No scheduling-enabled members. Enable members in the team table first.
            </p>
          ) : (
            eligibleMembers.map((member) => (
              <label
                key={member.user.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-2 text-sm"
              >
                <span>
                  <span className="block font-medium text-slate-900">
                    {member.user.name ?? `@${member.user.username}`}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Team default {member.bookingWeight}x
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  {hostUserIds.includes(member.user.id) ? (
                    <Select
                      value={String(hostWeights[member.user.id] ?? member.bookingWeight)}
                      onValueChange={(value) =>
                        setHostWeights((current) => ({
                          ...current,
                          [member.user.id]: Number(value),
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 w-20 bg-white">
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
                  <input
                    type="checkbox"
                    checked={hostUserIds.includes(member.user.id)}
                    onChange={(event) =>
                      toggleHost(member.user.id, event.target.checked)
                    }
                    className="h-4 w-4 rounded border-[#DCE8FF]"
                  />
                </span>
              </label>
            ))
          )}
        </div>
      </div>

      {success ? (
        <p className="rounded-md border border-[#315CF6]/30 bg-[#315CF6]/10 px-3 py-2 text-sm text-[#315CF6]">
          {success}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={saving || hostUserIds.length === 0}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        Create team link
      </Button>
    </form>
  );
}
