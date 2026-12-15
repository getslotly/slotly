// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { z } from "zod";
import { BOOKING_URL } from "@/lib/urls";

export const MeetingPollCreateSchema = z.object({
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().max(500).optional().default(""),
  eventTypeId: z.string().min(1),
  starts: z.array(z.string().datetime()).min(2).max(12),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const MeetingPollPatchSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  status: z.enum(["OPEN", "CLOSED"]).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const MeetingPollFinalizeSchema = z.object({
  optionId: z.string().min(1),
});

export function serializeMeetingPoll(poll: {
  id: string;
  eventTypeId: string;
  finalizedBookingId: string | null;
  title: string;
  description: string | null;
  publicToken: string;
  status: string;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  eventType: { id?: string; title: string; slug?: string; duration: number };
  finalizedBooking?: { id?: string; startTime: Date; endTime?: Date } | null;
  options: Array<{
    id: string;
    startTime: Date;
    endTime: Date;
    responses?: Array<{ id: string }>;
  }>;
  responses: Array<{
    id: string;
    inviteeName?: string;
    inviteeEmail?: string;
    notes?: string | null;
    createdAt?: Date;
    options?: Array<{ id: string }>;
  }>;
}) {
  return {
    id: poll.id,
    eventTypeId: poll.eventTypeId,
    title: poll.title,
    description: poll.description,
    publicToken: poll.publicToken,
    publicUrl: `${BOOKING_URL}/poll/${poll.publicToken}`,
    status: poll.status,
    expiresAt: poll.expiresAt?.toISOString() ?? null,
    eventType: poll.eventType,
    finalizedBookingId: poll.finalizedBookingId,
    finalizedBooking: poll.finalizedBooking
      ? {
          ...poll.finalizedBooking,
          startTime: poll.finalizedBooking.startTime.toISOString(),
          endTime: poll.finalizedBooking.endTime?.toISOString(),
        }
      : null,
    options: poll.options.map((option) => ({
      id: option.id,
      startTime: option.startTime.toISOString(),
      endTime: option.endTime.toISOString(),
      votes: option.responses?.length ?? 0,
    })),
    responses: poll.responses.map((response) => ({
      id: response.id,
      inviteeName: response.inviteeName,
      inviteeEmail: response.inviteeEmail,
      notes: response.notes,
      optionIds: response.options?.map((option) => option.id) ?? [],
      createdAt: response.createdAt?.toISOString(),
    })),
    createdAt: poll.createdAt.toISOString(),
    updatedAt: poll.updatedAt.toISOString(),
  };
}
