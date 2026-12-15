// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";
import { canDeleteEventTypes } from "@/lib/teams";
import { canUsePaidBookings, availabilityPriorityFor, canUseAdvancedScheduling } from "@/lib/plans";

const QuestionSchema = z.object({
  label: z.string().min(1).max(160),
  type: z
    .enum(["TEXT", "TEXTAREA", "EMAIL", "PHONE", "URL", "FILE", "SELECT"])
    .default("TEXT"),
  required: z.boolean().default(false),
  options: z.array(z.string().min(1).max(80)).max(8).default([]),
  showWhenQuestionPosition: z.number().int().min(0).max(7).nullable().optional(),
  showWhenAnswer: z.string().max(80).optional().default(""),
});

const LocationTypeSchema = z.enum([
  "NONE",
  "GOOGLE_MEET",
  "ZOOM",
  "PHONE",
  "CUSTOM",
]);

const AccentSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Accent color must be a hex color.")
  .optional();

const CurrencySchema = z.enum(["usd", "cad", "gbp", "eur", "aud"]).optional();

const AvailabilityBlockSchema = z.object({
  startTime: z.number().int().min(0).max(1440),
  endTime: z.number().int().min(0).max(1440),
  priority: z.enum(["IDEAL", "BACKUP"]).default("IDEAL"),
});

const AvailabilityDaySchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  enabled: z.boolean(),
  blocks: z.array(AvailabilityBlockSchema).max(8).default([]),
});

const PatchSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  slug: z.string().min(1).max(80).optional(),
  description: z.string().max(500).optional(),
  duration: z.number().int().min(5).max(480).optional(),
  bufferMins: z.number().int().min(0).max(120).optional(),
  slotIntervalMins: z
    .number()
    .int()
    .refine((value) => [15, 30, 45, 60].includes(value), {
      message: "Start time increment must be 15, 30, 45, or 60 minutes",
    })
    .optional(),
  minNoticeMins: z.number().int().min(0).max(10080).optional(),
  bookingWindowDays: z.number().int().min(1).max(365).optional(),
  cancelNoticeMins: z.number().int().min(0).max(10080).optional(),
  rescheduleNoticeMins: z.number().int().min(0).max(10080).optional(),
  dailyBookingLimit: z.number().int().min(1).max(50).nullable().optional(),
  capacity: z.number().int().min(1).max(250).optional(),
  useCustomAvailability: z.boolean().optional(),
  customAvailabilityDays: z.array(AvailabilityDaySchema).length(7).optional(),
  locationType: LocationTypeSchema.optional(),
  locationDetails: z.string().max(240).optional(),
  bookingPageHeadline: z.string().max(100).optional(),
  bookingPageIntro: z.string().max(280).optional(),
  bookingPageAccent: AccentSchema,
  redirectAfterBookingUrl: z.string().url().max(500).optional().or(z.literal("")),
  confirmationEmailIntro: z.string().max(300).optional(),
  reminderEmailIntro: z.string().max(300).optional(),
  collectPayment: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  paymentAmountCents: z.number().int().min(50).max(500000).nullable().optional(),
  paymentCurrency: CurrencySchema,
  promoCode: z.string().trim().max(40).optional(),
  promoPercentOff: z.number().int().min(1).max(100).nullable().optional(),
  promoAmountOffCents: z.number().int().min(50).max(500000).nullable().optional(),
  active: z.boolean().optional(),
  customQuestions: z.array(QuestionSchema).max(8).optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const existing = await prisma.eventType.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  const lockedFieldError = getLockedFieldError(existing, parsed.data);
  if (lockedFieldError) {
    return NextResponse.json({ error: lockedFieldError }, { status: 403 });
  }
  const nextCollectPayment =
    parsed.data.collectPayment ?? existing.collectPayment;
  const nextRequiresApproval =
    parsed.data.requiresApproval ?? existing.requiresApproval;
  const nextPaymentAmount =
    parsed.data.paymentAmountCents !== undefined
      ? parsed.data.paymentAmountCents
      : existing.paymentAmountCents;
  if (nextCollectPayment && !canUsePaidBookings(user)) {
    return NextResponse.json(
      { error: "Paid bookings require a Standard or Team plan." },
      { status: 403 },
    );
  }
  if (nextCollectPayment && !nextPaymentAmount) {
    return NextResponse.json(
      { error: "Enter an amount to collect for this event type." },
      { status: 400 },
    );
  }
  const promoError = validatePromo({
    collectPayment: nextCollectPayment,
    promoCode: parsed.data.promoCode ?? existing.promoCode ?? "",
    promoPercentOff:
      parsed.data.promoPercentOff !== undefined
        ? parsed.data.promoPercentOff
        : existing.promoPercentOff,
    promoAmountOffCents:
      parsed.data.promoAmountOffCents !== undefined
        ? parsed.data.promoAmountOffCents
        : existing.promoAmountOffCents,
  });
  if (promoError) {
    return NextResponse.json({ error: promoError }, { status: 400 });
  }
  if (
    parsed.data.customQuestions &&
    parsed.data.customQuestions.length > 0 &&
    !canUseAdvancedScheduling(user)
  ) {
    // Grandfathered: questions created before the plan lock can be kept and edited,
    // but a plan without custom questions can't add more.
    const existingQuestions = await prisma.customQuestion.count({
      where: { eventTypeId: existing.id },
    });
    if (parsed.data.customQuestions.length > existingQuestions) {
      return NextResponse.json(
        { error: "Custom questions are available on Standard and up." },
        { status: 403 },
      );
    }
  }
  const questionError = parsed.data.customQuestions
    ? validateQuestionConditions(parsed.data.customQuestions)
    : null;
  if (questionError) {
    return NextResponse.json({ error: questionError }, { status: 400 });
  }
  const availabilityError = validateCustomAvailability({
    useCustomAvailability:
      parsed.data.useCustomAvailability ?? existing.useCustomAvailability,
    customAvailabilityDays: parsed.data.customAvailabilityDays,
  });
  if (availabilityError) {
    return NextResponse.json({ error: availabilityError }, { status: 400 });
  }
  if (
    parsed.data.redirectAfterBookingUrl &&
    !isSafeRedirectUrl(parsed.data.redirectAfterBookingUrl)
  ) {
    return NextResponse.json(
      { error: "Redirect URL must start with http:// or https://." },
      { status: 400 },
    );
  }

  try {
    const { customQuestions, customAvailabilityDays, ...eventTypeData } =
      parsed.data;
    const updated = await prisma.eventType.update({
      where: { id },
      data: {
        ...eventTypeData,
        slug: eventTypeData.slug ? slugify(eventTypeData.slug) : undefined,
        description:
          eventTypeData.description !== undefined
            ? eventTypeData.description || null
            : undefined,
        locationDetails:
          eventTypeData.locationType === "NONE"
            ? null
            : eventTypeData.locationDetails !== undefined
              ? eventTypeData.locationDetails.trim() || null
              : undefined,
        bookingPageHeadline:
          eventTypeData.bookingPageHeadline !== undefined
            ? eventTypeData.bookingPageHeadline.trim() || null
            : undefined,
        bookingPageIntro:
          eventTypeData.bookingPageIntro !== undefined
            ? eventTypeData.bookingPageIntro.trim() || null
            : undefined,
        redirectAfterBookingUrl:
          eventTypeData.redirectAfterBookingUrl !== undefined
            ? eventTypeData.redirectAfterBookingUrl.trim() || null
            : undefined,
        confirmationEmailIntro:
          eventTypeData.confirmationEmailIntro !== undefined
            ? eventTypeData.confirmationEmailIntro.trim() || null
            : undefined,
        reminderEmailIntro:
          eventTypeData.reminderEmailIntro !== undefined
            ? eventTypeData.reminderEmailIntro.trim() || null
            : undefined,
        paymentAmountCents:
          eventTypeData.collectPayment === false
            ? null
            : eventTypeData.paymentAmountCents,
        promoCode:
          eventTypeData.collectPayment === false
            ? null
            : eventTypeData.promoCode !== undefined
              ? normalizePromoCode(eventTypeData.promoCode)
              : undefined,
        promoPercentOff:
          eventTypeData.collectPayment === false
            ? null
            : eventTypeData.promoPercentOff,
        promoAmountOffCents:
          eventTypeData.collectPayment === false
            ? null
            : eventTypeData.promoAmountOffCents,
        ...(customQuestions
          ? {
              customQuestions: {
                deleteMany: {},
                create: customQuestions.map((question, position) => ({
                  label: question.label.trim(),
                  type: question.type,
                  required: question.required,
                  options: question.type === "SELECT" ? question.options : [],
                  showWhenQuestionPosition: question.showWhenQuestionPosition ?? null,
                  showWhenAnswer: question.showWhenQuestionPosition == null
                    ? null
                    : question.showWhenAnswer.trim() || null,
                  position,
                })),
              },
            }
          : {}),
        ...(customAvailabilityDays || eventTypeData.useCustomAvailability === false
          ? {
              availability: {
                deleteMany: {},
                ...(eventTypeData.useCustomAvailability === false
                  ? {}
                  : {
                      create: availabilityRows(customAvailabilityDays, user),
                    }),
              },
            }
          : {}),
      },
    });
    return NextResponse.json({ eventType: updated });
  } catch (e: unknown) {
    if (
      typeof e === "object" &&
      e !== null &&
      "code" in e &&
      (e as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "An event type with this URL already exists." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}

function getLockedFieldError(
  existing: {
    managedLockedFields: string[];
    title: string;
    description: string | null;
    duration: number;
    bufferMins: number;
    minNoticeMins: number;
    bookingWindowDays: number;
    cancelNoticeMins: number;
    rescheduleNoticeMins: number;
    slotIntervalMins: number;
    useCustomAvailability: boolean;
    locationType: string;
    requiresApproval: boolean;
  },
  patch: z.infer<typeof PatchSchema>,
) {
  for (const field of existing.managedLockedFields) {
    if (!(field in patch)) continue;
    if (field === "description") {
      const next = patch.description?.trim() || null;
      if (next !== existing.description) return "This event type has locked managed settings.";
      continue;
    }
    const next = patch[field as keyof typeof patch];
    const current = existing[field as keyof typeof existing];
    if (next !== undefined && next !== current) {
      return "This event type has locked managed settings.";
    }
  }
  return null;
}

function validateCustomAvailability({
  useCustomAvailability,
  customAvailabilityDays,
}: {
  useCustomAvailability: boolean;
  customAvailabilityDays?: z.infer<typeof AvailabilityDaySchema>[];
}) {
  if (!useCustomAvailability && !customAvailabilityDays) return null;
  if (useCustomAvailability && (!customAvailabilityDays || customAvailabilityDays.length !== 7)) {
    return "Custom availability needs all seven days.";
  }
  if (!customAvailabilityDays) return null;
  const enabledDays = customAvailabilityDays.filter((day) => day.enabled);
  if (useCustomAvailability && enabledDays.length === 0) {
    return "Enable at least one day for custom availability.";
  }
  for (const day of enabledDays) {
    if (day.blocks.length === 0) {
      return `Day ${day.dayOfWeek} needs at least one custom availability block.`;
    }
    const sortedBlocks = [...day.blocks].sort(
      (a, b) => a.startTime - b.startTime,
    );
    for (const [index, block] of sortedBlocks.entries()) {
      if (block.endTime <= block.startTime) {
        return `End time must be after start time on day ${day.dayOfWeek}.`;
      }
      if (index > 0 && block.startTime < sortedBlocks[index - 1].endTime) {
        return `Custom availability blocks overlap on day ${day.dayOfWeek}.`;
      }
    }
  }
  return null;
}

function availabilityRows(
  days: z.infer<typeof AvailabilityDaySchema>[] | undefined,
  user: Parameters<typeof availabilityPriorityFor>[0],
) {
  return (days ?? [])
    .filter((day) => day.enabled)
    .flatMap((day) =>
      day.blocks.map((block) => ({
        dayOfWeek: day.dayOfWeek,
        startTime: block.startTime,
        endTime: block.endTime,
        priority: availabilityPriorityFor(user, block.priority),
      })),
    );
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const existing = await prisma.eventType.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (!(await canDeleteEventTypes(user))) {
    return NextResponse.json(
      {
        error:
          "Only team admins can delete event types. Ask a team admin to do this.",
      },
      { status: 403 },
    );
  }

  await prisma.eventType.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}

function validatePromo(data: {
  collectPayment: boolean;
  promoCode?: string | null;
  promoPercentOff?: number | null;
  promoAmountOffCents?: number | null;
}) {
  if (!data.collectPayment) return null;
  const code = normalizePromoCode(data.promoCode ?? "");
  const hasPercent = data.promoPercentOff != null;
  const hasAmount = data.promoAmountOffCents != null;
  if (!code && (hasPercent || hasAmount)) {
    return "Add a promo code before setting a discount.";
  }
  if (code && hasPercent === hasAmount) {
    return "Promo codes need exactly one discount: percent off or fixed amount off.";
  }
  return null;
}

function normalizePromoCode(value?: string | null) {
  return value?.trim().toUpperCase() || null;
}

function isSafeRedirectUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function validateQuestionConditions(
  questions: z.infer<typeof QuestionSchema>[],
) {
  for (let index = 0; index < questions.length; index += 1) {
    const question = questions[index];
    if (question.showWhenQuestionPosition === undefined || question.showWhenQuestionPosition === null) {
      continue;
    }
    const dependency = questions[question.showWhenQuestionPosition];
    if (!dependency || question.showWhenQuestionPosition >= index) {
      return "Conditional questions can only depend on an earlier question.";
    }
    if (dependency.type !== "SELECT") {
      return "Conditional questions can only depend on select questions.";
    }
    if (!question.showWhenAnswer || !dependency.options.includes(question.showWhenAnswer)) {
      return "Pick a valid answer for each conditional question.";
    }
  }
  return null;
}
