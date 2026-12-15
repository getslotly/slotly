// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Lock, LockKeyhole, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

type OneOffLink = {
  id: string;
  token: string;
  label: string;
  status: "ACTIVE" | "DISABLED" | "EXHAUSTED";
  maxUses: number;
  usedCount: number;
  expiresAt: string | null;
  eventType: { title: string; duration: number };
};

export function OneOffLinkManager({
  emptyText = "No one-off links yet. Create one to share a controlled booking URL.",
  eventTypes,
  links,
}: {
  emptyText?: string;
  eventTypes: EventOption[];
  links: OneOffLink[];
}) {
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [eventTypeId, setEventTypeId] = useState(eventTypes[0]?.id ?? "");
  const [maxUses, setMaxUses] = useState("1");
  const [expiresAt, setExpiresAt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyLinkId, setBusyLinkId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function createLink(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/one-off-links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label,
        eventTypeId,
        maxUses: Number(maxUses),
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error ?? "Could not create one-off link.");
      return;
    }
    setLabel("");
    setMaxUses("1");
    setExpiresAt("");
    router.refresh();
  }

  async function copyLink(token: string) {
    await navigator.clipboard?.writeText(
      `${BOOKING_URL}/once/${token}`,
    );
  }

  async function updateLinkStatus(link: OneOffLink) {
    const nextStatus = link.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
    setBusyLinkId(link.id);
    setError(null);
    const res = await fetch(`/api/one-off-links/${link.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyLinkId(null);
    if (!res.ok) {
      setError(data.error ?? "Could not update one-off link.");
      return;
    }
    router.refresh();
  }

  async function deleteLink(link: OneOffLink) {
    if (
      !window.confirm(
        `Delete "${link.label}"? This private booking URL will stop working.`,
      )
    ) {
      return;
    }
    setBusyLinkId(link.id);
    setError(null);
    const res = await fetch(`/api/one-off-links/${link.id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    setBusyLinkId(null);
    if (!res.ok) {
      setError(data.error ?? "Could not delete one-off link.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
      <form
        onSubmit={createLink}
        className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <LockKeyhole className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Create one-off link
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Share a private booking link for a specific guest or short-lived
              scheduling moment.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="one-off-label">Label</Label>
            <Input
              id="one-off-label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="Candidate intro"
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
          <div className="space-y-2">
            <Label>Max uses</Label>
            <Select value={maxUses} onValueChange={setMaxUses}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 5, 10, 20].map((uses) => (
                  <SelectItem key={uses} value={String(uses)}>
                    {uses} use{uses === 1 ? "" : "s"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="one-off-expires">Expires</Label>
            <Input
              id="one-off-expires"
              type="datetime-local"
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
            />
          </div>
        </div>

        {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}

        <div className="mt-6 flex justify-end border-t border-[#DCE8FF] pt-5">
          <Button type="submit" disabled={submitting || eventTypes.length === 0}>
            {submitting ? "Creating..." : "Create private link"}
          </Button>
        </div>
      </form>

      <aside className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
        <h2 className="text-base font-semibold tracking-tight">Private links</h2>
        <div className="mt-4 space-y-3">
          {links.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {emptyText}
            </p>
          ) : (
            links.map((link) => (
              <div
                key={link.id}
                className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {link.label}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {link.eventType.title} · {link.usedCount}/{link.maxUses} used
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#315CF6]">
                    {link.status.toLowerCase()}
                  </span>
                </div>
                {link.expiresAt ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Expires {new Date(link.expiresAt).toLocaleString()}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyLink(link.token)}
                  >
                    <Copy className="h-4 w-4" />
                    Copy
                  </Button>
                  <Button asChild type="button" variant="outline" size="sm">
                    <a href={`/once/${link.token}`} target="_blank">
                      Open
                    </a>
                  </Button>
                  {link.status !== "EXHAUSTED" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => updateLinkStatus(link)}
                      disabled={busyLinkId === link.id}
                    >
                      {link.status === "ACTIVE" ? (
                        <Lock className="h-4 w-4" />
                      ) : (
                        <RotateCcw className="h-4 w-4" />
                      )}
                      {link.status === "ACTIVE" ? "Disable" : "Reactivate"}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => deleteLink(link)}
                    disabled={busyLinkId === link.id}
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
