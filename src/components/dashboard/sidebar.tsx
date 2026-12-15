// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  Building2,
  Calendar,
  CalendarClock,
  Clock,
  Code2,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  LockKeyhole,
  LogOut,
  Menu,
  Vote,
  Settings,
  Route,
  ShieldCheck,
  UserRoundPlus,
  Users,
  X,
} from "lucide-react";
import type { UserRole } from "@prisma/client";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";
import { displayBookingHost, BOOKING_URL } from "@/lib/urls";

const NAV = [
  { href: "/dashboard", label: "Overview", icon: Calendar },
  { href: "/dashboard/event-types", label: "Event Types", icon: CalendarClock },
  { href: "/dashboard/managed-events", label: "Managed", icon: ShieldCheck },
  { href: "/dashboard/availability", label: "Availability", icon: Clock },
  { href: "/dashboard/bookings", label: "Bookings", icon: Calendar },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/people", label: "People", icon: UserRoundPlus },
  { href: "/dashboard/meeting-polls", label: "Polls", icon: Vote },
  { href: "/dashboard/one-off-links", label: "One-Off", icon: LockKeyhole },
  { href: "/dashboard/routing-forms", label: "Routing", icon: Route },
  { href: "/dashboard/developer", label: "Developer", icon: Code2 },
  { href: "/dashboard/organizations", label: "Organizations", icon: Building2 },
  { href: "/dashboard/teams", label: "Teams", icon: Users },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
  { href: "/dashboard/billing", label: "Billing", icon: CreditCard },
];

const TEAM_HREFS = new Set(["/dashboard/organizations", "/dashboard/teams"]);

