// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deleteExternalTeamCalendarEvents } from "@/lib/team-calendar-sync";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; eventId: string }> },
) {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, eventId } = await params;
  const event = await prisma.teamCalendarEvent.findFirst({
    where: { id: eventId, teamId: id },
    include: {
      team: {
        include: {
          organization: { select: { ownerId: true } },
          members: {
            where: { userId: me.id, active: true },
            select: { role: true },
          },
        },
      },
    },
  });

  if (!event) {
    return NextResponse.json(
      { error: "Calendar event not found." },
      { status: 404 },
    );
  }

  const membershipRole = event.team.members[0]?.role;
  const canDelete =
    event.userId === me.id ||
    event.team.ownerId === me.id ||
    event.team.organization?.ownerId === me.id ||
    membershipRole === "OWNER" ||
    membershipRole === "ADMIN";

  if (!canDelete) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await deleteExternalTeamCalendarEvents({
    googleEventId: event.googleEventId,
    outlookEventId: event.outlookEventId,
    userId: event.userId,
  });
  await prisma.teamCalendarEvent.delete({ where: { id: event.id } });

  return NextResponse.json({ event: { id: event.id, deleted: true } });
}
