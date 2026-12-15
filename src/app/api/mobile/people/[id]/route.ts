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

const contactSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  company: true,
  notes: true,
  updatedAt: true,
} satisfies Prisma.ContactSelect;

function serializeContact(contact: Prisma.ContactGetPayload<{ select: typeof contactSelect }>) {
  return {
    ...contact,
    updatedAt: contact.updatedAt.toISOString(),
  };
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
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

  const { id } = await params;
  const existing = await prisma.contact.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Contact not found." }, { status: 404 });
  }

  const { name, email, phone, company, notes } = parsed.data;

  try {
    const contact = await prisma.contact.update({
      where: { id: existing.id },
      data: {
        name,
        email: email ? email.toLowerCase() : null,
        phone: phone || null,
        company: company || null,
        notes: notes || null,
      },
      select: contactSelect,
    });

    return NextResponse.json({ data: serializeContact(contact) });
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

    return NextResponse.json({ error: "Failed to update contact." }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const { id } = await params;
  const result = await prisma.contact.deleteMany({
    where: { id, userId: user.id },
  });

  if (result.count === 0) {
    return NextResponse.json({ error: "Contact not found." }, { status: 404 });
  }

  return NextResponse.json({ data: { id, deleted: true } });
}
