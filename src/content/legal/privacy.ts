// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC
// Privacy Policy, version 2026-12-14.

import type { LegalDocumentData } from "@/components/legal/legal-document";

export const PRIVACY: LegalDocumentData = {
  version: "2026-12-14",
  effective: "December 14, 2026",
  blocks: [
    {
      p: "AZR Tech-Solutions, LLC operates getslotly.io, slotly.to booking pages and connected customer domains. Contact privacy@getslotly.io or 977 State Hwy 121 Ste. 170-468, Allen, TX 75013. Independent operators of self-hosted software determine their own practices.",
    },

    { h2: "1. Who decides how data is used" },
    {
      p: "We decide how to handle account administration, billing, support, fraud prevention and security. Hosts decide what to collect for their bookings. We process those booking details on their instructions. Guests may contact the host about a booking or ask us for help. We handle requests about our own processing directly.",
    },

    { h2: "2. What we collect and why" },
    {
      ul: [
        "Accounts and teams: name, email, username, photo, time zone, branding, signature, sign-in records, organization membership, invitations, SSO and SCIM settings support authentication, account access and collaboration.",
        "Scheduling: availability, event types, exceptions, polls, routing forms, one-off links, contact lists and notes support scheduling. Calendar email, tokens and chosen calendars help avoid conflicts and manage events. Zoom tokens enable meeting links.",
        "Guests: hosts receive booking names, emails, time zones, optional phone numbers, additional invitees, notes, form answers, times, location, status and change reasons. We record SMS consent time and wording version. Hosts may see referral and campaign details for their booking pages.",
        "Payments and waitlist: we use Stripe customer, subscription, connected account and payment identifiers, plan, renewal, amount and status to manage charges. Stripe handles card numbers. We use waitlist email and plan interest for one launch announcement with an unsubscribe link and postal address.",
        "Operations: we process hashed API keys, request paths, methods and times, webhook destinations and delivery records, account audit events, mobile device details and push tokens. Views may record event, time, referrer and campaign tags. Routing forms may include browser details. We process IP addresses for security and use hashed values in rate-limit counters. Hosting logs may separately contain request information.",
      ],
    },

    { h2: "3. Connected calendars and Google user data", id: "google-user-data" },
    {
      p: "Hosts can connect calendars to check availability, avoid conflicts and manage events Slotly creates. Google sign-in provides profile details for authentication. Guests can choose a read-only Google or Outlook overlay to compare busy times with open slots. The guest access token is kept in an encrypted browser cookie for up to 30 minutes. We process it transiently to retrieve availability without retaining guest calendar contents or tokens on our servers or showing busy times to the host.",
    },
    {
      p: "Our use and transfer of information received from Google APIs follows the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including Limited Use requirements. We use this information for the requested features. We do not sell it, target ads with it or train generalized AI models on it. We limit transfers to permitted purposes. Human review requires your affirmative agreement for specific data or an applicable permitted exception such as security investigation or compliance with law.",
    },
    {
      p: "Disconnect an integration in Settings or revoke permissions at the provider. When you disconnect, we revoke the token with the provider and delete the stored tokens immediately. Existing events and copies held by others may remain.",
    },

    { h2: "4. Purposes and legal grounds" },
    {
      p: "Where applicable, we rely on contract necessity for account services requested by a contracting individual, legitimate interests in business administration, security, abuse prevention and support after balancing rights, legal obligations for required records and consent for optional communications where appropriate. You may withdraw consent without affecting prior lawful use. Hosts determine grounds for their own processing.",
    },

    { h2: "5. Recipients and international processing" },
    {
      p: "We share information as directed with hosts, teams, guests and integrations. We may disclose information for legal obligations, protection of rights and safety or a business transfer subject to applicable protections. We do not sell personal information or share it for cross-context behavioral advertising. We do not use customer data to train AI models.",
    },
    { p: "We use these service providers. Schedule B of our [Data Processing Agreement](/legal/dpa) gives more detail." },
    {
      ul: [
        "Supabase: database, authentication and file storage (US East).",
        "Vercel: hosting, application servers and request logs.",
        "Stripe: subscription billing, and guest payments for hosts who turn them on.",
        "Resend: email delivery (sends through Amazon SES).",
        "Twilio: SMS booking texts, if turned on.",
        "Google, Microsoft and Zoom: calendar and meeting features, only if you connect them.",
        "Expo: mobile push notifications.",
      ],
    },
    {
      p: "Core hosting is in the United States. Some service providers may process information in other countries. Contact privacy@getslotly.io about the safeguards that apply.",
    },

    { h2: "6. Retention" },
    {
      p: "We retain account data during the account and delete it within 30 days of a verified deletion request, subject to necessary legal, tax and security retention. Hosts can schedule past-booking deletion. Without a selection, past bookings are kept until the host deletes them or closes the account. Waitlist entries are removed after the announcement or earlier unsubscribe, subject to suppression records.",
    },
    {
      p: "Database backups rotate within seven days. Vercel runtime logs last about one day. A daily job removes rate-limit counters after 24 hours past expiry. Other provider logs, audit evidence, messaging and billing records are kept only as long as needed for security, legal, tax and accounting purposes, or for the provider's standard retention period. We restrict access to retained copies and reapply deletions after restoration.",
    },

    { h2: "7. Rights and requests" },
    {
      p: 'Depending on location, you may request access, correction, deletion, portability or restriction, object, withdraw consent or complain to a regulator. Where applicable, California rights include knowing our practices and nondiscrimination. Contact privacy@getslotly.io. We verify requests, support authorized agents where required and respond within applicable deadlines. Appeal a denial by replying with "Appeal."',
    },

    { h2: "8. Cookies" },
    {
      p: "We use sign-in and connection security cookies and an optional guest calendar cookie. See our [Cookie Policy](/legal/cookies) for providers, domains, purposes, lifetimes and controls.",
    },

    { h2: "9. Security" },
    {
      p: "We use transport encryption, access controls, hashed API keys and encrypted guest cookies. We notify affected parties as required by law.",
    },

    { h2: "10. Children" },
    {
      p: "Accounts are for adults. The service is not directed to children under 13. Adults should book for them without supplying child identifiers. Alert us to suspected collection so we can investigate and take required protective measures.",
    },

    { h2: "11. Changes" },
    { p: "We post updates here and notify account owners before material changes take effect." },

    { h2: "SMS terms for booking forms", id: "sms-terms" },
    {
      p: "Opt in for booking messages from the named host via Slotly. Frequency varies. Message and data rates may apply. Reply STOP to unsubscribe or HELP for help. Contact support@getslotly.io. Consent is optional. We do not share mobile information or opt-in consent with third parties or affiliates for their own marketing or promotions.",
    },
  ],
};
