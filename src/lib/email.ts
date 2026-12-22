// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { Resend } from "resend";
import { MARKETING_URL } from "@/lib/urls";

const apiKey = process.env.RESEND_API_KEY;
const fromAddress =
  process.env.RESEND_FROM ?? "Slotly <onboarding@resend.dev>";
const defaultReplyTo = process.env.RESEND_REPLY_TO;

const resend = apiKey ? new Resend(apiKey) : null;

export type EmailDeliveryReadiness = {
  configured: boolean;
  sender: string;
  senderEmail: string | null;
  senderDomain: string | null;
  replyTo: string | null;
  usesDefaultSender: boolean;
  checks: Array<{
    label: string;
    status: "ready" | "action" | "optional";
    detail: string;
  }>;
};

export function getEmailDeliveryReadiness(): EmailDeliveryReadiness {
  const senderEmail = extractEmail(fromAddress);
  const senderDomain = senderEmail?.split("@")[1] ?? null;
  const usesDefaultSender = senderEmail === "onboarding@resend.dev";

  return {
    configured: Boolean(apiKey) && Boolean(senderEmail) && !usesDefaultSender,
    sender: fromAddress,
    senderEmail,
    senderDomain,
    replyTo: defaultReplyTo ?? null,
    usesDefaultSender,
    checks: [
      {
        label: "Resend API key",
        status: apiKey ? "ready" : "action",
        detail: apiKey
          ? "RESEND_API_KEY is present."
          : "Add RESEND_API_KEY in Vercel before relying on booking emails.",
      },
      {
        label: "Verified sender",
        status: senderEmail && !usesDefaultSender ? "ready" : "action",
        detail:
          senderEmail && !usesDefaultSender
            ? `RESEND_FROM is set to ${fromAddress}.`
            : "Set RESEND_FROM to a sender on your verified domain instead of the Resend onboarding sender.",
      },
      {
        label: "Sender domain",
        status: senderDomain && senderDomain !== "resend.dev" ? "ready" : "action",
        detail: senderDomain
          ? `Sender domain: ${senderDomain}. Confirm SPF/DKIM are verified in Resend.`
          : "Use a sender address with a real domain, for example notifications@yourdomain.com.",
      },
      {
        label: "Reply-to",
        status: defaultReplyTo ? "ready" : "optional",
        detail: defaultReplyTo
          ? `Replies route to ${defaultReplyTo}.`
          : "Optional: set RESEND_REPLY_TO so invitee replies land in a monitored inbox.",
      },
    ],
  };
}

type SendResult =
  | { ok: true; id?: string; mocked?: boolean }
  | { ok: false; error: string };

async function send({
  to,
  subject,
  text,
  html,
  replyTo,
}: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
}): Promise<SendResult> {
  if (!resend) {
    if (process.env.NODE_ENV === "production") {
      console.error("[email:provider-missing]", { to: maskEmail(to), subject });
      return {
        ok: false,
        error: "Email provider is not configured. Set RESEND_API_KEY.",
      };
    }
    console.log("[email:mock]", { to: maskEmail(to), subject, text });
    return { ok: true, mocked: true };
  }
  try {
    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to,
      subject,
      text,
      ...(html ? { html } : {}),
      ...(replyTo || defaultReplyTo ? { replyTo: replyTo ?? defaultReplyTo } : {}),
    });
    if (error) {
      console.error("[email:resend-error]", error);
      return { ok: false, error: error.message };
    }
    console.log("[email:sent]", { to: maskEmail(to), id: data?.id });
    return { ok: true, id: data?.id };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown email error";
    console.error("[email:exception]", msg);
    return { ok: false, error: msg };
  }
}

export async function sendProductionTestEmail({
  to,
  name,
}: {
  to: string;
  name: string;
}) {
  const text = [
    `Hi ${name},`,
    ``,
    `This is a Slotly production email test.`,
    ``,
    `If this landed in the expected inbox, RESEND_API_KEY, RESEND_FROM, DNS verification, and delivery are working for this sender path.`,
    ``,
    `Sent at: ${new Date().toISOString()}`,
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");

  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">Email test</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">Slotly email delivery is being verified</h1>
        <p style="margin:0 0 16px;color:#475569;font-size:14px;line-height:1.6;">Hi ${escapeHtml(name)}, this is a production email test from Slotly.</p>
        <p style="margin:0 0 16px;color:#475569;font-size:14px;line-height:1.6;">If this landed in the expected inbox, the configured sender path is ready for booking confirmations, cancellations, reminders, and launch QA.</p>
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:14px 0;margin:18px 0;color:#475569;font-size:13px;line-height:1.6;">
          <p style="margin:0;"><strong>Sent at:</strong> ${escapeHtml(new Date().toISOString())}</p>
          <p style="margin:6px 0 0;"><strong>Sender:</strong> ${escapeHtml(fromAddress)}</p>
        </div>
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to,
    subject: "Slotly production email test",
    text,
    html,
  });
}

type BookingConfirmation = {
  bookingId: string;
  cancelToken: string;
  rescheduleToken: string;
  guestEmail: string;
  guestName: string;
  hostName: string;
  eventTitle: string;
  companyLogoUrl?: string | null;
  emailSignature?: string | null;
  confirmationEmailIntro?: string | null;
  location?: string | null;
  startTime: Date;
  duration: number;
  guestTz: string;
};

