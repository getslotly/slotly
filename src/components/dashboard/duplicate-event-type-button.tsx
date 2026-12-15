// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DuplicateEventTypeButton({
  id,
  title,
}: {
  id: string;
  title: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function duplicate() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/event-types/${id}/duplicate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: `${title} copy` }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      eventType?: { id?: string };
      error?: string;
    };
    if (!res.ok || !data.eventType?.id) {
      setError(data.error ?? "Could not duplicate event type.");
      setBusy(false);
      return;
    }
    router.push(`/dashboard/event-types/${data.eventType.id}`);
    router.refresh();
  }

  return (
    <div className="relative">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={duplicate}
        disabled={busy}
        className="h-7 gap-1.5 text-xs"
      >
        {busy ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Copy className="h-3 w-3" />
        )}
        Duplicate
      </Button>
      {error ? (
        <p className="absolute right-0 top-8 z-10 w-56 rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-700 shadow-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
