// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";

export function TeamCalendarSharingToggle({
  teamId,
  initialShared,
}: {
  teamId: string;
  initialShared: boolean;
}) {
  const router = useRouter();
  const [shared, setShared] = useState(initialShared);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function updateSharing(nextShared: boolean) {
    setShared(nextShared);
    setSaving(true);
    setError(null);

    const res = await fetch(`/api/teams/${teamId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shareCalendarWithOrganization: nextShared }),
    });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    setSaving(false);

    if (!res.ok) {
      setShared(!nextShared);
      setError(data?.error ?? "Failed to update team calendar sharing.");
      return;
    }

    router.refresh();
  }

  return (
    <div className="rounded-lg border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            Share this team calendar with the organization
          </p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {shared
              ? "On: this team's bookings and manual calendar events appear in the organization master calendar."
              : "Off: only members of this team can see this team's calendar events."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#315CF6]" />
          ) : null}
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
            {shared ? "Shared" : "Private"}
          </span>
          <Switch
            aria-label="Share this team calendar with the organization"
            checked={shared}
            disabled={saving}
            onCheckedChange={updateSharing}
          />
        </div>
      </div>
      {error ? <p className="mt-3 text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