export async function sendBookingConfirmation(payload: BookingConfirmation) {
  const cancelUrl = `${MARKETING_URL}/booking/cancel/${payload.cancelToken}`;
  const rescheduleUrl = `${MARKETING_URL}/booking/reschedule/${payload.rescheduleToken}`;
  const when = payload.startTime.toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: payload.guestTz,
    timeZoneName: "short",
  });

  const text = [
    `Hi ${payload.guestName},`,
    ``,
    `Your meeting with ${payload.hostName} is confirmed.`,
    ...(payload.confirmationEmailIntro ? [``, payload.confirmationEmailIntro] : []),
    ``,
    `  Event:     ${payload.eventTitle}`,
    `  When:      ${when}`,
    `  Length:    ${payload.duration} minutes`,
    ...(payload.location ? [`  Location:  ${payload.location}`] : []),
    `  Time zone: ${payload.guestTz}`,
    ...(payload.companyLogoUrl ? [``, `Company logo: ${payload.companyLogoUrl}`] : []),
    ...(payload.emailSignature ? [``, payload.emailSignature] : []),
    ``,
    `If you need to reschedule, reply to this email.`,
    ``,
    `Manage this booking:`,
    `  Reschedule: ${rescheduleUrl}`,
    `  Cancel:     ${cancelUrl}`,
    ``,
    `— Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        ${
          payload.companyLogoUrl
            ? `<div style="margin-bottom:24px;"><img src="${escapeHtml(payload.companyLogoUrl)}" alt="" style="max-width:160px;max-height:64px;object-fit:contain;" /></div>`
            : ""
        }
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">Meeting confirmed</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">${escapeHtml(payload.eventTitle)}</h1>
        <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">Hi ${escapeHtml(payload.guestName)}, your meeting with ${escapeHtml(payload.hostName)} is confirmed.</p>
        ${
          payload.confirmationEmailIntro
            ? `<p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.confirmationEmailIntro)}</p>`
            : ""
        }
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:16px 0;margin-bottom:22px;">
          <p style="margin:0 0 8px;font-size:14px;"><strong>When:</strong> ${escapeHtml(when)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Length:</strong> ${payload.duration} minutes</p>
          ${
            payload.location
              ? `<p style="margin:0 0 8px;font-size:14px;"><strong>Location:</strong> ${escapeHtml(payload.location)}</p>`
              : ""
          }
          <p style="margin:0;font-size:14px;"><strong>Time zone:</strong> ${escapeHtml(payload.guestTz)}</p>
        </div>
        <p style="margin:0 0 14px;color:#475569;font-size:14px;line-height:1.6;">Need to change plans?</p>
        ${
          payload.emailSignature
            ? `<div style="margin:0 0 22px;border-left:3px solid #315cf6;background:#f8fbff;padding:12px 14px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.emailSignature).replaceAll("\n", "<br />")}</div>`
            : ""
        }
        <p style="margin:0 0 22px;">
          <a href="${rescheduleUrl}" style="display:inline-block;margin-right:8px;margin-bottom:8px;border-radius:8px;background:#315cf6;color:#ffffff;padding:10px 14px;text-decoration:none;font-size:13px;font-weight:700;">Reschedule</a>
          <a href="${cancelUrl}" style="display:inline-block;margin-bottom:8px;border-radius:8px;border:1px solid #dce8ff;color:#315cf6;padding:9px 13px;text-decoration:none;font-size:13px;font-weight:700;">Cancel</a>
        </p>
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to: payload.guestEmail,
    subject: `Confirmed: ${payload.eventTitle} with ${payload.hostName}`,
    text,
    html,
  });
}

export async function sendBookingRequestReceived(payload: BookingConfirmation) {
  const cancelUrl = `${MARKETING_URL}/booking/cancel/${payload.cancelToken}`;
  const when = payload.startTime.toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: payload.guestTz,
    timeZoneName: "short",
  });

  const text = [
    `Hi ${payload.guestName},`,
    ``,
    `Your request for ${payload.eventTitle} with ${payload.hostName} was received.`,
    `The host will review it and you will receive a confirmation if it is approved.`,
    ``,
    `  Requested time: ${when}`,
    `  Length:         ${payload.duration} minutes`,
    `  Time zone:      ${payload.guestTz}`,
    ...(payload.companyLogoUrl ? [``, `Company logo: ${payload.companyLogoUrl}`] : []),
    ...(payload.emailSignature ? [``, payload.emailSignature] : []),
    ``,
    `Need to cancel the request?`,
    cancelUrl,
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        ${
          payload.companyLogoUrl
            ? `<div style="margin-bottom:24px;"><img src="${escapeHtml(payload.companyLogoUrl)}" alt="" style="max-width:160px;max-height:64px;object-fit:contain;" /></div>`
            : ""
        }
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">Request received</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">${escapeHtml(payload.eventTitle)}</h1>
        <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">Hi ${escapeHtml(payload.guestName)}, your request with ${escapeHtml(payload.hostName)} is waiting for host approval.</p>
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:16px 0;margin-bottom:22px;">
          <p style="margin:0 0 8px;font-size:14px;"><strong>Requested time:</strong> ${escapeHtml(when)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Length:</strong> ${payload.duration} minutes</p>
          <p style="margin:0;font-size:14px;"><strong>Time zone:</strong> ${escapeHtml(payload.guestTz)}</p>
        </div>
        ${
          payload.emailSignature
            ? `<div style="margin:0 0 22px;border-left:3px solid #315cf6;background:#f8fbff;padding:12px 14px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.emailSignature).replaceAll("\n", "<br />")}</div>`
            : ""
        }
        <p style="margin:0 0 22px;">
          <a href="${cancelUrl}" style="display:inline-block;border-radius:8px;border:1px solid #dce8ff;color:#315cf6;padding:9px 13px;text-decoration:none;font-size:13px;font-weight:700;">Cancel request</a>
        </p>
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to: payload.guestEmail,
    subject: `Request received: ${payload.eventTitle} with ${payload.hostName}`,
    text,
    html,
  });
}

