import 'server-only';

import { Resend } from 'resend';
import { formatBookingShortDate } from '@/lib/bookings';
import { env } from '@/lib/env';
import type { Booking, Restaurant, SlotAlert } from '@/types/database';

export interface EmailSendResult {
  sent: boolean;
  id?: string;
  skipped?: boolean;
  fallbackLogged?: boolean;
  error?: string;
}

function getResendClient(): Resend | null {
  const apiKey = env.resendApiKey();
  if (!apiKey) return null;
  return new Resend(apiKey);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFromAddress(businessName: string): string {
  const raw = env.resendFromEmail();
  const safeName = businessName.replace(/[<>"]/g, '').trim() || 'VisitLoop';
  // If RESEND_FROM_EMAIL already includes display name syntax ("Name <email>"), keep as-is
  if (raw.includes('<') && raw.includes('>')) {
    return raw;
  }
  return `${safeName} via VisitLoop <${raw}>`;
}

export async function sendTransactionalEmail({
  to,
  subject,
  html,
  businessName,
  replyTo,
}: {
  to: string;
  subject: string;
  html: string;
  businessName: string;
  replyTo?: string;
}): Promise<EmailSendResult> {
  const cleanTo = to.trim();
  if (!cleanTo) {
    return { sent: false, skipped: true };
  }

  const from = sanitizeFromAddress(businessName);
  const resend = getResendClient();

  if (!resend) {
    console.info('[emailService:dev-fallback]', {
      from,
      to: cleanTo,
      subject,
      previewLength: html.length,
    });
    return { sent: false, skipped: true, fallbackLogged: true };
  }

  try {
    const response = await resend.emails.send({
      from,
      to: cleanTo,
      subject,
      html,
      ...(replyTo ? { replyTo } : {}),
    });

    if (response.error) {
      console.error('[emailService] Resend rejected email:', response.error.message);
      return { sent: false, error: response.error.message };
    }

    return { sent: true, id: response.data?.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Email send failure';
    console.error('[emailService] Send exception:', message);
    return { sent: false, error: message };
  }
}

function renderVisitLoopEmailShell({
  restaurantName,
  eyebrow,
  headline,
  accentHex = '#EA580C',
  bodyHtml,
  ctaLabel,
  ctaUrl,
  secondaryCtaLabel,
  secondaryCtaUrl,
}: {
  restaurantName: string;
  eyebrow: string;
  headline: string;
  accentHex?: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  secondaryCtaLabel?: string;
  secondaryCtaUrl?: string;
}): string {
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : '#EA580C';
  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px 12px;background-color:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181B;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:2px solid #18181B;">
      <tr>
        <td style="background-color:#18181B;padding:24px 28px;color:#FFFFFF;">
          <div style="display:inline-block;padding:4px 10px;border-radius:8px;background-color:${safeAccent};color:#FFFFFF;font-size:11px;font-weight:900;letter-spacing:1.4px;text-transform:uppercase;">
            ${escapeHtml(eyebrow)}
          </div>
          <h1 style="margin:12px 0 0;font-size:24px;font-weight:900;letter-spacing:-0.3px;color:#FFFFFF;">
            ${escapeHtml(restaurantName)}
          </h1>
        </td>
      </tr>
      <tr>
        <td style="height:6px;background-color:${safeAccent};font-size:0;line-height:0;">&nbsp;</td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h2 style="margin:0 0 14px;font-size:21px;font-weight:900;color:#18181B;">
            ${escapeHtml(headline)}
          </h2>
          ${bodyHtml}
          <div style="margin:26px 0 8px;text-align:center;">
            <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:14px 28px;background-color:${safeAccent};color:#FFFFFF;text-decoration:none;font-weight:900;font-size:13px;letter-spacing:0.8px;text-transform:uppercase;border-radius:14px;">
              ${escapeHtml(ctaLabel)}
            </a>
          </div>
          ${
            secondaryCtaLabel && secondaryCtaUrl
              ? `<div style="margin:12px 0 0;text-align:center;">
                   <a href="${escapeHtml(secondaryCtaUrl)}" style="font-size:12px;font-weight:700;color:#EA580C;text-decoration:underline;">
                     ${escapeHtml(secondaryCtaLabel)}
                   </a>
                 </div>`
              : ''
          }
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;background-color:#FAF8F5;border-top:1px solid #E7E5E4;font-size:11px;color:#78716C;text-align:center;">
          Powered by <strong style="color:#18181B;">VisitLoop</strong> · Direct Guest Reservations &amp; VIP Loyalty
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendBookingConfirmationEmail({
  restaurant,
  booking,
  manageUrl,
  menuUrl,
}: {
  restaurant: Pick<Restaurant, 'name' | 'owner_email'>;
  booking: Pick<
    Booking,
    'guest_name' | 'guest_email' | 'booking_date' | 'time_slot' | 'party_size' | 'service_or_table' | 'notes' | 'reference_code'
  >;
  manageUrl: string;
  menuUrl: string;
}): Promise<EmailSendResult> {
  if (!booking.guest_email?.trim()) {
    return { sent: false, skipped: true };
  }

  const shortDate = formatBookingShortDate(booking.booking_date);
  const tableLine = booking.service_or_table
    ? `<p style="margin:6px 0 0;font-size:13px;color:#57534E;"><strong>Table / Service:</strong> ${escapeHtml(booking.service_or_table)}</p>`
    : '';
  const notesLine = booking.notes
    ? `<p style="margin:6px 0 0;font-size:13px;color:#57534E;"><strong>Notes:</strong> ${escapeHtml(booking.notes)}</p>`
    : '';

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#44403C;">
      Hi ${escapeHtml(booking.guest_name)}, your reservation at <strong>${escapeHtml(restaurant.name)}</strong> is confirmed.
    </p>
    <div style="margin:18px 0;padding:18px;border-radius:16px;background-color:#FAF8F5;border:2px dashed #EA580C;text-align:center;">
      <div style="font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#78716C;">Confirmation Code</div>
      <div style="margin-top:4px;font-size:28px;font-weight:900;letter-spacing:3px;color:#EA580C;font-family:monospace;">${escapeHtml(booking.reference_code)}</div>
    </div>
    <div style="padding:14px 16px;border-radius:14px;background-color:#F5F5F4;border:1px solid #E7E5E4;">
      <p style="margin:0;font-size:13px;color:#18181B;"><strong>Date &amp; Time:</strong> ${escapeHtml(shortDate)} at ${escapeHtml(booking.time_slot)}</p>
      <p style="margin:6px 0 0;font-size:13px;color:#18181B;"><strong>Party Size:</strong> ${booking.party_size} ${booking.party_size === 1 ? 'Guest' : 'Guests'}</p>
      ${tableLine}
      ${notesLine}
    </div>
  `;

  const html = renderVisitLoopEmailShell({
    restaurantName: restaurant.name,
    eyebrow: 'Booking Confirmed',
    headline: `See you ${shortDate} at ${booking.time_slot}!`,
    bodyHtml,
    ctaLabel: 'View / Manage Booking',
    ctaUrl: manageUrl,
    secondaryCtaLabel: `Explore ${restaurant.name} Menu & Rewards`,
    secondaryCtaUrl: menuUrl,
  });

  return sendTransactionalEmail({
    to: booking.guest_email,
    subject: `Booking Confirmed (${booking.reference_code}) — ${restaurant.name}`,
    html,
    businessName: restaurant.name,
    replyTo: restaurant.owner_email || undefined,
  });
}

export async function sendSlotOpenedAlertEmail({
  restaurant,
  alert,
  claimUrl,
  reason = 'slot_opened',
}: {
  restaurant: Pick<Restaurant, 'name' | 'owner_email'>;
  alert: Pick<SlotAlert, 'guest_name' | 'guest_email' | 'booking_date' | 'time_slot' | 'party_size'>;
  claimUrl: string;
  reason?: 'slot_opened' | 'table_ready';
}): Promise<EmailSendResult> {
  if (!alert.guest_email?.trim()) {
    return { sent: false, skipped: true };
  }

  const shortDate = formatBookingShortDate(alert.booking_date);
  const isTableReady = reason === 'table_ready';
  const eyebrow = isTableReady ? 'URGENT · TABLE READY NOW' : 'SLOT OPENED · CLAIM NOW';
  const headline = isTableReady
    ? `Your table at ${restaurant.name} is ready!`
    : `A ${alert.time_slot} spot just opened on ${shortDate}!`;

  const bodyHtml = `
    <div style="margin:0 0 16px;padding:16px;border-radius:16px;background-color:#FEF3C7;border:2px solid #F59E0B;">
      <p style="margin:0;font-size:14px;font-weight:800;color:#92400E;">
        Hi ${escapeHtml(alert.guest_name)} — act fast!
      </p>
      <p style="margin:6px 0 0;font-size:14px;line-height:1.5;color:#18181B;">
        ${
          isTableReady
            ? `Our host team at <strong>${escapeHtml(restaurant.name)}</strong> has prepared a spot for your party of <strong>${alert.party_size}</strong>.`
            : `Another guest just released a <strong>${alert.time_slot}</strong> reservation on <strong>${escapeHtml(shortDate)}</strong> for <strong>${alert.party_size} ${alert.party_size === 1 ? 'guest' : 'guests'}</strong>.`
        }
      </p>
    </div>
    <p style="margin:0;font-size:13px;color:#57534E;">
      Spots fill on a first-come basis. Tap below to lock in your reservation in one click:
    </p>
  `;

  const html = renderVisitLoopEmailShell({
    restaurantName: restaurant.name,
    eyebrow,
    headline,
    accentHex: '#F59E0B',
    bodyHtml,
    ctaLabel: isTableReady ? 'Confirm Arrival Now' : 'Claim This Slot Now',
    ctaUrl: claimUrl,
  });

  return sendTransactionalEmail({
    to: alert.guest_email,
    subject: isTableReady
      ? `Table Ready at ${restaurant.name}!`
      : `Spot Just Opened (${shortDate} · ${alert.time_slot}) — ${restaurant.name}`,
    html,
    businessName: restaurant.name,
    replyTo: restaurant.owner_email || undefined,
  });
}

export async function sendPreVisitReminderEmail({
  restaurant,
  booking,
  bookingUrl,
}: {
  restaurant: Pick<Restaurant, 'name' | 'owner_email'>;
  booking: Pick<
    Booking,
    'guest_name' | 'guest_email' | 'booking_date' | 'time_slot' | 'party_size' | 'service_or_table' | 'reference_code'
  >;
  bookingUrl: string;
}): Promise<EmailSendResult> {
  if (!booking.guest_email?.trim()) {
    return { sent: false, skipped: true };
  }

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#44403C;">
      Hi ${escapeHtml(booking.guest_name)}, just a quick reminder — we&apos;re excited to welcome you at <strong>${escapeHtml(restaurant.name)}</strong> at <strong>${escapeHtml(booking.time_slot)}</strong> today!
    </p>
    <div style="padding:14px 16px;border-radius:14px;background-color:#FAF8F5;border:1px solid #E7E5E4;">
      <p style="margin:0;font-size:13px;color:#18181B;"><strong>Reference Code:</strong> <span style="font-family:monospace;font-weight:900;color:#EA580C;">${escapeHtml(booking.reference_code)}</span></p>
      <p style="margin:6px 0 0;font-size:13px;color:#18181B;"><strong>Party Size:</strong> ${booking.party_size} ${booking.party_size === 1 ? 'Guest' : 'Guests'}${booking.service_or_table ? ` · ${escapeHtml(booking.service_or_table)}` : ''}</p>
    </div>
  `;

  const html = renderVisitLoopEmailShell({
    restaurantName: restaurant.name,
    eyebrow: '2-Hour Reminder',
    headline: `See you soon at ${booking.time_slot}!`,
    bodyHtml,
    ctaLabel: 'View / Update Booking',
    ctaUrl: bookingUrl,
  });

  return sendTransactionalEmail({
    to: booking.guest_email,
    subject: `Reminder: Today at ${booking.time_slot} — ${restaurant.name}`,
    html,
    businessName: restaurant.name,
    replyTo: restaurant.owner_email || undefined,
  });
}

export async function sendPostVisitThankYouEmail({
  restaurant,
  booking,
  rewardsUrl,
  reviewUrl,
}: {
  restaurant: Pick<Restaurant, 'name' | 'owner_email'>;
  booking: Pick<Booking, 'guest_name' | 'guest_email'>;
  rewardsUrl: string;
  reviewUrl?: string;
}): Promise<EmailSendResult> {
  if (!booking.guest_email?.trim()) {
    return { sent: false, skipped: true };
  }

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#44403C;">
      Thank you for visiting <strong>${escapeHtml(restaurant.name)}</strong>, ${escapeHtml(booking.guest_name)}! We hope you had a memorable experience.
    </p>
    <p style="margin:0;font-size:14px;line-height:1.55;color:#57534E;">
      Spin our VIP wheel for a reward on your next visit or share a quick 1-tap review with our team:
    </p>
  `;

  const html = renderVisitLoopEmailShell({
    restaurantName: restaurant.name,
    eyebrow: 'Thank You For Visiting',
    headline: 'Claim a VIP reward for next time!',
    accentHex: '#EA580C',
    bodyHtml,
    ctaLabel: 'Spin the Wheel & Claim Reward',
    ctaUrl: rewardsUrl,
    ...(reviewUrl
      ? {
          secondaryCtaLabel: 'Leave a 5-Star Google Review',
          secondaryCtaUrl: reviewUrl,
        }
      : {}),
  });

  return sendTransactionalEmail({
    to: booking.guest_email,
    subject: `Thank you for visiting ${restaurant.name}!`,
    html,
    businessName: restaurant.name,
    replyTo: restaurant.owner_email || undefined,
  });
}
