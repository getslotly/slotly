// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { BookingStatus, Prisma } from "@prisma/client";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";

const activeStatuses: BookingStatus[] = ["CONFIRMED", "PENDING", "AWAITING_PAYMENT"];
const inactiveStatuses: BookingStatus[] = ["CANCELLED", "RESCHEDULED", "NO_SHOW"];

export async function GET(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const now = new Date();
  const teamIds = await getVisibleTeamIds(user.id);

  const visibilityWhere: Prisma.BookingWhereInput = {
    OR: [
      { eventType: { userId: user.id } },
      { assignedHostId: user.id },
      { teamEventType: { teamId: { in: teamIds } } },
    ],
  };

  const [upcoming, past] = await Promise.all([
    prisma.booking.findMany({
      where: {
        AND: [visibilityWhere],
        startTime: { gte: now },
        status: { in: activeStatuses },
      },
      orderBy: { startTime: "asc" },
      take: 50,
      select: bookingSelect,
    }),
    prisma.booking.findMany({
      where: {
        AND: [
          visibilityWhere,
          {
            OR: [
              { startTime: { lt: now } },
              { status: { in: inactiveStatuses } },
            ],
          },
        ],
      },
      orderBy: { startTime: "desc" },
      take: 50,
      select: bookingSelect,
    }),
  ]);

  return NextResponse.json({
    data: {
      upcoming: upcoming.map(serializeBooking),
      past: past.map(serializeBooking),
    },
  });
}

async function getVisibleTeamIds(userId: string) {
  const directTeams = await prisma.team.findMany({
    where: {
      OR: [
        { ownerId: userId },
        { members: { some: { userId, active: true } } },
      ],
    },
    select: { id: true, organizationId: true },
  });
  const organizationIds = directTeams
    .map((team) => team.organizationId)
    .filter((id): id is string => Boolean(id));

  const sharedOrgTeams = organizationIds.length
    ? await prisma.team.findMany({
        where: {
          organizationId: { in: organizationIds },
          shareCalendarWithOrganization: true,
        },
        select: { id: true },
      })
    : [];

  return Array.from(
    new Set([...directTeams.map((team) => team.id), ...sharedOrgTeams.map((team) => team.id)]),
  );
}

const bookingSelect = {
  id: true,
  guestName: true,
  guestEmail: true,
  guestPhone: true,
  guestTz: true,
  notes: true,
  location: true,
  startTime: true,
  endTime: true,
  status: true,
  paymentStatus: true,
  rescheduleToken: true,
  customAnswers: true,
  eventType: {
    select: {
      title: true,
      slug: true,
      user: { select: { username: true } },
      customQuestions: {
        where: { required: true },
        select: { id: true },
        take: 1,
      },
    },
  },
  teamEventType: {
    select: {
      title: true,
      slug: true,
      team: { select: { id: true, name: true, slug: true } },
    },
  },
  assignedHost: { select: { name: true, email: true } },
} satisfies Prisma.BookingSelect;

type MobileBookingRecord = Prisma.BookingGetPayload<{ select: typeof bookingSelect }>;

function serializeBooking(booking: MobileBookingRecord) {
  return {
    id: booking.id,
    title: booking.eventType?.title ?? booking.teamEventType?.title ?? "Booking",
    guestName: booking.guestName,
    guestEmail: booking.guestEmail,
    guestPhone: booking.guestPhone,
    timezone: booking.guestTz,
    notes: booking.notes,
    location: booking.location,
    startTime: booking.startTime.toISOString(),
    endTime: booking.endTime.toISOString(),
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    rescheduleUrl: `${MARKETING_URL}/booking/reschedule/${booking.rescheduleToken}`,
    rescheduleToken: booking.rescheduleToken,
    canNativeReschedule:
      (Boolean(booking.eventType?.user.username && booking.eventType.slug) &&
        (booking.eventType?.customQuestions.length ?? 0) === 0) ||
      Boolean(booking.teamEventType?.team.slug && booking.teamEventType.slug),
    hostUsername: booking.eventType?.user.username ?? null,
    eventSlug: booking.eventType?.slug ?? null,
    teamId: booking.teamEventType?.team.id ?? null,
    teamName: booking.teamEventType?.team.name ?? null,
    teamSlug: booking.teamEventType?.team.slug ?? null,
    teamEventSlug: booking.teamEventType?.slug ?? null,
    hostName: booking.assignedHost?.name ?? booking.assignedHost?.email ?? null,
  };
}
