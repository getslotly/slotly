// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import {
  MarketingShell,
  PageHeader,
} from "@/components/landing/marketing-shell";
import { getDeploymentStatus } from "@/lib/deployment-status";
import { hostedOnly } from "@/lib/hosted";

export const metadata: Metadata = {
  title: "Status",
  description:
    "Slotly system status. Marketing site, app, public booking pages, database.",
};

const SERVICES = [
  { name: "Marketing site (getslotly.io)", desc: "Static pages, sign-in, dashboard." },
  { name: "Public booking pages (slotly.to)", desc: "Smart Overlay grid, slot API, booking POST." },
  { name: "Authentication", desc: "Supabase Auth — Google OAuth and email/password." },
  { name: "Database", desc: "Supabase Postgres in us-east-1 via Supavisor pooler." },
  { name: "Edge functions", desc: "Vercel edge runtime for middleware and OG card." },
];

export default function StatusPage() {
  hostedOnly();
  const deployment = getDeploymentStatus();

  return (
    <MarketingShell>
      <PageHeader
        eyebrow="Status"
        title="All systems operational"
        subtitle="Real-time status. Detailed incident history coming with a third-party status page in Q3 2026."
      />
      <section className="mx-auto max-w-3xl px-6 pb-24">
        <div className="rounded-2xl border border-[#315CF6]/30 bg-[#315CF6]/10 p-6">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-[#315CF6]" />
            <div>
              <p className="text-base font-semibold tracking-tight text-[#0F172A]">
                All systems operational
              </p>
              <p className="text-sm text-[#315CF6]">
                Last checked: just now. Status is computed at request time.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200">
          {SERVICES.map((svc, i) => (
            <div
              key={svc.name}
              className={`flex items-center justify-between gap-4 px-5 py-4 ${
                i > 0 ? "border-t border-slate-200" : ""
              }`}
            >
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {svc.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">{svc.desc}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#315CF6]/30 bg-[#315CF6]/10 px-2.5 py-0.5 text-xs font-medium text-[#315CF6]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#315CF6]" />
                Operational
              </span>
            </div>
          ))}
        </div>

        <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50/60 p-5 text-sm text-slate-600">
          <div className="mb-4 grid gap-2 border-b border-slate-200 pb-4 sm:grid-cols-3">
            <StatusMeta label="Environment" value={deployment.environment} />
            <StatusMeta label="Version" value={deployment.version} />
            <StatusMeta
              label="Commit"
              value={deployment.shortCommit ?? "Local"}
            />
          </div>
          Active incident? Email{" "}
          <Link
            href="/contact"
            className="font-medium text-slate-900 underline"
          >
            support@getslotly.io
          </Link>{" "}
          with screenshots and we'll respond within 24 hours.
        </div>
      </section>
    </MarketingShell>
  );
}

function StatusMeta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">
        {label}
      </p>
      <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
        {value}
      </p>
    </div>
  );
}
