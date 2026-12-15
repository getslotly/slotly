// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { ImageResponse } from "next/og";
import { MARKETING_HOST } from "@/lib/urls";

export const alt =
  "Slotly — Scheduling, built for both sides of the meeting.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#ffffff",
          padding: "72px 80px",
          position: "relative",
          fontFamily: "Inter",
        }}
      >
        <Blob top="-15%" left="-10%" color="rgba(91,140,255,0.55)" size={780} />
        <Blob top="-20%" left="55%" color="rgba(49,92,246,0.45)" size={760} />
        <Blob top="35%" left="58%" color="rgba(37,99,235,0.34)" size={720} />
        <Blob top="50%" left="-12%" color="rgba(234,88,12,0.34)" size={780} />
        <Blob top="55%" left="62%" color="rgba(124,58,237,0.24)" size={680} />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(to bottom, rgba(255,255,255,0.15) 0%, rgba(255,255,255,0.55) 65%, rgba(255,255,255,0.92) 100%)",
            display: "flex",
          }}
        />

        <div
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            gap: 16,
          }}
        >
          <Mark />
          <span
            style={{
              fontSize: 40,
              fontWeight: 600,
              color: "#0f172a",
              letterSpacing: "-0.02em",
            }}
          >
            Slotly
          </span>
        </div>

        <div style={{ position: "relative", flex: 1, display: "flex" }} />

        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            gap: 28,
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 18,
              fontSize: 84,
              fontWeight: 600,
              color: "#0f172a",
              letterSpacing: "-0.035em",
              lineHeight: 1.05,
              maxWidth: 980,
            }}
          >
            <span>Scheduling, built for</span>
            <span
              style={{
                backgroundImage:
                  "linear-gradient(90deg, #5B8CFF 0%, #315CF6 42%, #2563EB 68%, #EA580C 100%)",
                backgroundClip: "text",
                color: "transparent",
              }}
            >
              both sides
            </span>
            <span>of the meeting.</span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              fontSize: 26,
              color: "#475569",
            }}
          >
            <span
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 16px",
                borderRadius: 999,
                background: "rgba(15,23,42,0.06)",
                color: "#334155",
                fontSize: 22,
                fontWeight: 500,
              }}
            >
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 999,
                  background:
                    "linear-gradient(135deg, #315CF6 0%, #EA580C 100%)",
                  display: "flex",
                }}
              />
              Smart Overlay scheduling
            </span>
            <span style={{ color: "#94a3b8", fontSize: 26 }}>{MARKETING_HOST}</span>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}

function Blob({
  top,
  left,
  color,
  size,
}: {
  top: string;
  left: string;
  color: string;
  size: number;
}) {
  return (
    <div
      style={{
        position: "absolute",
        top,
        left,
        width: size,
        height: size,
        borderRadius: "50%",
        background: `radial-gradient(circle, ${color} 0%, transparent 65%)`,
        display: "flex",
      }}
    />
  );
}

function Mark() {
  return (
    <svg width={56} height={42} viewBox="0 0 96 72" fill="none">
      <defs>
        <linearGradient id="og-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id="og-b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5B8CFF" />
          <stop offset="100%" stopColor="#315CF6" />
        </linearGradient>
      </defs>
      <g transform="rotate(-5 30 26)">
        <rect
          x="6"
          y="6"
          width="48"
          height="40"
          rx="9"
          ry="9"
          stroke="url(#og-a)"
          strokeWidth="7"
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
          stroke="url(#og-b)"
          strokeWidth="7"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
