// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { MARKETING_URL } from "@/lib/urls";

/**
 * Files guests upload for "File upload" booking questions. The bucket is private: only the server (service
 * role) reads it, and a host gets a short-lived signed URL through /booking/attachments/[bookingId]/[questionId].
 */
export const ATTACHMENT_BUCKET = "booking-attachments";

/** How long a signed download URL stays valid. The host's link to Slotly doesn't expire; this one does. */
export const ATTACHMENT_SIGNED_URL_SECONDS = 60;

/** What a booking stores as the answer to a file question: a reference to the object, not a URL. */
const REF_PREFIX = "slotly-attachment:";

// {eventTypeId}/{questionId}/{timestamp}-{16 hex}.{ext}, as the upload route names objects.
const OBJECT_PATH = /^[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9_-]{1,64}\/\d{10,16}-[0-9a-f]{16}\.[a-z0-9]{2,8}$/;

// Answers saved before the bucket went private hold its public URL.
const LEGACY_PUBLIC_PATH = `/storage/v1/object/public/${ATTACHMENT_BUCKET}/`;

export function attachmentRef(objectPath: string): string {
  return `${REF_PREFIX}${objectPath}`;
}

/**
 * The object path an answer points to, or null when it isn't a Slotly attachment. Accepts both the current
 * reference and the public URL older bookings stored (only on this install's Supabase host).
 */
export function attachmentObjectPath(
  answer: string,
  supabaseUrl: string | undefined = process.env.NEXT_PUBLIC_SUPABASE_URL,
): string | null {
  const value = answer.trim();
  let path: string | null = null;
  if (value.startsWith(REF_PREFIX)) {
    path = value.slice(REF_PREFIX.length);
  } else if (supabaseUrl) {
    try {
      const url = new URL(value);
      if (url.origin === new URL(supabaseUrl).origin && url.pathname.startsWith(LEGACY_PUBLIC_PATH)) {
        path = decodeURIComponent(url.pathname.slice(LEGACY_PUBLIC_PATH.length));
      }
    } catch {
      return null;
    }
  }
  return path && OBJECT_PATH.test(path) ? path : null;
}

/** True when the answer is an attachment uploaded for this exact question of this event type. */
export function isAttachmentForQuestion(
  answer: string,
  eventTypeId: string,
  questionId: string,
  supabaseUrl?: string,
): boolean {
  const path = attachmentObjectPath(answer, supabaseUrl);
  return path !== null && path.startsWith(`${eventTypeId}/${questionId}/`);
}

/** The link a host follows to open a guest's attachment. It needs the host to be signed in. */
export function attachmentLink(bookingId: string, questionId: string): string {
  return `${MARKETING_URL}/booking/attachments/${encodeURIComponent(bookingId)}/${encodeURIComponent(questionId)}`;
}

/**
 * "Label: answer" lines for a calendar event description or meeting agenda. File answers become a link to
 * Slotly rather than to storage, so the file stays private.
 */
export function formatCustomAnswersForHost(
  bookingId: string,
  questions: Array<{ id: string; label: string; type?: string }>,
  answers: Record<string, string>,
): string[] {
  const lines = questions
    .map((question) => {
      const answer = answers[question.id]?.trim();
      if (!answer) return null;
      if (question.type === "FILE") {
        return `${question.label}: ${attachmentLink(bookingId, question.id)} (sign in to Slotly to open)`;
      }
      return `${question.label}: ${answer}`;
    })
    .filter((line): line is string => Boolean(line));
  return lines.length ? ["", "Custom answers:", ...lines] : [];
}

const EXTENSION_BY_TYPE: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "text/plain": "txt",
};

export const ACCEPTED_ATTACHMENT_TYPES = new Set(Object.keys(EXTENSION_BY_TYPE));

/** The stored file's extension, from its checked MIME type rather than the name the guest gave it. */
export function attachmentExtension(mimeType: string): string {
  return EXTENSION_BY_TYPE[mimeType] ?? "bin";
}