type BookingRequestDeclined = {
  guestEmail: string;
  guestName: string;
  hostName: string;
  eventTitle: string;
  startTime: Date;
  duration: number;
  guestTz: string;
  reason?: string | null;
  companyLogoUrl?: string | null;
  emailSignature?: string | null;
};

export async function sendBookingRequestDeclined(
  payload: BookingRequestDeclined,
) {
  const when = formatEmailDate(payload.startTime, payload.guestTz);
  const text = [
    `Hi ${payload.guestName},`,
    ``,
    `Your request for ${payload.eventTitle} with ${payload.hostName} was not approved.`,
    ``,
    `  Requested time: ${when}`,
    `  Length:         ${payload.duration} minutes`,
    `  Time zone:      ${payload.guestTz}`,
    ...(payload.reason ? [`  Reason:         ${payload.reason}`] : []),
    ...(payload.emailSignature ? [``, payload.emailSignature] : []),
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        ${
          payload.companyLogoUrl
            ? `<div style="margin-bottom:24px;"><img src="${escapeHtml(payload.companyLogoUrl)}" alt="" style="max-width:160px;max-height:64px;object-fit:contain;" /></div>`
            : ""
        }
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">Request declined</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">${escapeHtml(payload.eventTitle)}</h1>
        <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">Hi ${escapeHtml(payload.guestName)}, your request with ${escapeHtml(payload.hostName)} was not approved.</p>
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:16px 0;margin-bottom:22px;">
          <p style="margin:0 0 8px;font-size:14px;"><strong>Requested time:</strong> ${escapeHtml(when)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Length:</strong> ${payload.duration} minutes</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Time zone:</strong> ${escapeHtml(payload.guestTz)}</p>
          ${
            payload.reason
              ? `<p style="margin:0;font-size:14px;"><strong>Reason:</strong> ${escapeHtml(payload.reason)}</p>`
              : ""
          }
        </div>
        ${
          payload.emailSignature
            ? `<div style="margin:0 0 22px;border-left:3px solid #315cf6;background:#f8fbff;padding:12px 14px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.emailSignature).replaceAll("\n", "<br />")}</div>`
            : ""
        }
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to: payload.guestEmail,
    subject: `Request declined: ${payload.eventTitle} with ${payload.hostName}`,
    text,
    html,
  });
}

type HostBookingNotification = {
  hostEmail: string;
  hostName: string;
  guestName: string;
  guestEmail: string;
  additionalGuestEmails?: string[];
  guestPhone?: string | null;
  eventTitle: string;
  location?: string | null;
  notes?: string | null;
  startTime: Date;
  duration: number;
  hostTz: string;
  companyLogoUrl?: string | null;
  emailSignature?: string | null;
};

export async function sendHostBookingNotification(
  payload: HostBookingNotification,
) {
  const when = formatEmailDate(payload.startTime, payload.hostTz);
  const text = [
    `Hi ${payload.hostName},`,
    ``,
    `${payload.guestName} booked ${payload.eventTitle}.`,
    ``,
    `  Guest:     ${payload.guestName} <${payload.guestEmail}>`,
    ...formatAdditionalGuestsForEmail(payload.additionalGuestEmails),
    ...(payload.guestPhone ? [`  Phone:     ${payload.guestPhone}`] : []),
    `  When:      ${when}`,
    `  Length:    ${payload.duration} minutes`,
    ...(payload.location ? [`  Location:  ${payload.location}`] : []),
    ...(payload.notes ? [``, `Notes:`, payload.notes] : []),
    ...(payload.emailSignature ? [``, payload.emailSignature] : []),
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        ${
          payload.companyLogoUrl
            ? `<div style="margin-bottom:24px;"><img src="${escapeHtml(payload.companyLogoUrl)}" alt="" style="max-width:160px;max-height:64px;object-fit:contain;" /></div>`
            : ""
        }
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">New booking</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">${escapeHtml(payload.eventTitle)}</h1>
        <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">Hi ${escapeHtml(payload.hostName)}, ${escapeHtml(payload.guestName)} booked a time with you.</p>
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:16px 0;margin-bottom:22px;">
          <p style="margin:0 0 8px;font-size:14px;"><strong>Guest:</strong> ${escapeHtml(payload.guestName)} &lt;${escapeHtml(payload.guestEmail)}&gt;</p>
          ${formatAdditionalGuestsForHtml(payload.additionalGuestEmails)}
          ${
            payload.guestPhone
              ? `<p style="margin:0 0 8px;font-size:14px;"><strong>Phone:</strong> ${escapeHtml(payload.guestPhone)}</p>`
              : ""
          }
          <p style="margin:0 0 8px;font-size:14px;"><strong>When:</strong> ${escapeHtml(when)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Length:</strong> ${payload.duration} minutes</p>
          ${
            payload.location
              ? `<p style="margin:0 0 8px;font-size:14px;"><strong>Location:</strong> ${escapeHtml(payload.location)}</p>`
              : ""
          }
          ${
            payload.notes
              ? `<p style="margin:0;font-size:14px;"><strong>Notes:</strong> ${escapeHtml(payload.notes)}</p>`
              : ""
          }
        </div>
        ${
          payload.emailSignature
            ? `<div style="margin:0 0 22px;border-left:3px solid #315cf6;background:#f8fbff;padding:12px 14px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.emailSignature).replaceAll("\n", "<br />")}</div>`
            : ""
        }
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to: payload.hostEmail,
    subject: `New booking: ${payload.eventTitle} with ${payload.guestName}`,
    text,
    html,
  });
}

