// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function CancelBookingButton({
  token,
  disabled,
  collectReason = false,
}: {
  token: string;
  disabled?: boolean;
  collectReason?: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    if (!confirm("Cancel this booking?")) return;
    setSaving(true);
    setError(null);
    const res = await fetch("/api/bookings/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, reason: reason.trim() || undefined }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Unable to cancel this booking.");
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <p className="rounded-md border border-[#315CF6]/30 bg-[#315CF6]/10 px-4 py-3 text-sm font-medium text-[#315CF6]">
        Booking cancelled.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {collectReason ? (
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={500}
          placeholder="Reason for cancelling (optional)"
          className="min-h-24"
        />
      ) : null}
      <Button
        className="w-full sm:w-auto"
        disabled={disabled || saving}
        onClick={cancel}
        variant="destructive"
      >
        {saving ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <XCircle className="h-4 w-4" />
        )}
        Cancel booking
      </Button>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
