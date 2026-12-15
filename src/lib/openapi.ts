// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { MARKETING_URL } from "@/lib/urls";

const errorResponse = {
  description: "Error response",
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: { error: { type: "string" } },
        required: ["error"],
      },
    },
  },
};

const bearerAuth = [{ bearerAuth: [] }];

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Slotly API",
    version: "1.0.0",
    summary: "Scheduling, bookings, teams, contacts, SCIM, and webhooks.",
    description:
      "Use Slotly API keys from Dashboard > Developer for host API endpoints. Public booking endpoints are rate-limited and do not require API keys.",
  },
  servers: [{ url: MARKETING_URL }],
  security: bearerAuth,
  tags: [
    { name: "Public booking" },
    { name: "Account" },
    { name: "Analytics" },
    { name: "Availability" },
    { name: "Event types" },
    { name: "Bookings" },
    { name: "People" },
    { name: "Meeting polls" },
    { name: "One-off links" },
    { name: "Routing forms" },
    { name: "Teams" },
    { name: "SCIM" },
    { name: "Webhooks" },
  ],
  paths: {
    "/api/slots/week": {
      get: {
        tags: ["Public booking"],
        security: [],
        summary: "List weekly slots for a public event type",
        parameters: [
          queryParam("username", true),
          queryParam("slug", true),
          queryParam("weekStart", true),
          queryParam("ranked", false),
        ],
        responses: okArray("Weekly slots"),
      },
    },
    "/api/bookings": {
      post: {
        tags: ["Public booking"],
        security: [],
        summary: "Create a public booking",
        requestBody: jsonBody({
          type: "object",
          required: ["username", "slug", "startTime", "guestName", "guestEmail", "guestTz"],
          properties: {
            username: { type: "string" },
            slug: { type: "string" },
            startTime: { type: "string", format: "date-time" },
            guestName: { type: "string" },
            guestEmail: { type: "string", format: "email" },
            additionalGuestEmails: {
              type: "array",
              items: { type: "string", format: "email" },
              maxItems: 10,
            },
            guestTz: { type: "string", example: "America/Chicago" },
            notes: { type: "string" },
            customAnswers: { type: "object", additionalProperties: true },
            referrer: { type: "string" },
            utmSource: { type: "string" },
            utmMedium: { type: "string" },
            utmCampaign: { type: "string" },
            utmTerm: { type: "string" },
            utmContent: { type: "string" },
          },
        }),
        responses: createdObject("Booking created"),
      },
    },
    "/api/team-slots/week": {
      get: {
        tags: ["Public booking"],
        security: [],
        summary: "List weekly slots for a team event type",
        parameters: [
          queryParam("teamSlug", true),
          queryParam("eventSlug", true),
          queryParam("weekStart", true),
          queryParam("ranked", false),
        ],
        responses: okArray("Team weekly slots"),
      },
    },
    "/api/team-bookings": {
      post: {
        tags: ["Public booking"],
        security: [],
        summary: "Create a public team booking",
        requestBody: jsonBody({
          type: "object",
          required: ["teamSlug", "eventSlug", "startTime", "guestName", "guestEmail", "guestTz"],
          properties: {
            teamSlug: { type: "string" },
            eventSlug: { type: "string" },
            startTime: { type: "string", format: "date-time" },
            guestName: { type: "string" },
            guestEmail: { type: "string", format: "email" },
            additionalGuestEmails: {
              type: "array",
              items: { type: "string", format: "email" },
              maxItems: 10,
            },
            guestTz: { type: "string" },
            notes: { type: "string" },
            referrer: { type: "string" },
            utmSource: { type: "string" },
            utmMedium: { type: "string" },
            utmCampaign: { type: "string" },
            utmTerm: { type: "string" },
            utmContent: { type: "string" },
          },
        }),
        responses: createdObject("Team booking created"),
      },
    },
    "/api/v1/event-types": {
      get: {
        tags: ["Event types"],
        summary: "List event types",
        parameters: [
          queryParam("active", false),
          queryParam("limit", false, "integer"),
          queryParam("cursor", false),
        ],
        responses: paginatedResponse("Event types"),
      },
      post: {
        tags: ["Event types"],
        summary: "Create an event type",
        requestBody: jsonBody({ $ref: "#/components/schemas/EventTypeWrite" }),
        responses: createdObject("Event type created"),
      },
    },
    "/api/v1/event-types/{id}": {
      get: {
        tags: ["Event types"],
        summary: "Get an event type",
        parameters: [pathParam("id")],
        responses: okObject("Event type"),
      },
      patch: {
        tags: ["Event types"],
        summary: "Update an event type",
        parameters: [pathParam("id")],
        requestBody: jsonBody({ $ref: "#/components/schemas/EventTypeWrite" }),
        responses: okObject("Event type updated"),
      },
      delete: {
        tags: ["Event types"],
        summary: "Delete an event type",
        parameters: [pathParam("id")],
        responses: noContent(),
      },
    },
    "/api/v1/event-types/{id}/duplicate": {
      post: {
        tags: ["Event types"],
        summary: "Duplicate an event type",
        parameters: [pathParam("id")],
        requestBody: jsonBody({
          type: "object",
          properties: {
            title: { type: "string" },
          },
        }),
        responses: createdObject("Event type duplicated"),
      },
    },
    "/api/v1/me": {
      get: {
        tags: ["Account"],
        summary: "Read API key identity",
        responses: okObject("Authenticated API user"),
      },
    },
    "/api/v1/analytics": {
      get: {
        tags: ["Analytics"],
        summary: "Get host booking analytics",
        parameters: [
          queryParam("days", false, "integer"),
          queryParam("from", false),
          queryParam("to", false),
        ],
        responses: okObject("Host analytics"),
      },
    },
    "/api/v1/analytics/export": {
      get: {
        tags: ["Analytics"],
        summary: "Export host analytics as CSV",
        parameters: [
          queryParam("days", false, "integer"),
          queryParam("from", false),
          queryParam("to", false),
        ],
        responses: {
          200: {
            description: "CSV analytics report",
            content: {
              "text/csv": {
                schema: { type: "string" },
              },
            },
          },
          400: errorResponse,
          401: errorResponse,
          402: errorResponse,
          429: errorResponse,
        },
      },
    },
    "/api/v1/availability": {
      get: {
        tags: ["Availability"],
        summary: "Get weekly availability and date overrides",
        responses: okObject("Availability"),
      },
      put: {
        tags: ["Availability"],
        summary: "Replace weekly availability and date overrides",
        requestBody: jsonBody({ $ref: "#/components/schemas/AvailabilityWrite" }),
        responses: okObject("Availability updated"),
      },
    },
    "/api/v1/bookings": {
      get: {
        tags: ["Bookings"],
        summary: "List bookings",
        parameters: [
          queryParam("status", false),
          queryParam("limit", false, "integer"),
          queryParam("cursor", false),
        ],
        responses: paginatedResponse("Bookings"),
      },
      post: {
        tags: ["Bookings"],
        summary: "Create a booking",
        requestBody: jsonBody({ $ref: "#/components/schemas/BookingCreate" }),
        responses: createdObject("Booking created"),
      },
    },
    "/api/v1/bookings/{id}": {
      delete: {
        tags: ["Bookings"],
        summary: "Cancel a booking",
        parameters: [pathParam("id")],
        responses: okObject("Booking cancelled"),
      },
    },
    "/api/v1/bookings/{id}/approval": {
      post: {
        tags: ["Bookings"],
        summary: "Approve or decline a pending booking request",
        parameters: [pathParam("id")],
        requestBody: jsonBody({
          type: "object",
          required: ["action"],
          properties: {
            action: { type: "string", enum: ["approve", "decline"] },
            reason: { type: "string" },
          },
        }),
        responses: okObject("Approval resolved"),
      },
    },
    "/api/v1/people": {
      get: {
        tags: ["People"],
        summary: "List contacts",
        parameters: [
          queryParam("q", false),
          queryParam("limit", false, "integer"),
          queryParam("cursor", false),
        ],
        responses: paginatedResponse("Contacts"),
      },
      post: {
        tags: ["People"],
        summary: "Create a contact",
        requestBody: jsonBody({ $ref: "#/components/schemas/ContactWrite" }),
        responses: createdObject("Contact created"),
      },
    },
    "/api/v1/people/{id}": {
      get: {
        tags: ["People"],
        summary: "Get a contact",
        parameters: [pathParam("id")],
        responses: okObject("Contact"),
      },
      patch: {
        tags: ["People"],
        summary: "Update a contact",
        parameters: [pathParam("id")],
        requestBody: jsonBody({ $ref: "#/components/schemas/ContactWrite" }),
        responses: okObject("Contact updated"),
      },
      delete: {
        tags: ["People"],
        summary: "Delete a contact",
        parameters: [pathParam("id")],
        responses: noContent(),
      },
    },
    "/api/v1/meeting-polls": {
      get: {
        tags: ["Meeting polls"],
        summary: "List meeting polls",
        parameters: [queryParam("limit", false, "integer"), queryParam("cursor", false)],
        responses: paginatedResponse("Meeting polls"),
      },
      post: {
        tags: ["Meeting polls"],
        summary: "Create a meeting poll",
        requestBody: jsonBody({ $ref: "#/components/schemas/MeetingPollWrite" }),
        responses: createdObject("Meeting poll created"),
      },
    },
    "/api/v1/meeting-polls/{id}": {
      get: {
        tags: ["Meeting polls"],
        summary: "Get a meeting poll",
        parameters: [pathParam("id")],
        responses: okObject("Meeting poll"),
      },
      patch: {
        tags: ["Meeting polls"],
        summary: "Update a meeting poll",
        parameters: [pathParam("id")],
        requestBody: jsonBody({ $ref: "#/components/schemas/MeetingPollWrite" }),
        responses: okObject("Meeting poll updated"),
      },
      delete: {
        tags: ["Meeting polls"],
        summary: "Delete a meeting poll",
        parameters: [pathParam("id")],
        responses: noContent(),
      },
    },
    "/api/v1/meeting-polls/{id}/finalize": {
      post: {
        tags: ["Meeting polls"],
        summary: "Finalize a poll option into a booking",
        parameters: [pathParam("id")],
        requestBody: jsonBody({
          type: "object",
          required: ["optionId"],
          properties: { optionId: { type: "string" } },
        }),
        responses: okObject("Poll finalized"),
      },
    },
    "/api/v1/one-off-links": {
      get: {
        tags: ["One-off links"],
        summary: "List one-off booking links",
        parameters: [queryParam("limit", false, "integer"), queryParam("cursor", false)],
        responses: paginatedResponse("One-off links"),
      },
      post: {
        tags: ["One-off links"],
        summary: "Create a one-off booking link",
        requestBody: jsonBody({ $ref: "#/components/schemas/OneOffLinkWrite" }),
        responses: createdObject("One-off link created"),
      },
    },
    "/api/v1/one-off-links/{id}": {
      get: {
        tags: ["One-off links"],
        summary: "Get a one-off booking link",
        parameters: [pathParam("id")],
        responses: okObject("One-off link"),
      },
      patch: {
        tags: ["One-off links"],
        summary: "Update a one-off booking link",
        parameters: [pathParam("id")],
        requestBody: jsonBody({ $ref: "#/components/schemas/OneOffLinkWrite" }),
        responses: okObject("One-off link updated"),
      },
      delete: {
        tags: ["One-off links"],
        summary: "Delete a one-off booking link",
        parameters: [pathParam("id")],
        responses: noContent(),
      },
    },
    "/api/v1/routing-forms": {
      get: {
        tags: ["Routing forms"],
        summary: "List routing forms",
        parameters: [queryParam("limit", false, "integer"), queryParam("cursor", false)],
        responses: paginatedResponse("Routing forms"),
      },
      post: {
        tags: ["Routing forms"],
        summary: "Create a routing form",
        requestBody: jsonBody({ $ref: "#/components/schemas/RoutingFormWrite" }),
        responses: createdObject("Routing form created"),
      },
    },
    "/api/v1/routing-forms/{id}": {
      get: {
        tags: ["Routing forms"],
        summary: "Get a routing form",
        parameters: [pathParam("id")],
        responses: okObject("Routing form"),
      },
      patch: {
        tags: ["Routing forms"],
        summary: "Update a routing form",
        parameters: [pathParam("id")],
        requestBody: jsonBody({ $ref: "#/components/schemas/RoutingFormWrite" }),
        responses: okObject("Routing form updated"),
      },
      delete: {
        tags: ["Routing forms"],
        summary: "Delete a routing form",
        parameters: [pathParam("id")],
        responses: noContent(),
      },
    },
    "/api/v1/teams": {
      get: {
        tags: ["Teams"],
        summary: "List teams",
        parameters: [queryParam("limit", false, "integer"), queryParam("cursor", false)],
        responses: paginatedResponse("Teams"),
      },
      post: {
        tags: ["Teams"],
        summary: "Create a team",
        requestBody: jsonBody({
          type: "object",
          required: ["name"],
          properties: { name: { type: "string" }, slug: { type: "string" } },
        }),
        responses: createdObject("Team created"),
      },
    },
    "/api/v1/teams/{id}": {
      get: {
        tags: ["Teams"],
        summary: "Get a team",
        parameters: [pathParam("id")],
        responses: okObject("Team"),
      },
      patch: {
        tags: ["Teams"],
        summary: "Update a team",
        parameters: [pathParam("id")],
        requestBody: jsonBody({
          type: "object",
          properties: { name: { type: "string" }, slug: { type: "string" } },
        }),
        responses: okObject("Team updated"),
      },
      delete: {
        tags: ["Teams"],
        summary: "Delete a team",
        parameters: [pathParam("id")],
        responses: noContent(),
      },
    },
    "/api/v1/teams/{id}/analytics": {
      get: {
        tags: ["Teams", "Analytics"],
        summary: "Get team analytics",
        parameters: [
          pathParam("id"),
          queryParam("days", false, "integer"),
          queryParam("from", false),
          queryParam("to", false),
        ],
        responses: okObject("Team analytics"),
      },
    },
    "/api/v1/teams/{id}/analytics/export": {
      get: {
        tags: ["Teams", "Analytics"],
        summary: "Export team analytics as CSV",
        parameters: [
          pathParam("id"),
          queryParam("days", false, "integer"),
          queryParam("from", false),
          queryParam("to", false),
        ],
        responses: {
          200: {
            description: "CSV team analytics report",
            content: {
              "text/csv": {
                schema: { type: "string" },
              },
            },
          },
          400: errorResponse,
          401: errorResponse,
          402: errorResponse,
          404: errorResponse,
          429: errorResponse,
        },
      },
    },
    "/api/v1/teams/{id}/event-types": {
      get: {
        tags: ["Teams"],
        summary: "List team event types",
        parameters: [pathParam("id")],
        responses: okArray("Team event types"),
      },
      post: {
        tags: ["Teams"],
        summary: "Create a team event type",
        parameters: [pathParam("id")],
        requestBody: jsonBody({ $ref: "#/components/schemas/TeamEventTypeWrite" }),
        responses: createdObject("Team event type created"),
      },
      patch: {
        tags: ["Teams"],
        summary: "Update a team event type",
        parameters: [pathParam("id")],
        requestBody: jsonBody({ $ref: "#/components/schemas/TeamEventTypePatch" }),
        responses: okObject("Team event type updated"),
      },
      delete: {
        tags: ["Teams"],
        summary: "Delete a team event type",
        parameters: [pathParam("id"), queryParam("eventTypeId", true)],
        responses: noContent(),
      },
    },
    "/api/v1/teams/{id}/members": {
      get: {
        tags: ["Teams"],
        summary: "List team members",
        parameters: [pathParam("id")],
        responses: okArray("Team members"),
      },
      post: {
        tags: ["Teams"],
        summary: "Add or invite a team member",
        parameters: [pathParam("id")],
        requestBody: jsonBody({ $ref: "#/components/schemas/TeamMemberWrite" }),
        responses: createdObject("Team member added or invited"),
      },
      patch: {
        tags: ["Teams"],
        summary: "Update a team member",
        parameters: [pathParam("id")],
        requestBody: jsonBody({ $ref: "#/components/schemas/TeamMemberPatch" }),
        responses: okObject("Team member updated"),
      },
      delete: {
        tags: ["Teams"],
        summary: "Remove a team member",
        parameters: [pathParam("id"), queryParam("userId", true)],
        responses: noContent(),
      },
    },
    "/api/v1/teams/{id}/calendar-events": {
      get: {
        tags: ["Teams"],
        summary: "List team master-calendar events",
        parameters: [
          pathParam("id"),
          queryParam("start", false, "string", "date-time"),
          queryParam("end", false, "string", "date-time"),
          queryParam("userId", false),
        ],
        responses: okArray("Team calendar events"),
      },
      post: {
        tags: ["Teams"],
        summary: "Create a team master-calendar event",
        parameters: [pathParam("id")],
        requestBody: jsonBody({ $ref: "#/components/schemas/TeamCalendarEventWrite" }),
        responses: createdObject("Team calendar event created"),
      },
    },
    "/api/v1/teams/{id}/calendar-events/{eventId}": {
      get: {
        tags: ["Teams"],
        summary: "Get a team master-calendar event",
        parameters: [pathParam("id"), pathParam("eventId")],
        responses: okObject("Team calendar event"),
      },
      patch: {
        tags: ["Teams"],
        summary: "Update a team master-calendar event",
        parameters: [pathParam("id"), pathParam("eventId")],
        requestBody: jsonBody({ $ref: "#/components/schemas/TeamCalendarEventWrite" }),
        responses: okObject("Team calendar event updated"),
      },
      delete: {
        tags: ["Teams"],
        summary: "Delete a team master-calendar event",
        parameters: [pathParam("id"), pathParam("eventId")],
        responses: noContent(),
      },
    },
    "/api/teams/{id}/bookings/export": {
      get: {
        tags: ["Teams"],
        summary: "Export team bookings and master-calendar events as CSV",
        parameters: [
          pathParam("id"),
          queryParam("q", false),
          queryParam("type", false),
          queryParam("calendarStatus", false),
          queryParam("status", false),
          queryParam("from", false, "string", "date-time"),
          queryParam("to", false, "string", "date-time"),
          queryParam("limit", false, "integer"),
        ],
        responses: {
          "200": {
            description: "CSV export",
            content: { "text/csv": { schema: { type: "string" } } },
          },
          "401": errorResponse,
          "403": errorResponse,
          "404": errorResponse,
        },
      },
    },
    "/api/scim/v2/Users": {
      get: {
        tags: ["SCIM"],
        summary: "List SCIM users",
        parameters: scimListParams("userName"),
        responses: okObject("SCIM list response"),
      },
      post: {
        tags: ["SCIM"],
        summary: "Invite or activate a SCIM user",
        requestBody: jsonBody({ type: "object", additionalProperties: true }),
        responses: createdObject("SCIM user"),
      },
    },
    "/api/scim/v2/Groups": {
      get: {
        tags: ["SCIM"],
        summary: "List SCIM groups",
        parameters: scimListParams("displayName"),
        responses: okObject("SCIM group list response"),
      },
    },
    "/api/developer/webhooks": {
      get: {
        tags: ["Webhooks"],
        summary: "List webhook endpoints",
        responses: okArray("Webhook endpoints"),
      },
      post: {
        tags: ["Webhooks"],
        summary: "Create a webhook endpoint",
        requestBody: jsonBody({
          type: "object",
          required: ["url", "events"],
          properties: {
            url: { type: "string", format: "uri" },
            events: {
              type: "array",
              items: { $ref: "#/components/schemas/WebhookEvent" },
            },
          },
        }),
        responses: createdObject("Webhook endpoint created"),
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "API key" },
    },
    schemas: {
      BookingStatus: {
        type: "string",
        enum: [
          "PENDING",
          "AWAITING_PAYMENT",
          "CONFIRMED",
          "CANCELLED",
          "RESCHEDULED",
          "NO_SHOW",
        ],
      },
      BookingCreate: {
        type: "object",
        required: ["eventTypeId", "startTime", "guestName", "guestEmail", "guestTz"],
        properties: {
          eventTypeId: { type: "string" },
          startTime: { type: "string", format: "date-time" },
          guestName: { type: "string" },
          guestEmail: { type: "string", format: "email" },
          additionalGuestEmails: {
            type: "array",
            items: { type: "string", format: "email" },
            maxItems: 10,
          },
          guestTz: { type: "string" },
          notes: { type: "string" },
          customAnswers: { type: "object", additionalProperties: true },
          referrer: { type: "string" },
          utmSource: { type: "string" },
          utmMedium: { type: "string" },
          utmCampaign: { type: "string" },
          utmTerm: { type: "string" },
          utmContent: { type: "string" },
        },
      },
      ContactWrite: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string" },
          email: { type: "string", format: "email" },
          phone: { type: "string" },
          company: { type: "string" },
          notes: { type: "string" },
        },
      },
      EventTypeWrite: {
        type: "object",
        required: ["title", "slug", "duration"],
        properties: {
          title: { type: "string" },
          slug: { type: "string" },
          description: { type: "string" },
          duration: { type: "integer", minimum: 5, maximum: 480 },
          bufferMins: { type: "integer", minimum: 0, maximum: 120 },
          slotIntervalMins: { type: "integer", enum: [15, 30, 45, 60] },
          minNoticeMins: { type: "integer" },
          bookingWindowDays: { type: "integer" },
          useCustomAvailability: { type: "boolean" },
          customAvailabilityDays: {
            type: "array",
            minItems: 7,
            maxItems: 7,
            items: {
              type: "object",
              required: ["dayOfWeek", "enabled"],
              properties: {
                dayOfWeek: { type: "integer", minimum: 0, maximum: 6 },
                enabled: { type: "boolean" },
                blocks: {
                  type: "array",
                  maxItems: 8,
                  items: {
                    type: "object",
                    required: ["startTime", "endTime"],
                    properties: {
                      startTime: { type: "integer", description: "Minutes after midnight" },
                      endTime: { type: "integer", description: "Minutes after midnight" },
                      priority: { type: "string", enum: ["IDEAL", "BACKUP"] },
                    },
                  },
                },
              },
            },
          },
          locationType: {
            type: "string",
            enum: ["NONE", "GOOGLE_MEET", "ZOOM", "PHONE", "CUSTOM"],
          },
          locationDetails: { type: "string" },
          collectPayment: { type: "boolean" },
          requiresApproval: { type: "boolean" },
          active: { type: "boolean" },
        },
      },
      AvailabilityWrite: {
        type: "object",
        properties: {
          availability: {
            type: "array",
            items: {
              type: "object",
              required: ["dayOfWeek", "startTime", "endTime"],
              properties: {
                dayOfWeek: { type: "integer", minimum: 0, maximum: 6 },
                startTime: { type: "integer", description: "Minutes after midnight" },
                endTime: { type: "integer", description: "Minutes after midnight" },
                priority: { type: "string", enum: ["IDEAL", "BACKUP"] },
                activeFrom: { type: ["string", "null"], format: "date" },
                activeUntil: { type: ["string", "null"], format: "date" },
              },
            },
          },
          dateOverrides: {
            type: "array",
            items: {
              type: "object",
              required: ["date"],
              properties: {
                date: { type: "string", format: "date" },
                unavailable: { type: "boolean" },
                startTime: { type: ["integer", "null"] },
                endTime: { type: ["integer", "null"] },
                note: { type: "string" },
              },
            },
          },
        },
      },
      MeetingPollWrite: {
        type: "object",
        required: ["title", "options"],
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          location: { type: "string" },
          expiresAt: { type: ["string", "null"], format: "date-time" },
          options: {
            type: "array",
            items: {
              type: "object",
              required: ["startTime", "endTime"],
              properties: {
                startTime: { type: "string", format: "date-time" },
                endTime: { type: "string", format: "date-time" },
              },
            },
          },
        },
      },
      OneOffLinkWrite: {
        type: "object",
        required: ["title", "startTime", "endTime"],
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          location: { type: "string" },
          startTime: { type: "string", format: "date-time" },
          endTime: { type: "string", format: "date-time" },
          expiresAt: { type: ["string", "null"], format: "date-time" },
        },
      },
      RoutingFormWrite: {
        type: "object",
        required: ["name", "slug"],
        properties: {
          name: { type: "string" },
          slug: { type: "string" },
          description: { type: "string" },
          questions: { type: "array", items: { type: "object" } },
          rules: { type: "array", items: { type: "object" } },
          fallbackEventTypeId: { type: ["string", "null"] },
          active: { type: "boolean" },
        },
      },
      TeamEventTypeWrite: {
        type: "object",
        required: ["title", "slug", "hostUserIds"],
        properties: {
          title: { type: "string" },
          slug: { type: "string" },
          description: { type: "string" },
          duration: { type: "integer", minimum: 5, maximum: 480 },
          schedulingMode: { type: "string", enum: ["ROUND_ROBIN", "COLLECTIVE"] },
          hostUserIds: { type: "array", items: { type: "string", format: "uuid" } },
          hostAssignments: { type: "array", items: { type: "object" } },
          slotIntervalMins: { type: "integer", enum: [15, 30, 45, 60] },
          active: { type: "boolean" },
        },
      },
      TeamEventTypePatch: {
        type: "object",
        required: ["eventTypeId"],
        properties: {
          eventTypeId: { type: "string" },
          title: { type: "string" },
          slug: { type: "string" },
          description: { type: ["string", "null"] },
          duration: { type: "integer" },
          schedulingMode: { type: "string", enum: ["ROUND_ROBIN", "COLLECTIVE"] },
          hosts: { type: "array", items: { type: "object" } },
          active: { type: "boolean" },
        },
      },
      TeamMemberWrite: {
        type: "object",
        required: ["identifier"],
        properties: {
          identifier: { type: "string", description: "Email, username, or user ID" },
          role: { type: "string", enum: ["ADMIN", "MEMBER"] },
        },
      },
      TeamMemberPatch: {
        type: "object",
        required: ["userId"],
        properties: {
          userId: { type: "string", format: "uuid" },
          role: { type: "string", enum: ["OWNER", "ADMIN", "MEMBER"] },
          active: { type: "boolean" },
          schedulingEnabled: { type: "boolean" },
          bookingWeight: { type: "integer", minimum: 1, maximum: 10 },
        },
      },
      TeamCalendarEventWrite: {
        type: "object",
        required: ["title", "startTime", "endTime"],
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          location: { type: "string" },
          startTime: { type: "string", format: "date-time" },
          endTime: { type: "string", format: "date-time" },
          userId: { type: "string", format: "uuid" },
          occurrences: {
            type: "array",
            maxItems: 52,
            description:
              "Optional generated instances for recurring team calendar events.",
            items: {
              type: "object",
              required: ["startTime", "endTime"],
              properties: {
                startTime: { type: "string", format: "date-time" },
                endTime: { type: "string", format: "date-time" },
              },
            },
          },
        },
      },
      WebhookEvent: {
        type: "string",
        enum: [
          "BOOKING_CREATED",
          "BOOKING_CANCELLED",
          "BOOKING_RESCHEDULED",
          "BOOKING_APPROVED",
          "BOOKING_DECLINED",
          "BOOKING_PAYMENT_REQUESTED",
          "BOOKING_NO_SHOW",
          "BOOKING_PAID",
        ],
      },
    },
  },
} as const;

