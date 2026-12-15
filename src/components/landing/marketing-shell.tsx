// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";
import { IS_HOSTED, isHostedOnlyHref, legalHref } from "@/lib/hosted";

export function MarketingShell({
  children,
  showGradientHeader = true,
}: {
  children: React.ReactNode;
  showGradientHeader?: boolean;
}) {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <SiteHeader />
      <main className="relative overflow-hidden">
        <div className="bg-slotly-grid bg-slotly-grid-fade pointer-events-none absolute inset-x-0 top-0 h-[620px] opacity-80" />
        {showGradientHeader && (
          <>
            <div className="gradient-mesh pointer-events-none absolute inset-x-0 top-0 h-[360px] opacity-50" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[360px] bg-gradient-to-b from-transparent via-white/50 to-white" />
          </>
        )}
        <div className="relative">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/60 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <div className="flex items-center gap-10">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-base font-semibold tracking-tight"
          >
            <SlotlyWordmark markClassName="h-6" />
          </Link>
          <nav className="hidden items-center gap-7 md:flex">
            {[
              ["Product", "/#product"],
              ["Teams", "/#teams"],
              ["Workflows", "/#workflows"],
              ["Mobile", "/#mobile"],
              ["Platform", "/#platform"],
              ["Pricing", "/pricing"],
              ["Docs", "/docs"],
            ]
              .filter(([, href]) => IS_HOSTED || !isHostedOnlyHref(href))
              .map(([label, href]) => (
              <Link
                key={label}
                href={href}
                className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="text-slate-700">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild size="sm" className="bg-[#315CF6] hover:bg-[#2563EB]">
            <Link href="/login?mode=signup">
              Start free <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  if (!IS_HOSTED) return <SelfHostedFooter />;
  const cols: { title: string; links: Array<[string, string]> }[] = [
    {
      title: "Product",
      links: [
        ["Smart Overlay", "/#overlay"],
        ["Ranked Availability", "/#ranked"],
        ["Teams", "/#teams"],
        ["Workflows", "/#workflows"],
        ["Mobile", "/#mobile"],
        ["Platform", "/#platform"],
        ["Pricing", "/pricing"],
      ],
    },
    {
      title: "Company",
      links: [
        ["About", "/about"],
        ["Customers", "/customers"],
        ["Changelog", "/changelog"],
        ["Press", "/press"],
      ],
    },
    {
      title: "Resources",
      links: [
        ["Docs", "/docs"],
        ["API", "/docs/api"],
        ["Status", "/status"],
        ["Security", "/security"],
      ],
    },
    {
      title: "Legal",
      links: [
        ["Privacy", "/privacy"],
        ["Terms", "/terms"],
        ["DPA", "/legal/dpa"],
        ["Cookies", "/legal/cookies"],
      ],
    },
  ];

  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-6 py-16">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-base font-semibold tracking-tight"
            >
              <SlotlyWordmark markClassName="h-6" />
            </Link>
            <p className="mt-3 max-w-xs text-sm text-slate-600">
              Scheduling for booking links, teams, master calendars, and the
              daily work around every meeting.
            </p>
            <p className="mt-4 text-xs text-slate-500">
              <Link href="/contact" className="hover:text-slate-700">
                hello@getslotly.io
              </Link>
            </p>
          </div>
          {cols.map((col) => (
            <div key={col.title}>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {col.title}
              </p>
              <ul className="mt-4 space-y-2.5">
                {col.links.map(([label, href]) => (
                  <li key={label}>
                    <Link
                      href={href}
                      className="text-sm text-slate-600 transition-colors hover:text-slate-900"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-8 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} AZR Tech-Solutions, LLC</span>
          <span>
            <Link href="/status" className="hover:text-slate-700">
              All systems operational
            </Link>
            <span className="mx-2">·</span>
            <Link href="/contact" className="hover:text-slate-700">
              Contact
            </Link>
          </span>
        </div>
      </div>
    </footer>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mx-auto max-w-3xl px-6 pb-12 pt-16 text-center sm:pt-24">
      {eyebrow && (
        <p className="inline-flex items-center gap-2 rounded-full border border-slate-900/10 bg-white/80 px-3 py-1 text-xs font-medium uppercase tracking-wider text-slate-600 shadow-sm backdrop-blur">
          <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-[#5B8CFF] to-[#315CF6]" />
          {eyebrow}
        </p>
      )}
      <h1 className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
        {title}
      </h1>
      {subtitle && (
        <p className="mx-auto mt-4 max-w-2xl text-balance text-lg leading-relaxed text-slate-600">
          {subtitle}
        </p>
      )}
    </div>
  );
}

export function Prose({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-6 pb-24">
      <div className="prose-slotly space-y-6 text-slate-700">{children}</div>
    </div>
  );
}

export function SelfHostedFooter() {
  // The operator's own documents, when LEGAL_TERMS_URL / LEGAL_PRIVACY_URL are set.
  const terms = legalHref("terms");
  const privacy = legalHref("privacy");
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/docs" className="hover:text-slate-700">
            Docs
          </Link>
          {terms && (
            <a href={terms} className="hover:text-slate-700">
              Terms
            </a>
          )}
          {privacy && (
            <a href={privacy} className="hover:text-slate-700">
              Privacy
            </a>
          )}
        </div>
        <span>Self-hosted install</span>
      </div>
    </footer>
  );
}
