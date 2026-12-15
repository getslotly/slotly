// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

export async function duplicateEventTypeForUser({
  sourceId,
  title,
  userId,
  allowCustomQuestions = true,
}: {
  sourceId: string;
  title?: string;
  userId: string;
  /** Custom questions are Standard and up: a copy made on Free leaves them out. */
  allowCustomQuestions?: boolean;
}) {
  const source = await prisma.eventType.findFirst({
    where: { id: sourceId, userId },
    include: {
      availability: true,
      customQuestions: { orderBy: { position: "asc" } },
      workflowRules: true,
    },
  });
  if (!source) return null;

  const nextTitle = title?.trim() || `${source.title} copy`;
  const slug = await uniqueEventTypeSlug(userId, `${source.slug}-copy`);

  return prisma.$transaction(async (tx) => {
    const created = await tx.eventType.create({
      data: {
        userId,
        managedTemplateId: source.managedTemplateId,
        title: nextTitle,
        description: source.description,
        slug,
        duration: source.duration,
        bufferMins: source.bufferMins,
        minNoticeMins: source.minNoticeMins,
        bookingWindowDays: source.bookingWindowDays,
        cancelNoticeMins: source.cancelNoticeMins,
        rescheduleNoticeMins: source.rescheduleNoticeMins,
        dailyBookingLimit: source.dailyBookingLimit,
        capacity: source.capacity,
        slotIntervalMins: source.slotIntervalMins,
        useCustomAvailability: source.useCustomAvailability,
        locationType: source.locationType,
        locationDetails: source.locationDetails,
        bookingPageHeadline: source.bookingPageHeadline,
        bookingPageIntro: source.bookingPageIntro,
        bookingPageAccent: source.bookingPageAccent,
        redirectAfterBookingUrl: source.redirectAfterBookingUrl,
        confirmationEmailIntro: source.confirmationEmailIntro,
        reminderEmailIntro: source.reminderEmailIntro,
        collectPayment: source.collectPayment,
        paymentAmountCents: source.paymentAmountCents,
        paymentCurrency: source.paymentCurrency,
        promoCode: source.promoCode,
        promoPercentOff: source.promoPercentOff,
        promoAmountOffCents: source.promoAmountOffCents,
        requiresApproval: source.requiresApproval,
        managedLockedFields: source.managedLockedFields,
        active: source.active,
        customQuestions: {
          create: (allowCustomQuestions ? source.customQuestions : []).map((question) => ({
            label: question.label,
            type: question.type,
            required: question.required,
            options: (question.options ?? []) as Prisma.InputJsonValue,
            showWhenQuestionPosition: question.showWhenQuestionPosition,
            showWhenAnswer: question.showWhenAnswer,
            position: question.position,
          })),
        },
        availability:
          source.useCustomAvailability && source.availability.length > 0
            ? {
                create: source.availability.map((availability) => ({
                  dayOfWeek: availability.dayOfWeek,
                  startTime: availability.startTime,
                  endTime: availability.endTime,
                  priority: availability.priority,
                })),
              }
            : undefined,
      },
      include: { customQuestions: { orderBy: { position: "asc" } } },
    });

    if (source.workflowRules.length > 0) {
      await tx.workflowRule.createMany({
        data: source.workflowRules.map((rule) => ({
          userId,
          eventTypeId: created.id,
          type: rule.type,
          offsetMinutes: rule.offsetMinutes,
          enabled: rule.enabled,
          key: workflowRuleKey({
            userId,
            eventTypeId: created.id,
            type: rule.type,
            offsetMinutes: rule.offsetMinutes,
          }),
        })),
        skipDuplicates: true,
      });
    }

    return created;
  });
}

async function uniqueEventTypeSlug(userId: string, value: string) {
  const base = slugify(value).slice(0, 70) || "event-type-copy";
  for (let index = 0; index < 100; index += 1) {
    const candidate = index === 0 ? base : `${base}-${index + 1}`;
    const existing = await prisma.eventType.findUnique({
      where: { userId_slug: { userId, slug: candidate } },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `${base}-${Date.now()}`;
}

function workflowRuleKey({
  userId,
  eventTypeId,
  type,
  offsetMinutes,
}: {
  userId: string;
  eventTypeId: string;
  type: string;
  offsetMinutes: number;
}) {
  return [userId, eventTypeId, type, offsetMinutes].join(":");
}
