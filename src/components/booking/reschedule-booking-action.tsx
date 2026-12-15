// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function RescheduleBookingAction({ href }: { href: string }) {
  const [reason, setReason] = useState("");
  const nextHref = useMemo(() => {
    if (!reason.trim()) return href;
    const url = new URL(href, "https://slotly.local");
    url.searchParams.set("reason", reason.trim());
    return `${url.pathname}${url.search}`;
  }, [href, reason]);

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor="reschedule-reason">Reason for rescheduling</Label>
        <Textarea
          id="reschedule-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={500}
          placeholder="Optional note for the host"
          className="min-h-24"
        />
      </div>
      <Button asChild>
        <Link href={nextHref}>Select a new time</Link>
      </Button>
    </div>
  );
}
