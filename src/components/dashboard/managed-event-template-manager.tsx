// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  CopyPlus,
  Loader2,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  Trash2,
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
import { slugify } from "@/lib/utils";

type OrganizationOption = {
  id: string;
  name: string;
};

type ManagedTemplate = {
  id: string;
  organizationId: string;
  title: string;
  description: string | null;
  slug: string;
  duration: number;
  bufferMins: number;
  minNoticeMins: number;
  bookingWindowDays: number;
  cancelNoticeMins: number;
  rescheduleNoticeMins: number;
  slotIntervalMins: number;
  locationType: string;
  requiresApproval: boolean;
  lockedFields: string[];
  active: boolean;
  organization: { name: string };
};

type FormState = {
  organizationId: string;
  title: string;
  slug: string;
  description: string;
  duration: number;
  bufferMins: number;
  minNoticeMins: number;
  bookingWindowDays: number;
  cancelNoticeMins: number;
  rescheduleNoticeMins: number;
  slotIntervalMins: number;
  locationType: "NONE" | "GOOGLE_MEET" | "ZOOM" | "PHONE" | "CUSTOM";
  locationDetails: string;
  requiresApproval: boolean;
  lockedFields: string[];
};

const LOCKABLE_FIELDS = [
  ["title", "Title"],
  ["duration", "Duration"],
  ["bufferMins", "Buffer"],
  ["minNoticeMins", "Notice"],
  ["bookingWindowDays", "Booking window"],
  ["cancelNoticeMins", "Cancellation"],
  ["rescheduleNoticeMins", "Reschedule"],
  ["slotIntervalMins", "Start increment"],
  ["locationType", "Location"],
  ["requiresApproval", "Approval"],
];

