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
import { DPA } from "@/content/legal/dpa";

export const metadata: Metadata = {
  title: "Data Processing Agreement",
  description:
    "Slotly's Data Processing Agreement for business customers, incorporated into the Terms of Service.",
};

export default function DPAPage() {
  // These documents describe the hosted service; self-hosted installs don't serve them.
  hostedOnly();
  return (
    <MarketingShell>
      <PageHeader eyebrow="Legal" title="Data Processing Agreement" subtitle="Applies automatically when we process personal data on a business customer's behalf." />
      <Prose>
        <LegalDocument doc={DPA} />
      </Prose>
    </MarketingShell>
  );
}
