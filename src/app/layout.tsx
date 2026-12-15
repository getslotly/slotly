// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter_Tight } from "next/font/google";
import "./globals.css";
import { MARKETING_URL } from "@/lib/urls";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(MARKETING_URL),
  title: {
    default: "Slotly — Scheduling, built for both sides of the meeting.",
    template: "%s · Slotly",
  },
  description:
    "Slotly is a Calendly alternative with Smart Overlay scheduling — guests see mutual openings instantly, hosts rank their best hours first.",
  openGraph: {
    title: "Slotly — Scheduling, built for both sides of the meeting.",
    description:
      "Smart Overlay scheduling: guests overlay their calendar on yours. Hosts rank windows as Ideal or Backup so the best times surface first.",
    siteName: "Slotly",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Slotly — Scheduling, built for both sides of the meeting.",
    description:
      "Smart Overlay scheduling. Hosts rank windows, guests see mutual openings instantly.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${interTight.variable} font-sans`}
      >
        {children}
      </body>
    </html>
  );
}
