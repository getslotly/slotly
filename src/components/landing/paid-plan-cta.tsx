// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check } from "lucide-react";

/**
 * Shows a paid plan's trial button, unless the signed-in visitor is a super admin, who has every feature
 * without a subscription and is shown "included" instead. The pricing page stays static; this asks the
 * server once in the browser.
 */
export function PaidPlanCta({ children }: { children: ReactNode }) {
  const [exempt, setExempt] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/billing/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { billingExempt?: boolean } | null) => {
        if (active && data?.billingExempt) setExempt(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!exempt) return <>{children}</>;
  return (
    <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
      <p className="flex items-center gap-2 font-medium">
        <Check className="h-4 w-4" /> Included with your account
      </p>
      <p className="mt-1 text-xs leading-5 text-emerald-800">
        Super admins have every feature with no subscription.{" "}
        <Link href="/dashboard" className="underline">
          Go to dashboard
        </Link>
      </p>
    </div>
  );
}