type HostBookingApprovalRequest = HostBookingNotification & {
  bookingId: string;
  approvalToken: string;
};

export async function sendHostBookingApprovalRequest(
  payload: HostBookingApprovalRequest,
) {
  const when = formatEmailDate(payload.startTime, payload.hostTz);
  const manageUrl = `${MARKETING_URL}/dashboard/bookings`;
  const approveUrl = `${MARKETING_URL}/booking/approval/${payload.approvalToken}/approve`;
  const declineUrl = `${MARKETING_URL}/booking/approval/${payload.approvalToken}/decline`;
  const text = [
    `Hi ${payload.hostName},`,
    ``,
    `${payload.guestName} requested ${payload.eventTitle}.`,
    ``,
    `  Guest:     ${payload.guestName} <${payload.guestEmail}>`,
    ...formatAdditionalGuestsForEmail(payload.additionalGuestEmails),
    ...(payload.guestPhone ? [`  Phone:     ${payload.guestPhone}`] : []),
    `  When:      ${when}`,
    `  Length:    ${payload.duration} minutes`,
    ...(payload.notes ? [``, `Notes:`, payload.notes] : []),
    ``,
    `Approve or decline this request:`,
    `  Approve: ${approveUrl}`,
    `  Decline: ${declineUrl}`,
    `  Manage:  ${manageUrl}`,
    ...(payload.emailSignature ? [``, payload.emailSignature] : []),
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        ${
          payload.companyLogoUrl
            ? `<div style="margin-bottom:24px;"><img src="${escapeHtml(payload.companyLogoUrl)}" alt="" style="max-width:160px;max-height:64px;object-fit:contain;" /></div>`
            : ""
        }
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">Approval requested</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">${escapeHtml(payload.eventTitle)}</h1>
        <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.guestName)} requested a time with you. Approve or decline it directly from this email.</p>
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:16px 0;margin-bottom:22px;">
          <p style="margin:0 0 8px;font-size:14px;"><strong>Guest:</strong> ${escapeHtml(payload.guestName)} &lt;${escapeHtml(payload.guestEmail)}&gt;</p>
          ${formatAdditionalGuestsForHtml(payload.additionalGuestEmails)}
          ${
            payload.guestPhone
              ? `<p style="margin:0 0 8px;font-size:14px;"><strong>Phone:</strong> ${escapeHtml(payload.guestPhone)}</p>`
              : ""
          }
          <p style="margin:0 0 8px;font-size:14px;"><strong>When:</strong> ${escapeHtml(when)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Length:</strong> ${payload.duration} minutes</p>
          ${
            payload.notes
              ? `<p style="margin:0;font-size:14px;"><strong>Notes:</strong> ${escapeHtml(payload.notes)}</p>`
              : ""
          }
        </div>
        <p style="margin:0 0 22px;">
          <a href="${approveUrl}" style="display:inline-block;margin-right:8px;margin-bottom:8px;border-radius:8px;background:#315cf6;color:#ffffff;padding:10px 14px;text-decoration:none;font-size:13px;font-weight:700;">Approve</a>
          <a href="${declineUrl}" style="display:inline-block;margin-right:8px;margin-bottom:8px;border-radius:8px;background:#ffffff;color:#b42318;border:1px solid #fecaca;padding:10px 14px;text-decoration:none;font-size:13px;font-weight:700;">Decline</a>
          <a href="${manageUrl}" style="display:inline-block;margin-bottom:8px;border-radius:8px;background:#f8fbff;color:#315cf6;border:1px solid #dce8ff;padding:10px 14px;text-decoration:none;font-size:13px;font-weight:700;">Open dashboard</a>
        </p>
        ${
          payload.emailSignature
            ? `<div style="margin:0 0 22px;border-left:3px solid #315cf6;background:#f8fbff;padding:12px 14px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.emailSignature).replaceAll("\n", "<br />")}</div>`
            : ""
        }
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to: payload.hostEmail,
    subject: `Approval needed: ${payload.eventTitle} with ${payload.guestName}`,
    text,
    html,
    replyTo: payload.guestEmail,
  });
}

