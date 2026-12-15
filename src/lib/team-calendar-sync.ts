// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import {
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
} from "@/lib/google-calendar";
import {
  createOutlookCalendarEvent,
  deleteOutlookCalendarEvent,
} from "@/lib/outlook-calendar";
import { prisma } from "@/lib/prisma";

type ExternalEventIds = {
  googleEventId?: string | null;
  outlookEventId?: string | null;
  userId: string;
};

export async function syncTeamCalendarEventToConnectedCalendars(eventId: string) {
  const event = await prisma.teamCalendarEvent.findUnique({
    where: { id: eventId },
    include: {
      team: { select: { name: true } },
      user: {
        select: {
          email: true,
          id: true,
          name: true,
          timezone: true,
          username: true,
        },
      },
    },
  });
  if (!event) return;

  const title = `${event.title} · ${event.team.name}`;
  const description = buildDescription(event.description);
  const timeZone = event.user.timezone || "America/Chicago";
  const googleResult = event.googleEventId
    ? ({ ok: false, skipped: true } as const)
    : await createGoogleCalendarEvent({
        userId: event.userId,
        title,
        description,
        location: event.location,
        startTime: event.startTime,
        endTime: event.endTime,
        timeZone,
      });
  const outlookResult = event.outlookEventId
    ? ({ ok: false, skipped: true } as const)
    : await createOutlookCalendarEvent({
        userId: event.userId,
        title,
        description,
        location: event.location,
        startTime: event.startTime,
        endTime: event.endTime,
        timeZone,
      });

  const data: { googleEventId?: string; outlookEventId?: string } = {};
  if (googleResult.ok && googleResult.id) {
    data.googleEventId = googleResult.id;
  }
  if (outlookResult.ok && outlookResult.id) {
    data.outlookEventId = outlookResult.id;
  }

  if (Object.keys(data).length > 0) {
    await prisma.teamCalendarEvent.update({
      where: { id: event.id },
      data,
    });
  }
}

export async function resyncTeamCalendarEventToConnectedCalendars({
  eventId,
  previous,
}: {
  eventId: string;
  previous: ExternalEventIds;
}) {
  await deleteExternalTeamCalendarEvents(previous);
  await prisma.teamCalendarEvent.update({
    where: { id: eventId },
    data: { googleEventId: null, outlookEventId: null },
  });
  await syncTeamCalendarEventToConnectedCalendars(eventId);
}

export async function deleteExternalTeamCalendarEvents({
  googleEventId,
  outlookEventId,
  userId,
}: ExternalEventIds) {
  await Promise.all([
    googleEventId
      ? deleteGoogleCalendarEvent({ userId, googleEventId })
      : Promise.resolve(null),
    outlookEventId
      ? deleteOutlookCalendarEvent({ userId, outlookEventId })
      : Promise.resolve(null),
  ]);
}

function buildDescription(description?: string | null) {
  const parts = [
    description?.trim(),
    "Created from Slotly team master calendar.",
  ].filter(Boolean);
  return parts.join("\n\n");
}
