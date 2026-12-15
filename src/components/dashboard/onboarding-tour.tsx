// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "slotly:onboarding-tour-complete:v2";
const REPLAY_EVENT = "slotly:onboarding-tour-replay";

type TourStep = {
  selector: string;
  eyebrow: string;
  title: string;
  body: string;
  action?: string;
};

const STEPS: TourStep[] = [
  {
    selector: "[data-tour='dashboard-overview']",
    eyebrow: "Step 1",
    title: "Start with your overview",
    body: "This is your home base for active event types, upcoming meetings, master-calendar events, and setup tasks.",
    action: "Review today’s schedule",
  },
  {
    selector: "[data-tour='nav-event-types']",
    eyebrow: "Step 2",
    title: "Create booking links",
    body: "Event Types are the links you share. Set the meeting name, duration, location, buffers, and booking URL here.",
    action: "Create your first event type",
  },
  {
    selector: "[data-tour='nav-availability']",
    eyebrow: "Step 3",
    title: "Set when people can book",
    body: "Availability controls weekly hours, repeats, start and end dates, date overrides, blocked dates, and timezone behavior.",
    action: "Shape your booking windows",
  },
  {
    selector: "[data-tour='nav-bookings']",
    eyebrow: "Step 4",
    title: "Track meetings and events",
    body: "Bookings shows confirmed requests, changed meetings, past meetings, and team master-calendar events that belong on your schedule.",
    action: "Keep the schedule synced",
  },
  {
    selector: "[data-tour='nav-analytics']",
    eyebrow: "Step 5",
    title: "Read your scheduling performance",
    body: "Analytics helps you understand booking volume, conversion, utilization, no-shows, revenue, and team workload.",
    action: "Spot what needs attention",
  },
  {
    selector: "[data-tour='nav-people']",
    eyebrow: "Step 6",
    title: "Build your contact list",
    body: "People stores invitees and contacts so your scheduling data becomes useful beyond a single meeting.",
    action: "Add contacts as you go",
  },
  {
    selector: "[data-tour='nav-meeting-polls']",
    eyebrow: "Step 7",
    title: "Find a time with groups",
    body: "Polls let several people vote on possible times before you lock in the final meeting.",
    action: "Use polls for group decisions",
  },
  {
    selector: "[data-tour='nav-one-off-links']",
    eyebrow: "Step 8",
    title: "Send one-time links",
    body: "One-Off links are temporary booking links for a specific purpose without changing your main event types.",
    action: "Create focused booking links",
  },
  {
    selector: "[data-tour='nav-routing-forms']",
    eyebrow: "Step 9",
    title: "Route people to the right meeting",
    body: "Routing forms ask questions first, then send invitees to the right event type or team path.",
    action: "Automate intake",
  },
  {
    selector: "[data-tour='nav-developer']",
    eyebrow: "Step 10",
    title: "Connect Slotly to other tools",
    body: "Developer tools include API keys, webhooks, usage logs, and integration surfaces for automations.",
    action: "Extend the platform",
  },
  {
    selector: "[data-tour='nav-organizations']",
    eyebrow: "Step 11",
    title: "Organize company workspaces",
    body: "Organizations group company teams together. You can create organizations, rename them, and move owned teams between them.",
    action: "Manage company structure",
  },
  {
    selector: "[data-tour='nav-teams']",
    eyebrow: "Step 12",
    title: "Manage teams and shared calendars",
    body: "Teams support members, roles, round-robin links, collective scheduling, and a clear shared-or-private calendar toggle.",
    action: "Control team scheduling",
  },
  {
    selector: "[data-tour='nav-settings']",
    eyebrow: "Step 13",
    title: "Configure your account",
    body: "Settings is where your profile, Slotly handle, time zone, calendars, notifications, and data controls live. Billing has its own page right below it.",
    action: "Finish your workspace setup",
  },
  {
    selector: "[data-tour='public-link']",
    eyebrow: "Final step",
    title: "Share your public link",
    body: "This is your Slotly booking address. Once your event type and availability are ready, this is the link people can use to book you.",
    action: "Copy and share it",
  },
];

type TargetBox = {
  height: number;
  left: number;
  top: number;
  width: number;
};

const TEAM_STEP_SELECTORS = new Set([
  "[data-tour='nav-organizations']",
  "[data-tour='nav-teams']",
]);

