// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import { MarketingShell } from "@/components/landing/marketing-shell";
import { CHANGELOG_ENTRIES } from "@/lib/changelog";
import { hostedOnly } from "@/lib/hosted";

export const metadata: Metadata = {
  title: "Changelog",
  description:
    "What we've shipped lately. Every release. No surprises.",
};

export default function ChangelogPage() {
  hostedOnly();
  return (
    <MarketingShell>
      <div className="mx-auto max-w-3xl px-6 pb-24 pt-16 sm:pt-24">
        <p className="inline-flex items-center gap-2 rounded-full border border-slate-900/10 bg-white px-3 py-1 text-xs font-medium uppercase tracking-wider text-slate-600 shadow-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-[#5B8CFF] to-[#315CF6]" />
          Changelog
        </p>
        <h1 className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
          Every release, in plain English.
        </h1>
        <p className="mt-4 max-w-2xl text-balance text-lg leading-relaxed text-slate-600">
          We ship most weeks. Subscribe to{" "}
          <a className="underline" href="mailto:hello@getslotly.io">
            our list
          </a>{" "}
          if you want a monthly digest instead.
        </p>

        <div className="mt-12 space-y-12">
          {CHANGELOG_ENTRIES.map((entry) => (
            <article key={entry.version} className="relative">
              <div className="flex items-baseline gap-3">
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-600">
                  {entry.version}
                </span>
                <span className="text-xs text-slate-500">{entry.date}</span>
              </div>
              <h2 className="mt-2 text-xl font-semibold tracking-tight">
                {entry.title}
              </h2>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
                {entry.items.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                    {item}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </MarketingShell>
  );
}
