// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  computeTeamWeekSlots,
  findPublicTeamEvent,
  type TeamSlot,
} from "@/lib/team-scheduling";

const QuerySchema = z.object({
  teamSlug: z.string().min(1),
  eventSlug: z.string().min(1),
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ranked: z.enum(["1", "0"]).optional(),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    teamSlug: searchParams.get("teamSlug"),
    eventSlug: searchParams.get("eventSlug"),
    weekStart: searchParams.get("weekStart"),
    ranked: searchParams.get("ranked") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid params" }, { status: 400 });
  }

  const eventType = await findPublicTeamEvent(
    parsed.data.teamSlug,
    parsed.data.eventSlug,
  );
  if (!eventType || eventType.hosts.length === 0) {
    return NextResponse.json({ slotsByDay: {}, rankedTop: [] });
  }

  const { slotsByDay, rankedTop } = await computeTeamWeekSlots({
    eventType,
    weekStart: parsed.data.weekStart,
  });

  return NextResponse.json({
    slotsByDay: Object.fromEntries(
      Object.entries(slotsByDay).map(([key, slots]) => [
        key,
        slots.map(serializeSlot),
      ]),
    ),
    rankedTop: parsed.data.ranked === "1" ? rankedTop.map(serializeSlot) : [],
    duration: eventType.duration,
    slotIntervalMins: eventType.slotIntervalMins,
    hostTimezone: eventType.hosts[0]?.user.timezone ?? "UTC",
    schedulingMode: eventType.schedulingMode,
  });
}

function serializeSlot(slot: TeamSlot) {
  return {
    start: slot.start.toISOString(),
    end: slot.end.toISOString(),
    priority: slot.priority,
    capacity: slot.capacity,
    remainingSpots: slot.remainingSpots,
  };
}
