// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { IS_HOSTED } from "@/lib/hosted";

type Props = {
  canUseBranding: boolean;
  initialLogo: string | null;
  userId: string;
};

const ACCEPT = "image/png,image/jpeg,image/webp";
const MAX_BYTES = 2 * 1024 * 1024;

export function CompanyLogoUpload({
  canUseBranding,
  initialLogo,
  userId,
}: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [logo, setLogo] = useState<string | null>(initialLogo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function persistLogo(companyLogoUrl: string | null) {
    const res = await fetch("/api/users/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyLogoUrl }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error ?? "Could not save company logo.");
    }
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !canUseBranding) return;

    if (!ACCEPT.split(",").includes(file.type)) {
      setError("Use a PNG, JPG, or WEBP logo.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Logo must be 2 MB or smaller.");
      return;
    }

    setError(null);
    setBusy(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
      const path = `${userId}/company-logo-${Date.now()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, {
          contentType: file.type,
          upsert: true,
          cacheControl: "3600",
        });
      if (uploadErr) throw uploadErr;

      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      await persistLogo(data.publicUrl);
      setLogo(data.publicUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Logo upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function onRemove() {
    if (!logo || !canUseBranding) return;
    if (!confirm("Remove your company logo from meeting invites?")) return;
    setBusy(true);
    setError(null);
    try {
      await persistLogo(null);
      setLogo(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-lg border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-slate-900">Company logo</p>
          <p className="mt-1 max-w-md text-sm leading-6 text-slate-600">
            Paid users can add a company logo to meeting confirmations and
            invite-style booking screens.
          </p>
        </div>
        <span className="rounded-full bg-[#EEF4FF] px-3 py-1 text-xs font-medium text-[#315CF6]">
          Standard / Team
        </span>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex h-20 w-36 items-center justify-center rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] p-3">
          {logo ? (
            <Image
              alt="Company logo preview"
              className="max-h-full w-auto object-contain"
              height={64}
              src={logo}
              width={128}
            />
          ) : (
            <span className="text-xs font-medium text-slate-400">No logo</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            onChange={onPick}
            disabled={!canUseBranding || busy}
          />
          <Button
            type="button"
            variant="outline"
            disabled={!canUseBranding || busy}
            onClick={() => fileRef.current?.click()}
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Uploading...
              </>
            ) : (
              <>
                <ImagePlus className="h-4 w-4" />
                {logo ? "Change logo" : "Upload logo"}
              </>
            )}
          </Button>
          {logo ? (
            <Button
              type="button"
              variant="ghost"
              disabled={!canUseBranding || busy}
              onClick={onRemove}
              className="text-muted-foreground"
            >
              <Trash2 className="h-4 w-4" /> Remove
            </Button>
          ) : null}
          {!canUseBranding && IS_HOSTED ? (
            <Button asChild variant="secondary">
              <Link href="/pricing#pricing">Upgrade</Link>
            </Button>
          ) : null}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        PNG, JPG, or WEBP. Up to 2 MB. Transparent horizontal logos work best.
      </p>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </section>
  );
}
