// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import Link from "next/link";
import { Download, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  MarketingShell,
  PageHeader,
} from "@/components/landing/marketing-shell";
import { SlotlyMark } from "@/components/brand/slotly-mark";
import { hostedOnly } from "@/lib/hosted";

export const metadata: Metadata = {
  title: "Press",
  description:
    "Press kit, brand assets, founding-story background. For journalists and analysts covering Slotly.",
};

export default function PressPage() {
  hostedOnly();
  return (
    <MarketingShell>
      <PageHeader
        eyebrow="Press"
        title="Press kit"
        subtitle="Brand assets, boilerplate, and a few useful facts. For interviews, email press@getslotly.io."
      />
      <section className="mx-auto max-w-3xl px-6 pb-12 space-y-10">
        <article>
          <h2 className="text-xl font-semibold tracking-tight">Boilerplate</h2>
          <p className="mt-3 leading-relaxed text-slate-700">
            Slotly is a scheduling tool that treats the guest as a first-class
            citizen, not a list of times. Hosts mark their best hours as
            "Ideal"; guests overlay their own calendar to find mutual
            openings. Built on Next.js, Prisma, and Supabase. Headquartered in
            Dallas, TX. In preview as of May 2026.
          </p>
        </article>

        <article>
          <h2 className="text-xl font-semibold tracking-tight">Quick facts</h2>
          <dl className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200">
            {[
              ["Product preview launched", "May 2026"],
              ["Founders", "Jamshed Qureshi"],
              ["Headquartered", "Dallas, TX, USA"],
              ["Open positions", "We're not actively hiring yet"],
              ["Pronunciation", "SLOT-lee"],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between px-4 py-3 text-sm">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right text-slate-900">{v}</dd>
              </div>
            ))}
          </dl>
        </article>

        <article>
          <h2 className="text-xl font-semibold tracking-tight">Brand mark</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            Two overlapping rounded rectangles: a bold orange calendar paired
            with the Slotly blue calendar. Use on white, soft gradient, or any
            light neutral surface with enough breathing room around the mark.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
              <SlotlyMark className="mx-auto h-16 w-auto" />
              <p className="mt-3 text-xs text-slate-500">Mark on white</p>
            </div>
            <div className="rounded-xl border border-[#315CF6]/20 bg-[#EEF4FF] p-8 text-center">
              <SlotlyMark className="mx-auto h-16 w-auto" />
              <p className="mt-3 text-xs text-slate-500">Mark on soft blue</p>
            </div>
          </div>
          <Button asChild variant="outline" className="mt-4">
            <Link href="/logo.svg" download>
              <Download className="h-4 w-4" /> Download SVG
            </Link>
          </Button>
        </article>

        <article>
          <h2 className="text-xl font-semibold tracking-tight">Contact</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            For quotes, interviews, or product background, write{" "}
            <a className="underline" href="mailto:press@getslotly.io">
              press@getslotly.io
            </a>{" "}
            with your deadline. We typically respond same-day.
          </p>
          <Button asChild className="mt-4 bg-[#315CF6] hover:bg-[#2563EB]">
            <a href="mailto:press@getslotly.io">
              <Mail className="h-4 w-4" /> Email press
            </a>
          </Button>
        </article>
      </section>
    </MarketingShell>
  );
}
