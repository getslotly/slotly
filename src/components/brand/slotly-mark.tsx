// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { cn } from "@/lib/utils";

type Props = React.SVGProps<SVGSVGElement> & {
  className?: string;
};

export function SlotlyMark({ className, ...rest }: Props) {
  return (
    <svg
      viewBox="0 0 96 72"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      aria-hidden="true"
      className={cn("h-5 w-8 shrink-0 overflow-visible", className)}
      {...rest}
    >
      <g transform="rotate(-5 30 26)">
        <rect
          x="6"
          y="6"
          width="48"
          height="40"
          rx="9"
          ry="9"
          stroke="#EA580C"
          strokeWidth="6"
          strokeLinejoin="round"
        />
      </g>
      <g transform="rotate(5 62 44)">
        <rect
          x="38"
          y="24"
          width="48"
          height="40"
          rx="9"
          ry="9"
          stroke="#315CF6"
          strokeWidth="6"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
