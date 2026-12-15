// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC
// Data Processing Agreement, version 2026-12-14.

import type { LegalDocumentData } from "@/components/legal/legal-document";

export const DPA: LegalDocumentData = {
  version: "2026-12-14",
  effective: "December 14, 2026",
  blocks: [
    { h2: "1. Parties, incorporation and scope" },
    {
      p: 'This DPA is incorporated into the hosted [Terms of Service](/terms) accepted by the business customer identified in the account or order ("Customer") and AZR Tech-Solutions, LLC ("AZR"), which operates Slotly. It applies automatically on every plan when AZR processes personal data for Customer. A separate signature is optional. Customer is controller or an authorized processor appointing AZR as subprocessor. Customer must secure any necessary upstream authorization. Each party remains responsible for independent controller activities.',
    },
    {
      p: "Schedule A describes processing and security. Schedule B identifies authorized providers and transfer details. Applicable mandatory transfer clauses prevail, then this DPA for processing matters, then the Terms. Neither party limits statutory rights of individuals.",
    },

    { h2: "2. Instructions and lawfulness" },
    {
      p: "Customer determines purposes, provides lawful instructions, notices and permissions, and minimizes data. AZR processes only documented instructions in this agreement, settings, orders and agreed support requests, including for transfers. If law requires other processing, AZR informs Customer beforehand unless prohibited. AZR immediately flags instructions it considers unlawful and suspends affected processing pending resolution.",
    },
    {
      p: "AZR will not sell or share covered data for behavioral advertising, use it for unrelated commercial purposes or combine it with other sources except as permitted by applicable law. AZR will maintain required levels of privacy protection, notify Customer if unable to comply and permit reasonable steps to stop and remediate unauthorized use.",
    },

    { h2: "3. Personnel and security" },
    {
      p: "AZR limits access to authorized personnel bound by confidentiality, trains them and maintains technical and organizational measures appropriate to risk as described in Schedule A. AZR reviews effectiveness regularly and will not materially reduce protection during processing.",
    },

    { h2: "4. Subprocessors" },
    {
      p: "Customer generally authorizes the applicable subprocessors identified in Schedule B. AZR gives at least 30 days' advance written notice of intended additions or replacements. Customer may object on reasonable data-protection grounds before the change. The parties will seek an alternative. If unresolved, Customer may end the affected service before the change and receive a prorated refund of unused prepaid fees. AZR imposes equivalent obligations by written contract and remains responsible for their performance.",
    },

    { h2: "5. Individual rights and regulatory assistance" },
    {
      p: "AZR promptly forwards relevant requests and does not respond substantively except on Customer instructions or as required by law. Taking account of processing and available information, AZR assists through appropriate measures with access, correction, deletion, restriction, portability, objections, security, breach response, impact assessments and prior consultations. Each party cooperates with competent authorities as required.",
    },

    { h2: "6. Personal data breaches" },
    {
      p: "AZR notifies Customer without undue delay upon awareness of a personal data breach involving covered data. AZR provides available details of the nature, affected categories and approximate numbers of individuals and records, likely consequences, contact point and mitigation. AZR provides rolling updates, preserves evidence and assists with legally required notifications. Customer maintains a current incident contact and manages its own reporting obligations.",
    },

    { h2: "7. Audit and evidence" },
    {
      p: "AZR provides information necessary to demonstrate compliance and allows and contributes to audits and inspections by Customer or its independent auditor. Parties use reasonable notice, confidentiality and safeguards for other customers without obstructing mandatory rights or urgent inspections. AZR addresses identified noncompliance promptly.",
    },

    { h2: "8. Transfers" },
    {
      p: "AZR undertakes restricted transfers only on documented instructions and with an applicable lawful mechanism. Before transfer, the parties complete required instruments, annexes, assessments and supplementary measures. AZR applies these safeguards to onward transfers and suspends affected flows if safeguards become unavailable.",
    },

    { h2: "9. End of service" },
    {
      p: "At Customer's choice, AZR returns or deletes covered data after services end and deletes remaining copies within 30 days unless law requires retention. Backups remain isolated from ordinary use, expire under Schedule A and are subject to renewed deletion on restore. AZR confirms completion on request. Duties continue while data remains.",
    },

    { h2: "10. Contacts and signed copies" },
    {
      p: "AZR: privacy@getslotly.io. Customer: the contact details in Customer's account or order. To request a countersigned copy of this DPA, email privacy@getslotly.io.",
    },

    { h2: "Schedule A: Instructions and safeguards" },
    {
      ul: [
        "Subject and duration: continuous processing during the hosted service and limited return, deletion and lawful retention afterward. Activities include collection, storage, retrieval, matching availability, transmission, notifications, support, export and deletion.",
        "People and data: hosts' team members, contacts, invitees, guests and form respondents. Names, contact details, time zones, availability, booking and event details, form responses, meeting links, payment references and statuses, messaging choices and related technical records. Special-category data is outside authorized scope unless separately agreed with safeguards.",
        "Measures: encrypted transport, managed database encryption at rest, least-privilege access, audit logging, incident response, seven-day database backup rotation and controlled restoration.",
      ],
    },

    { h2: "Schedule B: Providers and locations" },
    {
      p: "Only providers processing for AZR on Customer instructions are authorized as subprocessors. Independent activities require separate disclosure.",
    },
    {
      ul: [
        "Supabase: database, authentication, files and booking data. Core database in AWS US East (us-east-1, Northern Virginia).",
        "Vercel: hosting, transit and logs. Core functions in US East (Washington, D.C.).",
        "Resend, sending through Amazon SES: email addresses and message content.",
        "Twilio: SMS numbers and messages.",
        "Expo: push tokens and notification content.",
        "Stripe and Stripe Connect: billing and guest payments.",
        "Google, Microsoft and Zoom: calendar, identity and meeting data, as enabled.",
      ],
    },
    {
      p: "Transfers: contact privacy@getslotly.io about international transfer terms. This schedule does not itself put Standard Contractual Clauses in place or establish adequacy.",
    },
  ],
};
