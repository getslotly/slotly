// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { NotificationDeliveryStatus } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  unread: boolean;
};

export async function GET() {
  const user = await requireUser();
  const lastReadAt = user.notificationsLastReadAt;
  const since = new Date();
  since.setDate(since.getDate() - 30);

  const [savedNotifications, failedDeliveries] = await Promise.all([
    prisma.userNotification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        href: true,
        readAt: true,
        createdAt: true,
      },
    }),
      prisma.notificationDelivery.findMany({
        where: {
          createdAt: { gte: since },
          status: NotificationDeliveryStatus.FAILED,
          workflowRule: { userId: user.id },
        },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          type: true,
          error: true,
          createdAt: true,
          booking: {
            select: {
              guestName: true,
              eventType: { select: { title: true } },
              teamEventType: { select: { title: true } },
            },
          },
        },
      }),
  ]);

  const items: NotificationItem[] = [
    ...savedNotifications.map((notification) => ({
      id: notification.id,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      href: notification.href,
      createdAt: notification.createdAt.toISOString(),
      unread: notification.readAt === null,
    })),
    ...failedDeliveries.map((delivery) => ({
      id: `delivery:${delivery.id}`,
      type: "delivery_failed",
      title: "Notification delivery failed",
      body: `${delivery.type.replaceAll("_", " ").toLowerCase()} for ${
        delivery.booking.guestName
      }${delivery.error ? `: ${delivery.error}` : ""}`,
      href: "/dashboard/settings",
      createdAt: delivery.createdAt.toISOString(),
      unread: isUnread(delivery.createdAt, lastReadAt),
    })),
  ]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 20);

  return NextResponse.json({
    unreadCount: items.filter((item) => item.unread).length,
    items,
  });
}

export async function PATCH() {
  const user = await requireUser();
  const readAt = new Date();
  await prisma.$transaction([
    prisma.userNotification.updateMany({
      where: { userId: user.id, readAt: null },
      data: { readAt },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { notificationsLastReadAt: readAt },
    }),
  ]);
  return NextResponse.json({ ok: true });
}

function isUnread(createdAt: Date, lastReadAt: Date | null) {
  return !lastReadAt || createdAt > lastReadAt;
}
