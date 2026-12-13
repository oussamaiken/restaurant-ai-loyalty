import 'server-only';

import twilio from 'twilio';
import { Resend } from 'resend';
import { env } from '@/lib/env';
import type { Customer, Restaurant, Reward } from '@/types/database';

export interface NotificationResult {
  sms: { sent: boolean; channel: 'sms' | 'whatsapp'; sid?: string; skipped?: boolean; error?: string };
  email: { sent: boolean; id?: string; skipped?: boolean; error?: string };
}

function getTwilioClient() {
  const sid = env.twilioAccountSid();
  const token = env.twilioAuthToken();
  if (!sid || !token) return null;
  return twilio(sid, token);
}

function getResendClient() {
  const apiKey = env.resendApiKey();
  if (!apiKey) return null;
  return new Resend(apiKey);
}

function formatDateReadable(isoDate: string, timezone = 'UTC'): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: timezone,
    }).format(new Date(isoDate));
  } catch {
    return new Date(isoDate).toISOString().slice(0, 10);
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmailHtml({
  restaurantName,
  primaryColor,
  headline,
  bodyLines,
  code,
  ctaLabel,
  ctaUrl,
}: {
  restaurantName: string;
  primaryColor: string;
  headline: string;
  bodyLines: string[];
  code?: string;
  ctaLabel?: string;
  ctaUrl?: string;
}): string {
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(primaryColor) ? primaryColor : '#D97706';
  const paragraphs = bodyLines
    .map((line) => `<p style="margin:0 0 12px;color:#374151;font-size:15px;line-height:1.5;">${escapeHtml(line)}</p>`)
    .join('');

  const codeBlock = code
    ? `<div style="margin:20px 0;padding:16px;background:#FFFBEB;border:2px dashed ${safeColor};border-radius:12px;text-align:center;">
         <div style="font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#6B7280;margin-bottom:4px;">Your Reward Code</div>
         <div style="font-size:28px;font-weight:800;letter-spacing:3px;color:#111827;font-family:monospace;">${escapeHtml(code)}</div>
       </div>`
    : '';

  const ctaBlock =
    ctaLabel && ctaUrl
      ? `<div style="margin:24px 0 8px;text-align:center;">
           <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:13px 26px;background:${safeColor};color:#FFFFFF;text-decoration:none;font-weight:700;border-radius:10px;font-size:15px;">
             ${escapeHtml(ctaLabel)}
           </a>
         </div>`
      : '';

  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#F3F4F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.06);">
      <div style="background:${safeColor};padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:12px;letter-spacing:1.2px;text-transform:uppercase;opacity:0.9;">VIP Loyalty Pass</div>
        <h1 style="margin:4px 0 0;font-size:22px;font-weight:800;">${escapeHtml(restaurantName)}</h1>
      </div>
      <div style="padding:24px;">
        <h2 style="margin:0 0 14px;font-size:19px;color:#111827;">${escapeHtml(headline)}</h2>
        ${paragraphs}
        ${codeBlock}
        ${ctaBlock}
      </div>
      <div style="padding:14px 24px;background:#F9FAFB;border-top:1px solid #E5E7EB;font-size:12px;color:#6B7280;text-align:center;">
        Sent by ${escapeHtml(restaurantName)} Loyalty Program
      </div>
    </div>
  </body>
</html>`;
}

/**
 * Dispatches an SMS or WhatsApp message via Twilio based on TWILIO_CHANNEL.
 */
export async function sendSmsOrWhatsapp(
  toE164: string | null | undefined,
  body: string,
  restaurantSenderOverride?: string
): Promise<NotificationResult['sms']> {
  const channel = env.twilioChannel();
  if (!toE164 || !toE164.trim()) {
    return { sent: false, channel, skipped: true, error: 'Customer has no phone number' };
  }

  const client = getTwilioClient();

  if (!client) {
    return { sent: false, channel, skipped: true, error: 'Twilio credentials not configured' };
  }

  try {
    const fromNumber =
      channel === 'whatsapp'
        ? env.twilioWhatsappNumber()
        : restaurantSenderOverride?.trim() || env.twilioPhoneNumber();

    if (!fromNumber) {
      return { sent: false, channel, skipped: true, error: `Missing Twilio ${channel} sender number` };
    }

    const formattedFrom =
      channel === 'whatsapp' && !fromNumber.startsWith('whatsapp:')
        ? `whatsapp:${fromNumber}`
        : fromNumber;
    const formattedTo =
      channel === 'whatsapp' && !toE164.startsWith('whatsapp:') ? `whatsapp:${toE164}` : toE164;

    const message = await client.messages.create({
      from: formattedFrom,
      to: formattedTo,
      body,
    });

    return { sent: true, channel, sid: message.sid };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown Twilio error';
    console.error('[Notifications] Twilio error:', message);
    return { sent: false, channel, error: message };
  }
}

/**
 * Dispatches a transactional email via Resend.
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
  fromName,
}: {
  to: string;
  subject: string;
  html: string;
  text: string;
  fromName?: string;
}): Promise<NotificationResult['email']> {
  const resend = getResendClient();
  if (!resend) {
    return { sent: false, skipped: true, error: 'Resend API key not configured' };
  }

  try {
    const baseEmail = env.resendFromEmail();
    const from = fromName ? `${fromName.replace(/[<>]/g, '')} <${baseEmail}>` : baseEmail;
    const result = await resend.emails.send({
      from,
      to,
      subject,
      html,
      text,
    });

    if (result.error) {
      console.error('[Notifications] Resend API error:', result.error.message);
      return { sent: false, error: result.error.message };
    }

    return { sent: true, id: result.data?.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown Resend error';
    console.error('[Notifications] Resend error:', message);
    return { sent: false, error: message };
  }
}

/**
 * 1. Immediate Welcome SMS & Email after table QR lead capture.
 */
export async function sendWelcomeNotifications({
  restaurant,
  customer,
  reward,
  passUrl,
}: {
  restaurant: Restaurant;
  customer: Customer;
  reward: Reward;
  passUrl: string;
}): Promise<NotificationResult> {
  const expiry = formatDateReadable(reward.expires_at, restaurant.timezone);
  const firstName = customer.full_name.split(' ')[0] || customer.full_name;
  const textBody = `Welcome to ${restaurant.name}, ${firstName}! Your reward code is ${reward.code} (${reward.description}). Valid until ${expiry}. View your digital pass: ${passUrl}`;

  const [sms, email] = await Promise.all([
    sendSmsOrWhatsapp(customer.phone, textBody, restaurant.twilio_sender_number),
    sendEmail({
      to: customer.email,
      fromName: restaurant.sender_name || restaurant.name,
      subject: `Your FREE reward at ${restaurant.name} (Code: ${reward.code})`,
      text: textBody,
      html: buildEmailHtml({
        restaurantName: restaurant.name,
        primaryColor: restaurant.brand_primary_color,
        headline: `Welcome, ${firstName}!`,
        bodyLines: [
          `Thanks for joining the ${restaurant.name} VIP club! Here is your offer: ${reward.description}`,
          `Show the code below to your server on your next visit before ${expiry}.`,
        ],
        code: reward.code,
        ctaLabel: 'Open My Digital Pass',
        ctaUrl: passUrl,
      }),
    }),
  ]);

  return { sms, email };
}

/**
 * 2. Automated 7-Day Unredeemed Promo Reminder.
 */
export async function sendPromoReminderNotifications({
  restaurant,
  customer,
  reward,
  passUrl,
}: {
  restaurant: Restaurant;
  customer: Customer;
  reward: Reward;
  passUrl: string;
}): Promise<NotificationResult> {
  const firstName = customer.full_name.split(' ')[0] || customer.full_name;
  const textBody = `Hey ${firstName}! Don't forget—your VisitLoop welcome gift at ${restaurant.name} (Code: ${reward.code}) is still waiting for you. Use it within the next 7 days! Pass: ${passUrl}`;

  const [sms, email] = await Promise.all([
    sendSmsOrWhatsapp(customer.phone, textBody, restaurant.twilio_sender_number),
    sendEmail({
      to: customer.email,
      fromName: restaurant.sender_name || restaurant.name,
      subject: `Reminder: Your welcome gift at ${restaurant.name} expires in 7 days`,
      text: textBody,
      html: buildEmailHtml({
        restaurantName: restaurant.name,
        primaryColor: restaurant.brand_primary_color,
        headline: `Hey ${firstName}, your reward is waiting!`,
        bodyLines: [
          `Don't forget—your welcome reward at ${restaurant.name} is still waiting for you.`,
          `Use your code within the next 7 days before it expires.`,
        ],
        code: reward.code,
        ctaLabel: 'View My Digital Pass',
        ctaUrl: passUrl,
      }),
    }),
  ]);

  return { sms, email };
}

/**
 * 3. Automated Birthday Offer (7 days before birthday).
 */
export async function sendBirthdayOfferNotifications({
  restaurant,
  customer,
  reward,
  passUrl,
}: {
  restaurant: Restaurant;
  customer: Customer;
  reward: Reward;
  passUrl: string;
}): Promise<NotificationResult> {
  const firstName = customer.full_name.split(' ')[0] || customer.full_name;
  const expiry = formatDateReadable(reward.expires_at, restaurant.timezone);
  const textBody = `Happy early birthday ${firstName}! We have a special birthday treat waiting for you at ${restaurant.name}. Show code ${reward.code} on your next visit (valid until ${expiry})! Pass: ${passUrl}`;

  const [sms, email] = await Promise.all([
    sendSmsOrWhatsapp(customer.phone, textBody, restaurant.twilio_sender_number),
    sendEmail({
      to: customer.email,
      fromName: restaurant.sender_name || restaurant.name,
      subject: `Happy early birthday ${firstName}! A treat from ${restaurant.name}`,
      text: textBody,
      html: buildEmailHtml({
        restaurantName: restaurant.name,
        primaryColor: restaurant.brand_primary_color,
        headline: `Happy Early Birthday, ${firstName}!`,
        bodyLines: [
          `Your birthday is just a week away and we'd love to celebrate with you at ${restaurant.name}.`,
          `Show your birthday code on your next visit before ${expiry}.`,
        ],
        code: reward.code,
        ctaLabel: 'Open Birthday Pass',
        ctaUrl: passUrl,
      }),
    }),
  ]);

  return { sms, email };
}

/**
 * 4. Automated 2-hour Post-Scan Feedback Request.
 */
export async function sendFeedbackRequestNotifications({
  restaurant,
  customer,
  passUrl,
}: {
  restaurant: Restaurant;
  customer: Customer;
  passUrl: string;
}): Promise<NotificationResult> {
  const firstName = customer.full_name.split(' ')[0] || customer.full_name;
  const feedbackUrl = `${passUrl}?rate=1`;
  const textBody = `Hi ${firstName}, thanks for visiting ${restaurant.name}! Tap here to rate your experience in 10 seconds: ${feedbackUrl}`;

  const [sms, email] = await Promise.all([
    sendSmsOrWhatsapp(customer.phone, textBody, restaurant.twilio_sender_number),
    sendEmail({
      to: customer.email,
      fromName: restaurant.sender_name || restaurant.name,
      subject: `How was your visit at ${restaurant.name}?`,
      text: textBody,
      html: buildEmailHtml({
        restaurantName: restaurant.name,
        primaryColor: restaurant.brand_primary_color,
        headline: `How was your visit, ${firstName}?`,
        bodyLines: [
          `We hope you loved your time at ${restaurant.name}!`,
          `Tap below to rate your experience and earn bonus loyalty points.`,
        ],
        ctaLabel: 'Rate Your Experience',
        ctaUrl: feedbackUrl,
      }),
    }),
  ]);

  return { sms, email };
}

/**
 * 5. Referrer Thank-You Notification (+100 loyalty points credited).
 */
export async function sendReferrerThankYouNotifications({
  restaurant,
  referrer,
  referredCustomer,
  passUrl,
}: {
  restaurant: Restaurant;
  referrer: Customer;
  referredCustomer: Customer;
  passUrl: string;
}): Promise<NotificationResult> {
  const referrerFirst = referrer.full_name.split(' ')[0] || referrer.full_name;
  const friendFirst = referredCustomer.full_name.split(' ')[0] || referredCustomer.full_name;
  const textBody = `Awesome news ${referrerFirst}! Your friend ${friendFirst} just visited ${restaurant.name} using your referral link. You earned +100 loyalty points (Total: ${referrer.loyalty_points} pts)! Pass: ${passUrl}`;

  const [sms, email] = await Promise.all([
    sendSmsOrWhatsapp(referrer.phone, textBody, restaurant.twilio_sender_number),
    sendEmail({
      to: referrer.email,
      fromName: restaurant.sender_name || restaurant.name,
      subject: `You just earned +100 points at ${restaurant.name}!`,
      text: textBody,
      html: buildEmailHtml({
        restaurantName: restaurant.name,
        primaryColor: restaurant.brand_primary_color,
        headline: `Thank you for spreading the word, ${referrerFirst}!`,
        bodyLines: [
          `Your friend ${friendFirst} just redeemed their visit at ${restaurant.name}.`,
          `We've credited +100 bonus loyalty points to your account (new balance: ${referrer.loyalty_points} points).`,
        ],
        ctaLabel: 'View My Points',
        ctaUrl: passUrl,
      }),
    }),
  ]);

  return { sms, email };
}

/**
 * 6. Post-Redemption Viral Referral Loop Offer.
 */
export async function sendPostRedemptionReferralNotifications({
  restaurant,
  customer,
  referralUrl,
}: {
  restaurant: Restaurant;
  customer: Customer;
  referralUrl: string;
}): Promise<NotificationResult> {
  const firstName = customer.full_name.split(' ')[0] || customer.full_name;
  const textBody = `Thanks for visiting ${restaurant.name}, ${firstName}! Share this link with a friend—when they visit, you BOTH get 20% off your next visit: ${referralUrl}`;

  const [sms, email] = await Promise.all([
    sendSmsOrWhatsapp(customer.phone, textBody, restaurant.twilio_sender_number),
    sendEmail({
      to: customer.email,
      fromName: restaurant.sender_name || restaurant.name,
      subject: `Give 20% off, Get 20% off at ${restaurant.name}`,
      text: textBody,
      html: buildEmailHtml({
        restaurantName: restaurant.name,
        primaryColor: restaurant.brand_primary_color,
        headline: `Thanks for visiting us, ${firstName}!`,
        bodyLines: [
          `You earned +50 loyalty points on your visit today (Balance: ${customer.loyalty_points} pts).`,
          `Share your personal invite link with a friend—when they visit, you BOTH get 20% off your next visit!`,
        ],
        ctaLabel: 'Share My Invite Link',
        ctaUrl: referralUrl,
      }),
    }),
  ]);

  return { sms, email };
}

/**
 * 7. Private Negative Feedback Alert (1-3 stars) sent to Restaurant Owner.
 */
export async function sendNegativeFeedbackAlertToOwner({
  restaurant,
  customer,
  guestName,
  guestEmail,
  rating,
  comment,
}: {
  restaurant: Restaurant;
  customer?: Customer | null;
  guestName?: string;
  guestEmail?: string;
  rating: number;
  comment: string;
}): Promise<NotificationResult['email']> {
  if (!restaurant.owner_email) {
    return { sent: false, skipped: true, error: 'Restaurant owner_email is not configured' };
  }

  const displayName = customer?.full_name || guestName || 'Table Guest';
  const displayEmail = customer?.email || guestEmail || 'Not provided';
  const phoneLabel = customer?.phone || 'Not provided';
  const text = `Private Feedback Alert (${rating}/5 stars) for ${restaurant.name}\nCustomer: ${displayName} (${phoneLabel} / ${displayEmail})\nMessage: ${comment || '(No comment provided)'}`;

  return sendEmail({
    to: restaurant.owner_email,
    fromName: `${restaurant.name} Alerts`,
    subject: `[Alert] ${rating}-Star Private Feedback from ${displayName}`,
    text,
    html: buildEmailHtml({
      restaurantName: restaurant.name,
      primaryColor: '#DC2626',
      headline: `Private Feedback Alert: ${rating} / 5 Stars`,
      bodyLines: [
        `Customer: ${displayName}`,
        `Phone: ${phoneLabel} | Email: ${displayEmail}`,
        `Feedback: "${comment || 'No written comment provided.'}"`,
        `This guest was routed to the private manager form instead of Google Reviews so you can follow up directly.`,
      ],
    }),
  });
}
