// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, DollarSign, FileUp, MapPin, Phone, Plus, ShieldCheck, Trash2, Video } from "lucide-react";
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
import { slugify } from "@/lib/utils";
import { displayBookingHost } from "@/lib/urls";

type Mode = (
  | { mode: "create" }
  | { mode: "edit"; id: string; initial: FormState }
) & {
  /** Custom questions and Ideal/Backup ranking are Standard and up. */
  canUseAdvancedScheduling?: boolean;
};

type FormState = {
  title: string;
  slug: string;
  description: string;
  duration: number;
  bufferMins: number;
  slotIntervalMins: number;
  minNoticeMins: number;
  bookingWindowDays: number;
  cancelNoticeMins: number;
  rescheduleNoticeMins: number;
  dailyBookingLimit: number | null;
  capacity: number;
  useCustomAvailability: boolean;
  customAvailabilityDays: AvailabilityDayState[];
  locationType: LocationType;
  locationDetails: string;
  bookingPageHeadline: string;
  bookingPageIntro: string;
  bookingPageAccent: string;
  redirectAfterBookingUrl: string;
  confirmationEmailIntro: string;
  reminderEmailIntro: string;
  collectPayment: boolean;
  requiresApproval: boolean;
  paymentAmountCents: number | null;
  paymentCurrency: "usd" | "cad" | "gbp" | "eur" | "aud";
  promoCode: string;
  promoPercentOff: number | null;
  promoAmountOffCents: number | null;
  active: boolean;
  customQuestions: CustomQuestionState[];
};

type LocationType = "NONE" | "GOOGLE_MEET" | "ZOOM" | "PHONE" | "CUSTOM";

type CustomQuestionState = {
  label: string;
  type: "TEXT" | "TEXTAREA" | "EMAIL" | "PHONE" | "URL" | "FILE" | "SELECT";
  required: boolean;
  options: string[];
  showWhenQuestionPosition: number | null;
  showWhenAnswer: string;
};

type AvailabilityDayState = {
  dayOfWeek: number;
  enabled: boolean;
  blocks: AvailabilityBlockState[];
};

type AvailabilityBlockState = {
  startTime: number;
  endTime: number;
  priority: "IDEAL" | "BACKUP";
};

const DEFAULTS: FormState = {
  title: "",
  slug: "",
  description: "",
  duration: 30,
  bufferMins: 0,
  slotIntervalMins: 15,
  minNoticeMins: 60,
  bookingWindowDays: 60,
  cancelNoticeMins: 0,
  rescheduleNoticeMins: 0,
  dailyBookingLimit: null,
  capacity: 1,
  useCustomAvailability: false,
  customAvailabilityDays: defaultAvailabilityDays(),
  locationType: "NONE",
  locationDetails: "",
  bookingPageHeadline: "",
  bookingPageIntro: "",
  bookingPageAccent: "#315CF6",
  redirectAfterBookingUrl: "",
  confirmationEmailIntro: "",
  reminderEmailIntro: "",
  collectPayment: false,
  requiresApproval: false,
  paymentAmountCents: null,
  paymentCurrency: "usd",
  promoCode: "",
  promoPercentOff: null,
  promoAmountOffCents: null,
  active: true,
  customQuestions: [],
};

const policyOptions: Array<[number, string]> = [
  [0, "Any time before start"],
  [60, "1 hour before"],
  [240, "4 hours before"],
  [720, "12 hours before"],
  [1440, "1 day before"],
  [2880, "2 days before"],
  [10080, "1 week before"],
];

const locationHelp: Record<LocationType, { label: string; placeholder: string }> = {
  NONE: {
    label: "No location",
    placeholder: "",
  },
  GOOGLE_MEET: {
    label: "Google Meet",
    placeholder: "Google Meet link will be generated when Google Calendar is connected",
  },
  ZOOM: {
    label: "Zoom",
    placeholder: "Zoom link will be generated when Zoom is connected, or paste a manual link",
  },
  PHONE: {
    label: "Phone call",
    placeholder: "Phone number or calling instructions",
  },
  CUSTOM: {
    label: "Custom location",
    placeholder: "Office address, room, or meeting link",
  },
};

