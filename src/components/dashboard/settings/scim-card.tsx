// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IS_HOSTED } from "@/lib/hosted";

type TeamOption = { id: string; name: string };
type ScimState = {
  tokenPrefix: string | null;
  tokenCreatedAt: string | null;
  teamId: string | null;
  baseUrl: string;
};

export function ScimCard({
  canUseScim,
  teams,
  initial,
}: {
  canUseScim: boolean;
  teams: TeamOption[];
  initial: ScimState;
}) {
  const [selectedTeamId, setSelectedTeamId] = useState(
    initial.teamId ?? teams[0]?.id ?? "",
  );
  const [scim, setScim] = useState(initial);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<"create" | "revoke" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function createToken() {
    setLoading("create");
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings/scim-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId: selectedTeamId }),
      });
      const data = (await res.json().catch(() => null)) as {
        token?: string;
        scim?: ScimState;
        error?: string;
      } | null;
      if (!res.ok || !data?.scim || !data.token) {
        throw new Error(data?.error ?? "Could not create SCIM token.");
      }
      setScim(data.scim);
      setToken(data.token);
      setMessage("SCIM token created. Copy it now; it will only be shown once.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create SCIM token.");
    } finally {
      setLoading(null);
    }
  }

  async function revokeToken() {
    setLoading("revoke");
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings/scim-token", { method: "DELETE" });
      const data = (await res.json().catch(() => null)) as {
        scim?: ScimState;
        error?: string;
      } | null;
      if (!res.ok || !data?.scim) {
        throw new Error(data?.error ?? "Could not revoke SCIM token.");
      }
      setScim(data.scim);
      setToken(null);
      setMessage("SCIM token revoked.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke SCIM token.");
    } finally {
      setLoading(null);
    }
  }

  async function copy(value: string) {
    await navigator.clipboard?.writeText(value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">SCIM provisioning</h2>
            <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
              Generate a bearer token for directory tools to list and provision
              team members.
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#EEF4FF] px-3 py-1 text-xs font-medium text-[#315CF6]">
          Team
        </span>
      </div>

      {!canUseScim ? (
        <div className="mt-4 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3 text-sm text-muted-foreground">
          SCIM provisioning is available on the Team plan.
          {IS_HOSTED ? (
            <Button asChild className="ml-3" size="sm" variant="outline">
              <Link href="/pricing#pricing">Upgrade</Link>
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-5 grid gap-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3">
        <label className="grid gap-1.5 text-sm font-medium text-slate-900">
          Provision team
          <select
            value={selectedTeamId}
            disabled={!canUseScim || loading !== null || teams.length === 0}
            onChange={(event) => setSelectedTeamId(event.target.value)}
            className="h-10 rounded-md border border-[#DCE8FF] bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-[#315CF6]/30"
          >
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </label>
        <ScimValue label="Base URL" value={scim.baseUrl} onCopy={copy} copied={copied} />
        {scim.tokenPrefix ? (
          <p className="text-xs text-muted-foreground">
            Active token prefix:{" "}
            <span className="font-mono text-slate-700">{scim.tokenPrefix}</span>
            {scim.tokenCreatedAt
              ? ` · created ${new Date(scim.tokenCreatedAt).toLocaleString()}`
              : ""}
          </p>
        ) : null}
        {token ? (
          <ScimValue label="New token" value={token} onCopy={copy} copied={copied} />
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={!canUseScim || !selectedTeamId || loading !== null}
          onClick={createToken}
        >
          {loading === "create" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Generate token
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!canUseScim || !scim.tokenPrefix || loading !== null}
          onClick={revokeToken}
        >
          Revoke
        </Button>
      </div>
      {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
    </section>
  );
}

function ScimValue({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: (value: string) => void;
}) {
  return (
    <div className="grid gap-2 rounded-md bg-white p-3 text-xs sm:grid-cols-[90px_1fr_auto]">
      <span className="font-semibold text-slate-900">{label}</span>
      <span className="break-all font-mono text-slate-600">{value}</span>
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-[#315CF6] hover:bg-[#EEF4FF]"
        onClick={() => onCopy(value)}
      >
        <Copy className="h-3.5 w-3.5" />
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
