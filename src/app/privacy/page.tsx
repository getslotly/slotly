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
import { PRIVACY } from "@/content/legal/privacy";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How AZR Tech-Solutions, LLC collects, uses and protects personal information in the hosted Slotly service.",
};

export default function PrivacyPage() {
  // These documents describe the hosted service; self-hosted installs don't serve them.
  hostedOnly();
  return (
    <MarketingShell>
      <PageHeader eyebrow="Legal" title="Privacy Policy" subtitle="How we handle personal information in the hosted Slotly service." />
      <Prose>
        <LegalDocument doc={PRIVACY} />
      </Prose>
    </MarketingShell>
  );
}
