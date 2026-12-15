// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { serializeCsv } from "@/lib/csv";
import { logAuditEvent } from "@/lib/audit-log";
import { parseUtcDateTimeParam } from "@/lib/date-params";
import { prisma } from "@/lib/prisma";

const MAX_EXPORT_ROWS = 25_000;

export async function GET(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const filters = parseAuditExportFilters(url.searchParams);
  if ("error" in filters) {
    return NextResponse.json({ error: filters.error }, { status: 400 });
  }

  const where: Prisma.AuditLogWhereInput = {
    AND: [
      {
        OR: [
          { userId: user.id },
          { actorId: user.id },
          { team: { members: { some: { userId: user.id, active: true } } } },
        ],
      },
      filters.from || filters.to
        ? {
            createdAt: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {},
      filters.action ? { action: { contains: filters.action } } : {},
      filters.targetType ? { targetType: filters.targetType } : {},
      filters.targetId ? { targetId: filters.targetId } : {},
      filters.teamId ? { teamId: filters.teamId } : {},
      filters.actorEmail
        ? { actor: { email: { contains: filters.actorEmail, mode: "insensitive" } } }
        : {},
    ],
  };

  const logs = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: filters.limit,
    select: {
      action: true,
      targetType: true,
      targetId: true,
      metadata: true,
      createdAt: true,
      actor: { select: { email: true, name: true, username: true } },
      team: { select: { name: true } },
    },
  });

  await logAuditEvent({
    action: "account.audit_logs.exported",
    userId: user.id,
    actorId: user.id,
    targetType: "audit_log",
    metadata: {
      exportedRows: logs.length,
      format: filters.format,
      from: filters.from?.toISOString() ?? null,
      to: filters.to?.toISOString() ?? null,
      action: filters.action,
      targetType: filters.targetType,
      targetId: filters.targetId,
      teamId: filters.teamId,
      actorEmail: filters.actorEmail,
      limit: filters.limit,
    },
  });

  if (filters.format === "json") {
    return new Response(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          filters: {
            from: filters.from?.toISOString() ?? null,
            to: filters.to?.toISOString() ?? null,
            action: filters.action,
            targetType: filters.targetType,
            targetId: filters.targetId,
            teamId: filters.teamId,
            actorEmail: filters.actorEmail,
            limit: filters.limit,
          },
          logs,
        },
        null,
        2,
      ),
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${auditExportFilename(
            user.username,
            "json",
            filters,
          )}"`,
        },
      },
    );
  }

  const csv = serializeCsv([
    ["createdAt", "action", "actor", "team", "targetType", "targetId", "metadata"],
    ...logs.map((log) => [
      log.createdAt.toISOString(),
      log.action,
      log.actor?.email ?? log.actor?.username ?? log.actor?.name ?? "",
      log.team?.name ?? "",
      log.targetType ?? "",
      log.targetId ?? "",
      JSON.stringify(log.metadata ?? {}),
    ]),
  ]);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${auditExportFilename(
        user.username,
        "csv",
        filters,
      )}"`,
    },
  });
}

function parseAuditExportFilters(params: URLSearchParams):
  | {
      format: "csv" | "json";
      from: Date | null;
      to: Date | null;
      action: string | null;
      targetType: string | null;
      targetId: string | null;
      teamId: string | null;
      actorEmail: string | null;
      limit: number;
      error?: undefined;
    }
  | { error: string } {
  const format = params.get("format") === "json" ? "json" : "csv";
  const from = parseUtcDateTimeParam(params.get("from"), "start");
  const to = parseUtcDateTimeParam(params.get("to"), "end");
  if (from === "invalid") return { error: "From date is invalid." };
  if (to === "invalid") return { error: "To date is invalid." };
  if (from && to && from > to) {
    return { error: "From date must be before the to date." };
  }

  const rawLimit = params.get("limit");
  const limit = rawLimit ? Number(rawLimit) : 5000;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_EXPORT_ROWS) {
    return {
      error: `Limit must be an integer between 1 and ${MAX_EXPORT_ROWS}.`,
    };
  }

  return {
    format,
    from,
    to,
    action: cleanParam(params.get("action")),
    targetType: cleanParam(params.get("targetType")),
    targetId: cleanParam(params.get("targetId")),
    teamId: cleanParam(params.get("teamId")),
    actorEmail: cleanParam(params.get("actorEmail")),
    limit,
  };
}

function cleanParam(value: string | null) {
  const clean = value?.trim();
  return clean ? clean.slice(0, 120) : null;
}

function auditExportFilename(
  username: string,
  extension: "csv" | "json",
  filters: { from: Date | null; to: Date | null },
) {
  const range = [
    filters.from?.toISOString().slice(0, 10),
    filters.to?.toISOString().slice(0, 10),
  ]
    .filter(Boolean)
    .join("_to_");
  return `slotly-audit-logs-${username}${range ? `-${range}` : ""}.${extension}`;
}