export function ManagedEventTemplateManager({
  organizations,
  templates,
  emptyText = "Create one template to standardize team booking links.",
}: {
  organizations: OrganizationOption[];
  templates: ManagedTemplate[];
  emptyText?: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>({
    organizationId: organizations[0]?.id ?? "",
    title: "",
    slug: "",
    description: "",
    duration: 30,
    bufferMins: 0,
    minNoticeMins: 60,
    bookingWindowDays: 60,
    cancelNoticeMins: 0,
    rescheduleNoticeMins: 0,
    slotIntervalMins: 15,
    locationType: "NONE",
    locationDetails: "",
    requiresApproval: false,
    lockedFields: ["duration", "bufferMins", "minNoticeMins"],
  });
  const [submitting, setSubmitting] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [busyTemplateId, setBusyTemplateId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);
    const res = await fetch("/api/managed-event-templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Could not create managed event.");
      setSubmitting(false);
      return;
    }
    setSubmitting(false);
    setMessage("Managed event template created.");
    setForm((current) => ({
      ...current,
      title: "",
      slug: "",
      description: "",
      locationDetails: "",
    }));
    router.refresh();
  }

  async function applyTemplate(id: string) {
    setApplyingId(id);
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/managed-event-templates/${id}/apply`, {
      method: "POST",
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Could not apply managed event.");
      setApplyingId(null);
      return;
    }
    setApplyingId(null);
    setMessage("Managed event applied to your event types.");
    router.refresh();
  }

  async function toggleTemplate(template: ManagedTemplate) {
    setBusyTemplateId(template.id);
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/managed-event-templates/${template.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !template.active }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyTemplateId(null);
    if (!res.ok) {
      setError(data.error ?? "Could not update managed event.");
      return;
    }
    setMessage(template.active ? "Managed event paused." : "Managed event reactivated.");
    router.refresh();
  }

  async function deleteTemplate(template: ManagedTemplate) {
    if (
      !window.confirm(
        `Delete "${template.title}"? Existing event types created from this template will remain.`,
      )
    ) {
      return;
    }
    setBusyTemplateId(template.id);
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/managed-event-templates/${template.id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    setBusyTemplateId(null);
    if (!res.ok) {
      setError(data.error ?? "Could not delete managed event.");
      return;
    }
    setMessage("Managed event deleted.");
    router.refresh();
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
      <form
        onSubmit={submit}
        className="rounded-lg border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
              Admin template
            </p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight">
              Create managed event
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              Standardize a booking link template for your organization.
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div className="space-y-2">
            <Label>Organization</Label>
            <Select
              value={form.organizationId}
              onValueChange={(value) => set("organizationId", value)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {organizations.map((organization) => (
                  <SelectItem key={organization.id} value={organization.id}>
                    {organization.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="managed-title">Title</Label>
              <Input
                id="managed-title"
                required
                value={form.title}
                onChange={(event) => {
                  const title = event.target.value;
                  setForm((current) => ({
                    ...current,
                    title,
                    slug: current.slug ? current.slug : slugify(title),
                  }));
                }}
                placeholder="Admissions consult"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="managed-slug">Template slug</Label>
              <Input
                id="managed-slug"
                required
                value={form.slug}
                onChange={(event) => set("slug", slugify(event.target.value))}
                placeholder="admissions-consult"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="managed-description">Description</Label>
            <Textarea
              id="managed-description"
              maxLength={500}
              value={form.description}
              onChange={(event) => set("description", event.target.value)}
              placeholder="A standardized meeting for this organization."
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <NumberSelect
              label="Duration"
              value={form.duration}
              values={[15, 30, 45, 60, 90, 120]}
              suffix="minutes"
              onChange={(value) => set("duration", value)}
            />
            <NumberSelect
              label="Buffer"
              value={form.bufferMins}
              values={[0, 5, 10, 15, 30]}
              suffix="minutes"
              onChange={(value) => set("bufferMins", value)}
            />
            <NumberSelect
              label="Minimum notice"
              value={form.minNoticeMins}
              values={[0, 60, 240, 1440, 2880]}
              suffix="minutes"
              onChange={(value) => set("minNoticeMins", value)}
            />
            <NumberSelect
              label="Booking window"
              value={form.bookingWindowDays}
              values={[7, 14, 30, 60, 90, 180]}
              suffix="days"
              onChange={(value) => set("bookingWindowDays", value)}
            />
            <NumberSelect
              label="Cancellation cutoff"
              value={form.cancelNoticeMins}
              values={[0, 60, 240, 720, 1440, 2880, 10080]}
              suffix="minutes"
              onChange={(value) => set("cancelNoticeMins", value)}
            />
            <NumberSelect
              label="Reschedule cutoff"
              value={form.rescheduleNoticeMins}
              values={[0, 60, 240, 720, 1440, 2880, 10080]}
              suffix="minutes"
              onChange={(value) => set("rescheduleNoticeMins", value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Location</Label>
              <Select
                value={form.locationType}
                onValueChange={(value) =>
                  set("locationType", value as FormState["locationType"])
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">No location</SelectItem>
                  <SelectItem value="GOOGLE_MEET">Google Meet</SelectItem>
                  <SelectItem value="ZOOM">Zoom</SelectItem>
                  <SelectItem value="PHONE">Phone</SelectItem>
                  <SelectItem value="CUSTOM">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <NumberSelect
              label="Start increment"
              value={form.slotIntervalMins}
              values={[15, 30, 45, 60]}
              suffix="minutes"
              onChange={(value) => set("slotIntervalMins", value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Locked fields</Label>
            <div className="flex flex-wrap gap-2">
              {LOCKABLE_FIELDS.map(([value, label]) => {
                const selected = form.lockedFields.includes(value);
                return (
                  <button
                    key={value}
                    className={
                      selected
                        ? "rounded-full border border-[#315CF6] bg-[#315CF6] px-3 py-1.5 text-xs font-semibold text-white"
                        : "rounded-full border border-[#DCE8FF] bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-[#EEF4FF] hover:text-[#315CF6]"
                    }
                    onClick={() =>
                      set(
                        "lockedFields",
                        selected
                          ? form.lockedFields.filter((field) => field !== value)
                          : [...form.lockedFields, value],
                      )
                    }
                    type="button"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.requiresApproval}
              onChange={(event) => set("requiresApproval", event.target.checked)}
            />
            Require host approval
          </label>

          {error ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          {message ? (
            <p className="rounded-md border border-[#315CF6]/25 bg-[#EEF4FF] px-3 py-2 text-sm text-[#315CF6]">
              {message}
            </p>
          ) : null}

          <Button type="submit" disabled={submitting || organizations.length === 0}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Create managed event
          </Button>
        </div>
      </form>

      <section className="rounded-lg border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
            Templates
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight">
            Organization managed events
          </h2>
        </div>

        {templates.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] p-8 text-center">
            <CalendarClock className="mx-auto h-8 w-8 text-[#315CF6]" />
            <p className="mt-3 text-sm font-semibold text-slate-900">
              No managed events found
            </p>
            <p className="mt-1 text-sm text-slate-500">{emptyText}</p>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {templates.map((template) => (
              <div
                key={template.id}
                className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {template.title}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {template.organization.name} · {template.duration} min · /
                      {template.slug}
                    </p>
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      {template.active ? "Active template" : "Paused template"}
                    </p>
                    <p className="mt-2 text-xs text-slate-600">
                      Locked:{" "}
                      {template.lockedFields.length
                        ? template.lockedFields.join(", ")
                        : "none"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={applyingId === template.id || !template.active}
                      onClick={() => applyTemplate(template.id)}
                    >
                      {applyingId === template.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CopyPlus className="h-4 w-4" />
                      )}
                      Apply to me
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyTemplateId === template.id}
                      onClick={() => toggleTemplate(template)}
                    >
                      {template.active ? (
                        <PauseCircle className="h-4 w-4" />
                      ) : (
                        <PlayCircle className="h-4 w-4" />
                      )}
                      {template.active ? "Pause" : "Reactivate"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyTemplateId === template.id}
                      onClick={() => deleteTemplate(template)}
                      className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function NumberSelect({
  label,
  value,
  values,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  values: number[];
  suffix: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select value={String(value)} onValueChange={(next) => onChange(Number(next))}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {values.map((option) => (
            <SelectItem key={option} value={String(option)}>
              {option} {suffix}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
