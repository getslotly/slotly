// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomBytes } from "crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  ACCEPTED_ATTACHMENT_TYPES,
  ATTACHMENT_BUCKET,
  attachmentExtension,
  attachmentRef,
} from "@/lib/booking-attachments";

export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024;

const UploadSchema = z.object({
  questionId: z.string().min(1),
});

export async function POST(req: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Booking attachment uploads are not configured yet." },
      { status: 503 },
    );
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const parsed = UploadSchema.safeParse({
    questionId: form?.get("questionId"),
  });
  if (!parsed.success || !(file instanceof File)) {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Upload a file up to 5 MB." },
      { status: 400 },
    );
  }
  if (!ACCEPTED_ATTACHMENT_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: "Use PDF, DOC, DOCX, TXT, PNG, JPG, or WEBP files." },
      { status: 400 },
    );
  }

  const question = await prisma.customQuestion.findFirst({
    where: {
      id: parsed.data.questionId,
      type: "FILE",
      eventType: { active: true },
    },
    select: { id: true, eventTypeId: true },
  });
  if (!question) {
    return NextResponse.json(
      { error: "Attachment question not found." },
      { status: 404 },
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });
  // Private: hosts open files through a short-lived signed URL (see /booking/attachments/...). The
  // migration 20261215000000_private_booking_attachments also makes an existing bucket private.
  // Creating it here covers a database without that migration's storage step; it fails harmlessly
  // once the bucket exists.
  await supabase.storage.createBucket(ATTACHMENT_BUCKET, {
    public: false,
    fileSizeLimit: MAX_BYTES,
    allowedMimeTypes: Array.from(ACCEPTED_ATTACHMENT_TYPES),
  });

  const ext = attachmentExtension(file.type);
  const path = `${question.eventTypeId}/${question.id}/${Date.now()}-${randomBytes(
    8,
  ).toString("hex")}.${ext}`;
  const { error } = await supabase.storage.from(ATTACHMENT_BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
    cacheControl: "86400",
  });
  if (error) {
    return NextResponse.json(
      { error: "Could not upload attachment." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    // Stored as the booking's answer. It is not a URL: the file is private.
    attachment: attachmentRef(path),
    name: file.name,
    size: file.size,
    type: file.type,
  });
}
