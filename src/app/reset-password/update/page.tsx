// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";

export default function UpdatePasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setError(null);
    setSubmitting(true);
    const supabase = createClient();
    const { error: err } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (err) {
      setError(
        err.message.includes("session")
          ? "This reset link has expired. Please request a new one."
          : err.message,
      );
      return;
    }
    setDone(true);
    setTimeout(() => router.push("/dashboard"), 2000);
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
          {done ? (
            <div className="text-center">
              <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#315CF6]/10 text-[#315CF6]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <h1 className="mt-3 text-xl font-semibold tracking-tight">
                Password updated
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                Taking you to the dashboard…
              </p>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-semibold tracking-tight">
                Set a new password
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Pick something you'll remember.
              </p>
              <form onSubmit={onSubmit} className="mt-5 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="password">New password</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirm">Confirm</Label>
                  <Input
                    id="confirm"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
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
                      Updating…
                    </>
                  ) : (
                    "Update password"
                  )}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
