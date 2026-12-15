// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";

export async function GET() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [
    availability,
    dateOverrides,
    eventTypes,
    bookings,
    contacts,
    teams,
    teamCalendarEvents,
    workflowRules,
    apiKeys,
    webhookEndpoints,
    auditLogs,
  ] = await Promise.all([
    prisma.availability.findMany({
      where: { userId: user.id },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    }),
    prisma.dateOverride.findMany({
      where: { userId: user.id },
      orderBy: { date: "asc" },
    }),
    prisma.eventType.findMany({
      where: { userId: user.id },
      include: {
        customQuestions: { orderBy: { position: "asc" } },
        oneOffLinks: {
          select: {
            id: true,
            token: true,
            status: true,
            maxUses: true,
            usedCount: true,
            expiresAt: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.booking.findMany({
      where: {
        OR: [
          { eventType: { userId: user.id } },
          { assignedHostId: user.id },
        ],
      },
      orderBy: { startTime: "desc" },
    }),
    prisma.contact.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.teamMembership.findMany({
      where: { userId: user.id },
      include: {
        team: {
          include: {
            members: {
              include: {
                user: {
                  select: {
                    id: true,
                    email: true,
                    name: true,
                    username: true,
                  },
                },
              },
            },
            eventTypes: { include: { hosts: true } },
          },
        },
      },
    }),
    prisma.teamCalendarEvent.findMany({
      where: { userId: user.id },
      orderBy: { startTime: "desc" },
    }),
    prisma.workflowRule.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
    }),
    prisma.apiKey.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        revokedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.webhookEndpoint.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        url: true,
        events: true,
        active: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.auditLog.findMany({
      where: {
        OR: [
          { userId: user.id },
          { actorId: user.id },
          { team: { members: { some: { userId: user.id, active: true } } } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 250,
    }),
  ]);

  await logAuditEvent({
    action: "account.data.exported",
    userId: user.id,
    actorId: user.id,
    targetType: "user",
    targetId: user.id,
    metadata: { format: "json" },
  });

  return new NextResponse(
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        account: {
          id: user.id,
          email: user.email,
          name: user.name,
          username: user.username,
          timezone: user.timezone,
          plan: user.plan,
          role: user.role,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
        availability,
        dateOverrides,
        eventTypes,
        bookings,
        contacts,
        teams,
        teamCalendarEvents,
        workflowRules,
        apiKeys,
        webhookEndpoints,
        auditLogs,
      },
      null,
      2,
    ),
    {
      headers: {
        "Content-Disposition": `attachment; filename="slotly-export-${user.username}.json"`,
        "Content-Type": "application/json; charset=utf-8",
      },
    },
  );
}
