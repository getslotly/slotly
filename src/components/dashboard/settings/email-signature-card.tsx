// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { IS_HOSTED } from "@/lib/hosted";

type Props = {
  canUseBranding: boolean;
  initialSignature: string | null;
  initialConfirmationIntro: string | null;
  initialReminderIntro: string | null;
};

export function EmailSignatureCard({
  canUseBranding,
  initialSignature,
  initialConfirmationIntro,
  initialReminderIntro,
}: Props) {
  const router = useRouter();
  const [signature, setSignature] = useState(initialSignature ?? "");
  const [confirmationIntro, setConfirmationIntro] = useState(
    initialConfirmationIntro ?? "",
  );
  const [reminderIntro, setReminderIntro] = useState(initialReminderIntro ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailSignature: signature,
          confirmationEmailIntro: confirmationIntro,
          reminderEmailIntro: reminderIntro,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error ?? "Could not save signature.");
      setMessage("Email template saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save signature.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <Mail className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Email template
            </h2>
            <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
              Customize confirmation and reminder copy for invitees.
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#EEF4FF] px-3 py-1 text-xs font-medium text-[#315CF6]">
          Standard / Team
        </span>
      </div>
      <Textarea
        value={confirmationIntro}
        maxLength={300}
        disabled={!canUseBranding || saving}
        onChange={(event) => setConfirmationIntro(event.target.value)}
        placeholder="Thanks for booking. Please bring any questions or context you want to cover."
        className="min-h-24"
      />
      <Textarea
        value={reminderIntro}
        maxLength={300}
        disabled={!canUseBranding || saving}
        onChange={(event) => setReminderIntro(event.target.value)}
        placeholder="Quick reminder: your meeting is coming up soon. We look forward to speaking with you."
        className="min-h-24"
      />
      <Textarea
        value={signature}
        maxLength={500}
        disabled={!canUseBranding || saving}
        onChange={(event) => setSignature(event.target.value)}
        placeholder="Thanks for booking with our team. We look forward to meeting with you."
        className="min-h-28"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={!canUseBranding || saving}
          onClick={save}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save email template
        </Button>
        {!canUseBranding && IS_HOSTED ? (
          <Button asChild variant="secondary">
            <Link href="/pricing#pricing">Upgrade</Link>
          </Button>
        ) : null}
        <span className="text-xs text-muted-foreground">
          {confirmationIntro.length}/300 · {reminderIntro.length}/300 ·{" "}
          {signature.length}/500
        </span>
      </div>
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </section>
  );
}
