// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { ArrowRight, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ComingSoon({
  eyebrow,
  title,
  body,
  eta,
  bullets,
}: {
  eyebrow: string;
  title: string;
  body: string;
  eta: string;
  bullets?: string[];
}) {
  return (
    <section className="mx-auto max-w-3xl px-6 pb-24 pt-16 sm:pt-24">
      <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-[0_30px_60px_-30px_rgba(15,23,42,0.2)] sm:p-14">
        <p className="inline-flex items-center gap-2 rounded-full border border-slate-900/10 bg-slate-50 px-3 py-1 text-xs font-medium uppercase tracking-wider text-slate-600">
          <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-[#5B8CFF] to-[#315CF6]" />
          {eyebrow}
        </p>
        <h1 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {title}
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-balance leading-relaxed text-slate-600">
          {body}
        </p>
        {bullets && bullets.length > 0 && (
          <ul className="mx-auto mt-6 max-w-md space-y-2 text-left text-sm text-slate-600">
            {bullets.map((b) => (
              <li key={b} className="flex items-start gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                {b}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-6 text-xs font-medium uppercase tracking-wider text-slate-500">
          Expected: {eta}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button asChild className="bg-[#315CF6] hover:bg-[#2563EB]">
            <Link href="/contact">
              <Bell className="h-4 w-4" /> Notify me
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/">
              Back home <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
