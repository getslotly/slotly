// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { notFound } from "next/navigation";
import { Route } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";
import { PublicRoutingForm } from "@/components/routing/public-routing-form";

type RoutingQuestion = {
  label: string;
  type: "text" | "email" | "select";
  required: boolean;
  options?: string[];
};

type RoutingRule = {
  questionLabel: string;
  operator: "equals" | "contains";
  value: string;
  targetEventTypeId: string;
};

export default async function PublicRoutingFormPage({
  params,
}: {
  params: Promise<{ username: string; formSlug: string }>;
}) {
  const { username, formSlug } = await params;
  const form = await prisma.routingForm.findFirst({
    where: {
      slug: formSlug,
      active: true,
      user: { username },
    },
    include: {
      user: true,
      targetEventType: true,
    },
  });
  if (!form || !form.targetEventType.active) notFound();

  const questions = normalizeQuestions(form.questions);
  const routingRules = normalizeRules(form.routingRules);
  const eventTypeIds = Array.from(
    new Set([
      form.targetEventTypeId,
      ...routingRules.map((rule) => rule.targetEventTypeId),
    ]),
  );
  const eventTypes = await prisma.eventType.findMany({
    where: {
      id: { in: eventTypeIds },
      userId: form.userId,
      active: true,
    },
    select: { id: true, slug: true },
  });
  const routeTargets = Object.fromEntries(
    eventTypes.map((eventType) => [
      eventType.id,
      `/${form.user.username}/${eventType.slug}`,
    ]),
  );
  const targetHref = `/${form.user.username}/${form.targetEventType.slug}`;

  return (
    <div className="relative min-h-screen overflow-hidden bg-white text-slate-900">
      <div className="bg-slotly-grid bg-slotly-grid-fade pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-75" />
      <div className="gradient-mesh pointer-events-none absolute inset-x-0 top-0 h-[320px] opacity-40" />
      <header className="relative border-b border-slate-200/60 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-2">
            <SlotlyWordmark markClassName="h-5" />
          </Link>
          <span className="text-xs text-slate-500">
            {form.user.name ?? form.user.username}
          </span>
        </div>
      </header>

      <main className="relative mx-auto grid min-h-[calc(100vh-3.5rem)] max-w-5xl place-items-center px-4 py-12 sm:px-6">
        <section className="w-full max-w-xl rounded-xl border border-[#DCE8FF] bg-white p-6 shadow-sm shadow-blue-950/[0.04] sm:p-8">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#EEF4FF] text-[#315CF6]">
            <Route className="h-6 w-6" />
          </span>
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
            Quick intake
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            {form.title}
          </h1>
          {form.description ? (
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {form.description}
            </p>
          ) : null}

          <PublicRoutingForm
            routingFormId={form.id}
            questions={questions}
            routingRules={routingRules}
            routeTargets={routeTargets}
            fallbackEventTypeId={form.targetEventTypeId}
            targetHref={targetHref}
          />
        </section>
      </main>
    </div>
  );
}

function normalizeRules(value: unknown): RoutingRule[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item): RoutingRule | null => {
      if (!item || typeof item !== "object") return null;
      const rule = item as Partial<RoutingRule>;
      if (!rule.questionLabel || !rule.operator || !rule.value || !rule.targetEventTypeId) {
        return null;
      }
      if (!["equals", "contains"].includes(rule.operator)) return null;
      return {
        questionLabel: rule.questionLabel,
        operator: rule.operator,
        value: rule.value,
        targetEventTypeId: rule.targetEventTypeId,
      };
    })
    .filter((rule): rule is RoutingRule => rule !== null);
}

function normalizeQuestions(value: unknown): RoutingQuestion[] {
  if (!Array.isArray(value)) return [];
  const questions = value
    .map((item): RoutingQuestion | null => {
      if (!item || typeof item !== "object") return null;
      const question = item as Partial<RoutingQuestion>;
      if (!question.label || !question.type) return null;
      if (!["text", "email", "select"].includes(question.type)) return null;
      return {
        label: question.label,
        type: question.type,
        required: Boolean(question.required),
        options: Array.isArray(question.options)
          ? question.options.filter((option) => typeof option === "string")
          : [],
      };
    })
    .filter((question): question is RoutingQuestion => question !== null);
  return questions;
}
