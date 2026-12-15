// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PauseCircle, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EventTypeStatusToggle({
  id,
  title,
  active,
  compact = false,
}: {
  id: string;
  title: string;
  active: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggleStatus() {
    if (
      active &&
      !window.confirm(
        `Pause "${title}"? Its public booking page will stop accepting new bookings.`,
      )
    ) {
      return;
    }

    setSaving(true);
    setError(null);
    const res = await fetch(`/api/event-types/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !active }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Could not update this event type.");
      return;
    }
    router.refresh();
  }

  return (
    <div className={compact ? "relative" : "space-y-2"}>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={toggleStatus}
        disabled={saving}
        className={
          active
            ? "h-7 gap-1.5 border-[#DCE8FF] text-xs text-slate-700 hover:bg-[#EEF4FF]"
            : "h-7 gap-1.5 border-[#AFC7FF] text-xs text-[#315CF6] hover:bg-[#EEF4FF]"
        }
      >
        {saving ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : active ? (
          <PauseCircle className="h-3.5 w-3.5" />
        ) : (
          <PlayCircle className="h-3.5 w-3.5" />
        )}
        {active ? "Pause" : "Reactivate"}
      </Button>
      {error ? (
        <p className="absolute right-0 top-9 z-10 w-56 rounded-md border border-destructive/30 bg-white p-2 text-right text-xs text-destructive shadow-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
