// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarPlus,
  Copy,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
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
import { BOOKING_URL } from "@/lib/urls";

type EventOption = {
  id: string;
  title: string;
  duration: number;
};

type PollRow = {
  id: string;
  title: string;
  publicToken: string;
  status: "OPEN" | "CLOSED" | "FINALIZED";
  eventType: { title: string; duration: number };
  options: Array<{ id: string; startTime: string; endTime: string }>;
  responses: Array<{ id: string }>;
  finalizedBooking: { startTime: string } | null;
};

export function MeetingPollBuilder({
  emptyText = "No meeting polls yet. Create one and share the voting link.",
  eventTypes,
  polls,
  timeZone,
}: {
  emptyText?: string;
  eventTypes: EventOption[];
  polls: PollRow[];
  timeZone: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventTypeId, setEventTypeId] = useState(eventTypes[0]?.id ?? "");
  const [starts, setStarts] = useState(["", ""]);
  const [submitting, setSubmitting] = useState(false);
  const [busyPollId, setBusyPollId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function createPoll(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const res = await fetch("/api/meeting-polls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        eventTypeId,
        starts: starts
          .filter(Boolean)
          .map((value) => new Date(value).toISOString()),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error ?? "Could not create meeting poll.");
      return;
    }
    setTitle("");
    setDescription("");
    setStarts(["", ""]);
    router.refresh();
  }

  async function copyPoll(token: string) {
    await navigator.clipboard?.writeText(
      `${BOOKING_URL}/poll/${token}`,
    );
  }

  async function updatePollStatus(poll: PollRow) {
    const nextStatus = poll.status === "OPEN" ? "CLOSED" : "OPEN";
    setBusyPollId(poll.id);
    setError(null);
    const res = await fetch(`/api/meeting-polls/${poll.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyPollId(null);
    if (!res.ok) {
      setError(data.error ?? "Could not update meeting poll.");
      return;
    }
    router.refresh();
  }

  async function deletePoll(poll: PollRow) {
    if (
      !window.confirm(
        `Delete "${poll.title}"? Votes and poll options will also be removed.`,
      )
    ) {
      return;
    }
    setBusyPollId(poll.id);
    setError(null);
    const res = await fetch(`/api/meeting-polls/${poll.id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    setBusyPollId(null);
    if (!res.ok) {
      setError(data.error ?? "Could not delete meeting poll.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <form
        onSubmit={createPoll}
        className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <CalendarPlus className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Create meeting poll
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Propose a few times, collect votes, then finalize the winner.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="poll-title">Title</Label>
            <Input
              id="poll-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Product sync"
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Event type</Label>
            <Select value={eventTypeId} onValueChange={setEventTypeId}>
              <SelectTrigger>
                <SelectValue placeholder="Select event type" />
              </SelectTrigger>
              <SelectContent>
                {eventTypes.map((eventType) => (
                  <SelectItem key={eventType.id} value={eventType.id}>
                    {eventType.title} · {eventType.duration} min
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="poll-description">Description</Label>
            <Textarea
              id="poll-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Pick every time that works for you."
            />
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <Label>Proposed times</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStarts((current) => [...current, ""])}
              disabled={starts.length >= 12}
            >
              <Plus className="h-4 w-4" />
              Add time
            </Button>
          </div>
          {starts.map((value, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                type="datetime-local"
                value={value}
                onChange={(event) =>
                  setStarts((current) =>
                    current.map((item, i) =>
                      i === index ? event.target.value : item,
                    ),
                  )
                }
                required={index < 2}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={starts.length <= 2}
                onClick={() =>
                  setStarts((current) => current.filter((_, i) => i !== index))
                }
                aria-label="Remove time"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            Times are saved from your browser time zone and shown to invitees in
            their local zone.
          </p>
        </div>

        {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}

        <div className="mt-6 flex justify-end border-t border-[#DCE8FF] pt-5">
          <Button type="submit" disabled={submitting || eventTypes.length === 0}>
            {submitting ? "Creating..." : "Create poll"}
          </Button>
        </div>
      </form>

      <aside className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
        <h2 className="text-base font-semibold tracking-tight">Recent polls</h2>
        <div className="mt-4 space-y-3">
          {polls.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {emptyText}
            </p>
          ) : (
            polls.map((poll) => (
              <div
                key={poll.id}
                className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {poll.title}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {poll.eventType.title} · {poll.responses.length} vote
                      {poll.responses.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#315CF6]">
                    {poll.status.toLowerCase()}
                  </span>
                </div>
                <div className="mt-3 text-xs text-muted-foreground">
                  {poll.finalizedBooking
                    ? `Finalized for ${formatDate(poll.finalizedBooking.startTime, timeZone)}`
                    : `${poll.options.length} options`}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyPoll(poll.publicToken)}
                  >
                    <Copy className="h-4 w-4" />
                    Copy
                  </Button>
                  <Button asChild type="button" variant="outline" size="sm">
                    <a href={`/poll/${poll.publicToken}`} target="_blank">
                      Open
                    </a>
                  </Button>
                  {poll.status !== "FINALIZED" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => updatePollStatus(poll)}
                      disabled={busyPollId === poll.id}
                    >
                      {poll.status === "OPEN" ? (
                        <Lock className="h-4 w-4" />
                      ) : (
                        <RotateCcw className="h-4 w-4" />
                      )}
                      {poll.status === "OPEN" ? "Close" : "Reopen"}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => deletePoll(poll)}
                    disabled={busyPollId === poll.id}
                    className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}

function formatDate(date: string, timeZone: string) {
  return new Date(date).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
}
