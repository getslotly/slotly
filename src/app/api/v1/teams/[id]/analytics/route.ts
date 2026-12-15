// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import { parseUtcDateParam } from "@/lib/date-params";
import { getTeamAnalytics } from "@/lib/team-analytics";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const url = new URL(req.url);
  const rawDays = url.searchParams.get("days");
  const days = rawDays ? Number(rawDays) : 30;
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    return NextResponse.json(
      { error: "Days must be an integer between 1 and 365." },
      { status: 400 },
    );
  }
  const parsedFrom = parseUtcDateParam(url.searchParams.get("from"), "start");
  const parsedTo = parseUtcDateParam(url.searchParams.get("to"), "end");
  if (parsedFrom === "invalid" || parsedTo === "invalid") {
    return NextResponse.json(
      { error: "Dates must use YYYY-MM-DD format." },
      { status: 400 },
    );
  }
  if (parsedFrom && parsedTo && parsedFrom > parsedTo) {
    return NextResponse.json(
      { error: "Start date must be before end date." },
      { status: 400 },
    );
  }

  const { id } = await params;
  const data = await getTeamAnalytics({
    days,
    from: parsedFrom,
    teamId: id,
    to: parsedTo,
    userId: user.id,
  });

  if (!data) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  return NextResponse.json({ data });
}
