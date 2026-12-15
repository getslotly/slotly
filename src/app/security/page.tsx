// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import Link from "next/link";
import {
  Lock,
  Shield,
  Server,
  KeyRound,
  GitBranch,
  AlertTriangle,
} from "lucide-react";
import {
  MarketingShell,
  PageHeader,
} from "@/components/landing/marketing-shell";
import { hostedOnly } from "@/lib/hosted";

export const metadata: Metadata = {
  title: "Security",
  description:
    "How Slotly protects your data: encryption, access controls, infrastructure, and how to report a vulnerability.",
};

const PRACTICES = [
  {
    icon: Lock,
    title: "Encryption everywhere",
    body: "TLS 1.3 in transit. AES-256 at rest via Supabase managed Postgres. Auth cookies are httpOnly and signed.",
  },
  {
    icon: Shield,
    title: "Auth that doesn't roll its own crypto",
    body: "Supabase Auth handles password hashing (bcrypt), JWTs, and OAuth handshakes. We don't store raw passwords.",
  },
  {
    icon: Server,
    title: "Minimal infrastructure",
    body: "Vercel (Next.js runtime + edge) + Supabase (Postgres + Auth). Both SOC 2 Type II. Region-pinned to us-east-1.",
  },
  {
    icon: KeyRound,
    title: "Least privilege",
    body: "Database access is server-only via Prisma with a single connection string in Vercel encrypted env. No anon-role table access — Row Level Security on by default.",
  },
  {
    icon: GitBranch,
    title: "Audit trail",
    body: "Every code change is reviewed and shipped via GitHub + Vercel. Migrations are tracked in supabase_migrations. Production logs are retained for 7 days.",
  },
  {
    icon: AlertTriangle,
    title: "Incident response",
    body: "We commit to acknowledging security reports within 24 hours and patching critical issues within 7 days. Customers are notified of breaches within 72 hours per GDPR.",
  },
];

export default function SecurityPage() {
  hostedOnly();
  return (
    <MarketingShell>
      <PageHeader
        eyebrow="Trust"
        title="Security at Slotly"
        subtitle="A minimal, modern stack is the strongest argument we can make. Here's what protects your calendar and your guests."
      />
      <section className="mx-auto max-w-5xl px-6 pb-12">
        <div className="grid gap-4 sm:grid-cols-2">
          {PRACTICES.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 transition-colors hover:border-slate-300"
              >
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-4 text-base font-semibold tracking-tight">
                  {p.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {p.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-24">
        <div className="rounded-2xl border border-slate-900/10 bg-slate-50/50 p-8">
          <h2 className="text-lg font-semibold tracking-tight">
            Found a vulnerability?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            We appreciate responsible disclosure. Email{" "}
            <a
              className="font-medium text-slate-900 underline"
              href="mailto:security@getslotly.io"
            >
              security@getslotly.io
            </a>{" "}
            with reproduction steps and we'll respond within 24 hours. Please
            don't run automated scanners against production — they trip our
            rate limits.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            For compliance documentation (SOC 2 reports from our subprocessors,
            DPA, security questionnaires), see{" "}
            <Link href="/legal/dpa" className="font-medium text-slate-900 underline">
              /legal/dpa
            </Link>{" "}
            or contact{" "}
            <a
              className="font-medium text-slate-900 underline"
              href="mailto:hello@getslotly.io"
            >
              hello@getslotly.io
            </a>
            .
          </p>
        </div>
      </section>
    </MarketingShell>
  );
}
