// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { bookingLink, embedLink } from "@/lib/urls";

export function serializeEventType(
  eventType: {
    id: string;
    title: string;
    description: string | null;
    slug: string;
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
    locationType: string;
    locationDetails: string | null;
    redirectAfterBookingUrl: string | null;
    collectPayment?: boolean;
    requiresApproval?: boolean;
    paymentAmountCents?: number | null;
    paymentCurrency?: string;
    promoCode?: string | null;
    promoPercentOff?: number | null;
    promoAmountOffCents?: number | null;
    confirmationEmailIntro: string | null;
    reminderEmailIntro: string | null;
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
    customQuestions: Array<{
      id: string;
      label: string;
      type: string;
      required: boolean;
      options: unknown;
      showWhenQuestionPosition: number | null;
      showWhenAnswer: string | null;
    }>;
    availability?: Array<{
      id: string;
      dayOfWeek: number;
      startTime: number;
      endTime: number;
      priority: string;
    }>;
  },
  username: string,
) {
  return {
    id: eventType.id,
    title: eventType.title,
    description: eventType.description,
    slug: eventType.slug,
    duration: eventType.duration,
    bufferMins: eventType.bufferMins,
    slotIntervalMins: eventType.slotIntervalMins,
    minNoticeMins: eventType.minNoticeMins,
    bookingWindowDays: eventType.bookingWindowDays,
    cancelNoticeMins: eventType.cancelNoticeMins,
    rescheduleNoticeMins: eventType.rescheduleNoticeMins,
    dailyBookingLimit: eventType.dailyBookingLimit,
    capacity: eventType.capacity,
    useCustomAvailability: eventType.useCustomAvailability,
    customAvailability: (eventType.availability ?? []).map((availability) => ({
      id: availability.id,
      dayOfWeek: availability.dayOfWeek,
      startTime: availability.startTime,
      endTime: availability.endTime,
      priority: availability.priority,
    })),
    locationType: eventType.locationType,
    locationDetails: eventType.locationDetails,
    redirectAfterBookingUrl: eventType.redirectAfterBookingUrl,
    collectPayment: eventType.collectPayment,
    requiresApproval: eventType.requiresApproval,
    paymentAmountCents: eventType.paymentAmountCents,
    paymentCurrency: eventType.paymentCurrency,
    promoCode: eventType.promoCode,
    promoPercentOff: eventType.promoPercentOff,
    promoAmountOffCents: eventType.promoAmountOffCents,
    confirmationEmailIntro: eventType.confirmationEmailIntro,
    reminderEmailIntro: eventType.reminderEmailIntro,
    active: eventType.active,
    bookingUrl: bookingLink(username, eventType.slug),
    embedUrl: embedLink(username, eventType.slug),
    customQuestions: eventType.customQuestions.map((question) => ({
      id: question.id,
      label: question.label,
      type: question.type,
      required: question.required,
      options: question.options,
      showWhenQuestionPosition: question.showWhenQuestionPosition,
      showWhenAnswer: question.showWhenAnswer,
    })),
    createdAt: eventType.createdAt.toISOString(),
    updatedAt: eventType.updatedAt.toISOString(),
  };
}
