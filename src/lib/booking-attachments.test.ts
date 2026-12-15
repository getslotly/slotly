// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { describe, expect, it } from "vitest";
import {
  attachmentExtension,
  attachmentObjectPath,
  attachmentRef,
  formatCustomAnswersForHost,
  isAttachmentForQuestion,
} from "@/lib/booking-attachments";

const SUPABASE = "https://abc.supabase.co";
const PATH = "evt1/q1/1765000000000-0123456789abcdef.pdf";

describe("guest attachment references", () => {
  it("round-trips an object path through the stored reference", () => {
    expect(attachmentObjectPath(attachmentRef(PATH), SUPABASE)).toBe(PATH);
  });

  it("still reads the public URL that older bookings stored", () => {
    const legacy = `${SUPABASE}/storage/v1/object/public/booking-attachments/${PATH}`;
    expect(attachmentObjectPath(legacy, SUPABASE)).toBe(PATH);
  });

  it("rejects other hosts, other buckets, odd paths and plain text", () => {
    expect(attachmentObjectPath(`https://evil.example/storage/v1/object/public/booking-attachments/${PATH}`, SUPABASE)).toBeNull();
    expect(attachmentObjectPath(`${SUPABASE}/storage/v1/object/public/avatars/${PATH}`, SUPABASE)).toBeNull();
    expect(attachmentObjectPath(`http://abc.supabase.co/storage/v1/object/public/booking-attachments/${PATH}`, SUPABASE)).toBeNull();
    expect(attachmentObjectPath(attachmentRef("evt1/q1/../../other/file.pdf"), SUPABASE)).toBeNull();
    expect(attachmentObjectPath(attachmentRef("evt1/q1/notes.html"), SUPABASE)).toBeNull();
    expect(attachmentObjectPath("hello", SUPABASE)).toBeNull();
  });

  it("only accepts a file uploaded for the same event type and question", () => {
    const answer = attachmentRef(PATH);
    expect(isAttachmentForQuestion(answer, "evt1", "q1", SUPABASE)).toBe(true);
    expect(isAttachmentForQuestion(answer, "evt2", "q1", SUPABASE)).toBe(false);
    expect(isAttachmentForQuestion(answer, "evt1", "q2", SUPABASE)).toBe(false);
  });

  it("names the stored file from its checked type, not the guest's file name", () => {
    expect(attachmentExtension("application/pdf")).toBe("pdf");
    expect(attachmentExtension("image/png")).toBe("png");
    expect(attachmentExtension("text/html")).toBe("bin");
  });

  it("puts a Slotly link, not a storage URL, in the host's calendar event", () => {
    const lines = formatCustomAnswersForHost(
      "booking1",
      [
        { id: "q0", label: "Company", type: "TEXT" },
        { id: "q1", label: "Resume", type: "FILE" },
      ],
      { q0: "Acme", q1: attachmentRef(PATH) },
    );
    expect(lines[2]).toBe("Company: Acme");
    expect(lines[3]).toMatch(/^Resume: https?:\/\/[^ ]+\/booking\/attachments\/booking1\/q1 \(sign in to Slotly to open\)$/);
    expect(lines.join("\n")).not.toContain("slotly-attachment:");
  });
});
