// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC
import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/legal-document";
import { hostedOnly } from "@/lib/hosted";
import {
  MarketingShell,
  PageHeader,
  Prose,
} from "@/components/landing/marketing-shell";
import { TERMS } from "@/content/legal/terms";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "The terms for using the hosted Slotly service at getslotly.io and slotly.to.",
};

export default function TermsPage() {
  // These documents describe the hosted service; self-hosted installs don't serve them.
  hostedOnly();
  return (
    <MarketingShell>
      <PageHeader eyebrow="Legal" title="Terms of Service" subtitle="The agreement between you and AZR Tech-Solutions, LLC for the hosted Slotly service." />
      <Prose>
        <LegalDocument doc={TERMS} />
      </Prose>
    </MarketingShell>
  );
}