type BookingPaymentRequest = {
  guestEmail: string;
  guestName: string;
  hostName: string;
  eventTitle: string;
  startTime: Date;
  duration: number;
  guestTz: string;
  amountCents: number;
  currency: string;
  checkoutUrl: string;
  companyLogoUrl?: string | null;
  emailSignature?: string | null;
};

export async function sendBookingPaymentRequest(payload: BookingPaymentRequest) {
  const when = formatEmailDate(payload.startTime, payload.guestTz);
  const amount = formatMoney(payload.amountCents, payload.currency);
  const text = [
    `Hi ${payload.guestName},`,
    ``,
    `${payload.hostName} approved your request for ${payload.eventTitle}.`,
    `Complete payment to confirm the booking.`,
    ``,
    `  Event:  ${payload.eventTitle}`,
    `  When:   ${when}`,
    `  Length: ${payload.duration} minutes`,
    `  Amount: ${amount}`,
    ``,
    `Pay now:`,
    payload.checkoutUrl,
    ...(payload.emailSignature ? [``, payload.emailSignature] : []),
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        ${
          payload.companyLogoUrl
            ? `<div style="margin-bottom:24px;"><img src="${escapeHtml(payload.companyLogoUrl)}" alt="" style="max-width:160px;max-height:64px;object-fit:contain;" /></div>`
            : ""
        }
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">Request approved</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">Complete payment</h1>
        <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">Hi ${escapeHtml(payload.guestName)}, your request with ${escapeHtml(payload.hostName)} was approved. Complete payment to confirm the booking.</p>
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:16px 0;margin-bottom:22px;">
          <p style="margin:0 0 8px;font-size:14px;"><strong>Event:</strong> ${escapeHtml(payload.eventTitle)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>When:</strong> ${escapeHtml(when)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Length:</strong> ${payload.duration} minutes</p>
          <p style="margin:0;font-size:14px;"><strong>Amount:</strong> ${escapeHtml(amount)}</p>
        </div>
        <p style="margin:0 0 22px;">
          <a href="${payload.checkoutUrl}" style="display:inline-block;border-radius:8px;background:#315cf6;color:#ffffff;padding:10px 14px;text-decoration:none;font-size:13px;font-weight:700;">Pay to confirm</a>
        </p>
        ${
          payload.emailSignature
            ? `<div style="margin:0 0 22px;border-left:3px solid #315cf6;background:#f8fbff;padding:12px 14px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.emailSignature).replaceAll("\n", "<br />")}</div>`
            : ""
        }
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to: payload.guestEmail,
    subject: `Payment needed: ${payload.eventTitle} with ${payload.hostName}`,
    text,
    html,
  });
}

type BookingReminder = {
  guestEmail: string;
  guestName: string;
  hostName: string;
  eventTitle: string;
  startTime: Date;
  duration: number;
  companyLogoUrl?: string | null;
  emailSignature?: string | null;
  reminderEmailIntro?: string | null;
  guestTz: string;
  rescheduleToken: string;
  cancelToken: string;
  minutesBefore: number;
};

export async function sendBookingReminder(payload: BookingReminder) {
  const cancelUrl = `${MARKETING_URL}/booking/cancel/${payload.cancelToken}`;
  const rescheduleUrl = `${MARKETING_URL}/booking/reschedule/${payload.rescheduleToken}`;
  const when = payload.startTime.toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: payload.guestTz,
    timeZoneName: "short",
  });
  const lead =
    payload.minutesBefore >= 60
      ? `${Math.round(payload.minutesBefore / 60)} hour${
          Math.round(payload.minutesBefore / 60) === 1 ? "" : "s"
        }`
      : `${payload.minutesBefore} minutes`;

  const text = [
    `Hi ${payload.guestName},`,
    ``,
    `Reminder: ${payload.eventTitle} with ${payload.hostName} starts in ${lead}.`,
    ...(payload.reminderEmailIntro ? [``, payload.reminderEmailIntro] : []),
    ``,
    `  When:      ${when}`,
    `  Length:    ${payload.duration} minutes`,
    `  Time zone: ${payload.guestTz}`,
    ...(payload.emailSignature ? [``, payload.emailSignature] : []),
    ``,
    `Manage this booking:`,
    `  Reschedule: ${rescheduleUrl}`,
    `  Cancel:     ${cancelUrl}`,
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        ${
          payload.companyLogoUrl
            ? `<div style="margin-bottom:24px;"><img src="${escapeHtml(payload.companyLogoUrl)}" alt="" style="max-width:160px;max-height:64px;object-fit:contain;" /></div>`
            : ""
        }
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">Meeting reminder</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">${escapeHtml(payload.eventTitle)}</h1>
        <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">Hi ${escapeHtml(payload.guestName)}, this meeting with ${escapeHtml(payload.hostName)} starts in ${escapeHtml(lead)}.</p>
        ${
          payload.reminderEmailIntro
            ? `<p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.reminderEmailIntro)}</p>`
            : ""
        }
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:16px 0;margin-bottom:22px;">
          <p style="margin:0 0 8px;font-size:14px;"><strong>When:</strong> ${escapeHtml(when)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Length:</strong> ${payload.duration} minutes</p>
          <p style="margin:0;font-size:14px;"><strong>Time zone:</strong> ${escapeHtml(payload.guestTz)}</p>
        </div>
        <p style="margin:0 0 22px;">
          <a href="${rescheduleUrl}" style="display:inline-block;margin-right:8px;margin-bottom:8px;border-radius:8px;background:#315cf6;color:#ffffff;padding:10px 14px;text-decoration:none;font-size:13px;font-weight:700;">Reschedule</a>
          <a href="${cancelUrl}" style="display:inline-block;margin-bottom:8px;border-radius:8px;border:1px solid #dce8ff;color:#315cf6;padding:9px 13px;text-decoration:none;font-size:13px;font-weight:700;">Cancel</a>
        </p>
        ${
          payload.emailSignature
            ? `<div style="margin:0 0 22px;border-left:3px solid #315cf6;background:#f8fbff;padding:12px 14px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.emailSignature).replaceAll("\n", "<br />")}</div>`
            : ""
        }
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to: payload.guestEmail,
    subject: `Reminder: ${payload.eventTitle} with ${payload.hostName}`,
    text,
    html,
  });
}

