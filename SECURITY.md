# Security Policy

## Reporting a vulnerability

**Please do not report security vulnerabilities in public GitHub issues, discussions, or pull requests.**

Report them privately by either:

- Using GitHub's **"Report a vulnerability"** button on the repository's **Security** tab (private
  vulnerability reporting), or
- Emailing **security@getslotly.io** with the subject line `SECURITY: <short summary>`

Please include:

- A description of the issue and its impact
- Steps to reproduce, or a proof of concept
- Affected version or commit, and whether it affects self-hosted installs, the hosted service at
  getslotly.io, or both
- Any suggested fix, if you have one

## What to expect

| Step | Target time |
|---|---|
| Acknowledgement of your report | within **3 business days** |
| Initial assessment and severity | within **7 business days** |
| Fix or mitigation for critical/high issues | as fast as possible, typically within **30 days** |

We'll keep you updated as we work on a fix, agree a disclosure date with you, and credit you in the
release notes unless you'd prefer to stay anonymous.

Please give us a reasonable chance to fix the issue before disclosing it publicly, and don't access,
modify, or delete other users' data while testing. Test against your own self-hosted install, not the
hosted service.

## Supported versions

Slotly is developed on a rolling basis from the `main` branch.

| Version | Supported |
|---|---|
| Latest release / `main` | ✅ Security fixes |
| Older releases | ❌ Please upgrade |

Self-hosters should keep up with the latest release to receive security fixes. The hosted version at
getslotly.io is always kept up to date.

## Scope

In scope: the code in this repository. Out of scope: vulnerabilities in third-party services Slotly
integrates with (Supabase, Stripe, Google, Microsoft, Zoom, Resend, Twilio, Upstash). Please report
those to the respective vendor.
