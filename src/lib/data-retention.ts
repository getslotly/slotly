// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { prisma } from "@/lib/prisma";

export async function processBookingRetention() {
  const users = await prisma.user.findMany({
    where: { bookingRetentionDays: { not: null } },
    select: { id: true, bookingRetentionDays: true },
  });

  let deleted = 0;
  for (const user of users) {
    if (!user.bookingRetentionDays) continue;
    const cutoff = new Date(
      Date.now() - user.bookingRetentionDays * 24 * 60 * 60_000,
    );
    const result = await prisma.booking.deleteMany({
      where: {
        endTime: { lt: cutoff },
        OR: [
          { eventType: { userId: user.id } },
          { assignedHostId: user.id },
        ],
      },
    });
    deleted += result.count;
  }

  return { usersScanned: users.length, deleted };
}
