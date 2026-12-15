// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function DeleteTeamCalendarEventButton({
  endpoint,
  label = "Delete event",
  size = "icon",
}: {
  endpoint: string;
  label?: string;
  size?: "icon" | "text";
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  async function deleteEvent() {
    if (deleting) return;
    if (!confirm("Delete this calendar event? This will also remove synced calendar copies when connected.")) {
      return;
    }

    setDeleting(true);
    const res = await fetch(endpoint, { method: "DELETE" }).catch(() => null);
    setDeleting(false);

    if (!res?.ok) {
      const data = await res?.json().catch(() => null);
      alert(data?.error ?? "Could not delete this calendar event.");
      return;
    }

    router.refresh();
  }

  return (
    <button
      aria-label={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60",
        size === "icon" ? "h-7 w-7" : "min-h-9 px-2.5 py-1.5",
      )}
      disabled={deleting}
      onClick={deleteEvent}
      type="button"
    >
      {deleting ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Trash2 className="h-3.5 w-3.5" />
      )}
      {size === "text" ? <span>{deleting ? "Deleting" : "Delete"}</span> : null}
    </button>
  );
}
