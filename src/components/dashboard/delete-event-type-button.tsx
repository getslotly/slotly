// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DeleteEventTypeButton({
  id,
  title,
}: {
  id: string;
  title: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onDelete() {
    if (
      !confirm(
        `Delete "${title}"? This cannot be undone. Existing bookings stay in the database but the public booking URL will 404.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/event-types/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Delete failed.");
      setBusy(false);
      return;
    }
    router.push("/dashboard/event-types");
    router.refresh();
  }

  return (
    <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-destructive">Danger zone</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Deleting an event type removes its public booking page immediately.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={onDelete}
          disabled={busy}
          className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Deleting…
            </>
          ) : (
            <>
              <Trash2 className="h-4 w-4" /> Delete event type
            </>
          )}
        </Button>
      </div>
      {error && (
        <p className="text-xs text-destructive">{error}</p>
      )}
    </div>
  );
}