type HostBookingReminder = {
  hostEmail: string;
  hostName: string;
  guestName: string;
  guestEmail: string;
  eventTitle: string;
  startTime: Date;
  duration: number;
  hostTz: string;
  notes?: string | null;
  minutesBefore: number;
};

export async function sendHostBookingReminder(payload: HostBookingReminder) {
  const when = payload.startTime.toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: payload.hostTz,
    timeZoneName: "short",
  });
  const lead =
    payload.minutesBefore >= 60
      ? `${Math.round(payload.minutesBefore / 60)} hour${
          Math.round(payload.minutesBefore / 60) === 1 ? "" : "s"
        }`
      : `${payload.minutesBefore} minutes`;

  const text = [
    `Hi ${payload.hostName},`,
    ``,
    `Heads up: ${payload.eventTitle} with ${payload.guestName} starts in ${lead}.`,
    ``,
    `  Invitee:   ${payload.guestName} <${payload.guestEmail}>`,
    `  When:      ${when}`,
    `  Length:    ${payload.duration} minutes`,
    ...(payload.notes ? [`  Notes:     ${payload.notes}`] : []),
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">Host reminder</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">${escapeHtml(payload.eventTitle)}</h1>
        <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">Hi ${escapeHtml(payload.hostName)}, this meeting with ${escapeHtml(payload.guestName)} starts in ${escapeHtml(lead)}.</p>
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:16px 0;margin-bottom:22px;">
          <p style="margin:0 0 8px;font-size:14px;"><strong>Invitee:</strong> ${escapeHtml(payload.guestName)} &lt;${escapeHtml(payload.guestEmail)}&gt;</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>When:</strong> ${escapeHtml(when)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Length:</strong> ${payload.duration} minutes</p>
          ${
            payload.notes
              ? `<p style="margin:0;font-size:14px;"><strong>Notes:</strong> ${escapeHtml(payload.notes)}</p>`
              : ""
          }
        </div>
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to: payload.hostEmail,
    subject: `Host reminder: ${payload.eventTitle} with ${payload.guestName}`,
    text,
    html,
  });
}

type BookingFollowUp = {
  guestEmail: string;
  guestName: string;
  hostName: string;
  eventTitle: string;
  startTime: Date;
  duration: number;
  guestTz: string;
  companyLogoUrl?: string | null;
  emailSignature?: string | null;
};

export async function sendBookingFollowUp(payload: BookingFollowUp) {
  const when = payload.startTime.toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: payload.guestTz,
    timeZoneName: "short",
  });
  const text = [
    `Hi ${payload.guestName},`,
    ``,
    `Thanks for meeting with ${payload.hostName}.`,
    ``,
    `  Event:     ${payload.eventTitle}`,
    `  When:      ${when}`,
    `  Length:    ${payload.duration} minutes`,
    `  Time zone: ${payload.guestTz}`,
    ...(payload.companyLogoUrl ? [``, `Company logo: ${payload.companyLogoUrl}`] : []),
    ...(payload.emailSignature ? [``, payload.emailSignature] : []),
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        ${
          payload.companyLogoUrl
            ? `<div style="margin-bottom:24px;"><img src="${escapeHtml(payload.companyLogoUrl)}" alt="" style="max-width:160px;max-height:64px;object-fit:contain;" /></div>`
            : ""
        }
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">Follow-up</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">${escapeHtml(payload.eventTitle)}</h1>
        <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">Hi ${escapeHtml(payload.guestName)}, thanks for meeting with ${escapeHtml(payload.hostName)}.</p>
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:16px 0;margin-bottom:22px;">
          <p style="margin:0 0 8px;font-size:14px;"><strong>When:</strong> ${escapeHtml(when)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Length:</strong> ${payload.duration} minutes</p>
          <p style="margin:0;font-size:14px;"><strong>Time zone:</strong> ${escapeHtml(payload.guestTz)}</p>
        </div>
        ${
          payload.emailSignature
            ? `<div style="margin:0 0 22px;border-left:3px solid #315cf6;background:#f8fbff;padding:12px 14px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.emailSignature).replaceAll("\n", "<br />")}</div>`
            : ""
        }
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to: payload.guestEmail,
    subject: `Follow-up: ${payload.eventTitle} with ${payload.hostName}`,
    text,
    html,
  });
}