function queryParam(
  name: string,
  required: boolean,
  type = "string",
  format?: string,
) {
  return {
    name,
    in: "query",
    required,
    schema: { type, ...(format ? { format } : {}) },
  };
}

function pathParam(name: string) {
  return {
    name,
    in: "path",
    required: true,
    schema: { type: "string" },
  };
}

function jsonBody(schema: object) {
  return {
    required: true,
    content: { "application/json": { schema } },
  };
}

function okObject(description: string) {
  return {
    "200": {
      description,
      content: {
        "application/json": {
          schema: { type: "object", additionalProperties: true },
        },
      },
    },
    "400": errorResponse,
    "401": errorResponse,
    "404": errorResponse,
  };
}

function okArray(description: string) {
  return {
    "200": {
      description,
      content: {
        "application/json": {
          schema: {
            type: "object",
            properties: {
              data: { type: "array", items: { type: "object" } },
            },
          },
        },
      },
    },
    "400": errorResponse,
    "401": errorResponse,
  };
}

function createdObject(description: string) {
  return {
    "201": {
      description,
      content: {
        "application/json": {
          schema: { type: "object", additionalProperties: true },
        },
      },
    },
    "400": errorResponse,
    "401": errorResponse,
    "403": errorResponse,
    "404": errorResponse,
  };
}

function paginatedResponse(description: string) {
  return {
    "200": {
      description,
      content: {
        "application/json": {
          schema: {
            type: "object",
            properties: {
              data: { type: "array", items: { type: "object" } },
              pagination: {
                type: "object",
                properties: {
                  limit: { type: "integer" },
                  hasMore: { type: "boolean" },
                  nextCursor: { type: ["string", "null"] },
                },
              },
            },
          },
        },
      },
    },
    "400": errorResponse,
    "401": errorResponse,
  };
}

function noContent() {
  return {
    "204": { description: "Deleted" },
    "401": errorResponse,
    "403": errorResponse,
    "404": errorResponse,
  };
}

function scimListParams(filterAttribute: string) {
  return [
    queryParam("startIndex", false, "integer"),
    queryParam("count", false, "integer"),
    {
      name: "filter",
      in: "query",
      required: false,
      schema: {
        type: "string",
        example: `${filterAttribute} eq "example"`,
      },
    },
  ];
}
