// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { z } from "zod";
import { BOOKING_URL } from "@/lib/urls";

export const TeamCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  slug: z.string().trim().min(2).max(40).optional(),
});

export const TeamPatchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  slug: z.string().trim().min(2).max(40).optional(),
});

export const TeamMemberCreateSchema = z.object({
  identifier: z.string().trim().min(1).max(120),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
});

export const TeamMemberPatchSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["OWNER", "ADMIN", "MEMBER"]).optional(),
  active: z.boolean().optional(),
  schedulingEnabled: z.boolean().optional(),
  bookingWeight: z.number().int().min(1).max(10).optional(),
});

export const TeamCalendarEventCreateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(800).nullable().optional(),
  location: z.string().trim().max(160).nullable().optional(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  userId: z.string().uuid().optional(),
  occurrences: z
    .array(
      z.object({
        startTime: z.string().datetime(),
        endTime: z.string().datetime(),
      }),
    )
    .min(1)
    .max(52)
    .optional(),
});

export const TeamCalendarEventPatchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(800).nullable().optional(),
  location: z.string().trim().max(160).nullable().optional(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  userId: z.string().uuid().optional(),
});

const LocationTypeSchema = z.enum([
  "NONE",
  "GOOGLE_MEET",
  "ZOOM",
  "PHONE",
  "CUSTOM",
]);

export const TeamEventTypeCreateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional().default(""),
  duration: z.number().int().min(5).max(480).default(30),
  bufferMins: z.number().int().min(0).max(120).default(0),
  minNoticeMins: z.number().int().min(0).max(10080).default(60),
  bookingWindowDays: z.number().int().min(1).max(365).default(60),
  capacity: z.number().int().min(1).max(250).default(1),
  slotIntervalMins: z
    .number()
    .int()
    .refine((value) => [15, 30, 45, 60].includes(value), {
      message: "Start time increment must be 15, 30, 45, or 60 minutes.",
    })
    .default(15),
  locationType: LocationTypeSchema.default("NONE"),
  locationDetails: z.string().trim().max(240).optional().default(""),
  schedulingMode: z.enum(["ROUND_ROBIN", "COLLECTIVE"]).default("ROUND_ROBIN"),
  hostUserIds: z.array(z.string().uuid()).min(1).max(50),
  hostAssignments: z
    .array(
      z.object({
        userId: z.string().uuid(),
        weight: z.number().int().min(1).max(10).default(1),
      }),
    )
    .max(50)
    .optional(),
  active: z.boolean().default(true),
});

export const TeamEventTypePatchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  slug: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  duration: z.number().int().min(5).max(480).optional(),
  bufferMins: z.number().int().min(0).max(120).optional(),
  minNoticeMins: z.number().int().min(0).max(10080).optional(),
  bookingWindowDays: z.number().int().min(1).max(365).optional(),
  capacity: z.number().int().min(1).max(250).optional(),
  slotIntervalMins: z
    .number()
    .int()
    .refine((value) => [15, 30, 45, 60].includes(value), {
      message: "Start time increment must be 15, 30, 45, or 60 minutes.",
    })
    .optional(),
  locationType: LocationTypeSchema.optional(),
  locationDetails: z.string().trim().max(240).nullable().optional(),
  schedulingMode: z.enum(["ROUND_ROBIN", "COLLECTIVE"]).optional(),
  active: z.boolean().optional(),
  hosts: z
    .array(
      z.object({
        userId: z.string().uuid(),
        enabled: z.boolean(),
        weight: z.number().int().min(1).max(10),
      }),
    )
    .min(1)
    .max(50)
    .optional(),
});

export function serializeTeam(team: {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
  members?: Array<{
    id: string;
    role: string;
    active: boolean;
    schedulingEnabled: boolean;
    bookingWeight: number;
    joinedAt: Date;
    user: {
      id: string;
      name: string | null;
      username: string;
      email: string;
      image?: string | null;
    };
  }>;
  eventTypes?: Array<TeamEventTypeForSerialization>;
}) {
  return {
    id: team.id,
    name: team.name,
    slug: team.slug,
    ownerId: team.ownerId,
    publicUrl: `${BOOKING_URL}/team/${team.slug}`,
    members: team.members?.map(serializeTeamMember),
    eventTypes: team.eventTypes?.map((eventType) =>
      serializeTeamEventType(eventType, team.slug),
    ),
    createdAt: team.createdAt.toISOString(),
    updatedAt: team.updatedAt.toISOString(),
  };
}

export function serializeTeamMember(membership: {
  id: string;
  role: string;
  active: boolean;
  schedulingEnabled: boolean;
  bookingWeight: number;
  joinedAt: Date;
  user: {
    id: string;
    name: string | null;
    username: string;
    email: string;
    image?: string | null;
  };
}) {
  return {
    id: membership.id,
    role: membership.role,
    active: membership.active,
    schedulingEnabled: membership.schedulingEnabled,
    bookingWeight: membership.bookingWeight,
    joinedAt: membership.joinedAt.toISOString(),
    user: membership.user,
  };
}

export function serializeTeamCalendarEvent(event: {
  id: string;
  teamId: string;
  userId: string;
  title: string;
  description: string | null;
  location: string | null;
  startTime: Date;
  endTime: Date;
  googleEventId?: string | null;
  outlookEventId?: string | null;
  createdAt: Date;
  updatedAt: Date;
  user?: {
    id?: string;
    name: string | null;
    username: string;
    email?: string;
    image?: string | null;
  };
}) {
  return {
    id: event.id,
    teamId: event.teamId,
    userId: event.userId,
    title: event.title,
    description: event.description,
    location: event.location,
    startTime: event.startTime.toISOString(),
    endTime: event.endTime.toISOString(),
    googleEventId: event.googleEventId ?? null,
    outlookEventId: event.outlookEventId ?? null,
    user: event.user,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

type TeamEventTypeForSerialization = {
  id: string;
  teamId: string;
  title: string;
  description: string | null;
  slug: string;
  duration: number;
  bufferMins: number;
  minNoticeMins: number;
  bookingWindowDays: number;
  capacity: number;
  slotIntervalMins: number;
  locationType: string;
  locationDetails: string | null;
  schedulingMode: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  hosts: Array<{
    id: string;
    userId: string;
    enabled: boolean;
    weight: number;
    user: {
      id: string;
      name: string | null;
      username: string;
      email: string;
    };
  }>;
};

export function serializeTeamEventType(
  eventType: TeamEventTypeForSerialization,
  teamSlug: string,
) {
  return {
    id: eventType.id,
    teamId: eventType.teamId,
    title: eventType.title,
    description: eventType.description,
    slug: eventType.slug,
    duration: eventType.duration,
    bufferMins: eventType.bufferMins,
    minNoticeMins: eventType.minNoticeMins,
    bookingWindowDays: eventType.bookingWindowDays,
    capacity: eventType.capacity,
    slotIntervalMins: eventType.slotIntervalMins,
    locationType: eventType.locationType,
    locationDetails: eventType.locationDetails,
    schedulingMode: eventType.schedulingMode,
    active: eventType.active,
    bookingUrl: `${BOOKING_URL}/team/${teamSlug}/${eventType.slug}`,
    hosts: eventType.hosts.map((host) => ({
      id: host.id,
      userId: host.userId,
      enabled: host.enabled,
      weight: host.weight,
      user: host.user,
    })),
    createdAt: eventType.createdAt.toISOString(),
    updatedAt: eventType.updatedAt.toISOString(),
  };
}
