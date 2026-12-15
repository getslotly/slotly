// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { z } from "zod";
import { BOOKING_URL } from "@/lib/urls";

export const OneOffLinkCreateSchema = z.object({
  eventTypeId: z.string().min(1),
  label: z.string().trim().min(1).max(120),
  maxUses: z.number().int().min(1).max(20).default(1),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const OneOffLinkPatchSchema = z.object({
  label: z.string().trim().min(1).max(120).optional(),
  maxUses: z.number().int().min(1).max(20).optional(),
  status: z.enum(["ACTIVE", "DISABLED", "EXHAUSTED"]).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

export function serializeOneOffLink(link: {
  id: string;
  eventTypeId: string;
  token: string;
  label: string;
  maxUses: number;
  usedCount: number;
  status: string;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  eventType: {
    id?: string;
    title: string;
    slug?: string;
    duration: number;
  };
}) {
  return {
    id: link.id,
    eventTypeId: link.eventTypeId,
    label: link.label,
    token: link.token,
    publicUrl: `${BOOKING_URL}/once/${link.token}`,
    maxUses: link.maxUses,
    usedCount: link.usedCount,
    remainingUses: Math.max(0, link.maxUses - link.usedCount),
    status: link.status,
    expiresAt: link.expiresAt?.toISOString() ?? null,
    eventType: link.eventType,
    createdAt: link.createdAt.toISOString(),
    updatedAt: link.updatedAt.toISOString(),
  };
}
