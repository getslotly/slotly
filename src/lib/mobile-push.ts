// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { prisma } from "@/lib/prisma";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

type PushPayload = {
  userId: string;
  title: string;
  body: string;
  href: string;
  sourceId: string;
  type: string;
};

type ExpoTicket = {
  status?: "ok" | "error";
  id?: string;
  message?: string;
  details?: { error?: string };
};

export async function sendMobilePushNotification(payload: PushPayload) {
  const tokens = await prisma.mobilePushToken.findMany({
    where: { userId: payload.userId, enabled: true },
    select: { id: true, token: true },
    take: 20,
  });
  if (tokens.length === 0) return;

  const messages = tokens.map((token) => ({
    to: token.token,
    sound: "default",
    title: payload.title,
    body: payload.body,
    data: {
      href: payload.href,
      sourceId: payload.sourceId,
      type: payload.type,
    },
  }));

  try {
    const response = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(messages),
    });
    const json = (await response.json().catch(() => null)) as
      | { data?: ExpoTicket[] }
      | null;

    if (!response.ok) {
      console.error("[mobile-push] Expo send failed", {
        status: response.status,
        userId: payload.userId,
      });
      return;
    }

    const disabledTokenIds = (json?.data ?? [])
      .map((ticket, index) =>
        ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered"
          ? tokens[index]?.id
          : null,
      )
      .filter((id): id is string => Boolean(id));

    if (disabledTokenIds.length > 0) {
      await prisma.mobilePushToken.updateMany({
        where: { id: { in: disabledTokenIds } },
        data: { enabled: false },
      });
    }
  } catch (error) {
    console.error("[mobile-push] send failed", {
      userId: payload.userId,
      error,
    });
  }
}
