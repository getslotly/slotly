// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

/** Minimum length for secrets you generate yourself (`openssl rand -base64 48` gives 64). */
export const MIN_SECRET_LENGTH = 32;

const PLACEHOLDER = /replace[-_ ]?with|change[-_ ]?me|your[-_]|example|placeholder|^x+$/i;

/**
 * Reads a self-generated secret from the environment. Returns null when it is unset, shorter than
 * MIN_SECRET_LENGTH, or looks like a placeholder copied from .env.example, so callers fail closed.
 */
export function readStrongSecret(name: string): string | null {
  const value = process.env[name]?.trim();
  if (!value || value.length < MIN_SECRET_LENGTH || PLACEHOLDER.test(value)) return null;
  return value;
}
