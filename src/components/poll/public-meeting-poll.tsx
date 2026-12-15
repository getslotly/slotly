// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type PollOption = {
  id: string;
  startTime: string;
  endTime: string;
  votes: number;
};

export function PublicMeetingPoll({
  token,
  options,
}: {
  token: string;
  options: PollOption[];
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [inviteeName, setInviteeName] = useState("");
  const [inviteeEmail, setInviteeEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/meeting-polls/vote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        inviteeName,
        inviteeEmail,
        optionIds: selected,
        notes: notes || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error ?? "Could not submit your vote.");
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <div className="mt-6 rounded-xl border border-[#315CF6]/25 bg-[#315CF6]/10 p-5 text-sm text-[#1D3FBF]">
        Your availability is saved. If your plans change, come back to this
        link and submit again with the same email.
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-5">
      <div className="space-y-3">
        {options.map((option) => {
          const active = selected.includes(option.id);
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => toggle(option.id)}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-lg border p-4 text-left transition-all",
                active
                  ? "border-[#315CF6] bg-[#315CF6]/10 shadow-sm"
                  : "border-[#DCE8FF] bg-white hover:border-[#315CF6]/35",
              )}
            >
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {formatDate(option.startTime)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {option.votes} vote{option.votes === 1 ? "" : "s"} so far
                </p>
              </div>
              <span
                className={cn(
                  "grid h-6 w-6 shrink-0 place-items-center rounded-full border",
                  active
                    ? "border-[#315CF6] bg-[#315CF6] text-white"
                    : "border-[#DCE8FF] bg-white text-transparent",
                )}
              >
                <Check className="h-3.5 w-3.5" />
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="poll-name">Your name</Label>
          <Input
            id="poll-name"
            value={inviteeName}
            onChange={(event) => setInviteeName(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="poll-email">Email</Label>
          <Input
            id="poll-email"
            type="email"
            value={inviteeEmail}
            onChange={(event) => setInviteeEmail(event.target.value)}
            required
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="poll-notes">Notes</Label>
        <Textarea
          id="poll-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Optional context for the host."
        />
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <Button type="submit" className="w-full" disabled={submitting || selected.length === 0}>
        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Submit availability
      </Button>
    </form>
  );
}

function formatDate(date: string) {
  const timeZone =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "UTC";
  return new Date(date).toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  });
}
