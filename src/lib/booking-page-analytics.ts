// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { prisma } from "@/lib/prisma";

export async function recordBookingPageView({
  userId,
  eventTypeId,
  referrer,
  utm,
}: {
  userId: string;
  eventTypeId: string;
  referrer: string | null;
  utm?: UtmAttributionInput;
}) {
  const normalizedUtm = normalizeUtmAttribution(utm);
  try {
    await prisma.bookingPageView.create({
      data: {
        userId,
        eventTypeId,
        referrer: normalizeReferrer(referrer),
        ...normalizedUtm,
      },
    });
  } catch (error) {
    console.error("[booking-page-analytics] failed to record page view", {
      userId,
      eventTypeId,
      error,
    });
  }
}

export function normalizeReferrer(referrer: string | null | undefined) {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    return url.host.slice(0, 120);
  } catch {
    return null;
  }
}

export type UtmAttributionInput = {
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmTerm?: string | null;
  utmContent?: string | null;
};

export function normalizeUtmAttribution(
  input: UtmAttributionInput | null | undefined,
) {
  return {
    utmSource: normalizeUtmValue(input?.utmSource),
    utmMedium: normalizeUtmValue(input?.utmMedium),
    utmCampaign: normalizeUtmValue(input?.utmCampaign),
    utmTerm: normalizeUtmValue(input?.utmTerm),
    utmContent: normalizeUtmValue(input?.utmContent),
  };
}

export function utmAttributionFromSearchParams(
  params: Record<string, string | string[] | undefined>,
) {
  return normalizeUtmAttribution({
    utmSource: firstParam(params.utm_source),
    utmMedium: firstParam(params.utm_medium),
    utmCampaign: firstParam(params.utm_campaign),
    utmTerm: firstParam(params.utm_term),
    utmContent: firstParam(params.utm_content),
  });
}

function normalizeUtmValue(value: string | null | undefined) {
  const clean = value?.trim();
  return clean ? clean.slice(0, 120) : null;
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
