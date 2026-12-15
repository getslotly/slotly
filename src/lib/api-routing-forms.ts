// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { z } from "zod";
import { BOOKING_URL } from "@/lib/urls";

export const RoutingQuestionSchema = z.object({
  label: z.string().trim().min(1).max(160),
  type: z.enum(["text", "email", "select"]),
  required: z.boolean().default(false),
  options: z.array(z.string().trim().min(1).max(80)).max(8).optional(),
});

export const RoutingRuleSchema = z.object({
  questionLabel: z.string().trim().min(1).max(160),
  operator: z
    .enum(["equals", "not_equals", "contains", "starts_with"])
    .default("equals"),
  value: z.string().trim().min(1).max(160),
  targetEventTypeId: z.string().min(1),
});

export const RoutingFormCreateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional().default(""),
  targetEventTypeId: z.string().min(1),
  questions: z.array(RoutingQuestionSchema).min(1).max(8),
  routingRules: z.array(RoutingRuleSchema).max(10).optional().default([]),
  active: z.boolean().default(true),
});

export const RoutingFormPatchSchema = RoutingFormCreateSchema.partial();

export function serializeRoutingForm(
  form: {
    id: string;
    title: string;
    slug: string;
    description: string | null;
    questions: unknown;
    routingRules: unknown;
    active: boolean;
    targetEventTypeId: string;
    createdAt: Date;
    updatedAt: Date;
    targetEventType?: {
      id?: string;
      title: string;
      slug: string;
    };
  },
  username: string,
) {
  return {
    id: form.id,
    title: form.title,
    slug: form.slug,
    description: form.description,
    questions: normalizeRoutingQuestions(form.questions),
    routingRules: normalizeRoutingRules(form.routingRules),
    active: form.active,
    targetEventTypeId: form.targetEventTypeId,
    targetEventType: form.targetEventType ?? null,
    publicUrl: `${BOOKING_URL}/route/${username}/${form.slug}`,
    createdAt: form.createdAt.toISOString(),
    updatedAt: form.updatedAt.toISOString(),
  };
}

export function normalizeRoutingQuestions(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => RoutingQuestionSchema.safeParse(item))
    .filter((result) => result.success)
    .map((result) => result.data);
}

export function normalizeRoutingRules(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => RoutingRuleSchema.safeParse(item))
    .filter((result) => result.success)
    .map((result) => result.data);
}
