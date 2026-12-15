// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { prisma } from "@/lib/prisma";
import { sendMobilePushNotification } from "@/lib/mobile-push";

export type UserNotificationInput = {
  userId: string;
  type: string;
  title: string;
  body: string;
  href: string;
  sourceType: string;
  sourceId: string;
};

export async function createUserNotification(input: UserNotificationInput) {
  try {
    await prisma.userNotification.upsert({
      where: {
        userId_type_sourceId: {
          userId: input.userId,
          type: input.type,
          sourceId: input.sourceId,
        },
      },
      update: {
        title: input.title,
        body: input.body,
        href: input.href,
        sourceType: input.sourceType,
      },
      create: input,
    });
    await sendMobilePushNotification(input);
  } catch (error) {
    console.error("[user-notifications] create failed", {
      type: input.type,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      error,
    });
  }
}
