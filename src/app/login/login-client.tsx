// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Mail,
  PanelTop,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";
import { displayBookingHost } from "@/lib/urls";
import { IS_HOSTED, legalHref } from "@/lib/hosted";
import { SIGNUP_TZ_COOKIE, isValidTimezone } from "@/lib/timezone";
import { safeRelativePath } from "@/lib/safe-redirect";

type Mode = "signin" | "signup";
type PreviewCard = {
  icon: LucideIcon;
  title: string;
  value: string;
  detail: string;
  color: string;
};
type LoginSlide = {
  title: string;
  body: string;
  eventTitle: string;
  eventMeta: string;
  badge: string;
  activeSlots: Array<[number, number]>;
  softSlots: Array<[number, number]>;
  cards: PreviewCard[];
};

const LOGIN_SLIDES: LoginSlide[] = [
  {
    title: "Smarter scheduling for modern teams",
    body: "Create booking links, manage availability, and schedule meetings without back-and-forth.",
    eventTitle: "Team intro",
    eventMeta: "This week - Central Time",
    badge: "Live",
    activeSlots: [
      [1, 2],
      [3, 1],
    ],
    softSlots: [
      [0, 0],
      [0, 3],
      [2, 1],
      [2, 4],
      [4, 2],
    ],
    cards: [
      {
        icon: Link2,
        title: "Booking link",
        value: "Ready to share",
        detail: `${displayBookingHost()}/olivia`,
        color: "bg-[#EEF4FF] text-[#2563EB]",
      },
      {
        icon: Clock3,
        title: "Availability",
        value: "9:00 AM - 5:00 PM",
        detail: "Mon - Fri",
        color: "bg-[#EEF4FF] text-[#315CF6]",
      },
      {
        icon: PanelTop,
        title: "Booking page",
        value: "Invitee preview",
        detail: "Public view",
        color: "bg-[#EEF4FF] text-[#315CF6]",
      },
    ],
  },
  {
    title: "Guests find mutual openings instantly",
    body: "Smart Overlay turns calendar chaos into clear slots that work for both sides.",
    eventTitle: "Client strategy",
    eventMeta: "Next 7 days - Pacific Time",
    badge: "Overlay",
    activeSlots: [
      [0, 4],
      [2, 2],
      [4, 3],
    ],
    softSlots: [
      [0, 1],
      [1, 3],
      [3, 0],
      [3, 2],
      [4, 1],
    ],
    cards: [
      {
        icon: CalendarDays,
        title: "Mutual fit",
        value: "3 best windows",
        detail: "Guest + host overlap",
        color: "bg-[#EEF4FF] text-[#2563EB]",
      },
      {
        icon: Clock3,
        title: "Time zones",
        value: "Auto converted",
        detail: "No mental math",
        color: "bg-[#fff7ed] text-[#ea580c]",
      },
      {
        icon: PanelTop,
        title: "Guest view",
        value: "Cleaner choices",
        detail: "No wall of times",
        color: "bg-[#EEF4FF] text-[#315CF6]",
      },
    ],
  },
  {
    title: "Rank your best hours first",
    body: "Protect focus time while still offering backup windows when your week gets tight.",
    eventTitle: "Founder office hours",
    eventMeta: "Ranked availability",
    badge: "Ideal",
    activeSlots: [
      [1, 1],
      [1, 2],
      [2, 2],
    ],
    softSlots: [
      [0, 2],
      [2, 4],
      [3, 1],
      [4, 0],
      [4, 4],
    ],
    cards: [
      {
        icon: Clock3,
        title: "Ideal hours",
        value: "Surface first",
        detail: "Best slots lead",
        color: "bg-[#EEF4FF] text-[#315CF6]",
      },
      {
        icon: CalendarDays,
        title: "Backup time",
        value: "Only if needed",
        detail: "Keep control",
        color: "bg-[#fff7ed] text-[#ea580c]",
      },
      {
        icon: Link2,
        title: "Event type",
        value: "30 min",
        detail: "Buffer included",
        color: "bg-[#EEF4FF] text-[#2563EB]",
      },
    ],
  },
  {
    title: "Teams can share the scheduling load",
    body: "People, teams, and booking links sit together so every meeting has the right owner.",
    eventTitle: "Team rotation",
    eventMeta: "Round-robin preview",
    badge: "Team",
    activeSlots: [
      [0, 2],
      [2, 3],
      [3, 4],
    ],
    softSlots: [
      [0, 0],
      [1, 1],
      [2, 0],
      [3, 2],
      [4, 1],
    ],
    cards: [
      {
        icon: PanelTop,
        title: "Team page",
        value: "3 members",
        detail: "Shared setup",
        color: "bg-[#EEF4FF] text-[#315CF6]",
      },
      {
        icon: Link2,
        title: "Contact",
        value: "Saved",
        detail: "Ready to invite",
        color: "bg-[#fff7ed] text-[#ea580c]",
      },
      {
        icon: CalendarDays,
        title: "Ownership",
        value: "Auto assigned",
        detail: "No handoffs",
        color: "bg-[#EEF4FF] text-[#2563EB]",
      },
    ],
  },
];

