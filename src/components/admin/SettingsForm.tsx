'use client';

import { useState, type FormEvent } from 'react';
import { Save, Loader2, CheckCircle2 } from 'lucide-react';
import { SUPPORTED_CURRENCIES } from '@/lib/currency';
import type { Restaurant } from '@/types/database';

const COMMON_TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Africa/Casablanca',
  'Asia/Dubai',
  'Asia/Tokyo',
  'Australia/Sydney',
  'UTC',
];

interface SettingsFormProps {
  mode: 'create' | 'edit';
  restaurant: Restaurant | null;
  defaultOwnerEmail: string;
  onSaved: (restaurant: Restaurant) => void;
}

export function SettingsForm({
  mode,
  restaurant,
  defaultOwnerEmail,
  onSaved,
}: SettingsFormProps) {
  const [name, setName] = useState(restaurant?.name || '');
  const [slug, setSlug] = useState(restaurant?.slug || '');
  const [welcomeOfferText, setWelcomeOfferText] = useState(
    restaurant?.welcome_offer_text || 'Get a FREE Appetizer on your next visit!'
  );
  const [googleReviewUrl, setGoogleReviewUrl] = useState(restaurant?.google_review_url || '');
  const [staffPin, setStaffPin] = useState(restaurant?.staff_pin || '1234');
  const [timezone, setTimezone] = useState(restaurant?.timezone || 'America/New_York');
  const [currency, setCurrency] = useState(restaurant?.currency || 'USD');
  const [ownerEmail, setOwnerEmail] = useState(restaurant?.owner_email || defaultOwnerEmail);
  const [brandPrimaryColor, setBrandPrimaryColor] = useState(
    restaurant?.brand_primary_color || '#D97706'
  );
  const [brandAccentColor, setBrandAccentColor] = useState(
    restaurant?.brand_accent_color || '#111827'
  );
  const [senderName, setSenderName] = useState(restaurant?.sender_name || '');
  const [twilioSenderNumber, setTwilioSenderNumber] = useState(
    restaurant?.twilio_sender_number || ''
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  function handleNameChange(val: string) {
    setName(val);
    if (mode === 'create' && !restaurant) {
      const autoSlug = val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60);
      setSlug(autoSlug);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);
    setSaving(true);

    try {
      const res = await fetch('/api/admin/restaurant', {
        method: mode === 'create' ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          slug,
          welcome_offer_text: welcomeOfferText,
          google_review_url: googleReviewUrl,
          staff_pin: staffPin,
          timezone,
          currency,
          owner_email: ownerEmail,
          brand_primary_color: brandPrimaryColor,
          brand_accent_color: brandAccentColor,
          sender_name: senderName,
          twilio_sender_number: twilioSenderNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save settings');
        return;
      }
      setSavedNotice(true);
      onSaved(data.restaurant);
    } catch {
      setError('Network error while saving settings');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-5 max-w-3xl"
    >
      <div>
        <h2 className="text-lg font-extrabold text-stone-900">
          {mode === 'create' ? 'Set Up Your Restaurant' : 'Restaurant & Automation Settings'}
        </h2>
        <p className="text-xs text-stone-500">
          Configure branding, Google Review funnel, Staff PIN, and messaging sender details.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          Settings saved successfully!
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Restaurant Name
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Saffron & Oak Bistro"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            URL Slug (used in /r/[slug])
          </label>
          <input
            type="text"
            required
            pattern="[a-z0-9-]+"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
            placeholder="saffron-oak-bistro"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Welcome Offer Headline
          </label>
          <input
            type="text"
            required
            value={welcomeOfferText}
            onChange={(e) => setWelcomeOfferText(e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Google Business Profile Review URL
          </label>
          <input
            type="url"
            value={googleReviewUrl}
            onChange={(e) => setGoogleReviewUrl(e.target.value)}
            placeholder="https://g.page/r/your-place-id/review"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Staff Portal 4-Digit PIN
          </label>
          <input
            type="text"
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            required
            value={staffPin}
            onChange={(e) => setStaffPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono text-sm tracking-widest"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Restaurant Timezone (for 10 AM Cron Jobs)
          </label>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm"
          >
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Menu Currency
          </label>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Brand Primary Color
          </label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={brandPrimaryColor}
              onChange={(e) => setBrandPrimaryColor(e.target.value)}
              className="h-10 w-12 rounded-lg border border-stone-300 cursor-pointer"
            />
            <input
              type="text"
              value={brandPrimaryColor}
              onChange={(e) => setBrandPrimaryColor(e.target.value)}
              className="flex-1 rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Brand Accent Color
          </label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={brandAccentColor}
              onChange={(e) => setBrandAccentColor(e.target.value)}
              className="h-10 w-12 rounded-lg border border-stone-300 cursor-pointer"
            />
            <input
              type="text"
              value={brandAccentColor}
              onChange={(e) => setBrandAccentColor(e.target.value)}
              className="flex-1 rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Owner Alert Email (1–3 Star Private Feedback)
          </label>
          <input
            type="email"
            value={ownerEmail}
            onChange={(e) => setOwnerEmail(e.target.value)}
            placeholder="manager@restaurant.com"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Resend Sender Display Name (optional)
          </label>
          <input
            type="text"
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            placeholder="Saffron & Oak VIP"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Custom Twilio SMS Sender Number (optional E.164 override)
          </label>
          <input
            type="text"
            value={twilioSenderNumber}
            onChange={(e) => setTwilioSenderNumber(e.target.value)}
            placeholder="+15551234567"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono text-sm"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-5 py-3 text-sm font-bold text-white hover:bg-stone-800 disabled:opacity-60"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        {mode === 'create' ? 'Create Restaurant & Launch' : 'Save Restaurant Settings'}
      </button>
    </form>
  );
}
