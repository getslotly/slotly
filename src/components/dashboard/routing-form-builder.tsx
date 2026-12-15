// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Copy,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Route,
  Trash2,
  X,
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
import { BOOKING_URL } from "@/lib/urls";

type EventOption = {
  id: string;
  title: string;
  slug: string;
};

type RoutingFormRow = {
  id: string;
  title: string;
  slug: string;
  description: string;
  active: boolean;
  targetEventTypeId: string;
  targetEventType: { title: string; slug: string };
  questions: Question[];
  routingRules: RoutingRule[];
  analytics?: {
    totalResponses: number;
    last30Days: number;
    ruleRouted: number;
    topTarget: { title: string; count: number } | null;
    lastResponseAt: string | null;
  };
};

type Question = {
  label: string;
  type: "text" | "email" | "select";
  required: boolean;
  options?: string[];
};

type RoutingRule = {
  questionLabel: string;
  operator: "equals" | "not_equals" | "contains" | "starts_with";
  value: string;
  targetEventTypeId: string;
};

const DEFAULT_QUESTIONS: Question[] = [
  { label: "What can we help with?", type: "text", required: true },
  { label: "Work email", type: "email", required: true },
];

export function RoutingFormBuilder({
  eventTypes,
  forms,
  emptyText = "No routing forms yet. Create one to collect intake details before booking.",
  username,
}: {
  eventTypes: EventOption[];
  forms: RoutingFormRow[];
  emptyText?: string;
  username: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [targetEventTypeId, setTargetEventTypeId] = useState(
    eventTypes[0]?.id ?? "",
  );
  const [questions, setQuestions] = useState<Question[]>(DEFAULT_QUESTIONS);
  const [routingRules, setRoutingRules] = useState<RoutingRule[]>([]);
  const [editingFormId, setEditingFormId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyFormId, setBusyFormId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function updateQuestion(index: number, patch: Partial<Question>) {
    setQuestions((current) =>
      current.map((question, i) =>
        i === index ? { ...question, ...patch } : question,
      ),
    );
  }

  function updateRule(index: number, patch: Partial<RoutingRule>) {
    setRoutingRules((current) =>
      current.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)),
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await fetch(
      editingFormId
        ? `/api/routing-forms/${editingFormId}`
        : "/api/routing-forms",
      {
        method: editingFormId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          slug,
          description,
          targetEventTypeId,
          questions,
          routingRules: routingRules.filter(
            (rule) =>
              rule.questionLabel.trim() &&
              rule.value.trim() &&
              rule.targetEventTypeId,
          ),
        }),
      },
    );
    const data = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (!res.ok) {
      setError(
        data.error ??
          (editingFormId
            ? "Could not update routing form."
            : "Could not create routing form."),
      );
      return;
    }
    resetForm();
    router.refresh();
  }

  function editForm(form: RoutingFormRow) {
    setEditingFormId(form.id);
    setTitle(form.title);
    setSlug(form.slug);
    setDescription(form.description);
    setTargetEventTypeId(form.targetEventTypeId);
    setQuestions(form.questions.length ? form.questions : DEFAULT_QUESTIONS);
    setRoutingRules(form.routingRules);
    setError(null);
  }

  function resetForm() {
    setEditingFormId(null);
    setTitle("");
    setSlug("");
    setDescription("");
    setTargetEventTypeId(eventTypes[0]?.id ?? "");
    setQuestions(DEFAULT_QUESTIONS);
    setRoutingRules([]);
  }

  async function toggleActive(form: RoutingFormRow) {
    setBusyFormId(form.id);
    setError(null);
    const res = await fetch(`/api/routing-forms/${form.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !form.active }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyFormId(null);
    if (!res.ok) {
      setError(data.error ?? "Could not update routing form.");
      return;
    }
    router.refresh();
  }

  async function deleteForm(form: RoutingFormRow) {
    if (
      !window.confirm(
        `Delete "${form.title}"? Routing response history will also be removed.`,
      )
    ) {
      return;
    }
    setBusyFormId(form.id);
    setError(null);
    const res = await fetch(`/api/routing-forms/${form.id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    setBusyFormId(null);
    if (!res.ok) {
      setError(data.error ?? "Could not delete routing form.");
      return;
    }
    if (editingFormId === form.id) resetForm();
    router.refresh();
  }

  async function copyLink(formSlug: string) {
    await navigator.clipboard?.writeText(
      `${BOOKING_URL}/route/${username}/${formSlug}`,
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <form
        onSubmit={submit}
        className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <Route className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              {editingFormId ? "Edit routing form" : "Create routing form"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {editingFormId
                ? "Update the intake questions, routing rules, and fallback link."
                : "Qualify guests first, then send them to the right booking link."}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="routing-title">Title</Label>
            <Input
              id="routing-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (!slug) setSlug(slugify(event.target.value));
              }}
              placeholder="Lead qualification"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="routing-slug">URL</Label>
            <Input
              id="routing-slug"
              value={slug}
              onChange={(event) => setSlug(slugify(event.target.value))}
              placeholder="lead-qualifier"
              required
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="routing-description">Description</Label>
            <Textarea
              id="routing-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="A short intake form before showing booking times."
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Send qualified guests to</Label>
            <Select value={targetEventTypeId} onValueChange={setTargetEventTypeId}>
              <SelectTrigger>
                <SelectValue placeholder="Select an event type" />
              </SelectTrigger>
              <SelectContent>
                {eventTypes.map((eventType) => (
                  <SelectItem key={eventType.id} value={eventType.id}>
                    {eventType.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <Label>Questions</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setQuestions((current) => [
                  ...current,
                  { label: "", type: "text", required: false },
                ])
              }
              disabled={questions.length >= 8}
            >
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>
          {questions.map((question, index) => (
            <div
              key={index}
              className="grid gap-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3 sm:grid-cols-[1fr_150px]"
            >
              <Input
                value={question.label}
                onChange={(event) =>
                  updateQuestion(index, { label: event.target.value })
                }
                placeholder="Question"
                required
              />
              <Select
                value={question.type}
                onValueChange={(value: Question["type"]) =>
                  updateQuestion(index, { type: value })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Text</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                  <SelectItem value="select">Select</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>

        <div className="mt-6 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label>Conditional routing</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                First matching rule sends the guest to that booking page.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setRoutingRules((current) => [
                  ...current,
                  {
                    questionLabel: questions[0]?.label ?? "",
                    operator: "equals",
                    value: "",
                    targetEventTypeId: eventTypes[0]?.id ?? "",
                  },
                ])
              }
              disabled={routingRules.length >= 10 || eventTypes.length === 0}
            >
              <Plus className="h-4 w-4" />
              Rule
            </Button>
          </div>
          {routingRules.length ? (
            <div className="space-y-3">
              {routingRules.map((rule, index) => (
                <div
                  key={index}
                  className="grid gap-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3 lg:grid-cols-[1fr_130px_1fr_1fr_auto]"
                >
                  <Select
                    value={rule.questionLabel}
                    onValueChange={(value) =>
                      updateRule(index, { questionLabel: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Question" />
                    </SelectTrigger>
                    <SelectContent>
                      {questions
                        .filter((question) => question.label.trim())
                        .map((question) => (
                          <SelectItem key={question.label} value={question.label}>
                            {question.label}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={rule.operator}
                    onValueChange={(value: RoutingRule["operator"]) =>
                      updateRule(index, { operator: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="equals">Equals</SelectItem>
                      <SelectItem value="not_equals">Does not equal</SelectItem>
                      <SelectItem value="contains">Contains</SelectItem>
                      <SelectItem value="starts_with">Starts with</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    value={rule.value}
                    onChange={(event) =>
                      updateRule(index, { value: event.target.value })
                    }
                    placeholder="Answer"
                  />
                  <Select
                    value={rule.targetEventTypeId}
                    onValueChange={(value) =>
                      updateRule(index, { targetEventTypeId: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Destination" />
                    </SelectTrigger>
                    <SelectContent>
                      {eventTypes.map((eventType) => (
                        <SelectItem key={eventType.id} value={eventType.id}>
                          {eventType.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setRoutingRules((current) =>
                        current.filter((_, i) => i !== index),
                      )
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-[#DCE8FF] bg-[#F8FBFF] p-3 text-sm text-muted-foreground">
              No rules yet. Guests use the fallback destination above.
            </p>
          )}
        </div>

        {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}

        <div className="mt-6 flex flex-col gap-3 border-t border-[#DCE8FF] pt-5 sm:flex-row sm:justify-end">
          {editingFormId ? (
            <Button type="button" variant="outline" onClick={resetForm}>
              <X className="h-4 w-4" />
              Cancel edit
            </Button>
          ) : null}
          <Button type="submit" disabled={submitting || eventTypes.length === 0}>
            {submitting
              ? editingFormId
                ? "Saving..."
                : "Creating..."
              : editingFormId
                ? "Save routing form"
                : "Create routing form"}
          </Button>
        </div>
      </form>

      <aside className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
        <h2 className="text-base font-semibold tracking-tight">Routing links</h2>
        <div className="mt-4 space-y-3">
          {forms.length === 0 ? (
            <p className="text-sm text-muted-foreground">{emptyText}</p>
          ) : (
            forms.map((form) => (
              <div
                key={form.id}
                className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3"
              >
                <p className="text-sm font-medium text-slate-900">{form.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Routes to {form.targetEventType.title}
                  {" · "}
                  <span
                    className={
                      form.active ? "text-emerald-700" : "text-slate-500"
                    }
                  >
                    {form.active ? "Active" : "Paused"}
                  </span>
                </p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <code className="truncate text-xs text-[#315CF6]">
                    /route/{username}/{form.slug}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => copyLink(form.slug)}
                    aria-label="Copy routing link"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                <div className="mt-3 rounded-lg border border-[#DCE8FF] bg-white p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <Activity className="h-3.5 w-3.5 text-[#315CF6]" />
                    Routing analytics
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-md bg-[#F8FBFF] p-2">
                      <p className="text-muted-foreground">All time</p>
                      <p className="mt-1 font-semibold text-slate-950">
                        {form.analytics?.totalResponses ?? 0}
                      </p>
                    </div>
                    <div className="rounded-md bg-[#F8FBFF] p-2">
                      <p className="text-muted-foreground">Last 30d</p>
                      <p className="mt-1 font-semibold text-slate-950">
                        {form.analytics?.last30Days ?? 0}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    <p>
                      Rule-routed:{" "}
                      <span className="font-medium text-slate-900">
                        {form.analytics?.ruleRouted ?? 0}
                      </span>
                    </p>
                    <p className="truncate">
                      Top destination:{" "}
                      <span className="font-medium text-slate-900">
                        {form.analytics?.topTarget
                          ? `${form.analytics.topTarget.title} (${form.analytics.topTarget.count})`
                          : "No responses yet"}
                      </span>
                    </p>
                    <p>
                      Last response:{" "}
                      <span className="font-medium text-slate-900">
                        {form.analytics?.lastResponseAt
                          ? new Intl.DateTimeFormat(undefined, {
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                            }).format(new Date(form.analytics.lastResponseAt))
                          : "None"}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => editForm(form)}
                  >
                    <Pencil className="h-4 w-4" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => toggleActive(form)}
                    disabled={busyFormId === form.id}
                  >
                    {form.active ? (
                      <PauseCircle className="h-4 w-4" />
                    ) : (
                      <PlayCircle className="h-4 w-4" />
                    )}
                    {form.active ? "Pause" : "Resume"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => deleteForm(form)}
                    disabled={busyFormId === form.id}
                    className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