export default function LoginClient() {
  const params = useSearchParams();
  const initialMode: Mode = params.get("mode") === "signup" ? "signup" : "signin";
  const [mode, setMode] = useState<Mode>(initialMode);

  useEffect(() => {
    const next = params.get("mode") === "signup" ? "signup" : "signin";
    setMode(next);
  }, [params]);

  // Remember the browser's time zone so a new account starts in it instead of UTC.
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isValidTimezone(tz)) {
      document.cookie = `${SIGNUP_TZ_COOKIE}=${encodeURIComponent(tz)}; Path=/; Max-Age=86400; SameSite=Lax`;
    }
  }, []);

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[#f7f8fb] px-3 py-4 text-[#111827] sm:px-6">
      <div className="bg-slotly-grid bg-slotly-grid-fade pointer-events-none absolute inset-x-0 top-0 h-[620px] opacity-70" />
      <div className="relative grid w-full max-w-[1180px] overflow-hidden rounded-lg border border-slate-200/80 bg-white shadow-[0_26px_70px_rgba(15,23,42,0.12)] lg:grid-cols-[0.92fr_1.08fr]">
        <FormPane mode={mode} onModeChange={setMode} />
        <MarketingPane />
      </div>
    </div>
  );
}

function MarketingPane() {
  const [slideIndex, setSlideIndex] = useState(0);
  const [trackIndex, setTrackIndex] = useState(1);
  const [transitionEnabled, setTransitionEnabled] = useState(true);
  const currentSlide = LOGIN_SLIDES[slideIndex];
  const carouselSlides = [
    LOGIN_SLIDES[LOGIN_SLIDES.length - 1],
    ...LOGIN_SLIDES,
    LOGIN_SLIDES[0],
  ];

  useEffect(() => {
    const timer = window.setInterval(() => {
      goToNext();
    }, 4200);
    return () => window.clearInterval(timer);
  }, []);

  function goToPrevious() {
    setTransitionEnabled(true);
    setTrackIndex((current) => current - 1);
    setSlideIndex((current) =>
      current === 0 ? LOGIN_SLIDES.length - 1 : current - 1,
    );
  }

  function goToNext() {
    setTransitionEnabled(true);
    setTrackIndex((current) => current + 1);
    setSlideIndex((current) => (current + 1) % LOGIN_SLIDES.length);
  }

  function goToSlide(index: number) {
    setTransitionEnabled(true);
    setSlideIndex(index);
    setTrackIndex(index + 1);
  }

  function handleTrackTransitionEnd() {
    if (trackIndex === LOGIN_SLIDES.length + 1) {
      setTransitionEnabled(false);
      setTrackIndex(1);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setTransitionEnabled(true));
      });
    }

    if (trackIndex === 0) {
      setTransitionEnabled(false);
      setTrackIndex(LOGIN_SLIDES.length);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setTransitionEnabled(true));
      });
    }
  }

  return (
    <aside className="hidden p-5 lg:flex">
      <div className="relative flex min-h-[560px] w-full overflow-hidden rounded-lg bg-[linear-gradient(135deg,#5B8CFF_0%,#315CF6_52%,#1D4ED8_100%)] px-8 py-7 shadow-[0_30px_70px_rgba(49,92,246,0.22)]">
        <div className="pointer-events-none absolute inset-0 opacity-35 [background-image:radial-gradient(rgba(255,255,255,0.62)_1px,transparent_1px)] [background-size:11px_11px]" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.16),transparent_36%,rgba(27,42,154,0.2))]" />

        <button
          type="button"
          aria-label="Previous preview"
          className="absolute left-5 top-[34%] z-20 flex h-10 w-12 -translate-y-1/2 items-center justify-center rounded-lg border border-white/80 bg-white/95 text-[#315CF6] shadow-[0_14px_28px_rgba(15,23,42,0.16)] transition hover:scale-[1.03]"
          onClick={goToPrevious}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-label="Next preview"
          className="absolute right-5 top-[34%] z-20 flex h-10 w-12 -translate-y-1/2 items-center justify-center rounded-lg border border-white/80 bg-white/95 text-[#315CF6] shadow-[0_14px_28px_rgba(15,23,42,0.16)] transition hover:scale-[1.03]"
          onClick={goToNext}
        >
          <ChevronRight className="h-5 w-5" />
        </button>

        <div className="relative z-10 flex w-full flex-col justify-between">
          <div className="mx-auto h-[285px] w-full max-w-[500px] overflow-hidden">
            <div
              className="flex will-change-transform"
              onTransitionEnd={handleTrackTransitionEnd}
              style={{
                transform: `translate3d(-${trackIndex * 100}%, 0, 0)`,
                transition: transitionEnabled
                  ? "transform 1050ms cubic-bezier(0.19, 1, 0.22, 1)"
                  : "none",
              }}
            >
              {carouselSlides.map((item, index) => (
                <div key={`${item.title}-${index}`} className="w-full shrink-0">
                  <ProductPreview slide={item} />
                </div>
              ))}
            </div>
          </div>

          <StaticSummaryCards />

          <div className="mx-auto w-full max-w-[560px] text-center">
            <div
              key={currentSlide.title}
              className="animate-fade-in px-2"
            >
              <h2 className="text-[22px] font-bold leading-tight text-white">
                {currentSlide.title}
              </h2>
              <p className="mx-auto mt-2 max-w-[520px] text-[13px] font-medium leading-5 text-white/85">
                {currentSlide.body}
              </p>
            </div>
            <div className="mt-4 flex items-center justify-center gap-2">
              {LOGIN_SLIDES.map((item, index) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={`Go to slide ${index + 1}`}
                  className={[
                    "h-2 rounded-full transition-all duration-300",
                    index === slideIndex
                      ? "w-8 bg-white shadow-[0_0_14px_rgba(255,255,255,0.65)]"
                      : "w-2 bg-white/45 hover:bg-white/70",
                  ].join(" ")}
                  onClick={() => goToSlide(index)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}

function ProductPreview({
  slide,
}: {
  slide: LoginSlide;
}) {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const rows = ["9 AM", "10 AM", "11 AM", "1 PM", "2 PM"];
  const activeSlots = new Set(slide.activeSlots.map(([row, day]) => `${row}-${day}`));
  const softSlots = new Set(slide.softSlots.map(([row, day]) => `${row}-${day}`));

  return (
    <div className="mx-auto mt-2 w-full max-w-[500px]">
      <div className="relative mx-auto h-[255px] w-[380px] overflow-hidden rounded-lg border border-white/70 bg-white shadow-[0_28px_60px_rgba(0,0,0,0.22)]">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
              <CalendarDays className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[12px] font-bold text-[#111827]">
                {slide.eventTitle}
              </p>
              <p className="text-[10px] font-medium text-slate-500">
                {slide.eventMeta}
              </p>
            </div>
          </div>
          <span className="rounded-lg bg-[#EEF4FF] px-2 py-1 text-[10px] font-bold text-[#315CF6]">
            {slide.badge}
          </span>
        </div>

        <div className="grid grid-cols-[52px_repeat(5,1fr)] gap-px bg-slate-100 p-px text-[10px]">
          <div className="bg-white" />
          {days.map((day) => (
            <div key={day} className="bg-white py-2 text-center font-bold text-slate-500">
              {day}
            </div>
          ))}
          {rows.map((row, rowIndex) => (
            <div key={row} className="contents">
              <div key={`${row}-label`} className="bg-white px-2 py-3 font-medium text-slate-400">
                {row}
              </div>
              {days.map((day, dayIndex) => {
                const slotKey = `${rowIndex}-${dayIndex}`;
                const active = activeSlots.has(slotKey);
                const soft = softSlots.has(slotKey);
                return (
                  <div key={`${day}-${row}`} className="bg-white px-1.5 py-2">
                    <div
                      className={[
                        "h-7 rounded-md",
                        active
                          ? "bg-gradient-to-r from-[#315CF6] to-[#2563EB] shadow-[0_8px_18px_rgba(49,92,246,0.28)]"
                          : soft
                            ? "bg-[#EEF4FF]"
                            : "bg-slate-50",
                      ].join(" ")}
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StaticSummaryCards() {
  const cards: PreviewCard[] = [
    {
      icon: Link2,
      title: "Booking link",
      value: "Ready to share",
      detail: `${displayBookingHost()}/olivia`,
      color: "bg-[#EEF4FF] text-[#2563EB]",
    },
    {
      icon: Clock3,
      title: "Availability",
      value: "9:00 AM - 5:00 PM",
      detail: "Mon - Fri",
      color: "bg-[#EEF4FF] text-[#315CF6]",
    },
    {
      icon: PanelTop,
      title: "Booking page",
      value: "Invitee preview",
      detail: "Public view",
      color: "bg-[#EEF4FF] text-[#315CF6]",
    },
  ];

  return (
    <div className="mx-auto grid w-full max-w-[500px] grid-cols-3 gap-3 px-2">
      {cards.map((item) => (
        <div
          key={item.title}
          className="min-h-[82px] rounded-lg border border-white/80 bg-white/90 px-4 py-3 text-left shadow-[0_14px_34px_rgba(15,23,42,0.13)] backdrop-blur-xl"
        >
          <div className="flex items-start gap-2">
            <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${item.color}`}>
              <item.icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[12px] font-bold text-[#111827]">
                {item.title}
              </p>
              <p className="mt-1 truncate text-[11px] font-semibold text-[#2563EB]">
                {item.value}
              </p>
              <p className="mt-1 truncate text-[10.5px] font-medium text-slate-500">
                {item.detail}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function FormPane({
  mode,
  onModeChange,
}: {
  mode: Mode;
  onModeChange: (m: Mode) => void;
}) {
  // Set when "Create account" finds the email is already registered: the sign-in
  // tab is re-mounted with that email filled in.
  const [handoffEmail, setHandoffEmail] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 sm:px-10 lg:px-12">
      <Link
        href="/"
        className="mb-8 inline-flex items-center gap-2 self-start text-sm font-semibold text-slate-900"
      >
        <SlotlyWordmark markClassName="h-6" />
      </Link>

      <div className="w-full max-w-sm">
        <div className="text-center lg:text-left">
          <h2 className="text-[32px] font-bold leading-[1.1] text-[#111827] sm:text-[36px]">
            {mode === "signin" ? "Welcome back" : "Create your account"}
          </h2>
          <p className="mt-2.5 text-[15px] font-medium leading-6 text-[#667085]">
            {mode === "signin"
              ? "Sign in to your workspace"
              : "Start scheduling in two minutes. Free, no credit card."}
          </p>
        </div>

        <GoogleButton className="mt-6" />

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-gray-200" />
          <span className="text-xs uppercase text-gray-400">or</span>
          <div className="h-px flex-1 bg-gray-200" />
        </div>

        <Tabs
          value={mode}
          onValueChange={(v) => onModeChange(v as Mode)}
          className="mt-0"
        >
          <TabsList className="grid h-auto w-full grid-cols-2 rounded-lg bg-gray-100 p-1 text-xs font-medium">
            <TabsTrigger
              value="signin"
              className="rounded-md px-3 py-2 text-gray-600 data-[state=active]:bg-[#2563EB] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              Use email
            </TabsTrigger>
            <TabsTrigger
              value="signup"
              className="rounded-md px-3 py-2 text-gray-600 data-[state=active]:bg-[#2563EB] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              Create account
            </TabsTrigger>
          </TabsList>

          <TabsContent value="signin">
            <AuthForm
              key={handoffEmail ?? "signin"}
              mode="signin"
              initialEmail={handoffEmail ?? undefined}
            />
          </TabsContent>
          <TabsContent value="signup">
            <AuthForm
              mode="signup"
              onExistingAccount={(existing) => {
                setHandoffEmail(existing);
                onModeChange("signin");
              }}
            />
          </TabsContent>
        </Tabs>

        <SignupConsentLine />
      </div>
    </div>
  );
}

function AuthForm({
  mode,
  initialEmail,
  onExistingAccount,
}: {
  mode: Mode;
  initialEmail?: string;
  onExistingAccount?: (email: string) => void;
}) {
  const params = useSearchParams();
  const nextPath = safeRelativePath(params.get("next"));
  const prefillEmail = initialEmail ?? params.get("email") ?? "";
  const [email, setEmail] = useState(prefillEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ssoPrompt, setSsoPrompt] = useState<{
    providerName: string;
    startUrl: string;
  } | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [accountExists, setAccountExists] = useState(false);
  // Keep where the visitor was headed (e.g. the trial page) through "Forgot password?".
  const resetHref =
    nextPath === "/dashboard"
      ? "/reset-password"
      : `/reset-password?next=${encodeURIComponent(nextPath)}`;

  async function handleEmail(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSsoPrompt(null);
    setNeedsConfirmation(false);
    setAccountExists(false);
    setSubmitting(true);

    const supabase = createClient();
    try {
      const sso = await discoverSso(email, nextPath);
      if (sso?.enforced) {
        setSsoPrompt({
          providerName: sso.providerName,
          startUrl: sso.startUrl,
        });
        setSubmitting(false);
        if (mode === "signin") {
          window.location.href = sso.startUrl;
        }
        return;
      }

      if (mode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          },
        });
        if (err) throw err;
        if (data.session) {
          window.location.href = nextPath;
          return;
        }
        if (isExistingAccountSignup(data)) {
          // Supabase sends no email in this case, so don't claim we did.
          setAccountExists(true);
          setSubmitting(false);
          return;
        }
        setNeedsConfirmation(true);
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (err) throw err;
        window.location.href = nextPath;
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Something went wrong.";
      setError(humanizeAuthError(message));
      setSubmitting(false);
    }
  }

  if (needsConfirmation) {
    return (
      <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50/70 p-6 text-center">
        <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#315CF6]/10 text-[#315CF6]">
          <Mail className="h-5 w-5" />
        </div>
        <h3 className="mt-3 text-sm font-semibold">Check your email</h3>
        <p className="mt-1.5 text-sm text-slate-600">
          We sent a confirmation link to{" "}
          <span className="font-medium text-slate-900">{email}</span>. Click it
          to finish creating your account.
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-4 text-xs text-slate-500 hover:text-slate-900"
          onClick={() => setNeedsConfirmation(false)}
        >
          Use a different email
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-4">
      <form onSubmit={handleEmail} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="email" className="sr-only">
            Email
          </Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setAccountExists(false);
            }}
            placeholder="Work email"
            className="h-9 rounded-lg border-gray-200 bg-gray-50 px-3 text-sm focus-visible:ring-blue-500/20"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            {mode === "signin" && (
              <Link
                href={resetHref}
                className="hidden text-xs text-slate-500 hover:text-slate-900"
              >
                Forgot?
              </Link>
            )}
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "signup" ? "At least 8 characters" : ""}
              className="h-9 rounded-lg border-gray-200 bg-gray-50 px-3 pr-12 text-sm focus-visible:ring-blue-500/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute right-2 top-1/2 z-10 flex h-7 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-700 transition hover:bg-white hover:text-[#315CF6]"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {error && (
          <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700">
            {error}
          </p>
        )}
        {accountExists && (
          <div
            role="status"
            className="rounded-md border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-3 text-xs leading-5 text-slate-700"
          >
            <p>
              An account with{" "}
              <span className="font-semibold text-slate-900">{email}</span>{" "}
              already exists. Sign in instead.
            </p>
            <div className="mt-2 flex items-center gap-3">
              <Button
                type="button"
                size="sm"
                className="h-8 rounded-md bg-[#315CF6] text-xs text-white hover:bg-[#2563EB]"
                onClick={() => onExistingAccount?.(email)}
              >
                Sign in instead <ArrowRight className="h-3.5 w-3.5" />
              </Button>
              <Link href={resetHref} className="text-[11px] text-gray-700 hover:text-gray-900">
                Forgot password?
              </Link>
            </div>
          </div>
        )}
        {ssoPrompt && (
          <div className="rounded-md border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-3 text-xs leading-5 text-slate-700">
            <p>
              This email uses SSO through{" "}
              <span className="font-semibold text-slate-900">
                {ssoPrompt.providerName}
              </span>
              .
            </p>
            <Button
              asChild
              size="sm"
              className="mt-2 h-8 rounded-md bg-[#315CF6] text-xs text-white hover:bg-[#2563EB]"
            >
              <a href={ssoPrompt.startUrl}>
                Continue with SSO <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </Button>
          </div>
        )}

        <Button
          type="submit"
          className="h-9 w-full rounded-lg bg-gradient-to-r from-[#5B8CFF] to-[#315CF6] text-sm font-medium text-white shadow-sm transition hover:opacity-95 active:scale-[0.99]"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {mode === "signin" ? "Signing in..." : "Creating account..."}
            </>
          ) : (
            <>
              {mode === "signin" ? "Sign in" : "Create account"}
              <ArrowRight className="h-3.5 w-3.5" />
            </>
          )}
        </Button>
        {mode === "signin" && (
          <div className="pt-1 text-center">
            <Link
              href={resetHref}
              className="text-[11px] text-gray-700 transition hover:text-gray-900"
            >
              Forgot password?
            </Link>
          </div>
        )}
      </form>
    </div>
  );
}

async function discoverSso(email: string, nextPath: string) {
  const params = new URLSearchParams({ email, next: nextPath });
  const res = await fetch(`/api/auth/sso/discovery?${params.toString()}`);
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as
    | {
        sso?: {
          providerName: string;
          enforced: boolean;
          startUrl: string;
        } | null;
      }
    | null;
  return data?.sso ?? null;
}

function GoogleButton({ className }: { className?: string }) {
  const params = useSearchParams();
  const nextPath = safeRelativePath(params.get("next"));
  const [googleLoading, setGoogleLoading] = useState(false);

  async function handleGoogle() {
    setGoogleLoading(true);
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        scopes: "openid email profile",
      },
    });
  }

  return (
    <Button
      type="button"
      variant="outline"
      className={[
        "h-10 w-full rounded-lg border-gray-200 bg-white text-sm font-medium text-gray-700 transition hover:bg-gray-50 hover:shadow-sm active:scale-[0.99]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={handleGoogle}
      disabled={googleLoading}
    >
      {googleLoading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          Redirecting...
        </>
      ) : (
        <>
          <GoogleG />
          Continue with Google
        </>
      )}
    </Button>
  );
}

function GoogleG() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.9 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20c11 0 19.7-8 19.7-20 0-1.3-.1-2.3-.1-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.6 16 19 13 24 13c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.3 0 10.2-2 13.9-5.3l-6.4-5.4C29.4 35 26.8 36 24 36c-5.3 0-9.8-3.1-11.4-7.6L6 33.5C9.4 39.9 16.1 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4 5.5l6.4 5.4c-.4.4 7-5 7-14.4 0-1.3-.1-2.3-.1-3.5z"
      />
    </svg>
  );
}

/**
 * With email confirmation on, Supabase answers a sign-up for an already-confirmed email
 * with a user that has no identities and no session, and sends no email.
 */
export function isExistingAccountSignup(data: {
  user: { identities?: unknown[] | null } | null;
  session: unknown;
}): boolean {
  return (
    !data.session &&
    !!data.user &&
    Array.isArray(data.user.identities) &&
    data.user.identities.length === 0
  );
}

function humanizeAuthError(message: string): string {
  if (/invalid login credentials/i.test(message))
    return "That email and password don't match. Try again or reset your password.";
  if (/already.*registered|already.*exists/i.test(message))
    return "That email already has an account. Try signing in instead.";
  if (/password should be at least/i.test(message))
    return "Password must be at least 8 characters.";
  if (/email rate limit|too many requests/i.test(message))
    return "Too many attempts. Please wait a minute and try again.";
  return message;
}

/**
 * "By continuing, you agree to…" under the sign-in form. Hosted: Slotly's Terms and
 * Privacy. Self-hosted: the operator's own links when set, otherwise no line at all.
 */
export function SignupConsentLine() {
  const terms = legalHref("terms");
  const privacy = legalHref("privacy");
  if (!terms && !privacy) return null;
  const linkClass = "underline underline-offset-2 hover:text-slate-700";
  return (
    <p className="mt-8 text-center text-xs leading-5 text-slate-500">
      {IS_HOSTED ? "By continuing, you agree to Slotly's" : "By continuing, you agree to the"}{" "}
      {terms && (
        <Link href={terms} className={linkClass}>
          {IS_HOSTED ? "Terms" : "Terms of Service"}
        </Link>
      )}
      {terms && privacy && <>{" "}and{" "}</>}
      {privacy && (
        <Link href={privacy} className={linkClass}>
          {IS_HOSTED ? "Privacy" : "Privacy Policy"}
        </Link>
      )}
      .
    </p>
  );
}
