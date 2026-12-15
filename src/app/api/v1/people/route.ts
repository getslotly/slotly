// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { apiAuthErrorResponse, requireApiUser } from "@/lib/api-keys";
import {
  ContactWriteSchema,
  normalizeContactData,
  serializeContact,
} from "@/lib/api-people";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const url = new URL(req.url);
  const rawLimit = url.searchParams.get("limit");
  const cursor = url.searchParams.get("cursor");
  const query = url.searchParams.get("q")?.trim();
  const limit = rawLimit ? Number(rawLimit) : 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return NextResponse.json(
      { error: "Limit must be an integer between 1 and 100." },
      { status: 400 },
    );
  }
  if (cursor) {
    const cursorContact = await prisma.contact.findFirst({
      where: { id: cursor, userId: user.id },
      select: { id: true },
    });
    if (!cursorContact) {
      return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
    }
  }

  const contacts = await prisma.contact.findMany({
    where: {
      userId: user.id,
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { email: { contains: query, mode: "insensitive" } },
              { company: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const page = contacts.slice(0, limit);
  const hasMore = contacts.length > limit;

  return NextResponse.json({
    data: page.map(serializeContact),
    pagination: {
      limit,
      hasMore,
      nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
    },
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireApiUser(req);
  } catch (error) {
    return apiAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = ContactWriteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  try {
    const contact = await prisma.contact.create({
      data: {
        userId: user.id,
        name: parsed.data.name.trim(),
        email: parsed.data.email?.trim().toLowerCase() || null,
        phone: parsed.data.phone?.trim() || null,
        company: parsed.data.company?.trim() || null,
        notes: parsed.data.notes?.trim() || null,
      },
    });
    return NextResponse.json({ data: serializeContact(contact) }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A contact with that email already exists." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Failed to create contact." },
      { status: 500 },
    );
  }
}
