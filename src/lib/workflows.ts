// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { addMinutes } from "date-fns";
import { Prisma, type WorkflowRule, type WorkflowRuleType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  sendBookingFollowUp,
  sendBookingReminder,
  sendHostBookingReminder,
} from "@/lib/email";
import { canUseBranding, canUsePaidBookings } from "@/lib/plans";
import { sendBookingSmsReminder } from "@/lib/sms";

const DEFAULT_REMINDER_OFFSETS = [24 * 60, 60];
const DEFAULT_FOLLOW_UP_OFFSET = 24 * 60;
const WORKFLOW_TYPES: WorkflowRuleType[] = [
  "EMAIL_REMINDER",
  "SMS_REMINDER",
  "HOST_EMAIL_REMINDER",
  "EMAIL_FOLLOW_UP",
];

export async function ensureDefaultWorkflowRules(userId: string) {
  await Promise.all(
    DEFAULT_REMINDER_OFFSETS.map((offsetMinutes) => {
      const key = workflowRuleKey({
        userId,
        type: "EMAIL_REMINDER",
        offsetMinutes,
        eventTypeId: null,
      });
      return prisma.workflowRule.upsert({
        where: { key },
        update: {},
        create: {
          key,
          userId,
          type: "EMAIL_REMINDER",
          offsetMinutes,
          enabled: true,
        },
      });
    }),
  );
  const smsKey = workflowRuleKey({
    userId,
    type: "SMS_REMINDER",
    offsetMinutes: 60,
    eventTypeId: null,
  });
  await prisma.workflowRule.upsert({
    where: { key: smsKey },
    update: {},
    create: {
      key: smsKey,
      userId,
      type: "SMS_REMINDER",
      offsetMinutes: 60,
      enabled: false,
    },
  });
  const followUpKey = workflowRuleKey({
    userId,
    type: "EMAIL_FOLLOW_UP",
    offsetMinutes: DEFAULT_FOLLOW_UP_OFFSET,
    eventTypeId: null,
  });
  await prisma.workflowRule.upsert({
    where: { key: followUpKey },
    update: {},
    create: {
      key: followUpKey,
      userId,
      type: "EMAIL_FOLLOW_UP",
      offsetMinutes: DEFAULT_FOLLOW_UP_OFFSET,
      enabled: false,
    },
  });
  const hostReminderKey = workflowRuleKey({
    userId,
    type: "HOST_EMAIL_REMINDER",
    offsetMinutes: 60,
    eventTypeId: null,
  });
  await prisma.workflowRule.upsert({
    where: { key: hostReminderKey },
    update: {},
    create: {
      key: hostReminderKey,
      userId,
      type: "HOST_EMAIL_REMINDER",
      offsetMinutes: 60,
      enabled: true,
    },
  });
}

export async function setDefaultReminderRules({
  userId,
  rules,
}: {
  userId: string;
  rules: Array<{
    offsetMinutes: number;
    enabled: boolean;
    type?: "EMAIL_REMINDER" | "SMS_REMINDER" | "HOST_EMAIL_REMINDER" | "EMAIL_FOLLOW_UP";
  }>;
}) {
  const keys = rules.map(({ offsetMinutes, type = "EMAIL_REMINDER" }) =>
    workflowRuleKey({
      userId,
      type,
      offsetMinutes,
      eventTypeId: null,
    }),
  );
  await prisma.$transaction([
    prisma.workflowRule.deleteMany({
      where: {
        userId,
        eventTypeId: null,
        type: { in: WORKFLOW_TYPES },
        key: { notIn: keys },
      },
    }),
    ...rules.map(({ offsetMinutes, enabled, type = "EMAIL_REMINDER" }) => {
      const key = workflowRuleKey({
        userId,
        type,
        offsetMinutes,
        eventTypeId: null,
      });
      return prisma.workflowRule.upsert({
        where: { key },
        update: { enabled },
        create: {
          key,
          userId,
          type,
          offsetMinutes,
          enabled,
        },
      });
    }),
  ]);
}

export async function getEventReminderRules({
  userId,
  eventTypeId,
}: {
  userId: string;
  eventTypeId: string;
}) {
  await ensureDefaultWorkflowRules(userId);

  const eventRules = await prisma.workflowRule.findMany({
    where: {
      userId,
      eventTypeId,
      type: { in: WORKFLOW_TYPES },
    },
    orderBy: [{ type: "asc" }, { offsetMinutes: "desc" }],
  });
  if (eventRules.length) {
    return { usesDefaults: false, reminders: eventRules };
  }

  const defaultRules = await prisma.workflowRule.findMany({
    where: {
      userId,
      eventTypeId: null,
      type: { in: WORKFLOW_TYPES },
    },
    orderBy: [{ type: "asc" }, { offsetMinutes: "desc" }],
  });

  return { usesDefaults: true, reminders: defaultRules };
}

