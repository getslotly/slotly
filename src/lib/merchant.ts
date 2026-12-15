// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

/**
 * Who charges the customer, as named in the checkout authorization and the billing-email footer.
 * Hosted: the company that runs getslotly.io. Self-hosted: the operator's own details from
 * BILLING_COMPANY_NAME / BILLING_COMPANY_ADDRESS / BILLING_SUPPORT_EMAIL, so an install never
 * bills its customers in someone else's name. Unset values are left out.
 */
export type Merchant = { name: string | null; address: string | null; supportEmail: string | null };

const HOSTED_MERCHANT: Merchant = {
  name: "AZR Tech-Solutions, LLC",
  address: "977 State Hwy 121 Ste. 170-468, Allen, TX 75013",
  supportEmail: "hello@getslotly.io",
};

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

export function resolveMerchant(options: {
  hosted: boolean;
  name?: string;
  address?: string;
  supportEmail?: string;
}): Merchant {
  if (options.hosted) return HOSTED_MERCHANT;
  return { name: clean(options.name), address: clean(options.address), supportEmail: clean(options.supportEmail) };
}

/** This deployment's merchant, read from the environment at call time. */
export function merchant(): Merchant {
  return resolveMerchant({
    hosted: process.env.NEXT_PUBLIC_HOSTED === "true",
    name: process.env.BILLING_COMPANY_NAME,
    address: process.env.BILLING_COMPANY_ADDRESS,
    supportEmail: process.env.BILLING_SUPPORT_EMAIL,
  });
}

/** "Name • address • email", from whichever parts are set, or null when none are. */
export function merchantFooterLine(m: Merchant = merchant()): string | null {
  const parts = [m.name, m.address, m.supportEmail].filter((part): part is string => Boolean(part));
  return parts.length ? parts.join(" • ") : null;
}
