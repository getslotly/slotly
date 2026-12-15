// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { canDeleteEventTypes } from "@/lib/teams";
import { EventTypeForm } from "@/components/dashboard/event-type-form";
import { DeleteEventTypeButton } from "@/components/dashboard/delete-event-type-button";
import { EventTypeShareActions } from "@/components/dashboard/event-type-share-actions";
import { bookingLink, displayBookingPath, embedLink } from "@/lib/urls";
import { ReminderWorkflowsCard } from "@/components/dashboard/reminder-workflows-card";
import { hasSmsConfig } from "@/lib/sms";
import { getEventReminderRules } from "@/lib/workflows";

export default async function EditEventTypePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const eventType = await prisma.eventType.findFirst({
    where: { id, userId: user.id },
    include: {
      customQuestions: { orderBy: { position: "asc" } },
      availability: { orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] },
    },
  });
  if (!eventType) notFound();

  const canDelete = await canDeleteEventTypes(user);
  const reminderRules = await getEventReminderRules({
    userId: user.id,
    eventTypeId: eventType.id,
  });

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <Link
        href="/dashboard/event-types"
        className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-[#315CF6]"
      >
        <ChevronLeft className="h-4 w-4" /> Event types
      </Link>
      <div className="flex flex-col gap-4 rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03] sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">
            {eventType.title}
          </h1>
          <p className="mt-1 break-all text-sm text-muted-foreground">
            {displayBookingPath(user.username, eventType.slug)}
          </p>
        </div>
        <EventTypeShareActions
          title={eventType.title}
          bookingUrl={bookingLink(user.username, eventType.slug)}
          embedUrl={embedLink(user.username, eventType.slug)}
        />
      </div>
      {eventType.managedTemplateId ? (
        <div className="rounded-lg border border-[#BFD2FF] bg-[#EEF4FF] px-4 py-3 text-sm text-[#1D3FBF]">
          This event type was created from a managed template. Locked settings
          are controlled by your organization admin:{" "}
          {eventType.managedLockedFields.length
            ? eventType.managedLockedFields.join(", ")
            : "none"}.
        </div>
      ) : null}
      <EventTypeForm
        mode="edit"
        canUseAdvancedScheduling={canUseAdvancedScheduling(user)}
        id={eventType.id}
        initial={{
          title: eventType.title,
          slug: eventType.slug,
          description: eventType.description ?? "",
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
          customAvailabilityDays: Array.from({ length: 7 }, (_, dayOfWeek) => {
            const blocks = eventType.availability
              .filter((block) => block.dayOfWeek === dayOfWeek)
              .map((block) => ({
                startTime: block.startTime,
                endTime: block.endTime,
                priority: block.priority,
              }));
            return {
              dayOfWeek,
              enabled: blocks.length > 0,
              blocks,
            };
          }),
          locationType: eventType.locationType,
          locationDetails: eventType.locationDetails ?? "",
          bookingPageHeadline: eventType.bookingPageHeadline ?? "",
          bookingPageIntro: eventType.bookingPageIntro ?? "",
          bookingPageAccent: eventType.bookingPageAccent ?? "#315CF6",
          redirectAfterBookingUrl: eventType.redirectAfterBookingUrl ?? "",
          confirmationEmailIntro: eventType.confirmationEmailIntro ?? "",
          reminderEmailIntro: eventType.reminderEmailIntro ?? "",
          collectPayment: eventType.collectPayment,
          requiresApproval: eventType.requiresApproval,
          paymentAmountCents: eventType.paymentAmountCents,
          paymentCurrency: eventType.paymentCurrency as
            | "usd"
            | "cad"
            | "gbp"
            | "eur"
            | "aud",
          promoCode: eventType.promoCode ?? "",
          promoPercentOff: eventType.promoPercentOff,
          promoAmountOffCents: eventType.promoAmountOffCents,
          active: eventType.active,
          customQuestions: eventType.customQuestions.map((question) => ({
            label: question.label,
            type: question.type,
            required: question.required,
            showWhenQuestionPosition: question.showWhenQuestionPosition,
            showWhenAnswer: question.showWhenAnswer ?? "",
            options: Array.isArray(question.options)
              ? question.options.filter((option): option is string => typeof option === "string")
              : [],
          })),
        }}
      />
      <ReminderWorkflowsCard
        initialUsesDefaults={reminderRules.usesDefaults}
        endpoint={`/api/event-types/${eventType.id}/workflows`}
        title="Event workflows"
        description="Customize reminders and follow-up for this booking page, or let it inherit the account-wide workflow settings."
        showDefaultToggle
        smsAvailable={hasSmsConfig()}
        initialRules={reminderRules.reminders.map((rule) => ({
          ...rule,
          type: rule.type as
            | "EMAIL_REMINDER"
            | "SMS_REMINDER"
            | "HOST_EMAIL_REMINDER"
            | "EMAIL_FOLLOW_UP",
        }))}
      />
      {canDelete && (
        <DeleteEventTypeButton id={eventType.id} title={eventType.title} />
      )}
    </div>
  );
}