export function Sidebar({
  username,
  role,
  showTeams = true,
}: {
  username: string;
  role?: UserRole;
  /** Organizations and Teams appear only for Team-plan users and team members. */
  showTeams?: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const bookingUrl = `${BOOKING_URL}/${username}`;

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  async function copyBookingLink() {
    await navigator.clipboard?.writeText(bookingUrl);
  }

  useEffect(() => {
    if (!open) return undefined;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

function navActive(href: string) {
    return pathname === href || (href !== "/dashboard" && pathname.startsWith(href));
  }

  function navTourKey(href: string) {
    const key = href.replace("/dashboard", "").replace(/^\//, "") || "overview";
    return `nav-${key}`;
  }

  // Super admins have no subscription, so they get no Billing link.
  const nav = NAV.filter(
    (item) =>
      (showTeams || !TEAM_HREFS.has(item.href)) &&
      !(item.href === "/dashboard/billing" && role === "SUPER_ADMIN"),
  );

  const activePage =
    [...nav].reverse().find((item) => navActive(item.href))?.label ?? "Dashboard";

  const navLinks = (
    <>
      {nav.map((item) => {
        const active = navActive(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            data-tour={
              item.href === "/dashboard/event-types"
                ? "nav-event-types"
                : item.href === "/dashboard/availability"
                  ? "nav-availability"
                  : item.href === "/dashboard/bookings"
                    ? "nav-bookings"
                    : item.href === "/dashboard/people"
                      ? "nav-people"
                      : navTourKey(item.href)
            }
            onClick={() => setOpen(false)}
            className={cn(
              "flex min-h-12 items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-slate-600 transition-colors hover:bg-[#EEF4FF] hover:text-[#315CF6] md:min-h-11 md:gap-2",
              active &&
                "bg-[#315CF6] text-white shadow-sm shadow-blue-900/15 hover:bg-[#315CF6] hover:text-white",
            )}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}

      {role === "SUPER_ADMIN" && (
        <Link
          href="/admin"
          onClick={() => setOpen(false)}
          className={cn(
            "mt-2 flex min-h-11 items-center gap-2 rounded-md border border-[#315CF6]/30 bg-gradient-to-r from-[#315CF6]/10 via-[#5B8CFF]/10 to-[#EEF4FF] px-2.5 py-2 text-sm font-medium text-slate-900 transition-colors hover:from-[#315CF6]/15 hover:via-[#5B8CFF]/15 hover:to-[#EEF4FF]",
            pathname.startsWith("/admin") && "ring-1 ring-[#315CF6]/40",
          )}
        >
          <Crown className="h-4 w-4 text-[#315CF6]" />
          Admin
        </Link>
      )}
    </>
  );

  return (
    <>
    <header className="fixed inset-x-0 top-0 z-50 flex min-h-16 items-center justify-between gap-3 border-b border-[#DCE8FF] bg-white/94 px-4 shadow-sm shadow-blue-950/[0.03] backdrop-blur-xl md:hidden">
      <Link
        href="/dashboard"
        className="inline-flex shrink-0 items-center gap-2 rounded-lg px-1 py-1 text-sm font-semibold tracking-tight transition-opacity hover:opacity-85"
        onClick={() => setOpen(false)}
      >
        <SlotlyWordmark
          markClassName="h-6"
        />
      </Link>
      <div className="min-w-0 flex-1 text-center">
        <p className="truncate text-xs font-semibold uppercase tracking-[0.14em] text-[#315CF6]">
          {activePage}
        </p>
      </div>
      <button
        aria-label="Open menu"
        aria-expanded={open}
        aria-controls="mobile-dashboard-menu"
        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-[#BFD2FF] bg-white px-3 text-sm font-semibold text-slate-800 shadow-sm shadow-blue-950/[0.03] transition-colors hover:bg-[#EEF4FF] hover:text-[#315CF6]"
        onClick={() => setOpen(true)}
        type="button"
      >
        <Menu className="h-5 w-5" />
        <span>Menu</span>
      </button>
    </header>

    {open ? (
      <div className="fixed inset-0 z-[70] md:hidden">
        <button
          aria-label="Close menu"
          className="absolute inset-0 bg-slate-950/30"
          onClick={() => setOpen(false)}
          type="button"
        />
        <aside
          id="mobile-dashboard-menu"
          aria-label="Dashboard navigation"
          aria-modal="true"
          role="dialog"
          className="absolute left-0 top-0 flex h-dvh w-[min(22rem,92vw)] flex-col border-r border-[#DCE8FF] bg-white px-4 py-5 shadow-2xl shadow-blue-950/20"
        >
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-lg px-1 py-1 text-sm font-semibold tracking-tight transition-opacity hover:opacity-85"
              onClick={() => setOpen(false)}
            >
              <SlotlyWordmark
                markClassName="h-6"
              />
            </Link>
            <button
              aria-label="Close menu"
              className="grid h-11 w-11 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-[#EEF4FF] hover:text-[#315CF6]"
              onClick={() => setOpen(false)}
              type="button"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div
            className="mt-5 rounded-lg border border-[#315CF6]/25 bg-gradient-to-br from-[#315CF6] to-[#1D4ED8] p-3 text-white shadow-sm shadow-blue-900/20"
            data-tour="public-link"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/70">
                  Booking link
                </p>
                <p className="mt-1 truncate text-sm font-semibold">
                  {displayBookingHost()}/{username}
                </p>
              </div>
              <a
                aria-label="Open booking link"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-white/15 text-white transition-colors hover:bg-white/25"
                href={bookingUrl}
                rel="noreferrer"
                target="_blank"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
            <button
              className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-white px-3 py-2 text-xs font-semibold text-[#315CF6] shadow-sm shadow-blue-950/10 transition-colors hover:bg-[#EEF4FF]"
              onClick={copyBookingLink}
              type="button"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy link
            </button>
          </div>

          <div className="mt-5 flex items-center justify-between border-y border-[#DCE8FF] py-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Workspace
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {activePage}
              </p>
            </div>
          </div>

          <nav className="mt-4 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pb-4">
            {navLinks}
          </nav>

          <div className="border-t border-[#DCE8FF] pt-4">
            <button
              onClick={signOut}
              className="flex min-h-11 w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-slate-600 transition-colors hover:bg-[#EEF4FF] hover:text-[#315CF6]"
              type="button"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </aside>
      </div>
    ) : null}

    <aside className="hidden h-screen w-60 shrink-0 flex-col border-r border-[#DCE8FF] bg-white/90 px-4 py-5 shadow-[12px_0_40px_-34px_rgba(49,92,246,0.45)] backdrop-blur-xl md:flex">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold tracking-tight transition-opacity hover:opacity-85"
      >
        <SlotlyWordmark
          markClassName="h-6"
        />
      </Link>

      <div
        className="mt-6 rounded-lg border border-[#315CF6]/25 bg-gradient-to-br from-[#315CF6] to-[#1D4ED8] p-3 text-white shadow-sm shadow-blue-900/20"
        data-tour="public-link"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/70">
              Booking link
            </p>
            <p className="mt-1 truncate text-sm font-semibold">
              {displayBookingHost()}/{username}
            </p>
          </div>
          <a
            aria-label="Open booking link"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-white/15 text-white transition-colors hover:bg-white/25"
            href={bookingUrl}
            rel="noreferrer"
            target="_blank"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
        <button
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-white px-3 py-2 text-xs font-semibold text-[#315CF6] shadow-sm shadow-blue-950/10 transition-colors hover:bg-[#EEF4FF]"
          onClick={copyBookingLink}
          type="button"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy link
        </button>
      </div>

      <nav className="mt-6 flex flex-col gap-0.5">
        {navLinks}
      </nav>

      <div className="mt-auto space-y-1 border-t border-[#DCE8FF] pt-4">
        <button
          onClick={signOut}
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-600 transition-colors hover:bg-[#EEF4FF] hover:text-[#315CF6]"
          type="button"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </aside>
    </>
  );
}
