// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import { logAuditEvent } from "@/lib/audit-log";
import { parseUtcDateParam } from "@/lib/date-params";
import { getTeamAnalytics } from "@/lib/team-analytics";
import {
  buildTeamAnalyticsCsvReport,
  teamAnalyticsExportFilename,
} from "@/lib/team-analytics-export";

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
  const analytics = await getTeamAnalytics({
    days,
    from: parsedFrom,
    teamId: id,
    to: parsedTo,
    userId: user.id,
  });
  if (!analytics) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  await logAuditEvent({
    action: "team_analytics.api_exported",
    userId: user.id,
    actorId: user.id,
    targetType: "team",
    targetId: analytics.team.id,
    metadata: {
      days: analytics.window.days,
      start: analytics.window.start,
      end: analytics.window.end,
      from: url.searchParams.get("from") || null,
      to: url.searchParams.get("to") || null,
    },
  });

  return new Response(
    buildTeamAnalyticsCsvReport({
      analytics,
      identity: user.email ?? user.username,
    }),
    {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${teamAnalyticsExportFilename(
          analytics.team.slug,
          analytics.window.days,
        )}"`,
      },
    },
  );
}