export async function setEventReminderRules({
  userId,
  eventTypeId,
  rules,
}: {
  userId: string;
  eventTypeId: string;
  rules: Array<{
    offsetMinutes: number;
    enabled: boolean;
    type?: "EMAIL_REMINDER" | "SMS_REMINDER" | "HOST_EMAIL_REMINDER" | "EMAIL_FOLLOW_UP";
  }>;
}) {
  const keys = rules.map(({ offsetMinutes, type = "EMAIL_REMINDER" }) =>
    workflowRuleKey({
      userId,
      type,
      offsetMinutes,
      eventTypeId,
    }),
  );
  await prisma.$transaction([
    prisma.workflowRule.deleteMany({
      where: {
        userId,
        eventTypeId,
        type: { in: WORKFLOW_TYPES },
        key: { notIn: keys },
      },
    }),
    ...rules.map(({ offsetMinutes, enabled, type = "EMAIL_REMINDER" }) => {
      const key = workflowRuleKey({
        userId,
        type,
        offsetMinutes,
        eventTypeId,
      });
      return prisma.workflowRule.upsert({
        where: { key },
        update: { enabled },
        create: {
          key,
          userId,
          eventTypeId,
          type,
          offsetMinutes,
          enabled,
        },
      });
    }),
  ]);
}

export async function clearEventReminderRules({
  userId,
  eventTypeId,
}: {
  userId: string;
  eventTypeId: string;
}) {
  await prisma.workflowRule.deleteMany({
    where: {
      userId,
      eventTypeId,
      type: { in: WORKFLOW_TYPES },
    },
  });
}

function workflowRuleKey({
  userId,
  type,
  offsetMinutes,
  eventTypeId,
}: {
  userId: string;
  type: string;
  offsetMinutes: number;
  eventTypeId: string | null;
}) {
  return [userId, eventTypeId ?? "global", type, offsetMinutes].join(":");
}

