// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";

type Invite = {
  id: string;
  email: string;
  role: "ADMIN" | "MEMBER";
  invitedAt: string;
  expiresAt: string;
  inviter: { name: string | null; username: string };
};

export function PendingInvites({
  teamId,
  initial,
}: {
  teamId: string;
  initial: Invite[];
}) {
  const router = useRouter();
  const [invites, setInvites] = useState(initial);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function resend(id: string) {
    setError(null);
    setPendingId(id);
    const res = await fetch(`/api/teams/${teamId}/invites/${id}`, {
      method: "POST",
    });
    setPendingId(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Failed to resend invite.");
      return;
    }
    router.refresh();
  }

  async function revoke(id: string) {
    if (!confirm("Revoke this invite?")) return;
    setError(null);
    setPendingId(id);
    const res = await fetch(`/api/teams/${teamId}/invites/${id}`, {
      method: "DELETE",
    });
    setPendingId(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Failed to revoke invite.");
      return;
    }
    setInvites((curr) => curr.filter((i) => i.id !== id));
    router.refresh();
  }

  if (invites.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-lg border border-[#DCE8FF]">
      <div className="border-b border-[#DCE8FF] bg-[#EEF4FF]/70 px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        Pending invites
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <tbody className="divide-y divide-[#DCE8FF]">
            {invites.map((inv) => {
              const expires = new Date(inv.expiresAt);
              const daysLeft = Math.max(
                0,
                Math.ceil((expires.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
              );
              const expired = expires.getTime() < Date.now();
              const busy = pendingId === inv.id;
              return (
                <tr key={inv.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{inv.email}</div>
                    <div className="text-xs text-muted-foreground">
                      Invited by {inv.inviter.name ?? inv.inviter.username} ·{" "}
                      {expired
                        ? "expired"
                        : `expires in ${daysLeft} day${daysLeft !== 1 ? "s" : ""}`}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        inv.role === "ADMIN"
                          ? "rounded-md bg-[#315CF6]/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#315CF6]"
                          : "rounded-md bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground"
                      }
                    >
                      {inv.role.toLowerCase()}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => resend(inv.id)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-600 hover:bg-[#EEF4FF] hover:text-[#315CF6] disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3 w-3" />
                        )}
                        Resend
                      </button>
                      <button
                        onClick={() => revoke(inv.id)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Revoke
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {error && (
        <p className="border-t border-destructive/30 bg-destructive/5 px-4 py-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
