// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bell,
  CalendarCheck,
  ExternalLink,
  HelpCircle,
  Megaphone,
  PlusCircle,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";
import { replayOnboardingTour } from "@/components/dashboard/onboarding-tour";
import { CHANGELOG_ENTRIES } from "@/lib/changelog";
import { IS_HOSTED } from "@/lib/hosted";

const LATEST_VERSION = CHANGELOG_ENTRIES[0]?.version ?? "latest";
const STORAGE_KEY = `slotly:changelog-seen:${LATEST_VERSION}`;

type NotificationItem = {
  id: string;
  type: "booking_created" | "booking_cancelled" | "delivery_failed";
  title: string;
  body: string;
  href: string;
  createdAt: string;
  unread: boolean;
};

export function DashboardTopActions() {
  const [open, setOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [seen, setSeen] = useState(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const latest = CHANGELOG_ENTRIES[0];

  useEffect(() => {
    const hasSeen = window.localStorage.getItem(STORAGE_KEY) === "1";
    setSeen(hasSeen);
    if (!hasSeen) {
      const timer = window.setTimeout(() => setOpen(true), 900);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, []);

  useEffect(() => {
    loadNotifications();
  }, []);

  function dismiss() {
    window.localStorage.setItem(STORAGE_KEY, "1");
    setSeen(true);
    setOpen(false);
  }

  async function loadNotifications() {
    const res = await fetch("/api/notifications", { cache: "no-store" }).catch(
      () => null,
    );
    if (!res?.ok) return;
    const data = (await res.json().catch(() => null)) as {
      items?: NotificationItem[];
      unreadCount?: number;
    } | null;
    setNotifications(data?.items ?? []);
    setUnreadCount(data?.unreadCount ?? 0);
  }

  async function openNotifications() {
    const nextOpen = !notificationsOpen;
    setNotificationsOpen(nextOpen);
    setOpen(false);
    if (!nextOpen) return;
    setNotifications((current) =>
      current.map((item) => ({ ...item, unread: false })),
    );
    setUnreadCount(0);
    await fetch("/api/notifications", { method: "PATCH" }).catch(() => null);
  }

  return (
    <div className="sticky top-0 z-40 border-b border-[#DCE8FF] bg-white/82 px-3 py-2 backdrop-blur-xl md:px-6 md:py-3">
      <div className="relative mx-auto flex max-w-[1600px] items-center justify-between gap-4">
        <Link
          aria-label="Go to dashboard"
          className="hidden min-w-0 items-center rounded-lg px-1 py-1 transition-opacity hover:opacity-85 md:inline-flex"
          href="/dashboard"
        >
          <SlotlyWordmark
            className="min-w-0"
            markClassName="h-6"
          />
        </Link>
        <div className="flex min-w-0 flex-1 items-center justify-start gap-2 overflow-x-auto overflow-y-visible pb-1 sm:justify-end sm:overflow-visible sm:pb-0">
        <div>
          <Button
            aria-label="Open notifications"
            className="relative h-9 rounded-full px-3 text-xs font-semibold shadow-sm shadow-blue-950/[0.03]"
            onClick={openNotifications}
            type="button"
            variant="outline"
          >
            <Bell className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Notifications</span>
            {unreadCount > 0 ? (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#F97316] px-1 text-[10px] font-bold text-white ring-2 ring-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            ) : null}
          </Button>
          {notificationsOpen ? (
            <div className="absolute right-0 top-11 z-50 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-lg border border-[#BFD2FF] bg-white shadow-xl shadow-blue-950/10">
              <div className="flex items-start justify-between gap-3 border-b border-[#DCE8FF] bg-[#F8FBFF] p-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
                    Activity
                  </p>
                  <h2 className="mt-1 text-sm font-semibold text-slate-900">
                    Notification center
                  </h2>
                </div>
                <button
                  aria-label="Close notifications"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-500 transition-colors hover:bg-[#EEF4FF] hover:text-[#315CF6]"
                  onClick={() => setNotificationsOpen(false)}
                  type="button"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="max-h-96 overflow-y-auto p-2">
                {notifications.length ? (
                  notifications.map((item) => (
                    <Link
                      key={item.id}
                      className="flex gap-3 rounded-lg p-3 transition-colors hover:bg-[#F8FBFF]"
                      href={item.href}
                      onClick={() => setNotificationsOpen(false)}
                    >
                      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
                        <CalendarCheck className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {item.title}
                          </span>
                          {item.unread ? (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[#F97316]" />
                          ) : null}
                        </span>
                        <span className="mt-0.5 line-clamp-2 text-xs leading-5 text-slate-600">
                          {item.body}
                        </span>
                        <span className="mt-1 block text-[11px] text-slate-400">
                          {new Intl.DateTimeFormat(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          }).format(new Date(item.createdAt))}
                        </span>
                      </span>
                    </Link>
                  ))
                ) : (
                  <div className="px-4 py-10 text-center">
                    <Bell className="mx-auto h-8 w-8 text-[#8FAEFF]" />
                    <p className="mt-3 text-sm font-semibold text-slate-900">
                      No notifications yet
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Booking activity and delivery issues will show up here.
                    </p>
                  </div>
                )}
              </div>
              <div className="border-t border-[#DCE8FF] bg-[#F8FBFF] px-4 py-3 text-xs text-slate-500">
                Showing recent activity from the last 30 days.
              </div>
            </div>
          ) : null}
        </div>
        <div>
          <Button
            className="relative h-9 rounded-full px-3 text-xs font-semibold shadow-sm shadow-blue-950/[0.03]"
            onClick={() => {
              setOpen((current) => !current);
              setNotificationsOpen(false);
              if (!open) {
                window.localStorage.setItem(STORAGE_KEY, "1");
                setSeen(true);
              }
            }}
            type="button"
            variant="outline"
          >
            <Megaphone className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">What's new</span>
            {!seen ? (
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#F97316] ring-2 ring-white" />
            ) : null}
          </Button>
          {open && latest ? (
            <div className="absolute right-0 top-11 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-lg border border-[#BFD2FF] bg-white shadow-xl shadow-blue-950/10">
              <div className="flex items-start justify-between gap-3 border-b border-[#DCE8FF] bg-[#F8FBFF] p-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
                    {latest.version} · {latest.date}
                  </p>
                  <h2 className="mt-1 text-sm font-semibold text-slate-900">
                    {latest.title}
                  </h2>
                </div>
                <button
                  aria-label="Close changelog"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-500 transition-colors hover:bg-[#EEF4FF] hover:text-[#315CF6]"
                  onClick={dismiss}
                  type="button"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-2 p-4">
                {latest.items.map((item) => (
                  <div key={item} className="flex items-start gap-2 text-sm leading-5 text-slate-700">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#315CF6]" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-[#DCE8FF] bg-[#F8FBFF] px-4 py-3">
                {IS_HOSTED ? (
                <Button asChild size="sm" variant="ghost">
                  <Link href="/changelog">
                    Full changelog
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </Button>
                ) : (
                  <span />
                )}
                <Button size="sm" onClick={dismiss} type="button">
                  Got it
                </Button>
              </div>
            </div>
          ) : null}
        </div>
        <Button
          className="h-9 rounded-full px-3 text-xs font-semibold shadow-sm shadow-blue-950/[0.03]"
          onClick={replayOnboardingTour}
          type="button"
          variant="outline"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Tour</span>
        </Button>
        <Button
          asChild
          className="h-9 rounded-full px-4 text-xs font-semibold shadow-sm shadow-blue-900/15"
        >
          <Link href="/dashboard/event-types/new">
            <PlusCircle className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Create Event Type</span>
            <span className="sm:hidden">Create</span>
          </Link>
        </Button>
        </div>
      </div>
    </div>
  );
}
