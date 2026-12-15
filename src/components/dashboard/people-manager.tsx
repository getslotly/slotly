// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Contact } from "@prisma/client";
import {
  Building2,
  Download,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Save,
  Search,
  Trash2,
  Upload,
  UserRoundPlus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type PeopleManagerProps = {
  contacts: Contact[];
};

type FormState = {
  name: string;
  email: string;
  phone: string;
  company: string;
  notes: string;
};

const EMPTY_FORM: FormState = {
  name: "",
  email: "",
  phone: "",
  company: "",
  notes: "",
};

export function PeopleManager({ contacts }: PeopleManagerProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormState>(EMPTY_FORM);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredContacts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return contacts;
    return contacts.filter((contact) =>
      [contact.name, contact.email, contact.phone, contact.company]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(normalized)),
    );
  }, [contacts, query]);

  function updateField(field: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateEditField(field: keyof FormState, value: string) {
    setEditForm((current) => ({ ...current, [field]: value }));
  }

  function startEdit(contact: Contact) {
    setEditingId(contact.id);
    setEditForm({
      name: contact.name,
      email: contact.email ?? "",
      phone: contact.phone ?? "",
      company: contact.company ?? "",
      notes: contact.notes ?? "",
    });
    setError(null);
    setMessage(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditForm(EMPTY_FORM);
  }

  async function addContact(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);

    const res = await fetch("/api/people", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        company: form.company.trim(),
        notes: form.notes.trim(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSubmitting(false);

    if (!res.ok) {
      setError(data.error ?? "Failed to add contact.");
      return;
    }

    setForm(EMPTY_FORM);
    setMessage("Contact added.");
    router.refresh();
  }

  async function saveContact(contactId: string) {
    setError(null);
    setMessage(null);
    setSavingId(contactId);

    const res = await fetch(`/api/people/${contactId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
        company: editForm.company.trim(),
        notes: editForm.notes.trim(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSavingId(null);

    if (!res.ok) {
      setError(data.error ?? "Failed to update contact.");
      return;
    }

    setEditingId(null);
    setEditForm(EMPTY_FORM);
    setMessage("Contact updated.");
    router.refresh();
  }

  async function deleteContact(contactId: string) {
    if (!window.confirm("Delete this contact?")) return;

    setError(null);
    setMessage(null);
    setDeletingId(contactId);

    const res = await fetch(`/api/people/${contactId}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    setDeletingId(null);

    if (!res.ok) {
      setError(data.error ?? "Failed to delete contact.");
      return;
    }

    setMessage("Contact removed.");
    if (editingId === contactId) {
      setEditingId(null);
      setEditForm(EMPTY_FORM);
    }
    router.refresh();
  }

  async function importContacts(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError(null);
    setMessage(null);
    setImporting(true);

    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/people/import", {
      method: "POST",
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    setImporting(false);

    if (!res.ok) {
      setError(data.error ?? "Failed to import contacts.");
      return;
    }

    const skipped = data.data?.skipped?.length ?? 0;
    setMessage(
      `Imported ${data.data?.created ?? 0} and updated ${
        data.data?.updated ?? 0
      } contact${skipped ? `; ${skipped} skipped` : ""}.`,
    );
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[0.95fr_1.25fr]">
      <form
        onSubmit={addContact}
        className="rounded-lg border border-[#DCE8FF] bg-white p-5 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#315CF6]/10 text-[#315CF6]">
            <UserRoundPlus className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold">Add contact</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Keep invitees, prospects, and frequent guests close to your
              scheduling workflow.
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="contact-name">Name</Label>
            <Input
              id="contact-name"
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              placeholder="Olivia Martin"
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="contact-email">Email</Label>
              <Input
                id="contact-email"
                type="email"
                value={form.email}
                onChange={(event) => updateField("email", event.target.value)}
                placeholder="olivia@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact-phone">Phone</Label>
              <Input
                id="contact-phone"
                value={form.phone}
                onChange={(event) => updateField("phone", event.target.value)}
                placeholder="(555) 123-4567"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="contact-company">Company</Label>
            <Input
              id="contact-company"
              value={form.company}
              onChange={(event) => updateField("company", event.target.value)}
              placeholder="Acme Studio"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="contact-notes">Notes</Label>
            <Textarea
              id="contact-notes"
              value={form.notes}
              onChange={(event) => updateField("notes", event.target.value)}
              placeholder="Preferred meeting context, follow-up reminders, or booking notes."
            />
          </div>
        </div>

        {message ? (
          <p className="mt-4 rounded-md border border-[#315CF6]/30 bg-[#315CF6]/10 px-3 py-2 text-sm text-[#315CF6]">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <Button type="submit" className="mt-5 w-full" disabled={submitting || !form.name.trim()}>
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <UserRoundPlus className="h-4 w-4" />
          )}
          Add contact
        </Button>
      </form>

      <section className="rounded-lg border border-[#DCE8FF] bg-white shadow-sm">
        <div className="border-b border-[#DCE8FF] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold">Contacts</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {contacts.length} saved contact{contacts.length === 1 ? "" : "s"}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="grid grid-cols-2 gap-2 sm:flex">
                <Button asChild type="button" variant="outline" size="sm">
                  <Link href="/api/people/export">
                    <Download className="h-4 w-4" />
                    Export
                  </Link>
                </Button>
                <Label className="inline-flex h-8 cursor-pointer items-center justify-center gap-2 rounded-md border border-[#DCE8FF] bg-white px-3 text-xs font-medium text-slate-800 transition hover:bg-[#EEF4FF] hover:text-[#315CF6]">
                  {importing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Import
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    disabled={importing}
                    onChange={importContacts}
                  />
                </Label>
              </div>
              <div className="relative sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search people"
                  className="pl-9"
                />
              </div>
            </div>
          </div>
        </div>

        {filteredContacts.length === 0 ? (
          <div className="p-10 text-center">
            <UserRoundPlus className="mx-auto h-6 w-6 text-muted-foreground" />
            <h3 className="mt-3 text-sm font-medium">
              {contacts.length === 0 ? "No contacts yet" : "No matching contacts"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {contacts.length === 0
                ? "Add your first contact to start building your scheduling network."
                : "Try a different name, email, phone, or company."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#DCE8FF]">
            {filteredContacts.map((contact) => (
              <article key={contact.id} className="p-4 sm:p-5">
                {editingId === contact.id ? (
                  <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor={`edit-name-${contact.id}`}>Name</Label>
                        <Input
                          id={`edit-name-${contact.id}`}
                          value={editForm.name}
                          onChange={(event) =>
                            updateEditField("name", event.target.value)
                          }
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`edit-email-${contact.id}`}>Email</Label>
                        <Input
                          id={`edit-email-${contact.id}`}
                          type="email"
                          value={editForm.email}
                          onChange={(event) =>
                            updateEditField("email", event.target.value)
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`edit-phone-${contact.id}`}>Phone</Label>
                        <Input
                          id={`edit-phone-${contact.id}`}
                          value={editForm.phone}
                          onChange={(event) =>
                            updateEditField("phone", event.target.value)
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`edit-company-${contact.id}`}>
                          Company
                        </Label>
                        <Input
                          id={`edit-company-${contact.id}`}
                          value={editForm.company}
                          onChange={(event) =>
                            updateEditField("company", event.target.value)
                          }
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`edit-notes-${contact.id}`}>Notes</Label>
                      <Textarea
                        id={`edit-notes-${contact.id}`}
                        value={editForm.notes}
                        onChange={(event) =>
                          updateEditField("notes", event.target.value)
                        }
                      />
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={cancelEdit}
                        disabled={savingId === contact.id}
                      >
                        <X className="h-4 w-4" />
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        onClick={() => saveContact(contact.id)}
                        disabled={savingId === contact.id || !editForm.name.trim()}
                      >
                        {savingId === contact.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        Save contact
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3 sm:gap-4">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-medium">
                        {contact.name}
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        {contact.email ? (
                          <span className="inline-flex min-w-0 items-center gap-1.5 break-all">
                            <Mail className="h-3.5 w-3.5" />
                            {contact.email}
                          </span>
                        ) : null}
                        {contact.phone ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5" />
                            {contact.phone}
                          </span>
                        ) : null}
                        {contact.company ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5" />
                            {contact.company}
                          </span>
                        ) : null}
                      </div>
                      {contact.notes ? (
                        <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted-foreground">
                          {contact.notes}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-[#315CF6]"
                        onClick={() => startEdit(contact)}
                        aria-label={`Edit ${contact.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => deleteContact(contact.id)}
                        disabled={deletingId === contact.id}
                        aria-label={`Delete ${contact.name}`}
                      >
                        {deletingId === contact.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
