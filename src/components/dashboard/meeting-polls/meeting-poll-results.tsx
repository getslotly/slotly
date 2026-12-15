// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type Poll = {
  id: string;
  status: "OPEN" | "CLOSED" | "FINALIZED";
  options: Array<{
    id: string;
    startTime: string;
    endTime: string;
    responses: Array<{ id: string }>;
  }>;
};

export function MeetingPollResults({
  poll,
  timeZone,
}: {
  poll: Poll;
  timeZone: string;
}) {
  const [finalizing, setFinalizing] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finalize(optionId: string) {
    setFinalizing(optionId);
    setError(null);
    const res = await fetch(`/api/meeting-polls/${poll.id}/finalize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ optionId }),
    });
    const data = await res.json().catch(() => ({}));
    setFinalizing(null);
    if (!res.ok) {
      setError(data.error ?? "Could not finalize this poll.");
      return;
    }
    setDone(true);
    window.location.reload();
  }

  if (poll.options.length === 0) return null;

  const maxVotes = Math.max(...poll.options.map((option) => option.responses.length), 1);

  return (
    <div className="space-y-3">
      {poll.options.map((option) => {
        const votes = option.responses.length;
        const width = `${Math.max(8, (votes / maxVotes) * 100)}%`;
        return (
          <div
            key={option.id}
            className="rounded-lg border border-[#DCE8FF] bg-white p-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {formatDate(option.startTime, timeZone)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {votes} vote{votes === 1 ? "" : "s"}
                </p>
              </div>
              {poll.status !== "FINALIZED" ? (
                <Button
                  size="sm"
                  onClick={() => finalize(option.id)}
                  disabled={Boolean(finalizing)}
                >
                  {finalizing === option.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Finalize
                </Button>
              ) : null}
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#EEF4FF]">
              <div className="h-full rounded-full bg-[#315CF6]" style={{ width }} />
            </div>
          </div>
        );
      })}
      {done ? (
        <p className="text-sm font-medium text-[#315CF6]">Poll finalized.</p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

function formatDate(date: string, timeZone: string) {
  return new Date(date).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
}
