// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Copy, Globe2, Loader2, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IS_HOSTED } from "@/lib/hosted";

type CustomDomain = {
  domain: string | null;
  status: string;
  verificationToken: string | null;
  verifiedAt: string | null;
  cnameTarget: string;
  apexATarget: string;
  txtHost: string | null;
  vercel?: {
    configured: boolean;
    ok: boolean;
    message: string;
  } | null;
  dns?: {
    ok: boolean;
    routingOk: boolean;
    txtOk: boolean;
    cnameRecords: string[];
    aRecords: string[];
    txtRecords: string[];
    error: string | null;
  } | null;
};

export function CustomDomainCard({
  canUseCustomDomain,
  initial,
}: {
  canUseCustomDomain: boolean;
  initial: CustomDomain;
}) {
  const [domain, setDomain] = useState(initial.domain ?? "");
  const [config, setConfig] = useState(initial);
  const [loading, setLoading] = useState<"save" | "check" | "verify" | "remove" | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function save() {
    setLoading("save");
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings/custom-domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain }),
      });
      const data = (await res.json().catch(() => null)) as {
        customDomain?: CustomDomain;
        error?: string;
      } | null;
      if (!res.ok || !data?.customDomain) {
        throw new Error(data?.error ?? "Could not save custom domain.");
      }
      setConfig(data.customDomain);
      setDomain(data.customDomain.domain ?? "");
      setMessage("Domain saved. Add the DNS records below, then verify.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save domain.");
    } finally {
      setLoading(null);
    }
  }

  async function verify() {
    setLoading("verify");
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings/custom-domain", {
        method: "PATCH",
      });
      const data = (await res.json().catch(() => null)) as {
        customDomain?: CustomDomain;
        error?: string;
      } | null;
      if (data?.customDomain) setConfig(data.customDomain);
      if (!res.ok || !data?.customDomain) {
        throw new Error(data?.error ?? "Could not verify DNS yet.");
      }
      setMessage(data.customDomain.vercel?.message ?? "Domain verified.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify DNS yet.");
    } finally {
      setLoading(null);
    }
  }

  async function checkDns() {
    setLoading("check");
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings/custom-domain", {
        method: "GET",
      });
      const data = (await res.json().catch(() => null)) as {
        customDomain?: CustomDomain;
        error?: string;
      } | null;
      if (!res.ok || !data?.customDomain) {
        throw new Error(data?.error ?? "Could not check DNS.");
      }
      setConfig(data.customDomain);
      setMessage(
        data.customDomain.dns?.ok
          ? "DNS records look ready. You can verify the domain now."
          : "DNS is not ready yet. Review the records below and check again.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check DNS.");
    } finally {
      setLoading(null);
    }
  }

  async function remove() {
    setLoading("remove");
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings/custom-domain", {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => null)) as {
        customDomain?: CustomDomain;
        error?: string;
      } | null;
      if (!res.ok || !data?.customDomain) {
        throw new Error(data?.error ?? "Could not remove domain.");
      }
      setConfig(data.customDomain);
      setDomain("");
      setMessage(data.customDomain.vercel?.message ?? "Custom domain removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove domain.");
    } finally {
      setLoading(null);
    }
  }

  async function copy(label: string, value: string | null) {
    if (!value) return;
    await navigator.clipboard?.writeText(value);
    setCopied(label);
    window.setTimeout(() => setCopied(null), 1500);
  }

  const isVerified = config.status === "VERIFIED";

  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <Globe2 className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Custom booking domain
            </h2>
            <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
              Point a branded booking subdomain to Slotly and verify ownership
              with DNS.
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#EEF4FF] px-3 py-1 text-xs font-medium text-[#315CF6]">
          Standard / Team
        </span>
      </div>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <Input
          value={domain}
          disabled={!canUseCustomDomain || loading !== null}
          onChange={(event) => setDomain(event.target.value)}
          placeholder="book.example.com"
          className="bg-white"
        />
        <Button
          type="button"
          disabled={!canUseCustomDomain || loading !== null || !domain.trim()}
          onClick={save}
        >
          {loading === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save
        </Button>
      </div>

      {!canUseCustomDomain ? (
        <div className="mt-4 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3 text-sm text-muted-foreground">
          Custom domains require a paid workspace.
          {IS_HOSTED ? (
            <Button asChild className="ml-3" size="sm" variant="outline">
              <Link href="/pricing#pricing">Upgrade</Link>
            </Button>
          ) : null}
        </div>
      ) : null}

      {config.domain ? (
        <div className="mt-5 space-y-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3">
          <div className="grid gap-2 rounded-md border border-[#DCE8FF] bg-white p-3 text-xs text-slate-600 md:grid-cols-3">
            <SetupStep
              step="1"
              title="Add DNS"
              detail="Create the CNAME for subdomains, or the A record for an apex domain."
            />
            <SetupStep
              step="2"
              title="Prove ownership"
              detail="Add the TXT token exactly as shown below."
            />
            <SetupStep
              step="3"
              title="Verify"
              detail="Use Check DNS first, then Verify DNS when both records are detected."
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-sm font-medium">
              {isVerified ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <XCircle className="h-4 w-4 text-amber-600" />
              )}
              {config.domain} · {isVerified ? "Verified" : "Pending DNS"}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={loading !== null}
                onClick={checkDns}
              >
                {loading === "check" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Check DNS
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={loading !== null}
                onClick={verify}
              >
                {loading === "verify" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                Verify DNS
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={loading !== null}
                onClick={remove}
              >
                Remove
              </Button>
            </div>
          </div>
          <DnsRecord
            label="CNAME"
            helper="Use this for booking subdomains like book.example.com."
            host={config.domain}
            value={config.cnameTarget}
            copied={copied}
            onCopy={copy}
          />
          <DnsRecord
            label="A"
            helper="Use this instead for apex/root domains like example.com."
            host={config.domain}
            value={config.apexATarget}
            copied={copied}
            onCopy={copy}
          />
          <DnsRecord
            label="TXT"
            helper="Required ownership check. Keep this until Slotly verifies the domain."
            host={config.txtHost}
            value={config.verificationToken}
            copied={copied}
            onCopy={copy}
          />
          {config.dns ? (
            <div className="grid gap-2 rounded-md border border-[#DCE8FF] bg-white p-3 text-xs text-slate-600 md:grid-cols-2">
              <DnsStatus
                ok={config.dns.routingOk}
                label="Routing record"
                detail={
                  config.dns.routingOk
                    ? "CNAME/A record found"
                    : "Waiting for CNAME or A record"
                }
              />
              <DnsStatus
                ok={config.dns.txtOk}
                label="Ownership TXT"
                detail={config.dns.txtOk ? "TXT token found" : "Waiting for TXT token"}
              />
              <div className="md:col-span-2">
                <p className="font-medium text-slate-900">Records detected</p>
                <p className="mt-1 break-all font-mono">
                  CNAME: {config.dns.cnameRecords.join(", ") || "none"}
                </p>
                <p className="mt-1 break-all font-mono">
                  A: {config.dns.aRecords.join(", ") || "none"}
                </p>
                <p className="mt-1 break-all font-mono">
                  TXT: {config.dns.txtRecords.length ? `${config.dns.txtRecords.length} record(s)` : "none"}
                </p>
                {config.dns.error ? (
                  <p className="mt-2 text-amber-700">{config.dns.error}</p>
                ) : null}
              </div>
            </div>
          ) : null}
          {config.vercel ? (
            <p
              className={
                config.vercel.ok
                  ? "rounded-md bg-white px-3 py-2 text-xs text-emerald-700"
                  : "rounded-md bg-white px-3 py-2 text-xs text-amber-700"
              }
            >
              {config.vercel.message}
            </p>
          ) : null}
        </div>
      ) : null}

      {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
    </section>
  );
}

function SetupStep({
  step,
  title,
  detail,
}: {
  step: string;
  title: string;
  detail: string;
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#EEF4FF] text-[11px] font-semibold text-[#315CF6]">
        {step}
      </span>
      <div>
        <p className="font-medium text-slate-900">{title}</p>
        <p className="mt-0.5 leading-5">{detail}</p>
      </div>
    </div>
  );
}

function DnsStatus({
  ok,
  label,
  detail,
}: {
  ok: boolean;
  label: string;
  detail: string;
}) {
  return (
    <div className="flex items-start gap-2">
      {ok ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" />
      ) : (
        <XCircle className="mt-0.5 h-4 w-4 text-amber-600" />
      )}
      <div>
        <p className="font-medium text-slate-900">{label}</p>
        <p>{detail}</p>
      </div>
    </div>
  );
}

function DnsRecord({
  label,
  helper,
  host,
  value,
  copied,
  onCopy,
}: {
  label: string;
  helper: string;
  host: string | null;
  value: string | null;
  copied: string | null;
  onCopy: (label: string, value: string | null) => void;
}) {
  return (
    <div className="grid gap-2 rounded-md border border-[#DCE8FF] bg-white p-3 text-xs sm:grid-cols-[86px_1fr_1fr_auto]">
      <span>
        <span className="block font-semibold text-slate-900">{label}</span>
        <span className="mt-1 block leading-4 text-slate-500">{helper}</span>
      </span>
      <span className="break-all font-mono text-slate-600">{host}</span>
      <span className="break-all font-mono text-slate-600">{value}</span>
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-[#315CF6] hover:bg-[#EEF4FF]"
        onClick={() => onCopy(label, value)}
      >
        <Copy className="h-3.5 w-3.5" />
        {copied === label ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
