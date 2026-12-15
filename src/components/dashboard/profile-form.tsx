// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Copy, Loader2 } from "lucide-react";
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
import { getCommonTimezones } from "@/lib/timezone";
import { displayBookingHost, BOOKING_URL } from "@/lib/urls";
import { validateUsername, normalizeUsername } from "@/lib/username";

export function ProfileForm({
  initial,
}: {
  initial: {
    email: string;
    name: string;
    username: string;
    timezone: string;
  };
}) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [username, setUsername] = useState(initial.username);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const handleInputRef = useRef<HTMLInputElement>(null);

  // Defend against password-manager autofill that injects the user's email
  // into the handle field. A valid Slotly handle can never contain "@".
  useEffect(() => {
    if (username.includes("@")) {
      setUsername(initial.username);
    }
  }, [username, initial.username]);

  // Watch the DOM directly: password managers may set input.value without
  // firing a React onChange. Snap the DOM back to the React state value.
  useEffect(() => {
    const el = handleInputRef.current;
    if (!el) return;
    const sync = () => {
      if (el.value !== username) el.value = username;
    };
    const id = window.setInterval(sync, 200);
    return () => window.clearInterval(id);
  }, [username]);

  const usernameChanged = username !== initial.username;
  const validation = usernameChanged
    ? validateUsername(username)
    : ({ ok: true, username } as const);
  const hasChanges =
    name !== initial.name ||
    username !== initial.username ||
    timezone !== initial.timezone;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!validation.ok) {
      setError(validation.reason);
      return;
    }
    setSubmitting(true);
    const payload: Record<string, string> = {};
    if (name !== initial.name) payload.name = name;
    if (username !== initial.username) payload.username = validation.username;
    if (timezone !== initial.timezone) payload.timezone = timezone;

    const res = await fetch("/api/users/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error ?? "Update failed.");
      return;
    }
    setSuccess("Saved.");
    router.refresh();
  }

  async function copyHandle() {
    const url = `${BOOKING_URL}/${initial.username}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8">
      <section className="space-y-2">
        <Label>Email</Label>
        <div className="flex items-center gap-2 rounded-md border border-[#DCE8FF] bg-[#EEF4FF]/70 px-3 py-2 text-sm text-muted-foreground">
          {initial.email}
        </div>
        <p className="text-xs text-muted-foreground">
          Email is managed by your sign-in method and can't be changed here.
        </p>
      </section>

      <section className="space-y-2">
        <Label htmlFor="name">Display name</Label>
        <Input
          id="name"
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Shown to guests on your public booking page.
        </p>
      </section>

      <section className="space-y-2">
        <Label htmlFor="slotly-handle">Your Slotly handle</Label>
        <div className="flex items-center rounded-md border border-[#DCE8FF] bg-background focus-within:ring-2 focus-within:ring-ring">
          <span className="px-3 text-sm text-muted-foreground">
            {displayBookingHost()}/
          </span>
          <input
            ref={handleInputRef}
            id="slotly-handle"
            name="slotly-handle"
            required
            maxLength={30}
            value={username}
            onChange={(e) => {
              const next = e.target.value;
              if (next.includes("@")) {
                // Snap DOM back; React state stays correct.
                if (handleInputRef.current) handleInputRef.current.value = username;
                return;
              }
              setUsername(normalizeUsername(next));
            }}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            data-1p-ignore
            data-lpignore="true"
            className="h-9 flex-1 bg-transparent pr-3 text-sm outline-none placeholder:text-muted-foreground"
          />
          {!usernameChanged && (
            <button
              type="button"
              onClick={copyHandle}
              className="mr-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-600 hover:bg-[#EEF4FF] hover:text-[#315CF6]"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="h-3 w-3 text-[#315CF6]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy
                </>
              )}
            </button>
          )}
        </div>
        {usernameChanged && !validation.ok && (
          <p className="text-xs text-destructive">{validation.reason}</p>
        )}
        {usernameChanged && validation.ok && (
          <div className="flex items-start gap-2 rounded-md border border-[#EA580C]/30 bg-[#EA580C]/10 px-3 py-2 text-xs text-[#7C2D12]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div>
              <p className="font-medium">Heads up:</p>
              <p className="mt-0.5">
                Changing your handle will break any old links you've shared.
                Guests using <code>{displayBookingHost()}/{initial.username}/...</code>{" "}
                will get a 404.
              </p>
            </div>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          3–30 characters. Lowercase letters, digits, and hyphens only.
        </p>
      </section>

      <section className="space-y-2">
        <Label>Time zone</Label>
        <Select value={timezone} onValueChange={setTimezone}>
          <SelectTrigger className="max-w-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[timezone, ...getCommonTimezones().filter((t) => t !== timezone)].map(
              (tz) => (
                <SelectItem key={tz} value={tz}>
                  {tz.replace("_", " ")}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          Used to interpret your weekly availability. Guests still see times in
          their local zone.
        </p>
      </section>

      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3 border-t border-[#DCE8FF] pt-6">
        {success && (
          <span className="text-sm text-muted-foreground">{success} ✓</span>
        )}
        <Button type="submit" disabled={!hasChanges || submitting}>
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            "Save changes"
          )}
        </Button>
      </div>
    </form>
  );
}
