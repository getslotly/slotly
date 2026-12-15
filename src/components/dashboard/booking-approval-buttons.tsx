// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function BookingApprovalButtons({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [saving, setSaving] = useState<"approve" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(action: "approve" | "decline") {
    if (action === "decline" && !confirm("Decline this booking request?")) {
      return;
    }
    setSaving(action);
    setError(null);
    const res = await fetch(`/api/bookings/${bookingId}/approval`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(null);
    if (!res.ok) {
      setError(data.error ?? "Could not update this request.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => submit("approve")}
          disabled={Boolean(saving)}
          className="bg-[#315CF6] text-white hover:bg-[#2447C6]"
        >
          {saving === "approve" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Check className="h-3.5 w-3.5" />
          )}
          Approve
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => submit("decline")}
          disabled={Boolean(saving)}
          className="border-[#DCE8FF] text-slate-700 hover:bg-[#EEF4FF]"
        >
          {saving === "decline" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <X className="h-3.5 w-3.5" />
          )}
          Decline
        </Button>
      </div>
      {error ? <p className="max-w-56 text-right text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
