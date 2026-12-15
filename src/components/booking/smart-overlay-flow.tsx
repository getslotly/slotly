// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { addDays, addMinutes, format, startOfWeek } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { groupSlotsByGuestDay } from "@/lib/slot-days";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileUp,
  Globe2,
  MapPin,
  Phone,
  Sparkles,
  User,
  UserPlus,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { WeekGrid, type GridSlot } from "@/components/booking/week-grid";
import { MobileWeekView } from "@/components/booking/mobile-week-view";
import { Avatar } from "@/components/ui/avatar";
import { subtractBusyBlocks } from "@/lib/busy-blocks";
import { getCommonTimezones } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import { smsConsentText } from "@/lib/sms-consent";
import { additionalGuestEmailsError, parseAdditionalGuestEmails } from "@/lib/guest-emails";
import { absoluteLegalHref } from "@/lib/hosted";
import type { GuestCalendarProviders } from "@/lib/integrations";

// Hosted: Slotly's Privacy Policy. Self-hosted: LEGAL_PRIVACY_URL, or no link.
const privacyPolicyHref = absoluteLegalHref("privacy");

type Props = {
  username: string;
  slug: string;
  slotsEndpoint?: string;
  bookingEndpoint?: string;
  bookingPayload?: Record<string, string>;
  hostName: string;
  hostInitial: string;
  hostImage: string | null;
  eventTitle: string;
  eventDescription: string | null;
  duration: number;
  locationType: BookingLocationType;
  locationDetails: string | null;
  hostTimezone: string;
  collectPayment?: boolean;
  requiresApproval?: boolean;
  paymentAmountCents?: number | null;
  paymentCurrency?: string;
  rescheduleToken?: string;
  rescheduleReason?: string;
  oneOffToken?: string;
  customQuestions?: BookingQuestion[];
  /** Which guest calendar providers this install has configured; unconfigured ones are hidden. */
  guestCalendars?: GuestCalendarProviders;
};

type BookingLocationType = "NONE" | "GOOGLE_MEET" | "ZOOM" | "PHONE" | "CUSTOM";

type BookingQuestion = {
  id: string;
  label: string;
  type: "TEXT" | "TEXTAREA" | "EMAIL" | "PHONE" | "URL" | "FILE" | "SELECT";
  required: boolean;
  options: string[];
  showWhenQuestionPosition: number | null;
  showWhenAnswer: string | null;
};

type WeekResponse = {
  slotsByDay: Record<string, GridSlot[]>;
  rankedTop: GridSlot[];
  duration: number;
  hostTimezone: string;
};

type GuestBusyBlock = {
  start: string;
  end: string;
  title: string;
};