type BookingCancellation = {
  recipientEmail: string;
  recipientName: string;
  guestName: string;
  hostName: string;
  eventTitle: string;
  startTime: Date;
  duration: number;
  guestTz: string;
  reason?: string | null;
  companyLogoUrl?: string | null;
  emailSignature?: string | null;
};

export async function sendBookingCancellation(payload: BookingCancellation) {
  const when = formatEmailDate(payload.startTime, payload.guestTz);
  const text = [
    `Hi ${payload.recipientName},`,
    ``,
    `${payload.eventTitle} with ${payload.hostName} has been cancelled.`,
    ``,
    `  Invitee:   ${payload.guestName}`,
    `  When:      ${when}`,
    `  Length:    ${payload.duration} minutes`,
    `  Time zone: ${payload.guestTz}`,
    ...(payload.reason ? [`  Reason:    ${payload.reason}`] : []),
    ...(payload.emailSignature ? [``, payload.emailSignature] : []),
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        ${
          payload.companyLogoUrl
            ? `<div style="margin-bottom:24px;"><img src="${escapeHtml(payload.companyLogoUrl)}" alt="" style="max-width:160px;max-height:64px;object-fit:contain;" /></div>`
            : ""
        }
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">Booking cancelled</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">${escapeHtml(payload.eventTitle)}</h1>
        <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">Hi ${escapeHtml(payload.recipientName)}, this booking with ${escapeHtml(payload.hostName)} has been cancelled.</p>
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:16px 0;margin-bottom:22px;">
          <p style="margin:0 0 8px;font-size:14px;"><strong>Invitee:</strong> ${escapeHtml(payload.guestName)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>When:</strong> ${escapeHtml(when)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Length:</strong> ${payload.duration} minutes</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Time zone:</strong> ${escapeHtml(payload.guestTz)}</p>
          ${
            payload.reason
              ? `<p style="margin:0;font-size:14px;"><strong>Reason:</strong> ${escapeHtml(payload.reason)}</p>`
              : ""
          }
        </div>
        ${
          payload.emailSignature
            ? `<div style="margin:0 0 22px;border-left:3px solid #315cf6;background:#f8fbff;padding:12px 14px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.emailSignature).replaceAll("\n", "<br />")}</div>`
            : ""
        }
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to: payload.recipientEmail,
    subject: `Cancelled: ${payload.eventTitle}`,
    text,
    html,
  });
}

type BookingRescheduled = {
  recipientEmail: string;
  recipientName: string;
  guestName: string;
  eventTitle: string;
  oldStartTime: Date;
  newStartTime: Date;
  duration: number;
  guestTz: string;
  reason?: string | null;
  companyLogoUrl?: string | null;
  emailSignature?: string | null;
};

export async function sendBookingRescheduled(payload: BookingRescheduled) {
  const oldWhen = formatEmailDate(payload.oldStartTime, payload.guestTz);
  const newWhen = formatEmailDate(payload.newStartTime, payload.guestTz);
  const text = [
    `Hi ${payload.recipientName},`,
    ``,
    `${payload.eventTitle} with ${payload.guestName} has been rescheduled.`,
    ``,
    `  Previous:  ${oldWhen}`,
    `  New time:  ${newWhen}`,
    `  Length:    ${payload.duration} minutes`,
    `  Time zone: ${payload.guestTz}`,
    ...(payload.reason ? [`  Reason:    ${payload.reason}`] : []),
    ...(payload.emailSignature ? [``, payload.emailSignature] : []),
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  const html = `
    <div style="margin:0;padding:32px;background:#f8fbff;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce8ff;border-radius:16px;padding:28px;">
        ${
          payload.companyLogoUrl
            ? `<div style="margin-bottom:24px;"><img src="${escapeHtml(payload.companyLogoUrl)}" alt="" style="max-width:160px;max-height:64px;object-fit:contain;" /></div>`
            : ""
        }
        <p style="margin:0 0 12px;color:#315cf6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;">Booking rescheduled</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">${escapeHtml(payload.eventTitle)}</h1>
        <p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">Hi ${escapeHtml(payload.recipientName)}, ${escapeHtml(payload.guestName)} selected a new time.</p>
        <div style="border-top:1px solid #dce8ff;border-bottom:1px solid #dce8ff;padding:16px 0;margin-bottom:22px;">
          <p style="margin:0 0 8px;font-size:14px;"><strong>Previous:</strong> ${escapeHtml(oldWhen)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>New time:</strong> ${escapeHtml(newWhen)}</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Length:</strong> ${payload.duration} minutes</p>
          <p style="margin:0 0 8px;font-size:14px;"><strong>Time zone:</strong> ${escapeHtml(payload.guestTz)}</p>
          ${
            payload.reason
              ? `<p style="margin:0;font-size:14px;"><strong>Reason:</strong> ${escapeHtml(payload.reason)}</p>`
              : ""
          }
        </div>
        ${
          payload.emailSignature
            ? `<div style="margin:0 0 22px;border-left:3px solid #315cf6;background:#f8fbff;padding:12px 14px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(payload.emailSignature).replaceAll("\n", "<br />")}</div>`
            : ""
        }
        <p style="margin:0;color:#64748b;font-size:12px;">Powered by <a href="${MARKETING_URL}" style="color:#315cf6;text-decoration:none;">Slotly</a></p>
      </div>
    </div>
  `;

  return send({
    to: payload.recipientEmail,
    subject: `Rescheduled: ${payload.eventTitle}`,
    text,
    html,
  });
}

type TeamInviteEmail = {
  to: string;
  inviterName: string;
  teamName: string;
  role: "ADMIN" | "MEMBER";
  acceptUrl: string;
  expiresAt: Date;
};

export async function sendTeamInvite(payload: TeamInviteEmail) {
  const expires = payload.expiresAt.toLocaleString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const text = [
    `${payload.inviterName} invited you to join "${payload.teamName}" on Slotly as ${payload.role.toLowerCase()}.`,
    ``,
    `Accept your invite:`,
    payload.acceptUrl,
    ``,
    `This invite expires on ${expires}.`,
    ``,
    `— Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");

  return send({
    to: payload.to,
    subject: `${payload.inviterName} invited you to ${payload.teamName} on Slotly`,
    text,
  });
}

export function buildInviteAcceptUrl(token: string): string {
  return `${MARKETING_URL}/invite/${token}`;
}

function maskEmail(address: string): string {
  const at = address.lastIndexOf("@");
  if (at <= 0) return "***";
  return `${address[0]}***${address.slice(at)}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function extractEmail(value: string) {
  const angleMatch = value.match(/<([^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)>/);
  if (angleMatch) return angleMatch[1].toLowerCase();

  const directMatch = value.match(/[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+/);
  return directMatch?.[0].toLowerCase() ?? null;
}

function formatEmailDate(date: Date, timeZone: string): string {
  return date.toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  });
}

function formatAdditionalGuestsForEmail(emails: string[] | undefined) {
  return emails?.length ? [`  Additional guests: ${emails.join(", ")}`] : [];
}

function formatAdditionalGuestsForHtml(emails: string[] | undefined) {
  if (!emails?.length) return "";
  return `<p style="margin:0 0 8px;font-size:14px;"><strong>Additional guests:</strong> ${escapeHtml(
    emails.join(", "),
  )}</p>`;
}

function formatMoney(amountCents: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amountCents / 100);
}

export async function sendAccountDeletionAlert({
  to,
  account,
  requestedAt,
  dueAt,
  reminder,
}: {
  to: string[];
  account: { id: string; email: string; name: string | null };
  requestedAt: Date;
  dueAt: Date;
  reminder?: { daysLeft: number };
}) {
  const due = dueAt.toISOString().slice(0, 10);
  const subject = reminder
    ? reminder.daysLeft < 0
      ? `OVERDUE: Slotly account deletion for ${account.email} was due ${due}`
      : `Reminder: delete Slotly account ${account.email} by ${due} (${reminder.daysLeft} days left)`
    : `Account deletion requested: ${account.email} (due ${due})`;
  const text = [
    reminder ? `An account deletion request is still open.` : `A user asked to delete their Slotly account.`,
    ``,
    `Account: ${account.name ?? "(no name)"} <${account.email}>`,
    `User ID: ${account.id}`,
    `Requested: ${requestedAt.toISOString()}`,
    `Delete by: ${due}`,
    ``,
    `To complete it:`,
    `1. Cancel any Stripe subscription for this customer.`,
    `2. Delete the user row (cascades to their data): DELETE FROM "users" WHERE id = '${account.id}';`,
    `3. Delete the sign-in account in Supabase: Authentication -> Users -> ${account.email}.`,
    `4. Mark the request reviewed at ${MARKETING_URL}/admin, then email the user that it is done.`,
    ``,
    `You get a daily reminder until it is marked reviewed.`,
  ].join("\n");
  return Promise.all(to.map((address) => send({ to: address, subject, text })));
}

export async function sendAccountDeletionReceipt({
  to,
  name,
  dueAt,
}: {
  to: string;
  name: string | null;
  dueAt: Date;
}) {
  const due = dueAt.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const text = [
    `Hi ${name ?? "there"},`,
    ``,
    `We received your request to delete your Slotly account and its data.`,
    `We will delete it by ${due} and email you when it is done.`,
    ``,
    `If you didn't ask for this, reply to this email right away.`,
    ``,
    `- Slotly`,
    `${MARKETING_URL}`,
  ].join("\n");
  return send({ to, subject: "We received your account deletion request", text });
}

/** Plain-text billing notices (trial, receipt, cancellation). Templates live in billing-emails.ts. */
export async function sendBillingEmail({ to, subject, text }: { to: string; subject: string; text: string }) {
  return send({ to, subject, text });
}
