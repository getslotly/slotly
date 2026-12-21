// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { requireUser } from "@/lib/auth";
import Link from "next/link";
import { BellRing, Sparkles, ShieldCheck } from "lucide-react";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ProfileForm } from "@/components/dashboard/profile-form";
import { AvatarUpload } from "@/components/dashboard/avatar-upload";
import { CompanyLogoUpload } from "@/components/dashboard/company-logo-upload";
import { GoogleCalendarCard } from "@/components/dashboard/google-calendar-card";
import { OutlookCalendarCard } from "@/components/dashboard/outlook-calendar-card";
import { ZoomIntegrationCard } from "@/components/dashboard/zoom-integration-card";
import { ReminderWorkflowsCard } from "@/components/dashboard/reminder-workflows-card";
import { DataPrivacyCard } from "@/components/dashboard/settings/data-privacy-card";
import { EmailSignatureCard } from "@/components/dashboard/settings/email-signature-card";
import { CalendarFeedCard } from "@/components/dashboard/settings/calendar-feed-card";
import { NotificationPreferencesCard } from "@/components/dashboard/settings/notification-preferences-card";
import {
  canUseBranding,
  canUseCalendarIntegrations,
  canUseCustomDomain,
  canUseScim,
  canUseSso,
} from "@/lib/plans";
import { hasSmsConfig } from "@/lib/sms";
import {
  isGoogleOAuthConfigured,
  isMicrosoftOAuthConfigured,
  isZoomConfigured,
} from "@/lib/integrations";
import { CustomDomainCard } from "@/components/dashboard/settings/custom-domain-card";
import { SsoCard } from "@/components/dashboard/settings/sso-card";
import { ssoFeatureEnabled } from "@/lib/sso";
import { ScimCard } from "@/components/dashboard/settings/scim-card";
import { hasGoogleEventWriteScope } from "@/lib/google-calendar";
import { hasOutlookEventWriteScope } from "@/lib/outlook-calendar";
import { hasZoomMeetingWriteScope } from "@/lib/zoom";
import { ensureDefaultWorkflowRules } from "@/lib/workflows";
import { BOOKING_HOST, MARKETING_URL } from "@/lib/urls";
import { Button } from "@/components/ui/button";
import { IS_HOSTED } from "@/lib/hosted";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  await ensureDefaultWorkflowRules(user.id);

  const [
    googleConnection,
    outlookConnection,
    zoomConnection,
    reminderRules,
    notificationDeliveries,
    auditLogs,
    provisioningTeams,
  ] = await Promise.all([
    prisma.googleCalendarConnection.findUnique({
      where: { userId: user.id },
      select: {
        googleEmail: true,
        lastSyncedAt: true,
        syncEnabled: true,
        checkConflictsEnabled: true,
        writeEventsEnabled: true,
        primaryCalendarId: true,
        conflictCalendarIds: true,
        scopes: true,
      },
    }),
    prisma.outlookCalendarConnection.findUnique({
      where: { userId: user.id },
      select: {
        microsoftEmail: true,
        lastSyncedAt: true,
        syncEnabled: true,
        checkConflictsEnabled: true,
        writeEventsEnabled: true,
        primaryCalendarId: true,
        conflictCalendarIds: true,
        scopes: true,
      },
    }),
    prisma.zoomConnection.findUnique({
      where: { userId: user.id },
      select: {
        zoomEmail: true,
        lastUsedAt: true,
        scopes: true,
      },
    }),
    prisma.workflowRule.findMany({
      where: {
        userId: user.id,
        eventTypeId: null,
        type: {
          in: [
            "EMAIL_REMINDER",
            "SMS_REMINDER",
            "HOST_EMAIL_REMINDER",
            "EMAIL_FOLLOW_UP",
          ],
        },
      },
      orderBy: [{ type: "asc" }, { offsetMinutes: "desc" }],
      select: { id: true, type: true, offsetMinutes: true, enabled: true },
    }),
    prisma.notificationDelivery.findMany({
      where: {
        booking: {
          OR: [
            { eventType: { userId: user.id } },
            { assignedHostId: user.id },
          ],
        },
      },
      include: {
        workflowRule: { select: { offsetMinutes: true } },
        booking: {
          select: {
            guestName: true,
            guestEmail: true,
            startTime: true,
            eventType: { select: { title: true } },
            teamEventType: { select: { title: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    prisma.auditLog.findMany({
      where: {
        OR: [
          { userId: user.id },
          { actorId: user.id },
          { team: { members: { some: { userId: user.id, active: true } } } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        action: true,
        targetType: true,
        metadata: true,
        createdAt: true,
        actor: { select: { name: true, username: true } },
        team: { select: { name: true } },
      },
    }),
    prisma.team.findMany({
      where: {
        members: {
          some: {
            userId: user.id,
            active: true,
            role: { in: ["OWNER", "ADMIN"] },
          },
        },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const initials = (user.name ?? user.username).slice(0, 2).toUpperCase();
  const calendarsAllowed = canUseCalendarIntegrations(user);
  const brandingAllowed = canUseBranding(user);
  const customDomainAllowed = canUseCustomDomain(user);
  const smsAvailable = hasSmsConfig();
  const googleConfigured = isGoogleOAuthConfigured();
  const outlookConfigured = isMicrosoftOAuthConfigured();
  const zoomConfigured = isZoomConfigured();
  const showSso = canUseSso(user);
  const showScim = canUseScim(user);
  const showAuditFilters =
    user.role === "SUPER_ADMIN" || provisioningTeams.length > 0;
  const connectableCalendars = [
    googleConfigured ? "Google Calendar" : null,
    outlookConfigured ? "Outlook" : null,
    zoomConfigured ? "Zoom" : null,
  ].filter((name): name is string => Boolean(name));
  const lockedFeatures = [
    calendarsAllowed || connectableCalendars.length === 0
      ? null
      : `Connect ${connectableCalendars.join(", ").replace(/, ([^,]*)$/, " and $1")}`,
    brandingAllowed ? null : "Company logo and custom email wording",
    customDomainAllowed ? null : "Your own booking domain",
  ].filter((item): item is string => Boolean(item));

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your profile, calendars, notifications and data.
        </p>
      </div>

      <SettingsGroup title="Profile">
        <AvatarUpload
          userId={user.id}
          initialImage={user.image}
          initials={initials}
        />
        <ProfileForm
          initial={{
            email: user.email,
            name: user.name ?? user.username,
            username: user.username,
            timezone: user.timezone,
          }}
        />
      </SettingsGroup>

      <SettingsGroup title="Calendars">
        {calendarsAllowed ? (
          <>
            {googleConfigured || googleConnection ? (
              <GoogleCalendarCard
                connection={
                  googleConnection
                    ? {
                        googleEmail: googleConnection.googleEmail,
                        lastSyncedAt: googleConnection.lastSyncedAt,
                        syncEnabled: googleConnection.syncEnabled,
                        checkConflictsEnabled:
                          googleConnection.checkConflictsEnabled,
                        writeEventsEnabled: googleConnection.writeEventsEnabled,
                        primaryCalendarId: googleConnection.primaryCalendarId,
                        conflictCalendarIds: googleConnection.conflictCalendarIds,
                        canCreateEvents: hasGoogleEventWriteScope(googleConnection),
                      }
                    : null
                }
              />
            ) : null}
            {outlookConfigured || outlookConnection ? (
              <OutlookCalendarCard
                configured={outlookConfigured}
                connection={
                  outlookConnection
                    ? {
                        microsoftEmail: outlookConnection.microsoftEmail,
                        lastSyncedAt: outlookConnection.lastSyncedAt,
                        syncEnabled: outlookConnection.syncEnabled,
                        checkConflictsEnabled:
                          outlookConnection.checkConflictsEnabled,
                        writeEventsEnabled: outlookConnection.writeEventsEnabled,
                        primaryCalendarId: outlookConnection.primaryCalendarId,
                        conflictCalendarIds:
                          outlookConnection.conflictCalendarIds,
                        canCreateEvents:
                          hasOutlookEventWriteScope(outlookConnection),
                      }
                    : null
                }
              />
            ) : null}
            {zoomConfigured || zoomConnection ? (
              <ZoomIntegrationCard
                configured={zoomConfigured}
                connection={
                  zoomConnection
                    ? {
                        zoomEmail: zoomConnection.zoomEmail,
                        lastUsedAt: zoomConnection.lastUsedAt,
                        canCreateMeetings:
                          hasZoomMeetingWriteScope(zoomConnection),
                      }
                    : null
                }
              />
            ) : null}
          </>
        ) : null}
        <CalendarFeedCard
          feedUrl={`${MARKETING_URL}/api/calendar/feed/${user.calendarFeedToken}`}
        />
      </SettingsGroup>

      <SettingsGroup title="Notifications and reminders">
        <NotificationPreferencesCard
          smsAvailable={smsAvailable}
          initialPreferences={{
            inviteeEmailNotificationsEnabled:
              user.inviteeEmailNotificationsEnabled,
            inviteeSmsNotificationsEnabled: user.inviteeSmsNotificationsEnabled,
            hostBookingEmailsEnabled: user.hostBookingEmailsEnabled,
          }}
        />
        <ReminderWorkflowsCard
          smsAvailable={smsAvailable}
          description={
            smsAvailable
              ? undefined
              : "Automatically remind invitees before confirmed meetings. Reminder emails include links to cancel or reschedule."
          }
          initialRules={reminderRules.map((rule) => ({
            ...rule,
            type: rule.type as
              | "EMAIL_REMINDER"
              | "SMS_REMINDER"
              | "HOST_EMAIL_REMINDER"
              | "EMAIL_FOLLOW_UP",
          }))}
        />
        {notificationDeliveries.length ? (
          <NotificationDeliveryHistory deliveries={notificationDeliveries} />
        ) : null}
      </SettingsGroup>

      {brandingAllowed || customDomainAllowed ? (
        <SettingsGroup title="Branding">
          {brandingAllowed ? (
            <>
              <CompanyLogoUpload
                userId={user.id}
                canUseBranding
                initialLogo={user.companyLogoUrl}
              />
              <EmailSignatureCard
                canUseBranding
                initialSignature={user.emailSignature}
                initialConfirmationIntro={user.confirmationEmailIntro}
                initialReminderIntro={user.reminderEmailIntro}
              />
            </>
          ) : null}
          {customDomainAllowed ? (
            <CustomDomainCard
              canUseCustomDomain
              initial={{
                domain: user.customDomain,
                status: user.customDomainStatus,
                verificationToken: user.customDomainVerificationToken,
                verifiedAt: user.customDomainVerifiedAt?.toISOString() ?? null,
                cnameTarget: BOOKING_HOST,
                apexATarget: "76.76.21.21",
                txtHost: user.customDomain
                  ? `_slotly-domain.${user.customDomain}`
                  : null,
              }}
            />
          ) : null}
        </SettingsGroup>
      ) : null}

      {showSso || showScim ? (
        <SettingsGroup title="Team sign-in">
          {showSso ? (
            <SsoCard
              canUseSso
              ssoAvailable={ssoFeatureEnabled()}
              initial={{
                domain: user.ssoDomain,
                providerName: user.ssoProviderName,
                entityId: user.ssoEntityId,
                signOnUrl: user.ssoSignOnUrl,
                certificate: user.ssoCertificate,
                enabled: user.ssoEnabled,
                enforced: user.ssoEnforced,
                configuredAt: user.ssoConfiguredAt?.toISOString() ?? null,
                serviceProviderEntityId: `${MARKETING_URL}/saml/metadata`,
                assertionConsumerServiceUrl: `${MARKETING_URL}/api/auth/saml/callback`,
              }}
            />
          ) : null}
          {showScim ? (
            <ScimCard
              canUseScim
              teams={provisioningTeams}
              initial={{
                tokenPrefix: user.scimTokenPrefix,
                tokenCreatedAt: user.scimTokenCreatedAt?.toISOString() ?? null,
                teamId: user.scimTeamId,
                baseUrl: "/api/scim/v2",
              }}
            />
          ) : null}
        </SettingsGroup>
      ) : null}

      {lockedFeatures.length ? (
        <section className="rounded-xl border border-dashed border-[#AFC7FF] bg-[#F8FBFF] p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white text-[#315CF6]">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold tracking-tight">
                  More with Standard
                </h2>
                <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                  {lockedFeatures.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              </div>
            </div>
            {IS_HOSTED ? (
              <Button asChild variant="outline" className="shrink-0">
                <Link href="/pricing#pricing">See plans</Link>
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      <SettingsGroup title="Privacy and security">
        <DataPrivacyCard
          initialBookingRetentionDays={user.bookingRetentionDays}
        />
        <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold tracking-tight">
                Recent security activity
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Sign-ins, account changes, bookings and API keys are logged here
                for quick review.
              </p>
            </div>
          </div>
          {showAuditFilters ? (
          <form
            action="/api/account/audit-logs/export"
            className="mt-5 grid gap-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-4 sm:grid-cols-2"
          >
            <label className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              From
              <input
                name="from"
                type="date"
                className="mt-2 h-10 w-full rounded-lg border border-[#DCE8FF] bg-white px-3 text-sm font-medium text-slate-950 outline-none transition focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              To
              <input
                name="to"
                type="date"
                className="mt-2 h-10 w-full rounded-lg border border-[#DCE8FF] bg-white px-3 text-sm font-medium text-slate-950 outline-none transition focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              Action contains
              <input
                name="action"
                placeholder="booking, team, webhook"
                className="mt-2 h-10 w-full rounded-lg border border-[#DCE8FF] bg-white px-3 text-sm font-medium text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              Actor email
              <input
                name="actorEmail"
                type="email"
                placeholder="admin@example.com"
                className="mt-2 h-10 w-full rounded-lg border border-[#DCE8FF] bg-white px-3 text-sm font-medium text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              Team
              <select
                name="teamId"
                className="mt-2 h-10 w-full rounded-lg border border-[#DCE8FF] bg-white px-3 text-sm font-medium text-slate-950 outline-none transition focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
                defaultValue=""
              >
                <option value="">All teams</option>
                {provisioningTeams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              Format
              <select
                name="format"
                className="mt-2 h-10 w-full rounded-lg border border-[#DCE8FF] bg-white px-3 text-sm font-medium text-slate-950 outline-none transition focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
                defaultValue="csv"
              >
                <option value="csv">CSV</option>
                <option value="json">JSON</option>
              </select>
            </label>
            <label className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              Target type
              <input
                name="targetType"
                placeholder="booking, team, api_key"
                className="mt-2 h-10 w-full rounded-lg border border-[#DCE8FF] bg-white px-3 text-sm font-medium text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              Row limit
              <input
                name="limit"
                type="number"
                min={1}
                max={25000}
                defaultValue={5000}
                className="mt-2 h-10 w-full rounded-lg border border-[#DCE8FF] bg-white px-3 text-sm font-medium text-slate-950 outline-none transition focus:border-[#315CF6] focus:ring-2 focus:ring-[#315CF6]/15"
              />
            </label>
            <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-5 text-muted-foreground">
                Export includes account, team, booking, API, webhook, SSO, SCIM,
                and privacy events you are allowed to view.
              </p>
              <Button type="submit" variant="outline" size="sm">
                Export audit log
              </Button>
            </div>
          </form>
          ) : (
            <form
              action="/api/account/audit-logs/export"
              className="mt-4 flex items-center justify-between gap-3"
            >
              <p className="text-xs leading-5 text-muted-foreground">
                Download your full activity history as a CSV file.
              </p>
              <input type="hidden" name="format" value="csv" />
              <Button type="submit" variant="outline" size="sm">
                Export activity
              </Button>
            </form>
          )}
          <div className="mt-5 overflow-hidden rounded-lg border border-[#DCE8FF]">
            {auditLogs.length ? (
              <div className="divide-y divide-[#DCE8FF]">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col gap-1 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-950">
                        {formatAuditAction(log.action)}
                      </p>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {[
                          log.team?.name ? `Team: ${log.team.name}` : null,
                          log.actor
                            ? `By ${log.actor.name ?? log.actor.username}`
                            : null,
                          auditMetadataSummary(log.metadata),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <time className="shrink-0 text-xs font-medium text-muted-foreground">
                      {log.createdAt.toLocaleString()}
                    </time>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-[#F8FBFF] px-4 py-8 text-center text-sm text-muted-foreground">
                Security activity will appear here as your workspace changes.
              </div>
            )}
          </div>
        </section>
      </SettingsGroup>
    </div>
  );
}

function SettingsGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-5">
      <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
        {title}
      </h2>
      {children}
    </div>
  );
}

function formatAuditAction(action: string) {
  const labels: Record<string, string> = {
    "api_key.created": "API key created",
    "api_key.revoked": "API key revoked",
    "account.data.exported": "Account data exported",
    "account.deletion.requested": "Account deletion requested",
    "booking.cancelled": "Booking cancelled",
    "booking.created": "Booking created",
    "booking.rescheduled": "Booking rescheduled",
    "branding.logo.updated": "Company logo updated",
    "branding.email_signature.updated": "Email signature updated",
    "profile.updated": "Profile updated",
    "sso.configuration.removed": "SSO configuration removed",
    "sso.configuration.updated": "SSO configuration updated",
    "sso.state.updated": "SSO state updated",
    "scim.invite.created": "SCIM invite created",
    "scim.token.created": "SCIM token created",
    "scim.token.revoked": "SCIM token revoked",
    "scim.user.provisioned": "SCIM user provisioned",
    "team.member.added": "Team member added",
    "team.member.removed": "Team member removed",
    "team.member.role.updated": "Team member role updated",
    "team.member.settings.updated": "Team member settings updated",
    "team.invite.accepted": "Team invite accepted",
    "team.invite.sent": "Team invite sent",
    "team_booking.created": "Team booking created",
    "webhook.created": "Webhook created",
    "webhook.disabled": "Webhook disabled",
  };
  return labels[action] ?? action.replaceAll(".", " ");
}

function NotificationDeliveryHistory({
  deliveries,
}: {
  deliveries: Array<{
    id: string;
    type:
      | "EMAIL_REMINDER"
      | "SMS_REMINDER"
      | "HOST_EMAIL_REMINDER"
      | "EMAIL_FOLLOW_UP";
    status: "SENT" | "FAILED" | "SKIPPED";
    sentAt: Date | null;
    createdAt: Date;
    error: string | null;
    workflowRule: { offsetMinutes: number };
    booking: {
      guestName: string;
      guestEmail: string;
      startTime: Date;
      eventType: { title: string } | null;
      teamEventType: { title: string } | null;
    };
  }>;
}) {
  return (
    <section className="mt-5 rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
          <BellRing className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold tracking-tight">
            Reminder delivery history
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Recent reminder, SMS, and follow-up delivery attempts for your
            bookings.
          </p>
        </div>
      </div>
      <div className="mt-5 overflow-hidden rounded-lg border border-[#DCE8FF]">
        {deliveries.length ? (
          <div className="divide-y divide-[#DCE8FF]">
            {deliveries.map((delivery) => (
              <div
                key={delivery.id}
                className="grid gap-2 bg-white px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto]"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-950">
                    {delivery.booking.eventType?.title ??
                      delivery.booking.teamEventType?.title ??
                      "Meeting"}
                  </p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {delivery.booking.guestName} · {delivery.booking.guestEmail}
                  </p>
                  {delivery.error ? (
                    <p className="mt-1 line-clamp-2 text-xs text-amber-700">
                      {delivery.error}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <span className={deliveryStatusClass(delivery.status)}>
                    {delivery.status.toLowerCase()}
                  </span>
                  <span className="rounded-md bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#315CF6]">
                    {deliveryLabel(delivery.type, delivery.workflowRule.offsetMinutes)}
                  </span>
                  <time className="text-xs text-muted-foreground">
                    {(delivery.sentAt ?? delivery.createdAt).toLocaleString()}
                  </time>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-[#F8FBFF] px-4 py-8 text-center text-sm text-muted-foreground">
            Delivery attempts will appear here after reminders run.
          </div>
        )}
      </div>
    </section>
  );
}

function deliveryStatusClass(status: "SENT" | "FAILED" | "SKIPPED") {
  if (status === "SENT") {
    return "rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-emerald-700";
  }
  if (status === "FAILED") {
    return "rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-rose-700";
  }
  return "rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-700";
}

function deliveryLabel(
  type:
    | "EMAIL_REMINDER"
    | "SMS_REMINDER"
    | "HOST_EMAIL_REMINDER"
    | "EMAIL_FOLLOW_UP",
  offsetMinutes: number,
) {
  const unit =
    offsetMinutes % (24 * 60) === 0
      ? `${offsetMinutes / (24 * 60)}d`
      : offsetMinutes % 60 === 0
        ? `${offsetMinutes / 60}h`
        : `${offsetMinutes}m`;
  if (type === "SMS_REMINDER") return `SMS ${unit} before`;
  if (type === "HOST_EMAIL_REMINDER") return `Host ${unit} before`;
  if (type === "EMAIL_FOLLOW_UP") return `Email ${unit} after`;
  return `Email ${unit} before`;
}

function auditMetadataSummary(metadata: Prisma.JsonValue) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }

  const record = metadata as Record<string, Prisma.JsonValue>;
  const parts = [
    typeof record.eventTitle === "string" ? record.eventTitle : null,
    typeof record.role === "string" ? `Role: ${record.role}` : null,
    typeof record.emailDomain === "string" ? record.emailDomain : null,
    typeof record.guestEmailDomain === "string"
      ? record.guestEmailDomain
      : null,
    typeof record.keyPrefix === "string" ? record.keyPrefix : null,
  ].filter(Boolean);

  return parts.length ? parts.join(" · ") : null;
}