export function SmartOverlayFlow({
  username,
  slug,
  slotsEndpoint,
  bookingEndpoint = "/api/bookings",
  bookingPayload,
  hostName,
  hostInitial,
  hostImage,
  eventTitle,
  eventDescription,
  duration,
  locationType,
  locationDetails,
  hostTimezone,
  collectPayment = false,
  requiresApproval = false,
  paymentAmountCents = null,
  paymentCurrency = "usd",
  rescheduleToken,
  rescheduleReason,
  oneOffToken,
  customQuestions = [],
  guestCalendars = { google: false, outlook: false },
}: Props) {
  const router = useRouter();
  const [guestTz, setGuestTz] = useState<string>(() =>
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "UTC",
  );
  const [weekAnchor, setWeekAnchor] = useState(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 }),
  );
  const [data, setData] = useState<WeekResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [overlay, setOverlay] = useState(false);
  const [uploadedBusyBlocks, setUploadedBusyBlocks] = useState<GuestBusyBlock[]>([]);
  const [liveBusyBlocks, setLiveBusyBlocks] = useState<GuestBusyBlock[] | null>(null);
  const [liveCalendarEmail, setLiveCalendarEmail] = useState<string | null>(null);
  const [liveCalendarProvider, setLiveCalendarProvider] = useState<
    "google" | "outlook" | null
  >(null);
  const [loadingLiveCalendar, setLoadingLiveCalendar] = useState(false);
  const [calendarUploadMessage, setCalendarUploadMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [step, setStep] = useState<"pick" | "confirm">("pick");
  const locationLabel = getLocationLabel(locationType, locationDetails);

  const busyBlocks = useMemo(() => {
    if (!overlay) return [];
    if (liveBusyBlocks) return liveBusyBlocks;
    if (uploadedBusyBlocks.length > 0) return uploadedBusyBlocks;
    return [];
  }, [overlay, liveBusyBlocks, uploadedBusyBlocks]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const guestCalendar = params.get("guestCalendar");
    const guestProvider = params.get("guestProvider");
    const providerLabel = guestProvider === "outlook" ? "Outlook Calendar" : "Google Calendar";
    if (guestCalendar === "connected") {
      setOverlay(true);
      setCalendarUploadMessage(`${providerLabel} connected for this booking session.`);
    } else if (guestCalendar === "failed") {
      setCalendarUploadMessage(`${providerLabel} could not be connected. You can still import an .ics file.`);
    }
  }, []);

  useEffect(() => {
    if (!overlay) return;
    let cancelled = false;
    const from = addDays(weekAnchor, -1).toISOString();
    const to = addDays(weekAnchor, 8).toISOString();
    setLoadingLiveCalendar(true);
    fetch(`/api/guest-calendar/busy?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      .then(async (res) => {
        if (res.status === 401) return null;
        if (!res.ok) throw new Error("Guest calendar unavailable.");
        return (await res.json()) as {
          provider?: "google" | "outlook";
          email?: string;
          busy?: GuestBusyBlock[];
        };
      })
      .then((data) => {
        if (cancelled || !data) return;
        setLiveBusyBlocks(data.busy ?? []);
        setLiveCalendarEmail(data.email ?? "Google Calendar");
        setLiveCalendarProvider(data.provider ?? null);
      })
      .catch(() => {
        if (!cancelled) {
          setLiveBusyBlocks(null);
          setLiveCalendarEmail(null);
          setLiveCalendarProvider(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingLiveCalendar(false);
      });
    return () => {
      cancelled = true;
    };
  }, [overlay, weekAnchor]);

  async function handleCalendarFile(file: File | null) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseIcsBusyBlocks(text, guestTz);
      setUploadedBusyBlocks(parsed);
      setLiveBusyBlocks(null);
      setLiveCalendarEmail(null);
      setLiveCalendarProvider(null);
      setOverlay(true);
      setCalendarUploadMessage(
        parsed.length > 0
          ? `${parsed.length} busy block${parsed.length === 1 ? "" : "s"} imported from ${file.name}.`
          : `No busy events found in ${file.name}.`,
      );
    } catch {
      setCalendarUploadMessage("We could not read that calendar file. Try exporting a fresh .ics file.");
    }
  }

  function connectGuestCalendar(provider: "google" | "outlook") {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    window.location.href = `/api/guest-calendar/${provider}/connect?returnTo=${encodeURIComponent(returnTo)}`;
  }

  useEffect(() => {
    setLoading(true);
    const weekStart = format(weekAnchor, "yyyy-MM-dd");
    const endpoint =
      slotsEndpoint ??
      `/api/slots/week?username=${encodeURIComponent(
        username,
      )}&slug=${encodeURIComponent(slug)}`;
    const separator = endpoint.includes("?") ? "&" : "?";
    fetch(`${endpoint}${separator}weekStart=${weekStart}&ranked=1`)
      .then((r) => r.json())
      .then((d: WeekResponse) => setData(d))
      .finally(() => setLoading(false));
  }, [weekAnchor, username, slug, slotsEndpoint]);

  const mutualByDay = useMemo(() => {
    if (!data) return {};
    if (!overlay) return data.slotsByDay;
    const busy = busyBlocks.map((b) => ({
      start: new Date(b.start),
      end: new Date(b.end),
    }));
    const out: Record<string, GridSlot[]> = {};
    for (const [k, v] of Object.entries(data.slotsByDay)) {
      const { mutual } = subtractBusyBlocks(
        v.map((s) => ({
          start: new Date(s.start),
          end: new Date(s.end),
          priority: s.priority,
        })),
        busy.map((b) => ({ ...b, title: "" })),
      );
      out[k] = mutual.map((s) => ({
        start: s.start.toISOString(),
        end: s.end.toISOString(),
        priority: s.priority,
      }));
    }
    return out;
  }, [data, overlay, busyBlocks]);

  // Day columns show the guest's dates, so file each slot under its date in the guest's time zone.
  const slotsByGuestDay = useMemo(
    () => groupSlotsByGuestDay(mutualByDay, guestTz),
    [mutualByDay, guestTz],
  );

  const rankedTop = useMemo(() => {
    if (!data) return [];
    if (!overlay) return data.rankedTop;
    const busy = busyBlocks.map((b) => ({
      start: new Date(b.start),
      end: new Date(b.end),
      title: b.title,
    }));
    const { mutual } = subtractBusyBlocks(
      data.rankedTop.map((s) => ({
        start: new Date(s.start),
        end: new Date(s.end),
        priority: s.priority,
      })),
      busy,
    );
    return mutual.map((s) => ({
      start: s.start.toISOString(),
      end: s.end.toISOString(),
      priority: s.priority,
    }));
  }, [data, overlay, busyBlocks]);

  if (step === "confirm" && selected) {
    return (
      <ConfirmStep
        username={username}
        slug={slug}
        hostName={hostName}
        hostInitial={hostInitial}
        hostImage={hostImage}
        eventTitle={eventTitle}
        duration={duration}
        guestTz={guestTz}
        startIso={selected}
        onBack={() => setStep("pick")}
        onConfirmed={(id, accessToken, redirectUrl) => {
          if (redirectUrl) {
            window.location.href = redirectUrl;
            return;
          }
          router.push(`/booking/success?id=${id}&token=${accessToken}`);
        }}
        onPaymentRequired={(url) => {
          window.location.href = url;
        }}
        rescheduleToken={rescheduleToken}
        rescheduleReason={rescheduleReason}
        oneOffToken={oneOffToken}
        customQuestions={customQuestions}
        bookingEndpoint={bookingEndpoint}
        bookingPayload={bookingPayload}
        collectPayment={collectPayment}
        requiresApproval={requiresApproval}
        paymentAmountCents={paymentAmountCents}
        paymentCurrency={paymentCurrency}
      />
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-24 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8 lg:pb-0 xl:grid-cols-[240px_minmax(0,1fr)_240px]">
      <aside className="space-y-5">
        <div className="flex items-center gap-3">
          <Avatar image={hostImage} initials={hostInitial} size={40} alt={hostName} />
          <div className="min-w-0">
            <p className="truncate text-xs uppercase tracking-wider text-slate-500">
              {hostName}
            </p>
            <p className="truncate text-sm text-slate-600">@{username}</p>
          </div>
        </div>

        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            {eventTitle}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              {duration} min
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Host: </span>
              {hostTimezone.replace("_", " ")}
            </span>
            {locationLabel ? (
              <span className="inline-flex items-center gap-1.5">
                {locationType === "PHONE" ? (
                  <Phone className="h-3.5 w-3.5" />
                ) : locationType === "GOOGLE_MEET" || locationType === "ZOOM" ? (
                  <Video className="h-3.5 w-3.5" />
                ) : (
                  <MapPin className="h-3.5 w-3.5" />
                )}
                {locationLabel}
              </span>
            ) : null}
            {collectPayment && paymentAmountCents ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#315CF6]">
                <Sparkles className="h-3.5 w-3.5" />
                {formatPrice(paymentAmountCents, paymentCurrency)}
              </span>
            ) : null}
          </div>
          {eventDescription && (
            <p className="mt-4 hidden text-sm leading-relaxed text-slate-600 lg:block">
              {eventDescription}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label className="text-xs text-slate-500">Your time zone</Label>
          <Select value={guestTz} onValueChange={setGuestTz}>
            <SelectTrigger className="border-slate-200 bg-white text-slate-700">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[
                guestTz,
                ...getCommonTimezones().filter((t) => t !== guestTz),
              ].map((tz) => (
                <SelectItem key={tz} value={tz}>
                  {tz.replace("_", " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <button
          onClick={() => setOverlay((v) => !v)}
          className={cn(
            "group flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-all",
            overlay
              ? "border-[#5B8CFF]/45 bg-[#315CF6]/5 shadow-[0_0_0_4px_rgba(91,140,255,0.1)]"
              : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm",
          )}
        >
          <div
            className={cn(
              "grid h-8 w-8 shrink-0 place-items-center rounded-md border",
              overlay
                ? "border-[#5B8CFF]/45 bg-[#315CF6]/10 text-[#315CF6]"
                : "border-slate-200 bg-slate-50 text-slate-600",
            )}
          >
            {overlay ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900">
              {overlay ? "Overlay on" : "Overlay my calendar"}
            </p>
            <p className="mt-0.5 text-xs leading-snug text-slate-500">
              {overlay
                ? liveCalendarEmail
                  ? `Showing live busy blocks from ${liveCalendarEmail}.`
                  : uploadedBusyBlocks.length > 0
                  ? "Showing your imported busy blocks. Glowing slots work for both of us."
                  : "Connect Google, Outlook, or import an .ics file to filter against your busy time."
                : "Lay your week on top of theirs to find mutual openings."}
            </p>
          </div>
        </button>

        {guestCalendars.google ? (
          <button
            type="button"
            onClick={() => connectGuestCalendar("google")}
            className="group flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition-all hover:border-[#5B8CFF]/50 hover:bg-[#315CF6]/5"
          >
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-slate-200 bg-slate-50 text-slate-600 group-hover:border-[#5B8CFF]/45 group-hover:text-[#315CF6]">
              <Calendar className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                Connect Google Calendar
              </p>
              <p className="mt-0.5 text-xs leading-snug text-slate-500">
                Read live free/busy for this booking session only.
              </p>
              {loadingLiveCalendar && liveCalendarProvider !== "outlook" ? (
                <p className="mt-2 text-xs font-medium text-[#315CF6]">
                  Syncing visible week...
                </p>
              ) : liveCalendarProvider === "google" && liveCalendarEmail ? (
                <p className="mt-2 text-xs font-medium text-[#315CF6]">
                  Connected as {liveCalendarEmail}
                </p>
              ) : null}
            </div>
          </button>
        ) : null}

        {guestCalendars.outlook ? (
          <button
            type="button"
            onClick={() => connectGuestCalendar("outlook")}
            className="group flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition-all hover:border-[#5B8CFF]/50 hover:bg-[#315CF6]/5"
          >
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-slate-200 bg-slate-50 text-slate-600 group-hover:border-[#5B8CFF]/45 group-hover:text-[#315CF6]">
              <Calendar className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                Connect Outlook Calendar
              </p>
              <p className="mt-0.5 text-xs leading-snug text-slate-500">
                Check Microsoft 365 busy times temporarily while booking.
              </p>
              {loadingLiveCalendar && liveCalendarProvider !== "google" ? (
                <p className="mt-2 text-xs font-medium text-[#315CF6]">
                  Syncing visible week...
                </p>
              ) : liveCalendarProvider === "outlook" && liveCalendarEmail ? (
                <p className="mt-2 text-xs font-medium text-[#315CF6]">
                  Connected as {liveCalendarEmail}
                </p>
              ) : null}
            </div>
          </button>
        ) : null}

        <label className="group flex w-full cursor-pointer items-start gap-3 rounded-xl border border-dashed border-slate-200 bg-white p-4 text-left transition-all hover:border-[#5B8CFF]/50 hover:bg-[#315CF6]/5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-slate-200 bg-slate-50 text-slate-600 group-hover:border-[#5B8CFF]/45 group-hover:text-[#315CF6]">
            <FileUp className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900">Import .ics calendar</p>
            <p className="mt-0.5 text-xs leading-snug text-slate-500">
              Use your exported calendar locally to hide times that conflict.
            </p>
            {calendarUploadMessage ? (
              <p className="mt-2 text-xs font-medium text-[#315CF6]">
                {calendarUploadMessage}
              </p>
            ) : null}
          </div>
          <input
            type="file"
            accept=".ics,text/calendar"
            className="sr-only"
            onChange={(event) => {
              void handleCalendarFile(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
        </label>
      </aside>

      <section className="space-y-4 lg:row-span-2 xl:row-span-1">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-500">
              {format(weekAnchor, "MMMM yyyy")}
            </p>
            <p className="mt-0.5 text-sm font-medium text-slate-700">
              {format(weekAnchor, "MMM d")} —{" "}
              {format(addDays(weekAnchor, 6), "MMM d")}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              className="text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              onClick={() => setWeekAnchor((w) => addDays(w, -7))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              onClick={() =>
                setWeekAnchor(startOfWeek(new Date(), { weekStartsOn: 1 }))
              }
            >
              Today
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              onClick={() => setWeekAnchor((w) => addDays(w, 7))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <Legend overlay={overlay} />
        {rescheduleToken ? (
          <div className="rounded-xl border border-[#315CF6]/25 bg-[#315CF6]/10 px-4 py-3 text-sm text-[#1D3FBF]">
            Pick a new time below. When you confirm it, Slotly will replace the
            original booking.
          </div>
        ) : null}

        {loading ? (
          <div className="grid h-[400px] place-items-center rounded-xl border border-slate-200 bg-white">
            <p className="text-sm text-slate-500">Loading the week…</p>
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <WeekGrid
                weekStart={weekAnchor}
                guestTz={guestTz}
                slotsByDay={slotsByGuestDay}
                busyBlocks={busyBlocks}
                overlayOn={overlay}
                selectedStart={selected}
                onSelect={(iso) => setSelected(iso)}
              />
            </div>
            <div className="md:hidden">
              <MobileWeekView
                weekStart={weekAnchor}
                guestTz={guestTz}
                slotsByDay={slotsByGuestDay}
                busyBlocks={busyBlocks}
                overlayOn={overlay}
                selectedStart={selected}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                onSelect={(iso) => setSelected(iso)}
              />
            </div>
          </>
        )}
      </section>

      <aside className="hidden space-y-5 lg:block">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#315CF6]" />
            <h3 className="text-sm font-medium text-slate-900">Top picks</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            The earliest open times this week, the host&apos;s preferred hours first
            {overlay ? ", that fit your calendar" : ""}.
          </p>
        </div>
        <div className="space-y-2">
          {rankedTop.length === 0 ? (
            <div className="rounded-md border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
              {overlay
                ? "No open times this week fit your calendar. Try the next week or turn the overlay off to see all options."
                : "No open times this week. Try the next week."}
            </div>
          ) : (
            rankedTop.map((s) => {
              const active = selected === s.start;
              return (
                <button
                  key={s.start}
                  onClick={() => setSelected(s.start)}
                  className={cn(
                    "group flex w-full items-center justify-between rounded-md border px-3 py-2.5 text-left transition-all",
                    active
                      ? "border-[#315CF6] bg-[#315CF6]/10 shadow-sm"
                      : "border-slate-200 bg-white hover:border-slate-300",
                  )}
                >
                  <div>
                    <p className="text-sm font-medium tabular-nums text-slate-900">
                      {formatInTimeZone(
                        new Date(s.start),
                        guestTz,
                        "EEE, MMM d · h:mm a",
                      )}
                    </p>
                    <p className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-500">
                      {s.priority === "IDEAL" ? "Ideal window" : "Backup window"}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      s.priority === "IDEAL"
                        ? "bg-[#315CF6]"
                        : "bg-slate-400",
                    )}
                  />
                </button>
              );
            })
          )}
        </div>

        {selected && (
          <Button
            className="hidden w-full lg:inline-flex bg-[#315CF6] hover:bg-[#2563EB]"
            onClick={() => setStep("confirm")}
          >
            Continue
            <ChevronRight className="h-4 w-4" />
          </Button>
        )}
      </aside>

      {selected && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md lg:hidden"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
        >
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium tabular-nums text-slate-900">
                {formatInTimeZone(
                  new Date(selected),
                  guestTz,
                  "EEE, MMM d · h:mm a",
                )}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">
                {duration} min · {guestTz.split("/").slice(-1)[0]?.replace("_", " ")}
              </p>
            </div>
            <Button
              className="shrink-0 bg-[#315CF6] hover:bg-[#2563EB]"
              onClick={() => setStep("confirm")}
            >
              Continue
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Legend({ overlay }: { overlay: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-600">
      <LegendDot color="bg-[#315CF6]/25 border-[#315CF6]" label="Ideal" />
      <LegendDot color="bg-slate-200 border-slate-400" label="Backup" />
      {overlay && (
        <>
          <LegendDot
            label="Your busy"
            stripe="bg-[repeating-linear-gradient(135deg,rgba(91,140,255,0.45)_0px,rgba(91,140,255,0.45)_3px,transparent_3px,transparent_6px)] border-[#5B8CFF]"
          />
          <LegendDot
            label="Works for both"
            color="bg-[#315CF6]/30 border-[#315CF6] shadow-[0_0_10px_-2px_rgba(49,92,246,0.6)]"
          />
        </>
      )}
    </div>
  );
}

function LegendDot({
  color,
  stripe,
  label,
}: {
  color?: string;
  stripe?: string;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={cn(
          "inline-block h-3 w-5 rounded-sm border",
          color,
          stripe,
        )}
      />
      {label}
    </span>
  );
}

function ConfirmStep({
  username,
  slug,
  hostName,
  hostInitial,
  hostImage,
  eventTitle,
  duration,
  guestTz,
  startIso,
  onBack,
  onConfirmed,
  onPaymentRequired,
  rescheduleToken,
  rescheduleReason,
  oneOffToken,
  customQuestions,
  bookingEndpoint,
  bookingPayload,
  collectPayment,
  requiresApproval,
  paymentAmountCents,
  paymentCurrency,
}: {
  username: string;
  slug: string;
  hostName: string;
  hostInitial: string;
  hostImage: string | null;
  eventTitle: string;
  duration: number;
  guestTz: string;
  startIso: string;
  onBack: () => void;
  onConfirmed: (
    id: string,
    accessToken: string,
    redirectUrl?: string | null,
  ) => void;
  onPaymentRequired: (url: string) => void;
  rescheduleToken?: string;
  rescheduleReason?: string;
  oneOffToken?: string;
  customQuestions: BookingQuestion[];
  bookingEndpoint: string;
  bookingPayload?: Record<string, string>;
  collectPayment: boolean;
  requiresApproval: boolean;
  paymentAmountCents: number | null;
  paymentCurrency: string;
}) {
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [additionalGuestEmailsText, setAdditionalGuestEmailsText] = useState("");
  const [additionalGuestsInvalid, setAdditionalGuestsInvalid] = useState(false);
  const [guestPhone, setGuestPhone] = useState("");
  const [smsConsent, setSmsConsent] = useState(false);
  const [notes, setNotes] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});
  const [uploadingQuestionId, setUploadingQuestionId] = useState<string | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = new Date(startIso);
  const dateLabel = formatInTimeZone(start, guestTz, "EEEE, MMMM d, yyyy");
  const timeLabel = formatInTimeZone(start, guestTz, "h:mm a");
  const visibleCustomQuestions = customQuestions.filter((question) => {
    if (question.showWhenQuestionPosition === null || !question.showWhenAnswer) {
      return true;
    }
    const dependency = customQuestions[question.showWhenQuestionPosition];
    return Boolean(
      dependency &&
        customAnswers[dependency.id]?.trim() === question.showWhenAnswer,
    );
  });
  const visibleCustomAnswers = Object.fromEntries(
    visibleCustomQuestions.map((question) => [
      question.id,
      customAnswers[question.id] ?? "",
    ]),
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (uploadingQuestionId) {
      setError("Please wait for the attachment upload to finish.");
      return;
    }
    const additionalGuestEmails = parseAdditionalGuestEmails(additionalGuestEmailsText);
    const guestsError = additionalGuestEmailsError(additionalGuestEmails);
    if (guestsError) {
      setError(guestsError);
      setAdditionalGuestsInvalid(true);
      document.getElementById("additional-guests")?.focus();
      return;
    }
    setSubmitting(true);
    setError(null);
    const res = await fetch(bookingEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username,
        slug,
        ...bookingPayload,
        startTime: startIso,
        guestName,
        guestEmail,
        additionalGuestEmails,
        guestPhone: guestPhone || undefined,
        smsConsent: Boolean(guestPhone.trim()) && smsConsent,
        guestTz,
        notes: notes || undefined,
        rescheduleToken,
        rescheduleReason,
        oneOffToken,
        discountCode: discountCode || undefined,
        customAnswers: visibleCustomAnswers,
        referrer:
          typeof document !== "undefined" && document.referrer
            ? document.referrer
            : undefined,
        ...currentUtmAttribution(),
      }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error ?? "Could not book that slot.");
      return;
    }
    if (data.paymentUrl) {
      onPaymentRequired(data.paymentUrl);
      return;
    }
    onConfirmed(data.booking.id, data.booking.accessToken, data.redirectUrl ?? null);
  }

  async function uploadAttachment(question: BookingQuestion, file: File | null) {
    if (!file) return;
    setUploadingQuestionId(question.id);
    setError(null);
    try {
      const form = new FormData();
      form.append("questionId", question.id);
      form.append("file", file);
      const res = await fetch("/api/booking-attachments", {
        method: "POST",
        body: form,
      });
      const data = (await res.json().catch(() => null)) as {
        url?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.url) {
        throw new Error(data?.error ?? "Could not upload attachment.");
      }
      const uploadedUrl = data.url;
      setCustomAnswers((current) => ({ ...current, [question.id]: uploadedUrl }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload attachment.");
    } finally {
      setUploadingQuestionId(null);
    }
  }

  return (
    <div className="grid gap-10 md:grid-cols-[320px_1fr]">
      <div>
        <button
          onClick={onBack}
          className="mb-6 inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ChevronLeft className="h-4 w-4" /> Pick a different time
        </button>
        <div className="flex items-center gap-3">
          <Avatar image={hostImage} initials={hostInitial} size={40} alt={hostName} />
          <p className="text-xs uppercase tracking-wider text-slate-500">
            {hostName}
          </p>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
          {eventTitle}
        </h1>
        <div className="mt-6 space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
          <div className="flex items-center gap-2 text-slate-700">
            <Calendar className="h-4 w-4 text-slate-400" /> {dateLabel}
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <Clock className="h-4 w-4 text-slate-400" /> {timeLabel} · {duration} min
          </div>
          <div className="flex items-center gap-2 text-slate-600">
            <Globe2 className="h-4 w-4 text-slate-400" />
            {guestTz.replace("_", " ")}
          </div>
          {collectPayment && paymentAmountCents ? (
            <div className="flex items-center gap-2 text-[#315CF6]">
              <Sparkles className="h-4 w-4" />
              {formatPrice(paymentAmountCents, paymentCurrency)} due at booking
            </div>
          ) : null}
        </div>
      </div>

      <form onSubmit={submit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="name">Your name</Label>
          <Input
            id="name"
            required
            maxLength={120}
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            required
            value={guestEmail}
            onChange={(e) => setGuestEmail(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="additional-guests">Additional guests</Label>
          <div className="relative">
            <UserPlus className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Textarea
              id="additional-guests"
              maxLength={600}
              value={additionalGuestEmailsText}
              onChange={(e) => {
                setAdditionalGuestEmailsText(e.target.value);
                setAdditionalGuestsInvalid(false);
              }}
              aria-invalid={additionalGuestsInvalid || undefined}
              aria-describedby={additionalGuestsInvalid ? "booking-form-error" : undefined}
              className={cn("min-h-20 pl-9", additionalGuestsInvalid && "border-red-400 focus-visible:ring-red-300")}
              placeholder="Optional. Add emails separated by commas or new lines."
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Additional guests will be included on calendar invites when the host calendar is connected.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Phone number</Label>
          <Input
            id="phone"
            type="tel"
            maxLength={40}
            value={guestPhone}
            onChange={(e) => setGuestPhone(e.target.value)}
            placeholder="Optional"
          />
          <label
            htmlFor="sms-consent"
            className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"
          >
            <input
              id="sms-consent"
              type="checkbox"
              checked={smsConsent}
              onChange={(e) => setSmsConsent(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300"
            />
            <span>
              {smsConsentText(hostName)}
              {privacyPolicyHref && (
                <>
                  {" "}
                  <a href={privacyPolicyHref} className="underline" target="_blank" rel="noreferrer">
                    Privacy Policy
                  </a>
                </>
              )}
            </span>
          </label>
        </div>
        <div className="space-y-2">
          <Label htmlFor="notes">Anything you'd like to share?</Label>
          <Textarea
            id="notes"
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
        {collectPayment && paymentAmountCents ? (
          <div className="space-y-2">
            <Label htmlFor="discountCode">Promo code</Label>
            <Input
              id="discountCode"
              maxLength={40}
              value={discountCode}
              onChange={(event) =>
                setDiscountCode(event.target.value.toUpperCase())
              }
              className="font-mono text-sm"
              placeholder="Optional"
            />
          </div>
        ) : null}
        {visibleCustomQuestions.map((question) => (
          <div key={question.id} className="space-y-2">
            <Label htmlFor={`question-${question.id}`}>{question.label}</Label>
            {question.type === "SELECT" ? (
              <Select
                value={customAnswers[question.id] ?? ""}
                onValueChange={(value) =>
                  setCustomAnswers((current) => ({
                    ...current,
                    [question.id]: value,
                  }))
                }
                required={question.required}
              >
                <SelectTrigger id={`question-${question.id}`}>
                  <SelectValue placeholder="Select one" />
                </SelectTrigger>
                <SelectContent>
                  {question.options.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : question.type === "TEXTAREA" ? (
              <Textarea
                id={`question-${question.id}`}
                required={question.required}
                maxLength={1000}
                value={customAnswers[question.id] ?? ""}
                onChange={(event) =>
                  setCustomAnswers((current) => ({
                    ...current,
                    [question.id]: event.target.value,
                  }))
                }
              />
            ) : question.type === "FILE" ? (
              <div className="space-y-2">
                <Input
                  id={`question-${question.id}`}
                  type="file"
                  required={question.required && !customAnswers[question.id]}
                  accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp,text/plain"
                  disabled={uploadingQuestionId === question.id || submitting}
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    event.target.value = "";
                    void uploadAttachment(question, file);
                  }}
                />
                {uploadingQuestionId === question.id ? (
                  <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                    <FileUp className="h-3.5 w-3.5 animate-pulse" />
                    Uploading attachment...
                  </p>
                ) : customAnswers[question.id] ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <a
                      href={customAnswers[question.id]}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[#315CF6] underline-offset-4 hover:underline"
                    >
                      Attachment uploaded
                    </a>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-slate-900"
                      onClick={() =>
                        setCustomAnswers((current) => ({
                          ...current,
                          [question.id]: "",
                        }))
                      }
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    PDF, DOC, DOCX, TXT, PNG, JPG, or WEBP. Up to 5 MB.
                  </p>
                )}
              </div>
            ) : (
              <Input
                id={`question-${question.id}`}
                type={
                  question.type === "EMAIL"
                    ? "email"
                    : question.type === "PHONE"
                      ? "tel"
                      : question.type === "URL"
                        ? "url"
                        : "text"
                }
                required={question.required}
                maxLength={question.type === "URL" ? 500 : 300}
                value={customAnswers[question.id] ?? ""}
                onChange={(event) =>
                  setCustomAnswers((current) => ({
                    ...current,
                    [question.id]: event.target.value,
                  }))
                }
              />
            )}
          </div>
        ))}
        {error && (
          <p
            id="booking-form-error"
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={submitting || Boolean(uploadingQuestionId)}
            className="bg-[#315CF6] hover:bg-[#2563EB]"
          >
            {submitting ? (
              "Confirming…"
            ) : (
              <>
                {collectPayment
                  ? "Continue to payment"
                  : requiresApproval
                    ? "Request time"
                    : "Confirm booking"}
                <User className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

function currentUtmAttribution() {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.search);
  return {
    utmSource: params.get("utm_source") || undefined,
    utmMedium: params.get("utm_medium") || undefined,
    utmCampaign: params.get("utm_campaign") || undefined,
    utmTerm: params.get("utm_term") || undefined,
    utmContent: params.get("utm_content") || undefined,
  };
}

function formatPrice(amountCents: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    maximumFractionDigits: amountCents % 100 === 0 ? 0 : 2,
  }).format(amountCents / 100);
}

function getLocationLabel(
  type: BookingLocationType,
  details: string | null,
) {
  const cleanDetails = details?.trim();
  if (type === "NONE") return null;
  if (type === "GOOGLE_MEET") return cleanDetails || "Google Meet";
  if (type === "ZOOM") return cleanDetails || "Zoom";
  if (type === "PHONE") return cleanDetails || "Phone call";
  return cleanDetails || "Custom location";
}

function parseIcsBusyBlocks(text: string, fallbackTimezone: string): GuestBusyBlock[] {
  const lines = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const events: GuestBusyBlock[] = [];
  let current: Record<string, string> | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === "BEGIN:VEVENT") {
      current = {};
      continue;
    }
    if (line === "END:VEVENT") {
      if (current && current.STATUS !== "CANCELLED" && current.TRANSP !== "TRANSPARENT") {
        const start = parseIcsDate(current.DTSTART, fallbackTimezone);
        const end =
          parseIcsDate(current.DTEND, fallbackTimezone) ??
          (start ? addMinutes(start, 30) : null);
        if (start && end && end.getTime() > start.getTime()) {
          events.push({
            start: start.toISOString(),
            end: end.toISOString(),
            title: unescapeIcsText(current.SUMMARY ?? "Busy"),
          });
        }
      }
      current = null;
      continue;
    }
    if (!current) continue;

    const parsed = parseIcsLine(line);
    if (!parsed) continue;
    const key = parsed.name;
    if (key === "DTSTART" || key === "DTEND") {
      current[key] = `${parsed.value}|TZID=${parsed.params.TZID ?? ""}|VALUE=${parsed.params.VALUE ?? ""}`;
    } else if (key === "SUMMARY") {
      current[key] = parsed.value;
    } else if (key === "STATUS" || key === "TRANSP") {
      current[key] = parsed.value.toUpperCase();
    }
  }

  return events;
}

function parseIcsLine(line: string) {
  const separator = line.indexOf(":");
  if (separator === -1) return null;
  const nameAndParams = line.slice(0, separator);
  const value = line.slice(separator + 1);
  const [rawName, ...rawParams] = nameAndParams.split(";");
  const params: Record<string, string> = {};
  for (const rawParam of rawParams) {
    const [paramName, paramValue] = rawParam.split("=");
    if (paramName && paramValue) {
      params[paramName.toUpperCase()] = paramValue.replace(/^"|"$/g, "");
    }
  }
  return {
    name: rawName.toUpperCase(),
    params,
    value,
  };
}

function parseIcsDate(raw: string | undefined, fallbackTimezone: string) {
  if (!raw) return null;
  const [value, ...meta] = raw.split("|");
  const timezone =
    meta.find((item) => item.startsWith("TZID="))?.replace("TZID=", "") ||
    fallbackTimezone;
  const valueType = meta
    .find((item) => item.startsWith("VALUE="))
    ?.replace("VALUE=", "");

  if (valueType === "DATE" && /^\d{8}$/.test(value)) {
    return fromZonedTime(
      `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T00:00:00`,
      timezone,
    );
  }

  const compact = value.match(
    /^(\d{4})(\d{2})(\d{2})T?(\d{2})?(\d{2})?(\d{2})?(Z)?$/,
  );
  if (compact) {
    const [, y, m, d, hh = "00", mm = "00", ss = "00", z] = compact;
    const isoLike = `${y}-${m}-${d}T${hh}:${mm}:${ss}`;
    return z ? new Date(`${isoLike}Z`) : fromZonedTime(isoLike, timezone);
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function unescapeIcsText(text: string) {
  return text
    .replace(/\\n/gi, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}
