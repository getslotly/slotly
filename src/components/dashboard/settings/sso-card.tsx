// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, Copy, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IS_HOSTED } from "@/lib/hosted";

type SsoConfig = {
  domain: string | null;
  providerName: string | null;
  entityId: string | null;
  signOnUrl: string | null;
  certificate: string | null;
  enabled: boolean;
  enforced: boolean;
  configuredAt: string | null;
  serviceProviderEntityId: string;
  assertionConsumerServiceUrl: string;
};

export function SsoCard({
  canUseSso,
  ssoAvailable,
  initial,
}: {
  canUseSso: boolean;
  /** False while SSO is switched off (SSO_ENABLED). */
  ssoAvailable: boolean;
  initial: SsoConfig;
}) {
  const [config, setConfig] = useState(initial);
  const [domain, setDomain] = useState(initial.domain ?? "");
  const [providerName, setProviderName] = useState(
    initial.providerName ?? "Google Workspace",
  );
  const [entityId, setEntityId] = useState(initial.entityId ?? "");
  const [signOnUrl, setSignOnUrl] = useState(initial.signOnUrl ?? "");
  const [certificate, setCertificate] = useState(initial.certificate ?? "");
  const [enabled, setEnabled] = useState(initial.enabled);
  const [enforced, setEnforced] = useState(initial.enforced);
  const [loading, setLoading] = useState<"save" | "toggle" | "remove" | null>(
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
      const res = await fetch("/api/settings/sso", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain,
          providerName,
          entityId,
          signOnUrl,
          certificate,
          enabled,
          enforced,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        sso?: SsoConfig;
        error?: string;
      } | null;
      if (!res.ok || !data?.sso) {
        throw new Error(data?.error ?? "Could not save SSO settings.");
      }
      hydrate(data.sso);
      setMessage("SSO configuration saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save SSO settings.");
    } finally {
      setLoading(null);
    }
  }

  async function toggle(nextEnabled: boolean, nextEnforced = enforced) {
    setLoading("toggle");
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings/sso", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled, enforced: nextEnforced }),
      });
      const data = (await res.json().catch(() => null)) as {
        sso?: SsoConfig;
        error?: string;
      } | null;
      if (!res.ok || !data?.sso) {
        throw new Error(data?.error ?? "Could not update SSO state.");
      }
      hydrate(data.sso);
      setMessage("SSO state updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update SSO state.");
    } finally {
      setLoading(null);
    }
  }

  async function remove() {
    const confirmed = window.confirm("Remove SSO configuration?");
    if (!confirmed) return;
    setLoading("remove");
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings/sso", { method: "DELETE" });
      const data = (await res.json().catch(() => null)) as {
        sso?: SsoConfig;
        error?: string;
      } | null;
      if (!res.ok || !data?.sso) {
        throw new Error(data?.error ?? "Could not remove SSO settings.");
      }
      hydrate(data.sso);
      setDomain("");
      setProviderName("Google Workspace");
      setEntityId("");
      setSignOnUrl("");
      setCertificate("");
      setMessage("SSO configuration removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove SSO settings.");
    } finally {
      setLoading(null);
    }
  }

  async function copy(label: string, value: string) {
    await navigator.clipboard?.writeText(value);
    setCopied(label);
    window.setTimeout(() => setCopied(null), 1500);
  }

  function hydrate(next: SsoConfig) {
    setConfig(next);
    setDomain(next.domain ?? "");
    setProviderName(next.providerName ?? "Google Workspace");
    setEntityId(next.entityId ?? "");
    setSignOnUrl(next.signOnUrl ?? "");
    setCertificate(next.certificate ?? "");
    setEnabled(next.enabled);
    setEnforced(next.enforced);
  }

  const configured = Boolean(config.domain && config.entityId && config.signOnUrl);

  return (
    <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">SAML SSO</h2>
            <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
              Store identity provider metadata and prepare domain-based single
              sign-on for your workspace.
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#EEF4FF] px-3 py-1 text-xs font-medium text-[#315CF6]">
          Team
        </span>
      </div>

      {!ssoAvailable ? (
        <div className="mt-4 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3 text-sm text-muted-foreground">
          Contact us for Enterprise SSO.
          <Button asChild className="ml-3" size="sm" variant="outline">
            <Link href="/contact?topic=enterprise">Contact us</Link>
          </Button>
        </div>
      ) : !canUseSso ? (
        <div className="mt-4 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3 text-sm text-muted-foreground">
          SAML SSO is available on the Team plan.
          {IS_HOSTED ? (
            <Button asChild className="ml-3" size="sm" variant="outline">
              <Link href="/pricing#pricing">Upgrade</Link>
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-5 grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Email domain">
            <Input
              value={domain}
              disabled={!canUseSso || loading !== null}
              onChange={(event) => setDomain(event.target.value)}
              placeholder="example.com"
              className="bg-white"
            />
          </Field>
          <Field label="Identity provider">
            <Input
              value={providerName}
              disabled={!canUseSso || loading !== null}
              onChange={(event) => setProviderName(event.target.value)}
              placeholder="Okta"
              className="bg-white"
            />
          </Field>
        </div>
        <Field label="IdP entity ID">
          <Input
            value={entityId}
            disabled={!canUseSso || loading !== null}
            onChange={(event) => setEntityId(event.target.value)}
            placeholder="https://idp.example.com/metadata"
            className="bg-white"
          />
        </Field>
        <Field label="IdP sign-on URL">
          <Input
            value={signOnUrl}
            disabled={!canUseSso || loading !== null}
            onChange={(event) => setSignOnUrl(event.target.value)}
            placeholder="https://idp.example.com/sso"
            className="bg-white"
          />
        </Field>
        <Field label="X.509 certificate">
          <textarea
            value={certificate}
            disabled={!canUseSso || loading !== null}
            onChange={(event) => setCertificate(event.target.value)}
            placeholder="-----BEGIN CERTIFICATE-----"
            className="min-h-28 w-full rounded-md border border-input bg-white px-3 py-2 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          />
        </Field>
      </div>

      <div className="mt-5 grid gap-2 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3 text-sm">
        <SpRecord
          label="SP entity ID"
          value={config.serviceProviderEntityId}
          copied={copied}
          onCopy={copy}
        />
        <SpRecord
          label="ACS URL"
          value={config.assertionConsumerServiceUrl}
          copied={copied}
          onCopy={copy}
        />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={enabled}
            disabled={!canUseSso || loading !== null}
            onChange={(event) => setEnabled(event.target.checked)}
            className="h-4 w-4 rounded border-[#DCE8FF] text-[#315CF6]"
          />
          Enable SSO
        </label>
        <label className="inline-flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={enforced}
            disabled={!canUseSso || loading !== null || !enabled}
            onChange={(event) => setEnforced(event.target.checked)}
            className="h-4 w-4 rounded border-[#DCE8FF] text-[#315CF6]"
          />
          Require SSO for this domain
        </label>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={!canUseSso || loading !== null}
          onClick={save}
        >
          {loading === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save SSO
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!canUseSso || loading !== null || !configured}
          onClick={() => toggle(!config.enabled)}
        >
          {loading === "toggle" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : config.enabled ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          ) : (
            <KeyRound className="h-4 w-4" />
          )}
          {config.enabled ? "Disable" : "Enable"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!canUseSso || loading !== null || !configured}
          onClick={remove}
        >
          Remove
        </Button>
      </div>

      {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium text-slate-900">
      {label}
      {children}
    </label>
  );
}

function SpRecord({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: string | null;
  onCopy: (label: string, value: string) => void;
}) {
  return (
    <div className="grid gap-2 rounded-md bg-white p-3 text-xs sm:grid-cols-[120px_1fr_auto]">
      <span className="font-semibold text-slate-900">{label}</span>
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
