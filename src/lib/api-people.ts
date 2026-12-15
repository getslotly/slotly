// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { z } from "zod";

export const ContactWriteSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(160).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  company: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const ContactPatchSchema = ContactWriteSchema.partial();

export function serializeContact(contact: {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: contact.id,
    name: contact.name,
    email: contact.email,
    phone: contact.phone,
    company: contact.company,
    notes: contact.notes,
    createdAt: contact.createdAt.toISOString(),
    updatedAt: contact.updatedAt.toISOString(),
  };
}

export function normalizeContactData(
  data:
    | z.infer<typeof ContactWriteSchema>
    | z.infer<typeof ContactPatchSchema>,
) {
  return {
    ...(data.name !== undefined ? { name: data.name.trim() } : {}),
    ...(data.email !== undefined
      ? { email: data.email?.trim().toLowerCase() || null }
      : {}),
    ...(data.phone !== undefined ? { phone: data.phone?.trim() || null } : {}),
    ...(data.company !== undefined
      ? { company: data.company?.trim() || null }
      : {}),
    ...(data.notes !== undefined ? { notes: data.notes?.trim() || null } : {}),
  };
}