export async function processBookingReminders({
  now = new Date(),
  windowMinutes = 10,
}: {
  now?: Date;
  windowMinutes?: number;
} = {}) {
  const rules = await prisma.workflowRule.findMany({
    where: {
      enabled: true,
      type: { in: WORKFLOW_TYPES },
    },
    orderBy: [{ userId: "asc" }, { offsetMinutes: "desc" }],
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const rule of rules) {
    const result =
      rule.type === "EMAIL_FOLLOW_UP"
        ? await processFollowUpRule(rule, now, windowMinutes)
        : await processReminderRule(rule, now, windowMinutes);
    sent += result.sent;
    failed += result.failed;
    skipped += result.skipped;
  }

  return { ok: true, checkedRules: rules.length, sent, failed, skipped };
}

async function processReminderRule(
  rule: WorkflowRule,
  now: Date,
  windowMinutes: number,
) {
  const from = addMinutes(now, rule.offsetMinutes);
  const to = addMinutes(from, windowMinutes);

  const bookings = await prisma.booking.findMany({
    where: {
      status: "CONFIRMED",
      startTime: { gte: from, lt: to },
      eventType: {
        userId: rule.userId,
        ...(rule.eventTypeId
          ? { id: rule.eventTypeId }
          : {
              workflowRules: {
                none: {
                  type: rule.type,
                  enabled: true,
                  eventTypeId: { not: null },
                },
              },
            }),
      },
      deliveries: { none: { workflowRuleId: rule.id, type: rule.type } },
    },
    include: {
      eventType: { include: { user: true } },
    },
    orderBy: { startTime: "asc" },
    take: 100,
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const booking of bookings) {
    if (!booking.eventType) {
      skipped += 1;
      continue;
    }
    const host = booking.eventType.user;
    const result =
      rule.type === "HOST_EMAIL_REMINDER" && !host.hostBookingEmailsEnabled
        ? {
            ok: false as const,
            skipped: true,
            error: "Host booking emails disabled by host preferences.",
          }
        : rule.type === "SMS_REMINDER" && !canUsePaidBookings(host)
        ? {
            ok: false as const,
            skipped: true,
            error: "SMS reminders need a paid plan.",
          }
        : rule.type === "SMS_REMINDER" && !host.inviteeSmsNotificationsEnabled
        ? {
            ok: false as const,
            skipped: true,
            error: "SMS notifications disabled by host preferences.",
          }
        : rule.type === "EMAIL_REMINDER" &&
            !host.inviteeEmailNotificationsEnabled
          ? {
              ok: false as const,
              skipped: true,
              error: "Email notifications disabled by host preferences.",
            }
          : rule.type === "SMS_REMINDER"
        ? await sendBookingSmsReminder({
            to: booking.guestPhone,
            guestName: booking.guestName,
            hostName: host.name ?? host.username,
            eventTitle: booking.eventType.title,
            startTime: booking.startTime,
            guestTz: booking.guestTz,
            cancelToken: booking.cancelToken,
            minutesBefore: rule.offsetMinutes,
            smsConsentAt: booking.smsConsentAt,
          })
        : rule.type === "HOST_EMAIL_REMINDER"
        ? await sendHostBookingReminder({
            hostEmail: host.email,
            hostName: host.name ?? host.username,
            guestName: booking.guestName,
            guestEmail: booking.guestEmail,
            eventTitle: booking.eventType.title,
            startTime: booking.startTime,
            duration: booking.eventType.duration,
            hostTz: host.timezone,
            notes: booking.notes,
            minutesBefore: rule.offsetMinutes,
          })
        : await sendBookingReminder({
            guestEmail: booking.guestEmail,
            guestName: booking.guestName,
            hostName: host.name ?? host.username,
            eventTitle: booking.eventType.title,
            startTime: booking.startTime,
            duration: booking.eventType.duration,
            companyLogoUrl: canUseBranding(host) ? host.companyLogoUrl : null,
            emailSignature: canUseBranding(host) ? host.emailSignature : null,
            reminderEmailIntro: canUseBranding(host)
              ? booking.eventType.reminderEmailIntro ?? host.reminderEmailIntro
              : null,
            guestTz: booking.guestTz,
            rescheduleToken: booking.rescheduleToken,
            cancelToken: booking.cancelToken,
            minutesBefore: rule.offsetMinutes,
          });

    try {
      await prisma.notificationDelivery.create({
        data: {
          bookingId: booking.id,
          workflowRuleId: rule.id,
          type: rule.type,
          status:
            result.ok
              ? "SENT"
              : "skipped" in result && result.skipped
                ? "SKIPPED"
                : "FAILED",
          sentAt: result.ok ? new Date() : null,
          error: result.ok ? null : result.error.slice(0, 500),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        skipped += 1;
        continue;
      }
      throw error;
    }

    if (result.ok) sent += 1;
    else if ("skipped" in result && result.skipped) skipped += 1;
    else failed += 1;
  }

  return { sent, failed, skipped };
}

async function processFollowUpRule(
  rule: WorkflowRule,
  now: Date,
  windowMinutes: number,
) {
  const from = addMinutes(now, -rule.offsetMinutes - windowMinutes);
  const to = addMinutes(now, -rule.offsetMinutes);

  const bookings = await prisma.booking.findMany({
    where: {
      status: "CONFIRMED",
      endTime: { gte: from, lt: to },
      eventType: {
        userId: rule.userId,
        ...(rule.eventTypeId
          ? { id: rule.eventTypeId }
          : {
              workflowRules: {
                none: {
                  type: rule.type,
                  enabled: true,
                  eventTypeId: { not: null },
                },
              },
            }),
      },
      deliveries: { none: { workflowRuleId: rule.id, type: rule.type } },
    },
    include: {
      eventType: { include: { user: true } },
    },
    orderBy: { endTime: "asc" },
    take: 100,
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const booking of bookings) {
    if (!booking.eventType) {
      skipped += 1;
      continue;
    }
    const host = booking.eventType.user;
    const result = !host.inviteeEmailNotificationsEnabled
      ? {
          ok: false as const,
          skipped: true,
          error: "Email notifications disabled by host preferences.",
        }
      : await sendBookingFollowUp({
          guestEmail: booking.guestEmail,
          guestName: booking.guestName,
          hostName: host.name ?? host.username,
          eventTitle: booking.eventType.title,
          startTime: booking.startTime,
          duration: booking.eventType.duration,
          guestTz: booking.guestTz,
          companyLogoUrl: canUseBranding(host) ? host.companyLogoUrl : null,
          emailSignature: canUseBranding(host) ? host.emailSignature : null,
        });

    try {
      await prisma.notificationDelivery.create({
        data: {
          bookingId: booking.id,
          workflowRuleId: rule.id,
          type: rule.type,
          status:
            result.ok
              ? "SENT"
              : "skipped" in result && result.skipped
                ? "SKIPPED"
                : "FAILED",
          sentAt: result.ok ? new Date() : null,
          error: result.ok ? null : result.error.slice(0, 500),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        skipped += 1;
        continue;
      }
      throw error;
    }

    if (result.ok) sent += 1;
    else if ("skipped" in result && result.skipped) skipped += 1;
    else failed += 1;
  }

  return { sent, failed, skipped };
}

/**
 * SMS reminders are a paid feature (the operator pays per message). Rules saved by a
 * user without a paid plan keep their SMS entries but switched off.
 */
export function enforceSmsPlan<T extends { type?: string; enabled: boolean }>(
  user: Parameters<typeof canUsePaidBookings>[0],
  rules: T[],
): T[] {
  if (canUsePaidBookings(user)) return rules;
  return rules.map((rule) =>
    rule.type === "SMS_REMINDER" ? { ...rule, enabled: false } : rule,
  );
}
