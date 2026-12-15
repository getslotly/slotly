// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";

export function MarkNoShowButton({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function markNoShow() {
    if (!confirm("Mark this booking as no-show?")) return;
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/bookings/${bookingId}/no-show`, {
      method: "POST",
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Could not update this booking.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={markNoShow}
        disabled={saving}
        className="border-[#DCE8FF] text-slate-700 hover:bg-[#EEF4FF]"
      >
        {saving ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <UserX className="h-3.5 w-3.5" />
        )}
        No-show
      </Button>
      {error ? <p className="max-w-44 text-right text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
