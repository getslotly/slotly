// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { SlotlyMark } from "./slotly-mark";
import { cn } from "@/lib/utils";

export function SlotlyWordmark({
  className,
  markClassName,
  textClassName,
}: {
  className?: string;
  markClassName?: string;
  textClassName?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <SlotlyMark className={markClassName} />
      <span
        className={cn(
          "text-base font-bold tracking-tight text-[#0F172A]",
          textClassName,
        )}
      >
        Slotly
      </span>
    </span>
  );
}
