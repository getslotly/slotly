# Supabase auth email templates

Slotly-branded versions of the emails Supabase Auth sends. Local development reads them through
`supabase/config.toml`. The hosted project does not: paste each file into the matching template in the
Supabase dashboard (Authentication > Emails > Templates), with the subject below.

| File | Dashboard template | Subject |
|---|---|---|
| `confirmation.html` | Confirm signup | Confirm your Slotly account |
| `invite.html` | Invite user | You've been invited to Slotly |
| `magic_link.html` | Magic link | Your Slotly sign-in link |
| `email_change.html` | Change email address | Confirm your new Slotly email |
| `recovery.html` | Reset password | Reset your Slotly password |
| `reauthentication.html` | Reauthentication | Your Slotly verification code |

The links use `{{ .ConfirmationURL }}`, so each email still returns people to where they were headed.

Images and links point at `{{ .SiteURL }}`, the Site URL set in Supabase (Authentication > URL Configuration;
`site_url` in `config.toml` for local development). The logo is `public/email/slotly-logo.png`, served by your
Slotly deployment, so set the Site URL to your public address or the logo won't load in inboxes.

The footer carries no company name or postal address. If you send these emails as a business, add your own
details to the footer, and replace "contact support" in `email_change.html` and `reauthentication.html`
with a way to reach you.

## Regenerating

The templates are generated: edit `scripts/lib/auth-emails.mjs` or `brand.json`, then run `npm run emails:build`
(`--check` reports without writing). A test fails if the committed templates differ from what the script builds.
`brand.json` fields left empty keep the emails generic: `siteUrl` (default `{{ .SiteURL }}`), `supportEmail`
(default "contact support") and `postalAddress` (HTML for a footer line).
