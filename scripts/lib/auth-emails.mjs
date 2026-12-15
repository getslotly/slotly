// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

// Builds the six Supabase Auth email templates in supabase/templates.
// Brand settings come from supabase/templates/brand.json; any left empty stay generic:
//   siteUrl        site for the logo and footer link (empty: Supabase's {{ .SiteURL }})
//   supportEmail   shown as the contact address (empty: "contact support")
//   postalAddress  HTML for a footer address line (empty: no address line)
export function buildAuthEmails(brand = {}) {
  const SITE = brand.siteUrl || "{{ .SiteURL }}";
  const LOGO = `${SITE}/email/slotly-logo.png`;
  const CONTACT = brand.supportEmail ? `contact ${brand.supportEmail}` : "contact support";
  const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const INK = "#0F172A", BODY = "#334155", MUTED = "#64748B", FAINT = "#5B6B80", FOOT_LINK = "#475569";
  const BLUE = "#315CF6", BLUE_LIGHT = "#5B8CFF", ORANGE = "#F97316", ORANGE_DARK = "#EA580C";
  const LINK = "{{ .ConfirmationURL }}";

  function button(label) {
    return `
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 4px 0;">
                <tr>
                  <td align="center" bgcolor="${BLUE}" style="border-radius:10px;background:${BLUE};background-image:linear-gradient(135deg,${BLUE_LIGHT},${BLUE});">
                    <a href="${LINK}" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">${label} &rarr;</a>
                  </td>
                </tr>
              </table>`;
  }

  function fallbackLink() {
    return `
          <tr>
            <td style="padding:20px 40px 0 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F8FAFF;border:1px solid #E2E8F0;border-radius:10px;">
                <tr>
                  <td style="padding:14px 16px;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED};">
                    Button not working? Paste this link into your browser:<br>
                    <a href="${LINK}" style="color:${BLUE};word-break:break-all;text-decoration:underline;">${LINK}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
  }

  const footerParts = [
    brand.postalAddress,
    brand.supportEmail &&
      `<a href="mailto:${brand.supportEmail}" style="color:${FOOT_LINK};text-decoration:none;">${brand.supportEmail}</a>`,
  ].filter(Boolean);
  const ADDRESS = footerParts.length ? `<br>\n              ${footerParts.join(" &bull; ")}` : "";

  function layout({ preheader, title, intro, action, note, why }) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#EEF3FF;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EEF3FF" style="background:#EEF3FF;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
          <tr>
            <td align="center" style="padding:0 0 20px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="padding-right:10px;vertical-align:middle;"><img src="${LOGO}" width="39" height="30" alt="" style="display:block;border:0;outline:none;width:39px;height:30px;"></td>
                  <td style="vertical-align:middle;font-family:${FONT};font-size:24px;font-weight:700;letter-spacing:-0.5px;color:${INK};">Slotly</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border:1px solid #DCE6FF;border-radius:16px;box-shadow:0 12px 32px -12px rgba(15,23,42,0.18);">
          <tr>
            <td height="6" style="height:6px;line-height:6px;font-size:0;border-radius:16px 16px 0 0;background:${BLUE};background-image:linear-gradient(90deg,${ORANGE},${ORANGE_DARK} 35%,${BLUE_LIGHT} 65%,${BLUE});">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:36px 40px 0 40px;font-family:${FONT};font-size:24px;line-height:32px;font-weight:700;letter-spacing:-0.3px;color:${INK};">${title}</td>
          </tr>
          <tr>
            <td style="padding:12px 40px 0 40px;font-family:${FONT};font-size:15px;line-height:24px;color:${BODY};">${intro}</td>
          </tr>
          <tr>
            <td style="padding:24px 40px 0 40px;">${action}
            </td>
          </tr>${action.includes(LINK) ? fallbackLink() : ""}
          <tr>
            <td style="padding:24px 40px 0 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr><td style="border-top:1px solid #EEF2F7;font-size:0;line-height:0;">&nbsp;</td></tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 40px 36px 40px;font-family:${FONT};font-size:13px;line-height:20px;color:${MUTED};">${note}</td>
          </tr>
        </table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
          <tr>
            <td align="center" style="padding:24px 24px 0 24px;font-family:${FONT};font-size:12px;line-height:18px;color:${FAINT};">
              ${why}
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:14px 24px 0 24px;font-family:${FONT};font-size:12px;line-height:18px;color:${FAINT};">
              <a href="${SITE}" style="color:${FOOT_LINK};text-decoration:none;font-weight:600;">Slotly</a> &middot; Scheduling, built for both sides of the meeting${ADDRESS}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;
  }

  const codeBox = `
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EEF4FF;border:1px solid #DCE6FF;border-radius:12px;">
                <tr>
                  <td align="center" style="padding:18px 12px;font-family:'SFMono-Regular',Menlo,Consolas,'Courier New',monospace;font-size:30px;line-height:36px;font-weight:700;letter-spacing:10px;color:${INK};">{{ .Token }}</td>
                </tr>
              </table>`;
  const once = "This link works once and expires after a short time.";

  return {
    confirmation: { subject: "Confirm your Slotly account", html: layout({
      preheader: "One click to finish creating your Slotly account.",
      title: "Confirm your email",
      intro: "Welcome to Slotly! Confirm <strong style=\"color:" + INK + ";\">{{ .Email }}</strong> to finish creating your account.",
      action: button("Confirm email"),
      note: once,
      why: "You're getting this because someone signed up for Slotly with this address. If it wasn't you, ignore this email and no account will be created.",
    }) },
    invite: { subject: "You've been invited to Slotly", html: layout({
      preheader: "Accept your invite to set up your Slotly account.",
      title: "You're invited to Slotly",
      intro: "You've been invited to join Slotly with <strong style=\"color:" + INK + ";\">{{ .Email }}</strong>. Accept the invite to set up your account.",
      action: button("Accept invite"),
      note: once,
      why: "You're getting this because someone invited this address to Slotly. If you weren't expecting it, you can ignore this email.",
    }) },
    magic_link: { subject: "Your Slotly sign-in link", html: layout({
      preheader: "Your one-time link to sign in to Slotly.",
      title: "Sign in to Slotly",
      intro: "Use the button below to sign in as <strong style=\"color:" + INK + ";\">{{ .Email }}</strong>. No password needed.",
      action: button("Sign in"),
      note: once,
      why: "You're getting this because someone asked to sign in to Slotly with this address. If it wasn't you, ignore this email; your account stays safe.",
    }) },
    email_change: { subject: "Confirm your new Slotly email", html: layout({
      preheader: "Confirm the new email address for your Slotly account.",
      title: "Confirm your new email",
      intro: "You asked to change your Slotly email from <strong style=\"color:" + INK + ";\">{{ .Email }}</strong> to <strong style=\"color:" + INK + ";\">{{ .NewEmail }}</strong>. Confirm to finish the change.",
      action: button("Confirm new email"),
      note: "Until you confirm, your account keeps using your current email.",
      why: "You're getting this because someone asked to change a Slotly account's email to this address. If it wasn't you, ignore this email and " + CONTACT + ".",
    }) },
    recovery: { subject: "Reset your Slotly password", html: layout({
      preheader: "Choose a new password for your Slotly account.",
      title: "Reset your password",
      intro: "We got a request to reset the password for <strong style=\"color:" + INK + ";\">{{ .Email }}</strong>. Choose a new password using the button below.",
      action: button("Reset password"),
      note: "This link works once and expires after a short time. Your current password keeps working until you set a new one.",
      why: "You're getting this because someone asked to reset the password for this Slotly account. If it wasn't you, ignore this email; your password won't change.",
    }) },
    reauthentication: { subject: "Your Slotly verification code", html: layout({
      preheader: "Your Slotly verification code is inside.",
      title: "Your verification code",
      intro: "Enter this code in Slotly to confirm it's you:",
      action: codeBox,
      note: "The code expires soon. Never share it with anyone; Slotly will never ask you for it.",
      why: "You're getting this because a sensitive change was started on your Slotly account. If it wasn't you, change your password and " + CONTACT + ".",
    }) },
  };
}
