// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { prisma } from "@/lib/prisma";

export async function upsertBookingContact({
  userId,
  guestName,
  guestEmail,
  guestPhone,
  eventTitle,
}: {
  userId: string;
  guestName: string;
  guestEmail: string;
  guestPhone?: string | null;
  eventTitle: string;
}) {
  const email = guestEmail.trim().toLowerCase();
  if (!email) return null;

  return prisma.contact.upsert({
    where: { userId_email: { userId, email } },
    create: {
      userId,
      name: guestName.trim(),
      email,
      phone: guestPhone?.trim() || null,
      notes: `Auto-added from booking: ${eventTitle}`,
    },
    update: {
      name: guestName.trim(),
      ...(guestPhone?.trim() ? { phone: guestPhone.trim() } : {}),
    },
  });
}
