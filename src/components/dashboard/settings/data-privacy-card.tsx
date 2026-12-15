// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { Download, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DataPrivacyCard({
  initialBookingRetentionDays,
}: {
  initialBookingRetentionDays: number | null;
}) {
  const [loading, setLoading] = useState(false);
  const [savingRetention, setSavingRetention] = useState(false);
  const [bookingRetentionDays, setBookingRetentionDays] = useState<number | null>(
    initialBookingRetentionDays,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function requestDeletion() {
    const confirmed = window.confirm(
      "Request account deletion? Slotly will log this request for review before removing data.",
    );
    if (!confirmed) return;

    setLoading(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/account/deletion-request", {
        method: "POST",
      });
      const data = (await res.json().catch(() => null)) as {
        message?: string;
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error ?? "Request failed.");
      setMessage(data?.message ?? "Deletion request recorded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setLoading(false);
    }
  }

  async function saveRetention(nextValue: number | null) {
    setSavingRetention(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/account/retention", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingRetentionDays: nextValue }),
      });
      const data = (await res.json().catch(() => null)) as {
        bookingRetentionDays?: number | null;
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error ?? "Could not save retention.");
      setBookingRetentionDays(data?.bookingRetentionDays ?? null);
      setMessage("Retention setting saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save retention.");
    } finally {
      setSavingRetention(false);
    }
  }

  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            Data controls
          </h2>
          <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
            Export your Slotly account data as JSON or start a reviewed account
            deletion request.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- API route: needs a full-page request (OAuth redirect / download) */}
            <a href="/api/account/export">
              <Download className="mr-2 h-4 w-4" />
              Export data
            </a>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
            onClick={requestDeletion}
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="mr-2 h-4 w-4" />
            )}
            Request deletion
          </Button>
        </div>
      </div>
      <div className="mt-5 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3">
        <label
          htmlFor="booking-retention"
          className="text-sm font-medium text-slate-900"
        >
          Booking data retention
        </label>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Automatically delete past booking records after the selected window.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            id="booking-retention"
            value={bookingRetentionDays ?? "keep"}
            disabled={savingRetention}
            onChange={(event) => {
              const value =
                event.target.value === "keep"
                  ? null
                  : Number(event.target.value);
              setBookingRetentionDays(value);
              void saveRetention(value);
            }}
            className="h-10 rounded-md border border-[#DCE8FF] bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-[#315CF6]/30"
          >
            <option value="keep">Keep booking records</option>
            <option value="90">Delete after 90 days</option>
            <option value="180">Delete after 180 days</option>
            <option value="365">Delete after 1 year</option>
            <option value="1095">Delete after 3 years</option>
          </select>
          {savingRetention ? (
            <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" />
              Saving
            </span>
          ) : null}
        </div>
      </div>
      {message ? (
        <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
    </section>
  );
}