export function OnboardingTour({
  initialCompleted,
  showTeams = true,
}: {
  initialCompleted: boolean;
  /** When the sidebar hides Organizations and Teams, the tour skips them too. */
  showTeams?: boolean;
}) {
  const steps = useMemo(
    () =>
      showTeams
        ? STEPS
        : STEPS.filter((s) => !TEAM_STEP_SELECTORS.has(s.selector)),
    [showTeams],
  );
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [target, setTarget] = useState<TargetBox | null>(null);

  const step = steps[index];
  const progress = `${index + 1} of ${steps.length}`;
  const isLast = index === steps.length - 1;

  const positionTarget = useCallback(() => {
    if (!open || !step) return;

    const element = document.querySelector(step.selector);
    if (!element) {
      setTarget(null);
      return;
    }

    const rect = element.getBoundingClientRect();
    setTarget({
      height: rect.height,
      left: rect.left,
      top: rect.top,
      width: rect.width,
    });
  }, [open, step]);

  useEffect(() => {
    const completed = window.localStorage.getItem(STORAGE_KEY);
    if (initialCompleted) {
      window.localStorage.setItem(STORAGE_KEY, "true");
      return;
    }
    if (!completed) {
      const timer = window.setTimeout(() => setOpen(true), 700);
      return () => window.clearTimeout(timer);
    }
  }, [initialCompleted]);

  useEffect(() => {
    function replayTour() {
      setIndex(0);
      setOpen(true);
    }

    window.addEventListener(REPLAY_EVENT, replayTour);
    return () => window.removeEventListener(REPLAY_EVENT, replayTour);
  }, []);

  useEffect(() => {
    if (!open) return;

    positionTarget();
    window.addEventListener("resize", positionTarget);
    window.addEventListener("scroll", positionTarget, true);
    return () => {
      window.removeEventListener("resize", positionTarget);
      window.removeEventListener("scroll", positionTarget, true);
    };
  }, [open, positionTarget]);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeTour();
      if (event.key === "ArrowRight") goNext();
      if (event.key === "ArrowLeft") goBack();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const cardStyle = useMemo(() => {
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      return {
        bottom: "1rem",
        left: "0",
        right: "0",
        maxHeight: "calc(100dvh - 2rem)",
        top: "auto",
        transform: "none",
      };
    }

    if (!target) {
      return {
        left: "50%",
        top: "50%",
        transform: "translate(-50%, -50%)",
      };
    }

    const gap = 18;
    const cardWidth = Math.min(390, window.innerWidth - 32);
    const spaceRight = window.innerWidth - target.left - target.width;
    const placeRight = spaceRight >= cardWidth + gap;
    const placeLeft = target.left >= cardWidth + gap;
    const left = placeRight
      ? target.left + target.width + gap
      : placeLeft
        ? target.left - cardWidth - gap
        : Math.max(16, Math.min(target.left, window.innerWidth - cardWidth - 16));
    const top = Math.max(
      16,
      Math.min(target.top, window.innerHeight - 290),
    );

    return {
      left,
      top,
      width: cardWidth,
    };
  }, [target]);

  function closeTour() {
    window.localStorage.setItem(STORAGE_KEY, "true");
    void fetch("/api/onboarding/progress", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tourCompleted: true }),
    });
    setOpen(false);
  }

  function goBack() {
    setIndex((current) => Math.max(0, current - 1));
  }

  function goNext() {
    if (isLast) {
      closeTour();
      return;
    }
    setIndex((current) => Math.min(steps.length - 1, current + 1));
  }

  if (!open) return null;

  return (
    <div
      aria-labelledby="slotly-tour-title"
      aria-modal="true"
      className="fixed inset-0 z-[80]"
      role="dialog"
    >
      <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px]" />

      {target ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-xl border-2 border-[#315CF6] bg-white/10 shadow-[0_0_0_9999px_rgba(15,23,42,0.45),0_18px_60px_-24px_rgba(49,92,246,0.9)] transition-all duration-300 motion-reduce:transition-none"
          style={{
            height: target.height + 12,
            left: target.left - 6,
            top: target.top - 6,
            width: target.width + 12,
          }}
        />
      ) : null}

      <section
        className={cn(
          "absolute mx-4 flex w-[calc(100%-2rem)] max-w-[390px] flex-col overflow-hidden rounded-2xl border border-[#DCE8FF] bg-white p-5 text-slate-900 shadow-[0_28px_90px_-30px_rgba(15,23,42,0.5)] transition-all duration-300 motion-reduce:transition-none",
          "max-sm:bottom-4 max-sm:left-0 max-sm:right-0 max-sm:top-auto max-sm:mx-auto",
        )}
        style={cardStyle}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
                {isLast ? step.eyebrow : `Step ${index + 1}`}
              </p>
              <p className="text-xs text-slate-500">{progress}</p>
            </div>
          </div>
          <button
            aria-label="Close onboarding tour"
            className="grid h-9 w-9 place-items-center rounded-md text-slate-500 transition-colors hover:bg-[#EEF4FF] hover:text-[#315CF6]"
            onClick={closeTour}
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 min-h-0 overflow-y-auto pr-1">
          <h2
            className="text-xl font-semibold tracking-tight"
            id="slotly-tour-title"
          >
            {step.title}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{step.body}</p>
          {step.action ? (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#EEF4FF] px-3 py-1.5 text-xs font-medium text-[#315CF6]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {step.action}
            </p>
          ) : null}
        </div>

        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-[#EEF4FF]">
          <div
            className="h-full rounded-full bg-[#315CF6] transition-all duration-300 motion-reduce:transition-none"
            style={{ width: `${((index + 1) / steps.length) * 100}%` }}
          />
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <Button
            className="min-w-24"
            disabled={index === 0}
            onClick={goBack}
            type="button"
            variant="outline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          <Button className="min-w-28" onClick={goNext} type="button">
            {isLast ? "Finish" : "Next"}
            {!isLast ? <ArrowRight className="h-4 w-4" /> : null}
          </Button>
        </div>
      </section>
    </div>
  );
}

export function replayOnboardingTour() {
  window.dispatchEvent(new Event(REPLAY_EVENT));
}
