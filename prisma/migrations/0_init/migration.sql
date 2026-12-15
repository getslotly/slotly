-- Baseline schema for Slotly. Generated from prisma/schema.prisma with:
--   prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "WebhookEventType" AS ENUM ('BOOKING_CREATED', 'BOOKING_APPROVED', 'BOOKING_DECLINED', 'BOOKING_PAYMENT_REQUESTED', 'BOOKING_PAID', 'BOOKING_CANCELLED', 'BOOKING_RESCHEDULED', 'BOOKING_NO_SHOW');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN', 'SUPER_ADMIN');

-- CreateEnum
CREATE TYPE "UserPlan" AS ENUM ('FREE', 'PRO', 'TEAM');

-- CreateEnum
CREATE TYPE "TeamRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "TeamSchedulingMode" AS ENUM ('ROUND_ROBIN', 'COLLECTIVE');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('IDEAL', 'BACKUP');

-- CreateEnum
CREATE TYPE "EventLocationType" AS ENUM ('NONE', 'GOOGLE_MEET', 'ZOOM', 'PHONE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'AWAITING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'RESCHEDULED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "BookingPaymentStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'PAID', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "CustomQuestionType" AS ENUM ('TEXT', 'TEXTAREA', 'EMAIL', 'PHONE', 'URL', 'FILE', 'SELECT');

-- CreateEnum
CREATE TYPE "WorkflowRuleType" AS ENUM ('EMAIL_REMINDER', 'SMS_REMINDER', 'HOST_EMAIL_REMINDER', 'EMAIL_FOLLOW_UP');

-- CreateEnum
CREATE TYPE "NotificationDeliveryType" AS ENUM ('EMAIL_REMINDER', 'SMS_REMINDER', 'HOST_EMAIL_REMINDER', 'EMAIL_FOLLOW_UP');

-- CreateEnum
CREATE TYPE "NotificationDeliveryStatus" AS ENUM ('SENT', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "MeetingPollStatus" AS ENUM ('OPEN', 'CLOSED', 'FINALIZED');

-- CreateEnum
CREATE TYPE "OneOffLinkStatus" AS ENUM ('ACTIVE', 'DISABLED', 'EXHAUSTED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "username" TEXT NOT NULL,
    "image" TEXT,
    "companyLogoUrl" TEXT,
    "emailSignature" TEXT,
    "confirmationEmailIntro" TEXT,
    "reminderEmailIntro" TEXT,
    "customDomain" TEXT,
    "customDomainStatus" TEXT NOT NULL DEFAULT 'NOT_CONFIGURED',
    "customDomainVerificationToken" TEXT,
    "customDomainVerifiedAt" TIMESTAMP(3),
    "ssoDomain" TEXT,
    "ssoProviderName" TEXT,
    "ssoEntityId" TEXT,
    "ssoSignOnUrl" TEXT,
    "ssoCertificate" TEXT,
    "ssoEnabled" BOOLEAN NOT NULL DEFAULT false,
    "ssoEnforced" BOOLEAN NOT NULL DEFAULT false,
    "ssoConfiguredAt" TIMESTAMP(3),
    "scimTokenHash" TEXT,
    "scimTokenPrefix" TEXT,
    "scimTokenCreatedAt" TIMESTAMP(3),
    "scimTeamId" TEXT,
    "inviteeEmailNotificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "inviteeSmsNotificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "hostBookingEmailsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "bookingRetentionDays" INTEGER,
    "calendarFeedToken" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "plan" "UserPlan" NOT NULL DEFAULT 'FREE',
    "stripeCustomerId" TEXT,
    "stripeConnectAccountId" TEXT,
    "stripeChargesEnabled" BOOLEAN NOT NULL DEFAULT false,
    "stripePayoutsEnabled" BOOLEAN NOT NULL DEFAULT false,
    "stripeConnectOnboardedAt" TIMESTAMP(3),
    "onboardingTourCompletedAt" TIMESTAMP(3),
    "onboardingChecklistCompletedAt" TIMESTAMP(3),
    "notificationsLastReadAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mobile_push_tokens" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "deviceName" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mobile_push_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_keys" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_notifications" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limit_counters" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "resetAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rate_limit_counters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_usage_logs" (
    "id" TEXT NOT NULL,
    "apiKeyId" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_usage_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_endpoints" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "events" "WebhookEventType"[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webhook_endpoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_deliveries" (
    "id" TEXT NOT NULL,
    "endpointId" TEXT NOT NULL,
    "eventType" "WebhookEventType" NOT NULL,
    "payload" JSONB NOT NULL,
    "success" BOOLEAN NOT NULL DEFAULT false,
    "statusCode" INTEGER,
    "responseBody" TEXT,
    "error" TEXT,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "parentDeliveryId" TEXT,
    "nextAttemptAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contacts" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "company" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "stripeSubscriptionId" TEXT NOT NULL,
    "stripePriceId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "currentPeriodEnd" TIMESTAMP(3),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "ownerId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "managed_event_templates" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdById" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "slug" TEXT NOT NULL,
    "duration" INTEGER NOT NULL,
    "bufferMins" INTEGER NOT NULL DEFAULT 0,
    "minNoticeMins" INTEGER NOT NULL DEFAULT 60,
    "bookingWindowDays" INTEGER NOT NULL DEFAULT 60,
    "cancelNoticeMins" INTEGER NOT NULL DEFAULT 0,
    "rescheduleNoticeMins" INTEGER NOT NULL DEFAULT 0,
    "slotIntervalMins" INTEGER NOT NULL DEFAULT 15,
    "locationType" "EventLocationType" NOT NULL DEFAULT 'NONE',
    "locationDetails" TEXT,
    "bookingPageAccent" TEXT,
    "requiresApproval" BOOLEAN NOT NULL DEFAULT false,
    "lockedFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "managed_event_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "ownerId" UUID NOT NULL,
    "organizationId" TEXT,
    "shareCalendarWithOrganization" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "userId" UUID,
    "actorId" UUID,
    "teamId" TEXT,
    "action" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_invites" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "TeamRole" NOT NULL DEFAULT 'MEMBER',
    "token" TEXT NOT NULL,
    "inviterId" UUID NOT NULL,
    "invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),

    CONSTRAINT "team_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_memberships" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "role" "TeamRole" NOT NULL DEFAULT 'MEMBER',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "schedulingEnabled" BOOLEAN NOT NULL DEFAULT true,
    "bookingWeight" INTEGER NOT NULL DEFAULT 1,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deactivatedAt" TIMESTAMP(3),

    CONSTRAINT "team_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_event_types" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "slug" TEXT NOT NULL,
    "duration" INTEGER NOT NULL,
    "bufferMins" INTEGER NOT NULL DEFAULT 0,
    "minNoticeMins" INTEGER NOT NULL DEFAULT 60,
    "bookingWindowDays" INTEGER NOT NULL DEFAULT 60,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "slotIntervalMins" INTEGER NOT NULL DEFAULT 15,
    "locationType" "EventLocationType" NOT NULL DEFAULT 'NONE',
    "locationDetails" TEXT,
    "schedulingMode" "TeamSchedulingMode" NOT NULL DEFAULT 'ROUND_ROBIN',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_event_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_event_hosts" (
    "id" TEXT NOT NULL,
    "teamEventTypeId" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_event_hosts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_calendar_events" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "googleEventId" TEXT,
    "outlookEventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_calendar_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "availability" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startTime" INTEGER NOT NULL,
    "endTime" INTEGER NOT NULL,
    "priority" "Priority" NOT NULL DEFAULT 'IDEAL',
    "activeFrom" DATE,
    "activeUntil" DATE,

    CONSTRAINT "availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "date_overrides" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "unavailable" BOOLEAN NOT NULL DEFAULT true,
    "startTime" INTEGER,
    "endTime" INTEGER,
    "priority" "Priority" NOT NULL DEFAULT 'IDEAL',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "date_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_types" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "managedTemplateId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "slug" TEXT NOT NULL,
    "duration" INTEGER NOT NULL,
    "bufferMins" INTEGER NOT NULL DEFAULT 0,
    "minNoticeMins" INTEGER NOT NULL DEFAULT 60,
    "bookingWindowDays" INTEGER NOT NULL DEFAULT 60,
    "cancelNoticeMins" INTEGER NOT NULL DEFAULT 0,
    "rescheduleNoticeMins" INTEGER NOT NULL DEFAULT 0,
    "dailyBookingLimit" INTEGER,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "slotIntervalMins" INTEGER NOT NULL DEFAULT 15,
    "useCustomAvailability" BOOLEAN NOT NULL DEFAULT false,
    "locationType" "EventLocationType" NOT NULL DEFAULT 'NONE',
    "locationDetails" TEXT,
    "bookingPageHeadline" TEXT,
    "bookingPageIntro" TEXT,
    "bookingPageAccent" TEXT,
    "redirectAfterBookingUrl" TEXT,
    "confirmationEmailIntro" TEXT,
    "reminderEmailIntro" TEXT,
    "collectPayment" BOOLEAN NOT NULL DEFAULT false,
    "paymentAmountCents" INTEGER,
    "paymentCurrency" TEXT NOT NULL DEFAULT 'usd',
    "promoCode" TEXT,
    "promoPercentOff" INTEGER,
    "promoAmountOffCents" INTEGER,
    "requiresApproval" BOOLEAN NOT NULL DEFAULT false,
    "managedLockedFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_type_availability" (
    "id" TEXT NOT NULL,
    "eventTypeId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startTime" INTEGER NOT NULL,
    "endTime" INTEGER NOT NULL,
    "priority" "Priority" NOT NULL DEFAULT 'IDEAL',

    CONSTRAINT "event_type_availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_page_views" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "eventTypeId" TEXT NOT NULL,
    "referrer" TEXT,
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "utmTerm" TEXT,
    "utmContent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_page_views_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" TEXT NOT NULL,
    "eventTypeId" TEXT,
    "teamEventTypeId" TEXT,
    "assignedHostId" UUID,
    "guestName" TEXT NOT NULL,
    "guestEmail" TEXT NOT NULL,
    "guestPhone" TEXT,
    "additionalGuestEmails" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "guestTz" TEXT NOT NULL,
    "notes" TEXT,
    "customAnswers" JSONB NOT NULL DEFAULT '{}',
    "location" TEXT,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "cancelToken" TEXT NOT NULL,
    "rescheduleToken" TEXT NOT NULL,
    "approvalToken" TEXT NOT NULL,
    "googleEventId" TEXT,
    "outlookEventId" TEXT,
    "zoomMeetingId" TEXT,
    "paymentStatus" "BookingPaymentStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
    "stripeCheckoutSessionId" TEXT,
    "stripePaymentIntentId" TEXT,
    "amountPaidCents" INTEGER,
    "paymentCurrency" TEXT,
    "discountCode" TEXT,
    "discountAmountCents" INTEGER,
    "referrer" TEXT,
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "utmTerm" TEXT,
    "utmContent" TEXT,
    "cancellationReason" TEXT,
    "rescheduleReason" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_questions" (
    "id" TEXT NOT NULL,
    "eventTypeId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type" "CustomQuestionType" NOT NULL DEFAULT 'TEXT',
    "required" BOOLEAN NOT NULL DEFAULT false,
    "options" JSONB NOT NULL DEFAULT '[]',
    "showWhenQuestionPosition" INTEGER,
    "showWhenAnswer" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "custom_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_rules" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "eventTypeId" TEXT,
    "type" "WorkflowRuleType" NOT NULL,
    "offsetMinutes" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_deliveries" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "workflowRuleId" TEXT NOT NULL,
    "type" "NotificationDeliveryType" NOT NULL,
    "status" "NotificationDeliveryStatus" NOT NULL DEFAULT 'SENT',
    "sentAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "routing_forms" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "targetEventTypeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "questions" JSONB NOT NULL DEFAULT '[]',
    "routingRules" JSONB NOT NULL DEFAULT '[]',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "routing_forms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "routing_form_responses" (
    "id" TEXT NOT NULL,
    "routingFormId" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "targetEventTypeId" TEXT NOT NULL,
    "matchedRuleIndex" INTEGER,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "referrer" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "routing_form_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_polls" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "eventTypeId" TEXT NOT NULL,
    "finalizedBookingId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "publicToken" TEXT NOT NULL,
    "status" "MeetingPollStatus" NOT NULL DEFAULT 'OPEN',
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meeting_polls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_poll_options" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meeting_poll_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_poll_responses" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "inviteeName" TEXT NOT NULL,
    "inviteeEmail" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meeting_poll_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "one_off_links" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "eventTypeId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "maxUses" INTEGER NOT NULL DEFAULT 1,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "status" "OneOffLinkStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "one_off_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "google_calendar_connections" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "googleEmail" TEXT NOT NULL,
    "googleAccountId" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3) NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "primaryCalendarId" TEXT,
    "conflictCalendarIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastSyncedAt" TIMESTAMP(3),
    "syncEnabled" BOOLEAN NOT NULL DEFAULT true,
    "checkConflictsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "writeEventsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "google_calendar_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outlook_calendar_connections" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "microsoftEmail" TEXT NOT NULL,
    "microsoftTenantId" TEXT,
    "microsoftUserId" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3) NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "primaryCalendarId" TEXT,
    "conflictCalendarIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastSyncedAt" TIMESTAMP(3),
    "syncEnabled" BOOLEAN NOT NULL DEFAULT true,
    "checkConflictsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "writeEventsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outlook_calendar_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "zoom_connections" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "zoomUserId" TEXT NOT NULL,
    "zoomEmail" TEXT NOT NULL,
    "accountId" TEXT,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3) NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "zoom_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_MeetingPollResponseOptions" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_MeetingPollResponseOptions_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_customDomain_key" ON "users"("customDomain");

-- CreateIndex
CREATE UNIQUE INDEX "users_ssoDomain_key" ON "users"("ssoDomain");

-- CreateIndex
CREATE UNIQUE INDEX "users_scimTokenHash_key" ON "users"("scimTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "users_calendarFeedToken_key" ON "users"("calendarFeedToken");

-- CreateIndex
CREATE UNIQUE INDEX "users_stripeCustomerId_key" ON "users"("stripeCustomerId");

-- CreateIndex
CREATE UNIQUE INDEX "users_stripeConnectAccountId_key" ON "users"("stripeConnectAccountId");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- CreateIndex
CREATE INDEX "users_plan_idx" ON "users"("plan");

-- CreateIndex
CREATE UNIQUE INDEX "mobile_push_tokens_token_key" ON "mobile_push_tokens"("token");

-- CreateIndex
CREATE INDEX "mobile_push_tokens_userId_enabled_idx" ON "mobile_push_tokens"("userId", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "api_keys_keyHash_key" ON "api_keys"("keyHash");

-- CreateIndex
CREATE INDEX "api_keys_userId_idx" ON "api_keys"("userId");

-- CreateIndex
CREATE INDEX "api_keys_keyPrefix_idx" ON "api_keys"("keyPrefix");

-- CreateIndex
CREATE INDEX "user_notifications_userId_readAt_createdAt_idx" ON "user_notifications"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "user_notifications_sourceType_sourceId_idx" ON "user_notifications"("sourceType", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "user_notifications_userId_type_sourceId_key" ON "user_notifications"("userId", "type", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "rate_limit_counters_key_key" ON "rate_limit_counters"("key");

-- CreateIndex
CREATE INDEX "rate_limit_counters_resetAt_idx" ON "rate_limit_counters"("resetAt");

-- CreateIndex
CREATE INDEX "api_usage_logs_apiKeyId_createdAt_idx" ON "api_usage_logs"("apiKeyId", "createdAt");

-- CreateIndex
CREATE INDEX "api_usage_logs_userId_createdAt_idx" ON "api_usage_logs"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "api_usage_logs_path_idx" ON "api_usage_logs"("path");

-- CreateIndex
CREATE INDEX "webhook_endpoints_userId_idx" ON "webhook_endpoints"("userId");

-- CreateIndex
CREATE INDEX "webhook_endpoints_active_idx" ON "webhook_endpoints"("active");

-- CreateIndex
CREATE INDEX "webhook_deliveries_endpointId_createdAt_idx" ON "webhook_deliveries"("endpointId", "createdAt");

-- CreateIndex
CREATE INDEX "webhook_deliveries_eventType_idx" ON "webhook_deliveries"("eventType");

-- CreateIndex
CREATE INDEX "webhook_deliveries_nextAttemptAt_idx" ON "webhook_deliveries"("nextAttemptAt");

-- CreateIndex
CREATE INDEX "webhook_deliveries_parentDeliveryId_idx" ON "webhook_deliveries"("parentDeliveryId");

-- CreateIndex
CREATE INDEX "contacts_userId_idx" ON "contacts"("userId");

-- CreateIndex
CREATE INDEX "contacts_userId_name_idx" ON "contacts"("userId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "contacts_userId_email_key" ON "contacts"("userId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_userId_key" ON "subscriptions"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_stripeSubscriptionId_key" ON "subscriptions"("stripeSubscriptionId");

-- CreateIndex
CREATE INDEX "subscriptions_status_idx" ON "subscriptions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE INDEX "organizations_ownerId_idx" ON "organizations"("ownerId");

-- CreateIndex
CREATE INDEX "managed_event_templates_organizationId_idx" ON "managed_event_templates"("organizationId");

-- CreateIndex
CREATE INDEX "managed_event_templates_createdById_idx" ON "managed_event_templates"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "managed_event_templates_organizationId_slug_key" ON "managed_event_templates"("organizationId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "teams_slug_key" ON "teams"("slug");

-- CreateIndex
CREATE INDEX "teams_ownerId_idx" ON "teams"("ownerId");

-- CreateIndex
CREATE INDEX "teams_organizationId_idx" ON "teams"("organizationId");

-- CreateIndex
CREATE INDEX "audit_logs_userId_createdAt_idx" ON "audit_logs"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_actorId_createdAt_idx" ON "audit_logs"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_teamId_createdAt_idx" ON "audit_logs"("teamId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE UNIQUE INDEX "team_invites_token_key" ON "team_invites"("token");

-- CreateIndex
CREATE INDEX "team_memberships_userId_idx" ON "team_memberships"("userId");

-- CreateIndex
CREATE INDEX "team_memberships_teamId_active_idx" ON "team_memberships"("teamId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "team_memberships_teamId_userId_key" ON "team_memberships"("teamId", "userId");

-- CreateIndex
CREATE INDEX "team_event_types_teamId_idx" ON "team_event_types"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "team_event_types_teamId_slug_key" ON "team_event_types"("teamId", "slug");

-- CreateIndex
CREATE INDEX "team_event_hosts_userId_idx" ON "team_event_hosts"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "team_event_hosts_teamEventTypeId_userId_key" ON "team_event_hosts"("teamEventTypeId", "userId");

-- CreateIndex
CREATE INDEX "team_calendar_events_teamId_startTime_idx" ON "team_calendar_events"("teamId", "startTime");

-- CreateIndex
CREATE INDEX "team_calendar_events_userId_startTime_idx" ON "team_calendar_events"("userId", "startTime");

-- CreateIndex
CREATE INDEX "team_calendar_events_googleEventId_idx" ON "team_calendar_events"("googleEventId");

-- CreateIndex
CREATE INDEX "team_calendar_events_outlookEventId_idx" ON "team_calendar_events"("outlookEventId");

-- CreateIndex
CREATE INDEX "availability_userId_idx" ON "availability"("userId");

-- CreateIndex
CREATE INDEX "availability_userId_dayOfWeek_idx" ON "availability"("userId", "dayOfWeek");

-- CreateIndex
CREATE INDEX "availability_userId_activeFrom_activeUntil_idx" ON "availability"("userId", "activeFrom", "activeUntil");

-- CreateIndex
CREATE INDEX "date_overrides_userId_date_idx" ON "date_overrides"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "date_overrides_userId_date_key" ON "date_overrides"("userId", "date");

-- CreateIndex
CREATE INDEX "event_types_userId_idx" ON "event_types"("userId");

-- CreateIndex
CREATE INDEX "event_types_managedTemplateId_idx" ON "event_types"("managedTemplateId");

-- CreateIndex
CREATE UNIQUE INDEX "event_types_userId_slug_key" ON "event_types"("userId", "slug");

-- CreateIndex
CREATE INDEX "event_type_availability_eventTypeId_idx" ON "event_type_availability"("eventTypeId");

-- CreateIndex
CREATE INDEX "event_type_availability_eventTypeId_dayOfWeek_idx" ON "event_type_availability"("eventTypeId", "dayOfWeek");

-- CreateIndex
CREATE INDEX "booking_page_views_userId_createdAt_idx" ON "booking_page_views"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "booking_page_views_eventTypeId_createdAt_idx" ON "booking_page_views"("eventTypeId", "createdAt");

-- CreateIndex
CREATE INDEX "booking_page_views_userId_utmSource_createdAt_idx" ON "booking_page_views"("userId", "utmSource", "createdAt");

-- CreateIndex
CREATE INDEX "booking_page_views_userId_utmCampaign_createdAt_idx" ON "booking_page_views"("userId", "utmCampaign", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_cancelToken_key" ON "bookings"("cancelToken");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_rescheduleToken_key" ON "bookings"("rescheduleToken");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_approvalToken_key" ON "bookings"("approvalToken");

-- CreateIndex
CREATE INDEX "bookings_eventTypeId_startTime_idx" ON "bookings"("eventTypeId", "startTime");

-- CreateIndex
CREATE INDEX "bookings_teamEventTypeId_startTime_idx" ON "bookings"("teamEventTypeId", "startTime");

-- CreateIndex
CREATE INDEX "bookings_assignedHostId_startTime_idx" ON "bookings"("assignedHostId", "startTime");

-- CreateIndex
CREATE INDEX "bookings_startTime_idx" ON "bookings"("startTime");

-- CreateIndex
CREATE INDEX "custom_questions_eventTypeId_position_idx" ON "custom_questions"("eventTypeId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_rules_key_key" ON "workflow_rules"("key");

-- CreateIndex
CREATE INDEX "workflow_rules_userId_enabled_idx" ON "workflow_rules"("userId", "enabled");

-- CreateIndex
CREATE INDEX "workflow_rules_userId_type_idx" ON "workflow_rules"("userId", "type");

-- CreateIndex
CREATE INDEX "notification_deliveries_workflowRuleId_createdAt_idx" ON "notification_deliveries"("workflowRuleId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "notification_deliveries_bookingId_workflowRuleId_type_key" ON "notification_deliveries"("bookingId", "workflowRuleId", "type");

-- CreateIndex
CREATE INDEX "routing_forms_userId_idx" ON "routing_forms"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "routing_forms_userId_slug_key" ON "routing_forms"("userId", "slug");

-- CreateIndex
CREATE INDEX "routing_form_responses_routingFormId_createdAt_idx" ON "routing_form_responses"("routingFormId", "createdAt");

-- CreateIndex
CREATE INDEX "routing_form_responses_userId_createdAt_idx" ON "routing_form_responses"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "routing_form_responses_targetEventTypeId_createdAt_idx" ON "routing_form_responses"("targetEventTypeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "meeting_polls_finalizedBookingId_key" ON "meeting_polls"("finalizedBookingId");

-- CreateIndex
CREATE UNIQUE INDEX "meeting_polls_publicToken_key" ON "meeting_polls"("publicToken");

-- CreateIndex
CREATE INDEX "meeting_polls_userId_status_idx" ON "meeting_polls"("userId", "status");

-- CreateIndex
CREATE INDEX "meeting_polls_eventTypeId_idx" ON "meeting_polls"("eventTypeId");

-- CreateIndex
CREATE INDEX "meeting_poll_options_pollId_startTime_idx" ON "meeting_poll_options"("pollId", "startTime");

-- CreateIndex
CREATE INDEX "meeting_poll_responses_pollId_createdAt_idx" ON "meeting_poll_responses"("pollId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "meeting_poll_responses_pollId_inviteeEmail_key" ON "meeting_poll_responses"("pollId", "inviteeEmail");

-- CreateIndex
CREATE UNIQUE INDEX "one_off_links_token_key" ON "one_off_links"("token");

-- CreateIndex
CREATE INDEX "one_off_links_userId_status_idx" ON "one_off_links"("userId", "status");

-- CreateIndex
CREATE INDEX "one_off_links_eventTypeId_idx" ON "one_off_links"("eventTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "google_calendar_connections_userId_key" ON "google_calendar_connections"("userId");

-- CreateIndex
CREATE INDEX "google_calendar_connections_userId_idx" ON "google_calendar_connections"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "outlook_calendar_connections_userId_key" ON "outlook_calendar_connections"("userId");

-- CreateIndex
CREATE INDEX "outlook_calendar_connections_userId_idx" ON "outlook_calendar_connections"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "zoom_connections_userId_key" ON "zoom_connections"("userId");

-- CreateIndex
CREATE INDEX "zoom_connections_userId_idx" ON "zoom_connections"("userId");

-- CreateIndex
CREATE INDEX "_MeetingPollResponseOptions_B_index" ON "_MeetingPollResponseOptions"("B");

-- AddForeignKey
ALTER TABLE "mobile_push_tokens" ADD CONSTRAINT "mobile_push_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_usage_logs" ADD CONSTRAINT "api_usage_logs_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "api_keys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_usage_logs" ADD CONSTRAINT "api_usage_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_endpoints" ADD CONSTRAINT "webhook_endpoints_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_endpointId_fkey" FOREIGN KEY ("endpointId") REFERENCES "webhook_endpoints"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "managed_event_templates" ADD CONSTRAINT "managed_event_templates_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "managed_event_templates" ADD CONSTRAINT "managed_event_templates_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_invites" ADD CONSTRAINT "team_invites_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_invites" ADD CONSTRAINT "team_invites_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_memberships" ADD CONSTRAINT "team_memberships_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_memberships" ADD CONSTRAINT "team_memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_event_types" ADD CONSTRAINT "team_event_types_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_event_hosts" ADD CONSTRAINT "team_event_hosts_teamEventTypeId_fkey" FOREIGN KEY ("teamEventTypeId") REFERENCES "team_event_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_event_hosts" ADD CONSTRAINT "team_event_hosts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_calendar_events" ADD CONSTRAINT "team_calendar_events_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_calendar_events" ADD CONSTRAINT "team_calendar_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability" ADD CONSTRAINT "availability_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "date_overrides" ADD CONSTRAINT "date_overrides_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_types" ADD CONSTRAINT "event_types_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_types" ADD CONSTRAINT "event_types_managedTemplateId_fkey" FOREIGN KEY ("managedTemplateId") REFERENCES "managed_event_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_type_availability" ADD CONSTRAINT "event_type_availability_eventTypeId_fkey" FOREIGN KEY ("eventTypeId") REFERENCES "event_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_page_views" ADD CONSTRAINT "booking_page_views_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_page_views" ADD CONSTRAINT "booking_page_views_eventTypeId_fkey" FOREIGN KEY ("eventTypeId") REFERENCES "event_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_eventTypeId_fkey" FOREIGN KEY ("eventTypeId") REFERENCES "event_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_teamEventTypeId_fkey" FOREIGN KEY ("teamEventTypeId") REFERENCES "team_event_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_assignedHostId_fkey" FOREIGN KEY ("assignedHostId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_questions" ADD CONSTRAINT "custom_questions_eventTypeId_fkey" FOREIGN KEY ("eventTypeId") REFERENCES "event_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_rules" ADD CONSTRAINT "workflow_rules_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_rules" ADD CONSTRAINT "workflow_rules_eventTypeId_fkey" FOREIGN KEY ("eventTypeId") REFERENCES "event_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_workflowRuleId_fkey" FOREIGN KEY ("workflowRuleId") REFERENCES "workflow_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routing_forms" ADD CONSTRAINT "routing_forms_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routing_forms" ADD CONSTRAINT "routing_forms_targetEventTypeId_fkey" FOREIGN KEY ("targetEventTypeId") REFERENCES "event_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routing_form_responses" ADD CONSTRAINT "routing_form_responses_routingFormId_fkey" FOREIGN KEY ("routingFormId") REFERENCES "routing_forms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routing_form_responses" ADD CONSTRAINT "routing_form_responses_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routing_form_responses" ADD CONSTRAINT "routing_form_responses_targetEventTypeId_fkey" FOREIGN KEY ("targetEventTypeId") REFERENCES "event_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_polls" ADD CONSTRAINT "meeting_polls_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_polls" ADD CONSTRAINT "meeting_polls_eventTypeId_fkey" FOREIGN KEY ("eventTypeId") REFERENCES "event_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_polls" ADD CONSTRAINT "meeting_polls_finalizedBookingId_fkey" FOREIGN KEY ("finalizedBookingId") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_poll_options" ADD CONSTRAINT "meeting_poll_options_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "meeting_polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_poll_responses" ADD CONSTRAINT "meeting_poll_responses_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "meeting_polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "one_off_links" ADD CONSTRAINT "one_off_links_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "one_off_links" ADD CONSTRAINT "one_off_links_eventTypeId_fkey" FOREIGN KEY ("eventTypeId") REFERENCES "event_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "google_calendar_connections" ADD CONSTRAINT "google_calendar_connections_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outlook_calendar_connections" ADD CONSTRAINT "outlook_calendar_connections_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zoom_connections" ADD CONSTRAINT "zoom_connections_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_MeetingPollResponseOptions" ADD CONSTRAINT "_MeetingPollResponseOptions_A_fkey" FOREIGN KEY ("A") REFERENCES "meeting_poll_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_MeetingPollResponseOptions" ADD CONSTRAINT "_MeetingPollResponseOptions_B_fkey" FOREIGN KEY ("B") REFERENCES "meeting_poll_responses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

