// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  MarketingShell,
  PageHeader,
  Prose,
} from "@/components/landing/marketing-shell";
import { hostedOnly } from "@/lib/hosted";

export const metadata: Metadata = {
  title: "About",
  description:
    "Why we're building Slotly: scheduling that respects both sides of the meeting, not just the host.",
};

export default function AboutPage() {
  hostedOnly();
  return (
    <MarketingShell>
      <PageHeader
        eyebrow="About"
        title="Scheduling should respect both sides."
        subtitle="Slotly started from a frustration: existing tools dump a wall of time slots on the guest and call it a day. We thought we could do better."
      />
      <Prose>
        <h2 className="text-xl font-semibold text-slate-900">The premise</h2>
        <p>
          A meeting has at least two people. Most scheduling tools optimize for
          the host: pick a window, paste a link, done. The guest is left
          squinting at a list of times, mentally subtracting their own
          commitments, and hoping the slot they pick isn't quietly bad for the
          host either.
        </p>
        <p>
          Slotly inverts that. Guests see a <strong>full week</strong>, in
          their own time zone. They can lay their calendar on top of the
          host's. The slots that <strong>glow</strong> work for both of you.
          And the host gets to mark which hours they actually prefer, so guests
          lead with those — not late Fridays.
        </p>

        <h2 className="text-xl font-semibold text-slate-900">What we won't do</h2>
        <ul className="list-disc space-y-2 pl-6">
          <li>Sell your data. Ever.</li>
          <li>Add 40 features no one asked for. Slotly does one thing well.</li>
          <li>
            Pretend the free tier is a serious offer that secretly degrades
            over time. Free is free.
          </li>
        </ul>

        <h2 className="text-xl font-semibold text-slate-900">Where we are</h2>
        <p>
          Slotly is in early preview, built by a small team out of Dallas, TX.
          We're focused on getting the core experience right before adding
          calendar integrations, team scheduling, and paid bookings.
        </p>
        <p>
          If that resonates,{" "}
          <Link href="/login?mode=signup" className="underline">
            create an account
          </Link>{" "}
          and let us know what we're getting wrong.
        </p>

        <div className="mt-8 flex gap-3">
          <Button asChild className="bg-[#315CF6] hover:bg-[#2563EB]">
            <Link href="/login?mode=signup">
              Start free <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/contact">Say hi</Link>
          </Button>
        </div>
      </Prose>
    </MarketingShell>
  );
}
