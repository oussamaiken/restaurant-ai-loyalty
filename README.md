# TablePulse AI — Restaurant Marketing & Loyalty Automation System

Production-ready full-stack AI restaurant marketing, allergen-aware menu concierge, staff reward redemption, and automated SMS/WhatsApp/Email lifecycle platform.

## Tech Stack
- **Frontend & Backend:** Next.js (App Router), TypeScript, Tailwind CSS
- **Database & Auth:** Supabase (PostgreSQL + Auth + Row Level Security)
- **AI Engine:** Google Gemini (`@google/genai`, `gemini-2.5-flash` / `gemini-3.1-flash-lite`)
- **Messaging:** Twilio (SMS or WhatsApp toggled via `TWILIO_CHANNEL`) + Resend Email
- **QR Codes:** `qrcode.react`
- **Scheduled Jobs:** Vercel Cron (`vercel.json`) secured with `CRON_SECRET`

## Setup Guide

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Supabase
1. Create a new Supabase project.
2. Open the **SQL Editor** in Supabase and run [`supabase/schema.sql`](./supabase/schema.sql).
3. Copy `.env.example` to `.env.local` and fill in your keys:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY` (and optional `GEMINI_MODEL=gemini-2.5-flash`)
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_CHANNEL=sms|whatsapp`, `TWILIO_PHONE_NUMBER` / `TWILIO_WHATSAPP_NUMBER`
   - `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
   - `CRON_SECRET` & `STAFF_SESSION_SECRET`

### 3. Run Locally
```bash
npm run dev
```

### 4. Key Routes
- `/` — Platform overview
- `/login` — Restaurant owner sign-in & registration
- `/admin` — Authenticated owner dashboard (Analytics, Menu Manager + CSV/JSON import, CRM & Negative Feedback Alerts, Printable Table QR Generator, Settings)
- `/r/[restaurantSlug]?table=1&ref=CODE` — Customer table QR landing page (Welcome Offer Modal + AI Menu Server + Digital Menu)
- `/pass/[customerToken]` — Customer Digital VIP Pass (Scannable QR, Promo Codes, Viral Referral Link, 1–5 Star Feedback & Google Review Funnel)
- `/staff/[restaurantSlug]` — 4-digit PIN protected Staff Redemption Terminal

### 5. Automated Cron Jobs (`vercel.json`)
- `/api/cron/promo-reminder` — Hourly check dispatching 7-day unredeemed reminders at 10:00 AM restaurant local time.
- `/api/cron/birthday-offers` — Hourly check issuing `BDAY-XXXX` rewards 7 days before a guest's birthday at 10:00 AM restaurant local time.
- `/api/cron/feedback-followup` — Every 15 minutes, sends post-meal rating requests 2 hours after a guest's table scan.

> **Note:** On Vercel Hobby plans (which restrict crons to daily), you can trigger these endpoints on an hourly / 15-minute schedule from any external cron runner with `Authorization: Bearer <CRON_SECRET>`, or pass `?force=1` during manual testing.