const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const timeOptions = Array.from({ length: 49 }, (_, index) => {
  const value = index * 30;
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  const date = new Date(2026, 0, 1, hours, minutes);
  return {
    value,
    label:
      value === 1440
        ? "12:00 AM next day"
        : new Intl.DateTimeFormat("en-US", {
            hour: "numeric",
            minute: "2-digit",
          }).format(date),
  };
});

function defaultAvailabilityDays(): AvailabilityDayState[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    enabled: dayOfWeek >= 1 && dayOfWeek <= 5,
    blocks:
      dayOfWeek >= 1 && dayOfWeek <= 5
        ? [{ startTime: 540, endTime: 1020, priority: "IDEAL" }]
        : [],
  }));
}

export function EventTypeForm(props: Mode) {
  const router = useRouter();
  const advanced = props.canUseAdvancedScheduling ?? true;
  const [form, setForm] = useState<FormState>(
    props.mode === "edit" ? props.initial : DEFAULTS,
  );
  const [autoSlug, setAutoSlug] = useState(props.mode === "create");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function onTitleChange(v: string) {
    set("title", v);
    if (autoSlug) set("slug", slugify(v));
  }

  function updateQuestion(index: number, patch: Partial<CustomQuestionState>) {
    set("customQuestions", form.customQuestions.map((question, i) =>
      i === index ? { ...question, ...patch } : question,
    ));
  }

  function updateAvailabilityDay(
    dayIndex: number,
    patch: Partial<AvailabilityDayState>,
  ) {
    set(
      "customAvailabilityDays",
      form.customAvailabilityDays.map((day) =>
        day.dayOfWeek === dayIndex ? { ...day, ...patch } : day,
      ),
    );
  }

  function updateAvailabilityBlock(
    dayIndex: number,
    blockIndex: number,
    patch: Partial<AvailabilityBlockState>,
  ) {
    set(
      "customAvailabilityDays",
      form.customAvailabilityDays.map((day) =>
        day.dayOfWeek === dayIndex
          ? {
              ...day,
              blocks: day.blocks.map((block, index) =>
                index === blockIndex ? { ...block, ...patch } : block,
              ),
            }
          : day,
      ),
    );
  }

  function addAvailabilityBlock(dayIndex: number) {
    set(
      "customAvailabilityDays",
      form.customAvailabilityDays.map((day) =>
        day.dayOfWeek === dayIndex
          ? {
              ...day,
              enabled: true,
              blocks: [
                ...day.blocks,
                { startTime: 540, endTime: 1020, priority: "IDEAL" },
              ],
            }
          : day,
      ),
    );
  }

  function removeAvailabilityBlock(dayIndex: number, blockIndex: number) {
    set(
      "customAvailabilityDays",
      form.customAvailabilityDays.map((day) =>
        day.dayOfWeek === dayIndex
          ? {
              ...day,
              blocks: day.blocks.filter((_, index) => index !== blockIndex),
            }
          : day,
      ),
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const url =
      props.mode === "create"
        ? "/api/event-types"
        : `/api/event-types/${props.id}`;
    const method = props.mode === "create" ? "POST" : "PATCH";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        paymentAmountCents: form.collectPayment
          ? form.paymentAmountCents
          : null,
        promoCode: form.collectPayment ? form.promoCode : "",
        promoPercentOff:
          form.collectPayment && form.promoCode.trim()
            ? form.promoPercentOff
            : null,
        promoAmountOffCents:
          form.collectPayment && form.promoCode.trim()
            ? form.promoAmountOffCents
            : null,
      }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Something went wrong.");
      setSubmitting(false);
      return;
    }

    router.push("/dashboard/event-types");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          required
          maxLength={120}
          value={form.title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="15 minute intro"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="slug">URL</Label>
        <div className="flex items-center rounded-md border border-[#DCE8FF] bg-background focus-within:ring-2 focus-within:ring-ring">
          <span className="px-3 text-sm text-muted-foreground">
            {displayBookingHost()}/you/
          </span>
          <input
            id="slug"
            required
            value={form.slug}
            onChange={(e) => {
              setAutoSlug(false);
              set("slug", slugify(e.target.value));
            }}
            placeholder="15-min"
            className="h-9 flex-1 bg-transparent pr-3 text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          maxLength={500}
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="A quick chat to see how I can help."
        />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Duration</Label>
          <Select
            value={String(form.duration)}
            onValueChange={(v) => set("duration", Number(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[15, 30, 45, 60, 90, 120].map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {d} minutes
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Buffer between meetings</Label>
          <Select
            value={String(form.bufferMins)}
            onValueChange={(v) => set("bufferMins", Number(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 5, 10, 15, 30].map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {d === 0 ? "No buffer" : `${d} minutes`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <Label>Start time increments</Label>
        <Select
          value={String(form.slotIntervalMins)}
          onValueChange={(v) => set("slotIntervalMins", Number(v))}
        >
          <SelectTrigger className="max-w-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[15, 30, 45, 60].map((minutes) => (
              <SelectItem key={minutes} value={String(minutes)}>
                Every {minutes} minutes
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          Controls how often Slotly offers available start times on this booking page.
        </p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Minimum notice</Label>
          <Select
            value={String(form.minNoticeMins)}
            onValueChange={(v) => set("minNoticeMins", Number(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[
                [0, "No minimum"],
                [60, "1 hour"],
                [240, "4 hours"],
                [1440, "1 day"],
                [2880, "2 days"],
                [10080, "1 week"],
              ].map(([value, label]) => (
                <SelectItem key={value} value={String(value)}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Booking window</Label>
          <Select
            value={String(form.bookingWindowDays)}
            onValueChange={(v) => set("bookingWindowDays", Number(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[7, 14, 30, 60, 90, 180, 365].map((days) => (
                <SelectItem key={days} value={String(days)}>
                  {days} days out
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Cancellation cutoff</Label>
          <Select
            value={String(form.cancelNoticeMins)}
            onValueChange={(v) => set("cancelNoticeMins", Number(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {policyOptions.map(([value, label]) => (
                <SelectItem key={value} value={String(value)}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Invitees cannot cancel from their link inside this window.
          </p>
        </div>

        <div className="space-y-2">
          <Label>Reschedule cutoff</Label>
          <Select
            value={String(form.rescheduleNoticeMins)}
            onValueChange={(v) => set("rescheduleNoticeMins", Number(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {policyOptions.map(([value, label]) => (
                <SelectItem key={value} value={String(value)}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Invitees cannot pick a new time from their link inside this window.
          </p>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Daily booking limit</Label>
          <Select
            value={form.dailyBookingLimit === null ? "none" : String(form.dailyBookingLimit)}
            onValueChange={(v) =>
              set("dailyBookingLimit", v === "none" ? null : Number(v))
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No daily limit</SelectItem>
              {[1, 2, 3, 4, 5, 8, 10, 15, 20].map((limit) => (
                <SelectItem key={limit} value={String(limit)}>
                  {limit} booking{limit === 1 ? "" : "s"} per day
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Slot capacity</Label>
          <Select
            value={String(form.capacity)}
            onValueChange={(v) => set("capacity", Number(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[1, 2, 3, 5, 10, 25, 50, 100].map((capacity) => (
                <SelectItem key={capacity} value={String(capacity)}>
                  {capacity === 1
                    ? "One invitee per slot"
                    : `${capacity} invitees per slot`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Use this for classes, webinars, and group sessions.
          </p>
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-3">
            <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#E8F0FF] text-[#315CF6]">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <Label>Event-specific availability</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                Override your account availability for this booking page.
              </p>
            </div>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.useCustomAvailability}
              onChange={(event) =>
                set("useCustomAvailability", event.target.checked)
              }
              className="h-4 w-4 rounded border-[#DCE8FF]"
            />
            Enabled
          </label>
        </div>
        {form.useCustomAvailability ? (
          <div className="space-y-3">
            {form.customAvailabilityDays.map((day) => (
              <div
                key={day.dayOfWeek}
                className="rounded-lg border border-[#DCE8FF] bg-white p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-900">
                    <input
                      type="checkbox"
                      checked={day.enabled}
                      onChange={(event) =>
                        updateAvailabilityDay(day.dayOfWeek, {
                          enabled: event.target.checked,
                          blocks:
                            event.target.checked && day.blocks.length === 0
                              ? [
                                  {
                                    startTime: 540,
                                    endTime: 1020,
                                    priority: "IDEAL",
                                  },
                                ]
                              : day.blocks,
                        })
                      }
                      className="h-4 w-4 rounded border-[#DCE8FF]"
                    />
                    {dayNames[day.dayOfWeek]}
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!day.enabled || day.blocks.length >= 8}
                    onClick={() => addAvailabilityBlock(day.dayOfWeek)}
                  >
                    <Plus className="h-4 w-4" />
                    Block
                  </Button>
                </div>
                {day.enabled ? (
                  <div className="mt-3 space-y-2">
                    {day.blocks.map((block, blockIndex) => (
                      <div
                        key={blockIndex}
                        className="grid gap-2 sm:grid-cols-[1fr_1fr_130px_auto]"
                      >
                        <Select
                          value={String(block.startTime)}
                          onValueChange={(value) =>
                            updateAvailabilityBlock(day.dayOfWeek, blockIndex, {
                              startTime: Number(value),
                            })
                          }
                        >
                          <SelectTrigger className="bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {timeOptions.map((option) => (
                              <SelectItem
                                key={`start-${option.value}`}
                                value={String(option.value)}
                              >
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Select
                          value={String(block.endTime)}
                          onValueChange={(value) =>
                            updateAvailabilityBlock(day.dayOfWeek, blockIndex, {
                              endTime: Number(value),
                            })
                          }
                        >
                          <SelectTrigger className="bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {timeOptions.map((option) => (
                              <SelectItem
                                key={`end-${option.value}`}
                                value={String(option.value)}
                              >
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {advanced ? (
                          <Select
                            value={block.priority}
                            onValueChange={(value: AvailabilityBlockState["priority"]) =>
                              updateAvailabilityBlock(day.dayOfWeek, blockIndex, {
                                priority: value,
                              })
                            }
                          >
                            <SelectTrigger className="bg-white">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="IDEAL">Ideal</SelectItem>
                              <SelectItem value="BACKUP">Backup</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() =>
                            removeAvailabilityBlock(day.dayOfWeek, blockIndex)
                          }
                          aria-label={`Remove ${dayNames[day.dayOfWeek]} availability block`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 rounded-md border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-2 text-xs text-muted-foreground">
                    No times offered on {dayNames[day.dayOfWeek]}.
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="space-y-4 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <Label>Collect payment</Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Require Stripe Checkout before paid meeting details are marked paid.
            </p>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.collectPayment}
              onChange={(event) => {
                set("collectPayment", event.target.checked);
                if (event.target.checked) set("requiresApproval", false);
              }}
              className="h-4 w-4 rounded border-[#DCE8FF]"
            />
            Enabled
          </label>
        </div>
        {form.collectPayment ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
              <div className="space-y-2">
                <Label htmlFor="paymentAmount">Amount</Label>
                <div className="relative">
                  <DollarSign className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="paymentAmount"
                    type="number"
                    min="0.50"
                    max="5000"
                    step="0.01"
                    required={form.collectPayment}
                    value={
                      form.paymentAmountCents === null
                        ? ""
                        : (form.paymentAmountCents / 100).toFixed(2)
                    }
                    onChange={(event) =>
                      set(
                        "paymentAmountCents",
                        event.target.value
                          ? Math.round(Number(event.target.value) * 100)
                          : null,
                      )
                    }
                    className="bg-white pl-9"
                    placeholder="150.00"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Currency</Label>
                <Select
                  value={form.paymentCurrency}
                  onValueChange={(value: FormState["paymentCurrency"]) =>
                    set("paymentCurrency", value)
                  }
                >
                  <SelectTrigger className="bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="usd">USD</SelectItem>
                    <SelectItem value="cad">CAD</SelectItem>
                    <SelectItem value="gbp">GBP</SelectItem>
                    <SelectItem value="eur">EUR</SelectItem>
                    <SelectItem value="aud">AUD</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 border-t border-[#DCE8FF] pt-3 sm:grid-cols-[1fr_150px_1fr]">
              <div className="space-y-2">
                <Label htmlFor="promoCode">Promo code</Label>
                <Input
                  id="promoCode"
                  maxLength={40}
                  value={form.promoCode}
                  onChange={(event) =>
                    set("promoCode", event.target.value.toUpperCase())
                  }
                  className="bg-white font-mono text-sm"
                  placeholder="WELCOME20"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="promoPercentOff">Percent off</Label>
                <Input
                  id="promoPercentOff"
                  type="number"
                  min="1"
                  max="100"
                  value={form.promoPercentOff ?? ""}
                  onChange={(event) =>
                    set(
                      "promoPercentOff",
                      event.target.value ? Number(event.target.value) : null,
                    )
                  }
                  className="bg-white"
                  placeholder="20"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="promoAmountOff">Fixed amount off</Label>
                <div className="relative">
                  <DollarSign className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="promoAmountOff"
                    type="number"
                    min="0.50"
                    max="5000"
                    step="0.01"
                    value={
                      form.promoAmountOffCents === null
                        ? ""
                        : (form.promoAmountOffCents / 100).toFixed(2)
                    }
                    onChange={(event) =>
                      set(
                        "promoAmountOffCents",
                        event.target.value
                          ? Math.round(Number(event.target.value) * 100)
                          : null,
                      )
                    }
                    className="bg-white pl-9"
                    placeholder="25.00"
                  />
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="space-y-4 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4">
        <div>
          <Label htmlFor="redirectAfterBookingUrl">Post-booking redirect</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            Optional. Confirmed invitees will be sent here after booking.
          </p>
        </div>
        <Input
          id="redirectAfterBookingUrl"
          type="url"
          value={form.redirectAfterBookingUrl}
          onChange={(event) =>
            set("redirectAfterBookingUrl", event.target.value)
          }
          placeholder="https://example.com/thank-you"
        />
      </div>

      <div className="space-y-4 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-3">
            <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#E8F0FF] text-[#315CF6]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <Label>Manual approval</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                Hold new requests as pending until you approve or decline them.
              </p>
            </div>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.requiresApproval}
              onChange={(event) => {
                set("requiresApproval", event.target.checked);
                if (event.target.checked) set("collectPayment", false);
              }}
              className="h-4 w-4 rounded border-[#DCE8FF]"
            />
            Enabled
          </label>
        </div>
        {form.requiresApproval ? (
          <p className="rounded-lg border border-[#DCE8FF] bg-white px-3 py-2 text-xs text-slate-600">
            Pending requests reserve the time slot, but calendar invites and
            confirmation emails are sent only after approval.
          </p>
        ) : null}
      </div>

      <div className="space-y-3 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4">
        <div>
          <Label>Location</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            Set how guests will join this meeting.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
          <Select
            value={form.locationType}
            onValueChange={(value: LocationType) => set("locationType", value)}
          >
            <SelectTrigger className="bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">No location</SelectItem>
              <SelectItem value="GOOGLE_MEET">Google Meet</SelectItem>
              <SelectItem value="ZOOM">Zoom</SelectItem>
              <SelectItem value="PHONE">Phone call</SelectItem>
              <SelectItem value="CUSTOM">Custom location</SelectItem>
            </SelectContent>
          </Select>
          {form.locationType === "NONE" ? (
            <div className="flex min-h-9 items-center gap-2 rounded-md border border-dashed border-[#AFC7FF] bg-white px-3 text-sm text-muted-foreground">
              <MapPin className="h-4 w-4" />
              Guests will only see the time and event details.
            </div>
          ) : (
            <div className="relative">
              {form.locationType === "PHONE" ? (
                <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              ) : form.locationType === "GOOGLE_MEET" || form.locationType === "ZOOM" ? (
                <Video className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              ) : (
                <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              )}
              <Input
                value={form.locationDetails}
                onChange={(event) => set("locationDetails", event.target.value)}
                placeholder={locationHelp[form.locationType].placeholder}
                className="bg-white pl-9"
              />
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4">
        <div>
          <Label>Booking page branding</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            Paid workspaces can show this copy and accent color on public booking pages.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="bookingPageHeadline">Headline</Label>
          <Input
            id="bookingPageHeadline"
            maxLength={100}
            value={form.bookingPageHeadline}
            onChange={(e) => set("bookingPageHeadline", e.target.value)}
            placeholder="Book time with our team"
            className="bg-white"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="bookingPageIntro">Intro</Label>
          <Textarea
            id="bookingPageIntro"
            maxLength={280}
            value={form.bookingPageIntro}
            onChange={(e) => set("bookingPageIntro", e.target.value)}
            placeholder="Pick a time that works for you. We’ll send the details right away."
            className="bg-white"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="bookingPageAccent">Accent color</Label>
          <div className="flex max-w-xs items-center gap-3">
            <input
              id="bookingPageAccent"
              type="color"
              value={form.bookingPageAccent}
              onChange={(e) => set("bookingPageAccent", e.target.value)}
              className="h-10 w-12 rounded-md border border-[#DCE8FF] bg-white p-1"
              aria-label="Booking page accent color"
            />
            <Input
              value={form.bookingPageAccent}
              onChange={(e) => set("bookingPageAccent", e.target.value)}
              pattern="^#[0-9A-Fa-f]{6}$"
              className="bg-white font-mono text-sm"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4">
        <div>
          <Label>Email template copy</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            Override the account default intro text for confirmations and reminders from this booking page.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirmationEmailIntro">Confirmation intro</Label>
          <Textarea
            id="confirmationEmailIntro"
            maxLength={300}
            value={form.confirmationEmailIntro}
            onChange={(e) => set("confirmationEmailIntro", e.target.value)}
            placeholder="Thanks for booking. Here is what to expect before we meet."
            className="bg-white"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="reminderEmailIntro">Reminder intro</Label>
          <Textarea
            id="reminderEmailIntro"
            maxLength={300}
            value={form.reminderEmailIntro}
            onChange={(e) => set("reminderEmailIntro", e.target.value)}
            placeholder="Quick reminder that our meeting is coming up."
            className="bg-white"
          />
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Label>Custom questions</Label>
            <p className="mt-1 text-xs text-muted-foreground">
              {advanced
                ? "Ask extra questions on this booking page."
                : "Custom questions are available on Standard and up."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!advanced || form.customQuestions.length >= 8}
            onClick={() =>
              set("customQuestions", [
                ...form.customQuestions,
                {
                  label: "",
                  type: "TEXT",
                  required: false,
                  options: [],
                  showWhenQuestionPosition: null,
                  showWhenAnswer: "",
                },
              ])
            }
          >
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </div>

        {form.customQuestions.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-white px-3 py-4 text-sm text-muted-foreground">
            No extra questions yet.
          </p>
        ) : (
          <div className="space-y-3">
            {form.customQuestions.map((question, index) => (
              <div
                key={index}
                className="space-y-3 rounded-lg border border-[#DCE8FF] bg-white p-3"
              >
                <div className="grid gap-3 sm:grid-cols-[1fr_150px_auto]">
                  <Input
                    value={question.label}
                    onChange={(event) =>
                      updateQuestion(index, { label: event.target.value })
                    }
                    placeholder="Question label"
                    required
                  />
                  <Select
                    value={question.type}
                    onValueChange={(value: CustomQuestionState["type"]) =>
                      updateQuestion(index, { type: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TEXT">Text</SelectItem>
                      <SelectItem value="TEXTAREA">Long answer</SelectItem>
                      <SelectItem value="EMAIL">Email</SelectItem>
                      <SelectItem value="PHONE">Phone</SelectItem>
                      <SelectItem value="URL">URL</SelectItem>
                      <SelectItem value="FILE">File upload</SelectItem>
                      <SelectItem value="SELECT">Select</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() =>
                      set(
                        "customQuestions",
                        form.customQuestions.filter((_, i) => i !== index),
                      )
                    }
                    aria-label="Remove question"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                {question.type === "SELECT" ? (
                  <Input
                    value={question.options.join(", ")}
                    onChange={(event) =>
                      updateQuestion(index, {
                        options: event.target.value
                          .split(",")
                          .map((option) => option.trim())
                          .filter(Boolean)
                          .slice(0, 8),
                      })
                    }
                    placeholder="Options separated by commas"
                  />
                ) : question.type === "FILE" ? (
                  <p className="inline-flex items-center gap-2 rounded-md border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-2 text-xs text-muted-foreground">
                    <FileUp className="h-3.5 w-3.5" />
                    Guests can upload PDF, DOC, DOCX, TXT, PNG, JPG, or WEBP up
                    to 5 MB.
                  </p>
                ) : null}
                {index > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Show only when</Label>
                      <Select
                        value={
                          question.showWhenQuestionPosition === null
                            ? "always"
                            : String(question.showWhenQuestionPosition)
                        }
                        onValueChange={(value) =>
                          updateQuestion(index, {
                            showWhenQuestionPosition:
                              value === "always" ? null : Number(value),
                            showWhenAnswer: value === "always" ? "" : question.showWhenAnswer,
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="always">Always show</SelectItem>
                          {form.customQuestions
                            .slice(0, index)
                            .map((candidate, candidateIndex) =>
                              candidate.type === "SELECT" ? (
                                <SelectItem
                                  key={candidateIndex}
                                  value={String(candidateIndex)}
                                >
                                  {candidate.label || `Question ${candidateIndex + 1}`}
                                </SelectItem>
                              ) : null,
                            )}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Answer equals</Label>
                      <Select
                        value={question.showWhenAnswer || "none"}
                        disabled={question.showWhenQuestionPosition === null}
                        onValueChange={(value) =>
                          updateQuestion(index, {
                            showWhenAnswer: value === "none" ? "" : value,
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select an answer" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Choose answer</SelectItem>
                          {(question.showWhenQuestionPosition !== null
                            ? form.customQuestions[question.showWhenQuestionPosition]?.options
                            : []
                          ).map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : null}
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={question.required}
                    onChange={(event) =>
                      updateQuestion(index, { required: event.target.checked })
                    }
                    className="h-4 w-4 rounded border-[#DCE8FF]"
                  />
                  Required
                </label>
              </div>
            ))}
          </div>
        )}
      </div>

      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 border-t border-[#DCE8FF] pt-6">
        <Button
          type="button"
          variant="outline"
          onClick={() => router.back()}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting
            ? "Saving…"
            : props.mode === "create"
              ? "Create event type"
              : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
