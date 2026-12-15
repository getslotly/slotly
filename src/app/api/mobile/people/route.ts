// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";

const MobileContactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(160).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  company: z.string().trim().max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export async function GET(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const contacts = await prisma.contact.findMany({
    where: { userId: user.id },
    orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
    take: 50,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      company: true,
      notes: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({
    data: contacts.map((contact) => ({
      ...contact,
      updatedAt: contact.updatedAt.toISOString(),
    })),
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = MobileContactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid contact input." }, { status: 400 });
  }

  const { name, email, phone, company, notes } = parsed.data;

  try {
    const contact = await prisma.contact.create({
      data: {
        userId: user.id,
        name,
        email: email ? email.toLowerCase() : null,
        phone: phone || null,
        company: company || null,
        notes: notes || null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        company: true,
        notes: true,
        updatedAt: true,
      },
    });

    return NextResponse.json(
      {
        data: {
          ...contact,
          updatedAt: contact.updatedAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "You already have a contact with that email." },
        { status: 409 },
      );
    }

    return NextResponse.json({ error: "Failed to add contact." }, { status: 500 });
  }
}
