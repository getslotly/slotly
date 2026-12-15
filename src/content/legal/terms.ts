// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC
// Hosted Terms of Service, version 2026-12-14.

import type { LegalDocumentData } from "@/components/legal/legal-document";

export const TERMS: LegalDocumentData = {
  version: "2026-12-14",
  effective: "December 14, 2026",
  blocks: [
    {
      p: 'AZR Tech-Solutions, LLC, a Texas limited liability company ("Slotly," "we"), provides getslotly.io, booking pages on slotly.to and connected custom domains (the "Service"). Reach us at hello@getslotly.io or 977 State Hwy 121 Ste. 170-468, Allen, TX 75013.',
    },
    {
      p: "By creating an account, continuing at sign-in, or using the Service, you agree to these Terms. If acting for an organization, you confirm authority to bind it. These Terms cover the hosted Service. Separate licenses govern source code and self-hosted copies.",
    },

    { h2: "1. Accounts and guests" },
    {
      p: "Account holders must be at least 18 and legally capable of contracting where they live. Keep details accurate, protect credentials, manage team permissions and report suspected misuse promptly. Organization administrators may manage access, including through SCIM provisioning where available. Guests may book without accounts. An adult must make bookings for children under 13 without entering the child's personal details. Hosts must follow applicable rules for minors.",
    },

    { h2: "2. Content and guest information" },
    {
      p: "You retain rights you hold in your content. Guests retain their own rights. You authorize us to host, copy, process, transmit and display submitted material only as reasonably necessary to provide, secure and support the Service and meet legal obligations.",
    },
    {
      p: "Hosts decide what to collect for bookings and must have appropriate authority, notices and permissions. The [Privacy Policy](/privacy) explains our practices. The [Data Processing Agreement](/legal/dpa) (version 2026-12-14) automatically applies whenever we process personal data on a business customer's behalf, including on a free plan. It governs conflicts about that processing.",
    },

    { h2: "3. Acceptable use" },
    {
      p: "Do not spam, harass, deceive, impersonate, distribute malware, interfere with systems, conduct unauthorized security testing, scrape the Service, exceed published limits or violate law. Report security issues to security@getslotly.io. Do not collect card credentials in custom fields, protected health information or specially regulated data without our written authorization and required agreements and safeguards. We may restrict abusive use, with notice and a chance to cure when reasonable.",
    },

    { h2: "4. Connected services" },
    {
      p: "You choose which calendar, video and payment services to connect. Their terms also apply. We use granted permissions for enabled features. You can disconnect integrations. Third-party changes or outages may interrupt functionality. Rights that cannot be waived remain unaffected.",
    },

    { h2: "5. Plans and subscription billing" },
    {
      p: "Free costs nothing. Where available, Standard costs US $10 per month and Team costs US $15 per seat per month, plus applicable taxes. Stripe processes payments. We do not retain full card numbers. Checkout shows the number of seats, total and next charge. We show the effective date, any proration and revised total before you approve a seat change.",
    },
    {
      p: "Where offered, one seven-day trial per customer requires a card. If you expressly authorize recurring billing, we charge the displayed total when the trial ends and monthly in advance thereafter until cancellation. We email the trial deadline and a reminder. Cancel before the displayed deadline to avoid the first charge.",
    },
    {
      p: "Cancel online through Settings → Billing → Manage billing → Cancel subscription or the cancellation link in our emails. We confirm cancellation and stop future renewals. Trial access ends at the trial deadline and paid access at the end of the paid period, then the account moves to Free. Fees already paid are nonrefundable except where applicable law or an express commitment requires otherwise.",
    },
    {
      p: "We will email price changes 30 days before they take effect, with cancellation instructions, and obtain further consent where required. Additional notices may apply. After a failed payment, we may retry and, after notice, suspend paid features or move you to Free.",
    },

    { h2: "6. Guest payments" },
    {
      p: "The host sells the booked service and handles fulfillment, taxes, refunds, fraud and disputes subject to applicable law and payment terms. Stripe Connect terms govern payment processing, chargebacks and negative balances. We disclose any platform fee before activation or change.",
    },

    { h2: "7. Booking communications" },
    {
      p: "Hosts may send transactional messages only for the booking concerned. Texts require guest opt-in. No promotional use is permitted. Guests may reply STOP to opt out or HELP for assistance. See our [SMS terms](/privacy#sms-terms).",
    },

    { h2: "8. Availability" },
    {
      p: "We may maintain, interrupt or modify the Service. We give advance notice of removal of a core paid feature and allow cancellation. Mandatory remedies remain available.",
    },

    { h2: "9. Closing your account and termination" },
    {
      p: "Export your data in Settings → Data controls before closure. Request deletion there or at privacy@getslotly.io. A verified closure request stops future renewals. Accrued lawful amounts remain payable. We may suspend or terminate for serious or repeated breach, nonpayment or legal necessity, with advance notice where reasonable. Retention follows our [Privacy Policy](/privacy).",
    },

    { h2: "10. Warranties" },
    {
      p: "To the fullest extent permitted, the Service is provided as available and as is, without implied warranties of merchantability, fitness or noninfringement. Delivery and uptime are not guaranteed. Keep independent records of critical appointments.",
    },

    { h2: "11. Limitation of liability" },
    {
      p: "To the extent lawful, neither party is liable for indirect, special, incidental, consequential or punitive damages or lost profits. Our aggregate liability is capped at the greater of US $100 or fees paid to us in the 12 months before the claim arose. These limits exclude fraud, willful misconduct, gross negligence and liability that cannot lawfully be limited.",
    },

    { h2: "12. Business customer indemnity" },
    {
      p: "Business customers only will defend and indemnify AZR against third-party claims to the extent caused by their unlawful data collection, infringing content or breach of section 3. We will promptly notify them, cooperate and allow defense control. No settlement imposing admissions or obligations on AZR may occur without our consent. Claims caused by AZR are excluded.",
    },

    { h2: "13. Governing law and venue" },
    {
      p: "Texas law applies and parties submit to state courts in Collin County or federal courts serving that county, subject to mandatory consumer law and venue rights. Urgent relief may be sought in any competent court.",
    },

    { h2: "14. Changes" },
    {
      p: "We email material changes at least 30 days ahead. You may cancel before effectiveness. We obtain new consent when required.",
    },

    { h2: "15. General" },
    {
      p: "These Terms, applicable orders and the incorporated DPA form the agreement. Invalid provisions are severable. Delay is no waiver. Assignment requires consent except by AZR to a business successor assuming these obligations. Mandatory rights survive.",
    },
  ],
};
