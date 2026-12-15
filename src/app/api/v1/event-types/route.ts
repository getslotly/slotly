// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";
import { serializeEventType } from "@/lib/api-event-types";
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

const CreateSchema = z.object({
  title: z.string().min(1).max(120),
  slug: z.string().min(1).max(80),
  description: z.string().max(500).optional().default(""),
  duration: z.number().int().min(5).max(480),
  bufferMins: z.number().int().min(0).max(120).default(0),
  slotIntervalMins: z
    .number()
    .int()
    .refine((value) => [15, 30, 45, 60].includes(value), {
      message: "Start time increment must be 15, 30, 45, or 60 minutes",
    })
    .default(15),
  minNoticeMins: z.number().int().min(0).max(10080).default(60),
  bookingWindowDays: z.number().int().min(1).max(365).default(60),
  cancelNoticeMins: z.number().int().min(0).max(10080).default(0),
  rescheduleNoticeMins: z.number().int().min(0).max(10080).default(0),
  dailyBookingLimit: z.number().int().min(1).max(50).nullable().optional(),
  capacity: z.number().int().min(1).max(250).default(1),
  useCustomAvailability: z.boolean().default(false),
  customAvailabilityDays: z.array(AvailabilityDaySchema).length(7).optional(),
  locationType: LocationTypeSchema.default("NONE"),
  locationDetails: z.string().max(240).optional().default(""),
  redirectAfterBookingUrl: z
    .string()
    .url()
    .max(500)
    .optional()
    .or(z.literal(""))
    .default(""),
  confirmationEmailIntro: z.string().max(300).optional().default(""),
  reminderEmailIntro: z.string().max(300).optional().default(""),
  collectPayment: z.boolean().default(false),
  requiresApproval: z.boolean().default(false),
  paymentAmountCents: z.number().int().min(50).max(500000).nullable().optional(),
  paymentCurrency: z.enum(["usd", "cad", "gbp", "eur", "aud"]).default("usd"),
  promoCode: z.string().trim().max(40).optional().default(""),
  promoPercentOff: z.number().int().min(1).max(100).nullable().optional(),
  promoAmountOffCents: z.number().int().min(50).max(500000).nullable().optional(),
  active: z.boolean().default(true),
  customQuestions: z.array(QuestionSchema).max(8).default([]),
});

const ActiveFilterSchema = z.enum(["true", "false"]);

