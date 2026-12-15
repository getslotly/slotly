// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { Loader2, MailCheck, Send } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EmailTestCard({
  recipient,
  configured,
}: {
  recipient: string | null;
  configured: boolean;
}) {
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function sendTest() {
    setSending(true);
    setMessage(null);
    setError(null);

    const res = await fetch("/api/settings/test-email", {
      method: "POST",
    });
    const data = await res.json().catch(() => ({}));
    setSending(false);

    if (!res.ok) {
      setError(data.error ?? "Could not send the test email.");
      return;
    }

    setMessage(
      data.mocked
        ? "Mock email logged locally. Configure Resend in production for real delivery."
        : `Test email sent to ${data.recipient}. Check the inbox and Resend delivery logs.`,
    );
  }

  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <MailCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Email delivery test
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              Send a real test message to your account email before launch, then
              confirm the delivery in Resend logs.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Recipient:{" "}
              <span className="font-medium text-slate-900">
                {recipient ?? "No email on account"}
              </span>
            </p>
          </div>
        </div>
        <Button onClick={sendTest} disabled={sending || !recipient}>
          {sending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Send className="mr-2 h-4 w-4" />
          )}
          Send test
        </Button>
      </div>

      {!configured ? (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Resend is not configured in this environment, so production test
          delivery will fail until RESEND_API_KEY and RESEND_FROM are set.
        </p>
      ) : null}
      {message ? (
        <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}
