// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const now = new Date();
  const teamMemberships = await prisma.teamMembership.findMany({
    where: {
      userId: user.id,
      active: true,
    },
    select: {
      teamId: true,
      team: {
        select: {
          id: true,
          name: true,
          slug: true,
          shareCalendarWithOrganization: true,
          organizationId: true,
        },
      },
    },
  });
  const ownedTeams = await prisma.team.findMany({
    where: { ownerId: user.id },
    select: {
      id: true,
      name: true,
      slug: true,
      shareCalendarWithOrganization: true,
      organizationId: true,
    },
  });

  const teamMap = new Map<string, (typeof ownedTeams)[number]>();
  for (const membership of teamMemberships) teamMap.set(membership.team.id, membership.team);
  for (const team of ownedTeams) teamMap.set(team.id, team);
  const teams = Array.from(teamMap.values());
  const teamIds = teams.map((team) => team.id);

  const [upcomingBookings, teamCalendarEvents, contactCount] = await Promise.all([
    prisma.booking.findMany({
      where: {
        startTime: { gte: now },
        status: { in: ["CONFIRMED", "PENDING", "AWAITING_PAYMENT"] },
        OR: [
          { eventType: { userId: user.id } },
          { assignedHostId: user.id },
          { teamEventType: { teamId: { in: teamIds } } },
        ],
      },
      orderBy: { startTime: "asc" },
      take: 8,
      select: {
        id: true,
        guestName: true,
        guestEmail: true,
        startTime: true,
        endTime: true,
        status: true,
        eventType: { select: { title: true } },
        teamEventType: {
          select: {
            title: true,
            team: { select: { name: true } },
          },
        },
      },
    }),
    prisma.teamCalendarEvent.findMany({
      where: {
        teamId: { in: teamIds },
        startTime: { gte: now },
      },
      orderBy: { startTime: "asc" },
      take: 8,
      select: {
        id: true,
        title: true,
        startTime: true,
        endTime: true,
        location: true,
        team: { select: { name: true } },
        user: { select: { name: true, email: true } },
      },
    }),
    prisma.contact.count({ where: { userId: user.id } }),
  ]);

  return NextResponse.json({
    data: {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        timezone: user.timezone,
        plan: user.plan,
      },
      stats: {
        teams: teams.length,
        contacts: contactCount,
        upcomingBookings: upcomingBookings.length,
        upcomingTeamEvents: teamCalendarEvents.length,
      },
      teams,
      upcomingBookings: upcomingBookings.map((booking) => ({
        id: booking.id,
        title: booking.eventType?.title ?? booking.teamEventType?.title ?? "Booking",
        guestName: booking.guestName,
        guestEmail: booking.guestEmail,
        startTime: booking.startTime.toISOString(),
        endTime: booking.endTime.toISOString(),
        status: booking.status,
        teamName: booking.teamEventType?.team.name ?? null,
      })),
      teamCalendarEvents: teamCalendarEvents.map((event) => ({
        id: event.id,
        title: event.title,
        startTime: event.startTime.toISOString(),
        endTime: event.endTime.toISOString(),
        location: event.location,
        teamName: event.team.name,
        ownerName: event.user.name ?? event.user.email,
      })),
    },
  });
}