export async function GET(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const url = new URL(req.url);
  const rawLimit = url.searchParams.get("limit");
  const cursor = url.searchParams.get("cursor");
  const rawActive = url.searchParams.get("active");
  const limit = rawLimit ? Number(rawLimit) : 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return NextResponse.json(
      { error: "Limit must be an integer between 1 and 100." },
      { status: 400 },
    );
  }
  const activeFilter = rawActive ? ActiveFilterSchema.safeParse(rawActive) : null;
  if (activeFilter && !activeFilter.success) {
    return NextResponse.json(
      { error: "Active filter must be true or false." },
      { status: 400 },
    );
  }
  if (cursor) {
    const cursorEventType = await prisma.eventType.findFirst({
      where: { id: cursor, userId: user.id },
      select: { id: true },
    });
    if (!cursorEventType) {
      return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
    }
  }

  const eventTypes = await prisma.eventType.findMany({
    where: {
      userId: user.id,
      ...(activeFilter?.success
        ? { active: activeFilter.data === "true" }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      availability: { orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] },
      customQuestions: { orderBy: { position: "asc" } },
    },
  });
  const page = eventTypes.slice(0, limit);
  const hasMore = eventTypes.length > limit;
  const nextCursor = hasMore ? page.at(-1)?.id ?? null : null;

  return NextResponse.json({
    data: page.map((eventType) =>
      serializeEventType(eventType, user.username),
    ),
    pagination: {
      limit,
      hasMore,
      nextCursor,
    },
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const slug = slugify(parsed.data.slug);
  if (!slug) {
    return NextResponse.json({ error: "Invalid URL slug." }, { status: 400 });
  }
  if (parsed.data.collectPayment && !canUsePaidBookings(user)) {
    return NextResponse.json(
      { error: "Paid bookings require a Standard or Team plan." },
      { status: 403 },
    );
  }
  if (parsed.data.collectPayment && !parsed.data.paymentAmountCents) {
    return NextResponse.json(
      { error: "Enter an amount to collect for this event type." },
      { status: 400 },
    );
  }
  const promoError = validatePromo(parsed.data);
  if (promoError) {
    return NextResponse.json({ error: promoError }, { status: 400 });
  }
  if (parsed.data.customQuestions.length > 0 && !canUseAdvancedScheduling(user)) {
    return NextResponse.json(
      { error: "Custom questions are available on Standard and up." },
      { status: 403 },
    );
  }
  const questionError = validateQuestionConditions(parsed.data.customQuestions);
  if (questionError) {
    return NextResponse.json({ error: questionError }, { status: 400 });
  }
  const availabilityError = validateCustomAvailability({
    useCustomAvailability: parsed.data.useCustomAvailability,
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
    const created = await prisma.eventType.create({
      data: {
        userId: user.id,
        title: parsed.data.title,
        slug,
        description: parsed.data.description || null,
        duration: parsed.data.duration,
        bufferMins: parsed.data.bufferMins,
        slotIntervalMins: parsed.data.slotIntervalMins,
        minNoticeMins: parsed.data.minNoticeMins,
        bookingWindowDays: parsed.data.bookingWindowDays,
        cancelNoticeMins: parsed.data.cancelNoticeMins,
        rescheduleNoticeMins: parsed.data.rescheduleNoticeMins,
        dailyBookingLimit: parsed.data.dailyBookingLimit ?? null,
        capacity: parsed.data.capacity,
        useCustomAvailability: parsed.data.useCustomAvailability,
        locationType: parsed.data.locationType,
        locationDetails:
          parsed.data.locationType === "NONE"
            ? null
            : parsed.data.locationDetails.trim() || null,
        redirectAfterBookingUrl:
          parsed.data.redirectAfterBookingUrl.trim() || null,
        confirmationEmailIntro:
          parsed.data.confirmationEmailIntro.trim() || null,
        reminderEmailIntro: parsed.data.reminderEmailIntro.trim() || null,
        collectPayment: parsed.data.collectPayment,
        requiresApproval: parsed.data.requiresApproval,
        paymentAmountCents: parsed.data.collectPayment
          ? parsed.data.paymentAmountCents
          : null,
        paymentCurrency: parsed.data.paymentCurrency,
        promoCode: parsed.data.collectPayment
          ? normalizePromoCode(parsed.data.promoCode)
          : null,
        promoPercentOff: parsed.data.collectPayment
          ? parsed.data.promoPercentOff ?? null
          : null,
        promoAmountOffCents: parsed.data.collectPayment
          ? parsed.data.promoAmountOffCents ?? null
          : null,
        active: parsed.data.active,
        customQuestions: {
          create: parsed.data.customQuestions.map((question, position) => ({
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
        availability: parsed.data.useCustomAvailability
          ? {
              create: availabilityRows(parsed.data.customAvailabilityDays, user),
            }
          : undefined,
      },
      include: {
        availability: { orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] },
        customQuestions: { orderBy: { position: "asc" } },
      },
    });
    return NextResponse.json(
      { data: serializeEventType(created, user.username) },
      { status: 201 },
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "An event type with this URL already exists." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "Failed to create event type." }, { status: 500 });
  }
}

function validateCustomAvailability({
  useCustomAvailability,
  customAvailabilityDays,
}: {
  useCustomAvailability: boolean;
  customAvailabilityDays?: z.infer<typeof AvailabilityDaySchema>[];
}) {
  if (!useCustomAvailability) return null;
  if (!customAvailabilityDays || customAvailabilityDays.length !== 7) {
    return "Custom availability needs all seven days.";
  }
  const enabledDays = customAvailabilityDays.filter((day) => day.enabled);
  if (enabledDays.length === 0) {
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

function validatePromo(data: {
  collectPayment: boolean;
  promoCode?: string;
  promoPercentOff?: number | null;
  promoAmountOffCents?: number | null;
}) {
  if (!data.collectPayment) return null;
  const code = normalizePromoCode(data.promoCode);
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

function normalizePromoCode(value?: string) {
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
