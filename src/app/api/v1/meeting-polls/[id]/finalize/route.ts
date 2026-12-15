// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { bookingTokens } from "@/lib/secure-token";
import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  MeetingPollFinalizeSchema,
  serializeMeetingPoll,
} from "@/lib/api-meeting-polls";
import { createGoogleCalendarEvent } from "@/lib/google-calendar";
import { createOutlookCalendarEvent } from "@/lib/outlook-calendar";
import { canUseAdvancedScheduling } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { bookingLink } from "@/lib/urls";
import { createZoomMeeting } from "@/lib/zoom";
import { createUserNotification } from "@/lib/user-notifications";

const includePollDetails = {
  eventType: { select: { id: true, title: true, slug: true, duration: true } },
  finalizedBooking: { select: { id: true, startTime: true, endTime: true } },
  options: {
    orderBy: { startTime: "asc" as const },
    include: { responses: { select: { id: true } } },
  },
  responses: {
    orderBy: { createdAt: "desc" as const },
    include: { options: { select: { id: true } } },
  },
};

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }
  if (!canUseAdvancedScheduling(user)) {
    return NextResponse.json(
      { error: "Meeting polls require a Standard or Team plan." },
      { status: 402 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = MeetingPollFinalizeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  const { id } = await params;
  const poll = await prisma.meetingPoll.findFirst({
    where: { id, userId: user.id },
    include: {
      eventType: true,
      options: true,
      responses: { include: { options: true } },
    },
  });
  if (!poll) {
    return NextResponse.json(
      { error: "Meeting poll not found." },
      { status: 404 },
    );
  }
  if (poll.status === "FINALIZED") {
    return NextResponse.json(
      { error: "This meeting poll is already finalized." },
      { status: 400 },
    );
  }

  const option = poll.options.find((item) => item.id === parsed.data.optionId);
  if (!option) {
    return NextResponse.json(
      { error: "Pick an option from this meeting poll." },
      { status: 400 },
    );
  }
  if (option.startTime <= new Date()) {
    return NextResponse.json(
      { error: "That time has already passed." },
      { status: 400 },
    );
  }

  try {
    const location = resolveEventLocation(
      poll.eventType.locationType,
      poll.eventType.locationDetails,
    );
    const booking = await prisma.$transaction(
      async (tx) => {
        const conflict = await tx.booking.findFirst({
          where: {
            eventType: { userId: user.id },
            status: "CONFIRMED",
            startTime: { lt: option.endTime },
            endTime: { gt: option.startTime },
          },
          select: { id: true },
        });
        if (conflict) throw new Error("CONFLICT");

        const booking = await tx.booking.create({
          data: {
            ...bookingTokens(),
            eventTypeId: poll.eventTypeId,
            guestName: `Meeting poll: ${poll.title}`,
            guestEmail: user.email,
            guestTz: user.timezone,
            notes: buildPollNotes(poll),
            location,
            startTime: option.startTime,
            endTime: option.endTime,
          },
        });

        await tx.meetingPoll.update({
          where: { id: poll.id },
          data: {
            status: "FINALIZED",
            finalizedBookingId: booking.id,
          },
        });

        return booking;
      },
      { isolationLevel: "Serializable" },
    );

    await writeConnectedCalendarEvents({
      user,
      poll,
      booking,
      location,
    });

    await createUserNotification({
      userId: user.id,
      type: "meeting_poll_finalized",
      title: `Poll finalized: ${poll.title}`,
      body: `${poll.eventType.title} on ${new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: user.timezone,
      }).format(booking.startTime)}`,
      href: "/dashboard/meeting-polls",
      sourceType: "booking",
      sourceId: booking.id,
    });

    const finalizedPoll = await prisma.meetingPoll.findUniqueOrThrow({
      where: { id: poll.id },
      include: includePollDetails,
    });
    return NextResponse.json({ data: serializeMeetingPoll(finalizedPoll) });
  } catch (error) {
    if (error instanceof Error && error.message === "CONFLICT") {
      return NextResponse.json(
        { error: "That time conflicts with an existing booking." },
        { status: 409 },
      );
    }
    console.error("[api-v1] meeting poll finalize failed", error);
    return NextResponse.json(
      { error: "Could not finalize meeting poll." },
      { status: 500 },
    );
  }
}

async function writeConnectedCalendarEvents({
  user,
  poll,
  booking,
  location,
}: {
  user: {
    id: string;
    email: string;
    name: string | null;
    username: string;
    timezone: string;
  };
  poll: {
    title: string;
    eventType: {
      title: string;
      slug: string;
      locationType: string;
    };
    responses: Array<{
      inviteeName: string;
      inviteeEmail: string;
      notes: string | null;
      options: Array<{ startTime: Date }>;
    }>;
  };
  booking: {
    id: string;
    startTime: Date;
    endTime: Date;
  };
  location: string | null;
}) {
  const description = [
    "Finalized from a Slotly meeting poll.",
    "",
    buildPollNotes(poll),
    "",
    `Booking page: ${bookingLink(user.username, poll.eventType.slug)}`,
  ].join("\n");
  const title = `${poll.title} (${poll.eventType.title})`;
  let bookingLocation = location;

  const calendarResult = await createGoogleCalendarEvent({
    userId: user.id,
    title,
    description,
    location,
    conferenceProvider:
      poll.eventType.locationType === "GOOGLE_MEET" ? "GOOGLE_MEET" : undefined,
    startTime: booking.startTime,
    endTime: booking.endTime,
    timeZone: user.timezone,
    attendeeEmail: user.email,
    attendeeName: user.name ?? user.username,
  });
  if (calendarResult.ok && calendarResult.id) {
    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        googleEventId: calendarResult.id,
        ...(calendarResult.hangoutLink
          ? { location: calendarResult.hangoutLink }
          : {}),
      },
    });
    bookingLocation = calendarResult.hangoutLink ?? bookingLocation;
  } else if (!calendarResult.ok && !calendarResult.skipped) {
    console.error("[api-v1] meeting poll Google Calendar write failed", {
      bookingId: booking.id,
      error: calendarResult.error,
    });
  }

  const outlookResult = await createOutlookCalendarEvent({
    userId: user.id,
    title,
    description,
    location,
    startTime: booking.startTime,
    endTime: booking.endTime,
    timeZone: user.timezone,
    attendeeEmail: user.email,
    attendeeName: user.name ?? user.username,
  });
  if (outlookResult.ok && outlookResult.id) {
    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        outlookEventId: outlookResult.id,
        ...(outlookResult.onlineMeetingUrl && !bookingLocation
          ? { location: outlookResult.onlineMeetingUrl }
          : {}),
      },
    });
    bookingLocation = bookingLocation ?? outlookResult.onlineMeetingUrl ?? null;
  } else if (!outlookResult.ok && !outlookResult.skipped) {
    console.error("[api-v1] meeting poll Outlook Calendar write failed", {
      bookingId: booking.id,
      error: outlookResult.error,
    });
  }

  if (poll.eventType.locationType === "ZOOM") {
    const zoomResult = await createZoomMeeting({
      userId: user.id,
      title,
      agenda: description,
      startTime: booking.startTime,
      durationMinutes: Math.round(
        (booking.endTime.getTime() - booking.startTime.getTime()) / 60000,
      ),
      timeZone: user.timezone,
    });
    if (zoomResult.ok) {
      await prisma.booking.update({
        where: { id: booking.id },
        data: {
          zoomMeetingId: zoomResult.id,
          location: zoomResult.joinUrl,
        },
      });
    } else if (!zoomResult.skipped) {
      console.error("[api-v1] meeting poll Zoom create failed", {
        bookingId: booking.id,
        error: zoomResult.error,
      });
    }
  }
}

function resolveEventLocation(type: string, details: string | null) {
  const cleanDetails = details?.trim();
  if (type === "NONE") return null;
  if (type === "GOOGLE_MEET") return cleanDetails || "Google Meet";
  if (type === "ZOOM") return cleanDetails || "Zoom";
  if (type === "PHONE") return cleanDetails || "Phone call";
  return cleanDetails || "Custom location";
}

function buildPollNotes(poll: {
  title: string;
  responses: Array<{
    inviteeName: string;
    inviteeEmail: string;
    notes: string | null;
    options: Array<{ startTime: Date }>;
  }>;
}) {
  const lines = [`Poll: ${poll.title}`, `Responses: ${poll.responses.length}`];
  for (const response of poll.responses) {
    lines.push(
      `- ${response.inviteeName} <${response.inviteeEmail}>: ${response.options.length} option(s)${
        response.notes ? `; ${response.notes}` : ""
      }`,
    );
  }
  return lines.join("\n");
}
