// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";
import { safeRelativePath } from "@/lib/safe-redirect";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loginHref, setLoginHref] = useState("/login");

  // "Back to sign in" keeps where the visitor was headed (e.g. the trial page).
  useEffect(() => {
    const next = safeRelativePath(new URLSearchParams(window.location.search).get("next"));
    if (next !== "/dashboard") setLoginHref(`/login?next=${encodeURIComponent(next)}`);
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const supabase = createClient();
    const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password/update`,
    });
    setSubmitting(false);
    if (err) {
      setError(err.message);
      return;
    }
    setSent(true);
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-white">
      <div className="gradient-mesh pointer-events-none absolute inset-0 opacity-50" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-white/50 to-white" />

      <div className="relative mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold tracking-tight text-slate-900"
        >
          <SlotlyWordmark markClassName="h-6" />
        </Link>

        <div className="w-full rounded-2xl border border-slate-200 bg-white/90 p-8 shadow-[0_30px_60px_-30px_rgba(15,23,42,0.25)] backdrop-blur-xl">
          {sent ? (
            <div className="text-center">
              <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#315CF6]/10 text-[#315CF6]">
                <Mail className="h-5 w-5" />
              </div>
              <h1 className="mt-3 text-xl font-semibold tracking-tight">
                Check your email
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                If an account exists for{" "}
                <span className="font-medium text-slate-900">{email}</span>,
                you'll get a link to set a new password.
              </p>
              <Button asChild variant="outline" className="mt-6 w-full">
                <Link href={loginHref}>
                  <ArrowLeft className="h-4 w-4" /> Back to sign in
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-semibold tracking-tight">
                Reset your password
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                We'll email you a link to set a new one.
              </p>
              <form onSubmit={onSubmit} className="mt-5 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                {error && (
                  <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {error}
                  </p>
                )}
                <Button
                  type="submit"
                  className="w-full bg-[#315CF6] hover:bg-[#2563EB]"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Sending…
                    </>
                  ) : (
                    "Send reset link"
                  )}
                </Button>
                <p className="text-center text-xs text-slate-500">
                  Remembered it?{" "}
                  <Link
                    href={loginHref}
                    className="font-medium text-slate-700 hover:text-slate-900"
                  >
                    Sign in
                  </Link>
                </p>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
