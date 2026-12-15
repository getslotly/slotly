// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MessageSquare, Shield, BadgeCheck } from "lucide-react";
import {
  MarketingShell,
  PageHeader,
} from "@/components/landing/marketing-shell";
import { hostedOnly } from "@/lib/hosted";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Get in touch with Slotly — sales, support, security, and press inquiries.",
};

const CHANNELS = [
  {
    icon: MessageSquare,
    title: "Sales & general",
    email: "hello@getslotly.io",
    description:
      "Pricing questions, enterprise demos, partnership ideas, and Team-plan trials.",
  },
  {
    icon: Mail,
    title: "Support",
    email: "support@getslotly.io",
    description:
      "Bug reports, account issues, billing. We aim to reply within one business day.",
  },
  {
    icon: Shield,
    title: "Security",
    email: "security@getslotly.io",
    description:
      "Vulnerability reports. PGP key on request. Acknowledged within 24 hours.",
  },
  {
    icon: BadgeCheck,
    title: "Press",
    email: "press@getslotly.io",
    description:
      "Quotes, interviews, brand assets, founding-story background.",
  },
];

export default function ContactPage() {
  hostedOnly();
  return (
    <MarketingShell>
      <PageHeader
        eyebrow="Contact"
        title="We'd love to hear from you."
        subtitle="Slotly is a small team. Real humans read every message that comes in."
      />
      <section className="mx-auto max-w-4xl px-6 pb-24">
        <div className="grid gap-4 sm:grid-cols-2">
          {CHANNELS.map((c) => {
            const Icon = c.icon;
            return (
              <a
                key={c.email}
                href={`mailto:${c.email}`}
                className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_20px_50px_-25px_rgba(15,23,42,0.2)]"
              >
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-4 text-base font-semibold tracking-tight">
                  {c.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {c.description}
                </p>
                <p className="mt-4 text-sm font-medium text-slate-900 group-hover:underline">
                  {c.email}
                </p>
              </a>
            );
          })}
        </div>

        <div className="mt-12 rounded-2xl border border-slate-200 bg-slate-50/60 p-6 text-sm text-slate-600">
          <p>
            Looking for product help? Try the{" "}
            <Link href="/docs" className="font-medium text-slate-900 underline">
              docs
            </Link>{" "}
            first — most questions are answered there. For status updates, see{" "}
            <Link
              href="/status"
              className="font-medium text-slate-900 underline"
            >
              /status
            </Link>
            .
          </p>
        </div>
      </section>
    </MarketingShell>
  );
}
