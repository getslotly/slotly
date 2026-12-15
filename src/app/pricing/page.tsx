// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import { Pricing } from "@/components/landing/pricing";
import { MarketingShell } from "@/components/landing/marketing-shell";
import { hostedOnly } from "@/lib/hosted";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Simple pricing for Slotly: Free for personal use, Standard for professionals, Team for collaborative scheduling, and Enterprise for secure organization-wide deployment.",
};

export default function PricingPage() {
  hostedOnly();
  return (
    <MarketingShell>
      <Pricing />
    </MarketingShell>
  );
}
