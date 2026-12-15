// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function RenameInlineControl({
  endpoint,
  initialName,
  label,
}: {
  endpoint: string;
  initialName: string;
  label: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(initialName);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const nextName = name.trim();
    if (!nextName || nextName === initialName) {
      setName(initialName);
      setEditing(false);
      return;
    }

    setError(null);
    setSubmitting(true);
    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: nextName }),
    });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    setSubmitting(false);

    if (!res.ok) {
      setError(data?.error ?? `Failed to update ${label.toLowerCase()}.`);
      return;
    }

    setEditing(false);
    router.refresh();
  }

  if (!editing) {
    return (
      <Button
        aria-label={`Rename ${label}`}
        className="h-8 rounded-full px-3 text-xs"
        onClick={() => {
          setName(initialName);
          setError(null);
          setEditing(true);
        }}
        type="button"
        variant="outline"
      >
        <Pencil className="h-3.5 w-3.5" />
        Rename
      </Button>
    );
  }

  return (
    <div className="w-full max-w-md space-y-2">
      <div className="flex flex-col gap-2 min-[420px]:flex-row">
        <Input
          aria-label={`${label} name`}
          autoFocus
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void save();
            if (event.key === "Escape") {
              setName(initialName);
              setEditing(false);
            }
          }}
          value={name}
        />
        <div className="flex gap-2">
          <Button
            aria-label={`Save ${label} name`}
            className="h-9 px-3"
            disabled={submitting}
            onClick={save}
            type="button"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
          </Button>
          <Button
            aria-label="Cancel rename"
            className="h-9 px-3"
            disabled={submitting}
            onClick={() => {
              setName(initialName);
              setEditing(false);
            }}
            type="button"
            variant="outline"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
