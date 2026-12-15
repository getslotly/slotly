// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function TeamOrganizationSelect({
  currentOrganizationId,
  organizations,
  teamId,
}: {
  currentOrganizationId: string;
  organizations: { id: string; name: string }[];
  teamId: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(currentOrganizationId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function moveTeam(nextOrganizationId: string) {
    if (nextOrganizationId === value) return;
    const previous = value;
    setValue(nextOrganizationId);
    setSaving(true);
    setError(null);

    const res = await fetch(`/api/teams/${teamId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId: nextOrganizationId }),
    });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    setSaving(false);

    if (!res.ok) {
      setValue(previous);
      setError(data?.error ?? "Failed to move team.");
      return;
    }

    router.refresh();
  }

  return (
    <div className="space-y-2">
      <div className="flex min-w-0 items-center gap-2">
        <Select value={value} onValueChange={moveTeam} disabled={saving}>
          <SelectTrigger className="min-h-10 min-w-0">
            <SelectValue placeholder="Choose organization" />
          </SelectTrigger>
          <SelectContent>
            {organizations.map((organization) => (
              <SelectItem key={organization.id} value={organization.id}>
                {organization.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {saving ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#315CF6]" />
        ) : null}
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
