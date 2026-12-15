"use client";

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { WAITLIST_CTA, type WaitlistPlan } from "@/lib/waitlist";

/** Email-only waitlist for a paid plan. No account or payment details are collected. */
export function WaitlistForm({
  plan,
  className,
  buttonClassName,
  startOpen = false,
}: {
  plan: WaitlistPlan;
  className?: string;
  buttonClassName?: string;
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  if (status === "done") {
    return (
      <p className={cn("w-full rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800", className)}>
        You&apos;re on the list. We&apos;ll email you when this plan opens. You can use the Free plan
        until then.
      </p>
    );
  }

  if (!open) {
    return (
      <div className={cn("w-full", className)}>
        <Button type="button" className={cn("w-full", buttonClassName)} onClick={() => setOpen(true)}>
          {WAITLIST_CTA}
        </Button>
      </div>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setStatus("saving");
    setError(null);
    const res = await fetch("/api/waitlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, plan }),
    }).catch(() => null);
    if (res?.ok) {
      setStatus("done");
      return;
    }
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    setError(data?.error ?? "Something went wrong. Please try again.");
    setStatus("error");
  }

  return (
    <form onSubmit={submit} className={cn("w-full space-y-2", className)}>
      <label htmlFor={`waitlist-email-${plan}`} className="sr-only">
        Email address
      </label>
      <Input
        id={`waitlist-email-${plan}`}
        type="email"
        required
        maxLength={254}
        autoComplete="email"
        placeholder="you@company.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Button type="submit" className={cn("w-full", buttonClassName)} disabled={status === "saving"}>
        {status === "saving" ? "Joining…" : "Join the waitlist"}
      </Button>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      <p className="text-xs text-muted-foreground">
        We&apos;ll email you when paid plans launch. Unsubscribe anytime.
      </p>
    </form>
  );
}
