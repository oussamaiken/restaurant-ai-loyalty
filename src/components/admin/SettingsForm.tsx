'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Save, Loader2, CheckCircle2, Upload, Trash2, Sparkles } from 'lucide-react';
import { SUPPORTED_CURRENCIES } from '@/lib/currency';
import { normalizeSocialUrl } from '@/lib/social';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { BrushBadge } from '@/components/BrushBadge';
import { IndustryCategoryPicker } from '@/components/IndustryCategoryPicker';
import {
  getIndustryPreset,
  normalizeBusinessCategory,
  type BusinessCategory,
} from '@/lib/industryPresets';
import type { MenuItem, Restaurant, WheelPrize } from '@/types/database';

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
  planBadgeText?: string;
  onSaved: (restaurant: Restaurant) => void;
  onPresetApplied?: (result: {
    restaurant: Restaurant;
    wheelPrizes: WheelPrize[];
    menuItems: MenuItem[];
  }) => void;
}

export function SettingsForm({
  mode,
  restaurant,
  defaultOwnerEmail,
  planBadgeText = '1 / 1 Restaurant Active',
  onSaved,
  onPresetApplied,
}: SettingsFormProps) {
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>(() =>
    normalizeBusinessCategory(restaurant?.business_category)
  );
  const [name, setName] = useState(restaurant?.name || '');
  const [slug, setSlug] = useState(restaurant?.slug || '');
  const [welcomeOfferText, setWelcomeOfferText] = useState(
    restaurant?.welcome_offer_text || 'Get a FREE Appetizer on your next visit!'
  );
  const [googleReviewUrl, setGoogleReviewUrl] = useState(restaurant?.google_review_url || '');
  const [staffPin, setStaffPin] = useState(restaurant?.staff_pin || '1234');
  const [timezone, setTimezone] = useState(restaurant?.timezone || 'America/New_York');
  const [currency, setCurrency] = useState(restaurant?.currency || 'USD');
  const [logoUrl, setLogoUrl] = useState(restaurant?.logo_url || '');
  const [coverImageUrl, setCoverImageUrl] = useState(restaurant?.cover_image_url || '');
  const [instagramUrl, setInstagramUrl] = useState(restaurant?.instagram_url || '');
  const [facebookUrl, setFacebookUrl] = useState(restaurant?.facebook_url || '');
  const [tiktokUrl, setTiktokUrl] = useState(restaurant?.tiktok_url || '');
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
  const [defaultLanguage, setDefaultLanguage] = useState<'en' | 'hu'>(
    restaurant?.default_language === 'hu' ? 'hu' : 'en'
  );

  const [saving, setSaving] = useState(false);
  const [applyingPreset, setApplyingPreset] = useState(false);
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  async function handleImageUpload(
    e: ChangeEvent<HTMLInputElement>,
    kind: 'logo' | 'cover'
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setSavedNotice(false);
    if (kind === 'cover') setUploadingCover(true);
    else setUploadingLogo(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('kind', kind);

      const res = await fetch('/api/admin/logo', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to upload image');
        return;
      }

      if (kind === 'cover') {
        setCoverImageUrl(data.cover_image_url);
      } else {
        setLogoUrl(data.logo_url);
      }
      setSavedNotice(true);
      onSaved(data.restaurant);
    } catch {
      setError('Network error while uploading image');
    } finally {
      if (kind === 'cover') setUploadingCover(false);
      else setUploadingLogo(false);
    }
  }

  async function handleRemoveImage(kind: 'logo' | 'cover') {
    setError(null);
    setSavedNotice(false);
    if (mode === 'create') {
      if (kind === 'cover') setCoverImageUrl('');
      else setLogoUrl('');
      return;
    }

    if (kind === 'cover') setUploadingCover(true);
    else setUploadingLogo(true);
    try {
      const res = await fetch(`/api/admin/logo?kind=${kind}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to remove image');
        return;
      }
      if (kind === 'cover') setCoverImageUrl('');
      else setLogoUrl('');
      setSavedNotice(true);
      onSaved(data.restaurant);
    } catch {
      setError('Network error while removing image');
    } finally {
      if (kind === 'cover') setUploadingCover(false);
      else setUploadingLogo(false);
    }
  }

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

  async function handleApplyPreset() {
    setError(null);
    setSavedNotice(false);
    setPresetNotice(null);
    setApplyingPreset(true);

    try {
      const res = await fetch('/api/admin/apply-preset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessCategory,
          replaceWheel: true,
          seedCatalogIfEmpty: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not apply store type preset');
        return;
      }

      if (data.restaurant?.welcome_offer_text) {
        setWelcomeOfferText(data.restaurant.welcome_offer_text);
      }
      setPresetNotice(
        `Loaded recommended Wheel Offers, QR Labels & AI Concierge prompts for ${data.presetLabel}!`
      );
      onSaved(data.restaurant);
      onPresetApplied?.({
        restaurant: data.restaurant,
        wheelPrizes: data.wheelPrizes ?? [],
        menuItems: data.menuItems ?? [],
      });
    } catch {
      setError('Network error while loading industry presets');
    } finally {
      setApplyingPreset(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);
    setPresetNotice(null);
    setSaving(true);

    try {
      const res = await fetch('/api/admin/restaurant', {
        method: mode === 'create' ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business_category: businessCategory,
          name,
          slug,
          welcome_offer_text: welcomeOfferText,
          google_review_url: googleReviewUrl,
          staff_pin: staffPin,
          timezone,
          currency,
          logo_url: logoUrl,
          cover_image_url: coverImageUrl,
          instagram_url: normalizeSocialUrl(instagramUrl, 'instagram'),
          facebook_url: normalizeSocialUrl(facebookUrl, 'facebook'),
          tiktok_url: normalizeSocialUrl(tiktokUrl, 'tiktok'),
          owner_email: ownerEmail,
          brand_primary_color: brandPrimaryColor,
          brand_accent_color: brandAccentColor,
          sender_name: senderName,
          twilio_sender_number: twilioSenderNumber,
          default_language: defaultLanguage,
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
      className="rounded-2xl border border-[#18181B]/10 bg-white p-6 shadow-xs space-y-5 max-w-3xl"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black uppercase tracking-tight text-[#18181B]">
            {mode === 'create' ? 'Set Up Your Business' : 'Business & Automation Settings'}
          </h2>
          <p className="text-xs text-stone-500">
            Configure branding, Google Review funnel, Staff PIN, and messaging sender details.
          </p>
        </div>
        {mode === 'edit' && (
          <div className="flex flex-wrap items-center gap-2">
            <BrushBadge
              variant="eyebrow"
              brushClassName="text-[#18181B]"
              className="px-5 py-1.5"
              contentClassName="text-[10px] font-black uppercase tracking-wider text-amber-300 whitespace-nowrap"
            >
              Active: {getIndustryPreset(businessCategory).label}
            </BrushBadge>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              {planBadgeText}
            </span>
          </div>
        )}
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
      {presetNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-[#EA580C]/30 bg-[#FFF7ED] px-3.5 py-2.5 text-xs font-bold text-[#18181B]">
          <Sparkles className="h-4 w-4 text-[#EA580C] shrink-0" />
          {presetNotice}
        </div>
      )}

      {/* Switchable Store Category & 1-Click Preset Loader */}
      <div className="rounded-2xl border border-[#18181B]/10 bg-[#FAF8F5] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-black uppercase tracking-wide text-[#18181B]">
              Store Type &amp; AI Concierge Preset
            </p>
            <p className="text-[11px] text-stone-500">
              Switch categories or load tailored Wheel Offers, QR labels &amp; AI prompts anytime.
            </p>
          </div>
          <BrushBadge
            variant="tag"
            brushClassName="text-[#EA580C]/20"
            className="px-4 py-1"
            contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
          >
            {getIndustryPreset(businessCategory).qrLocationLabel}
          </BrushBadge>
        </div>

        <IndustryCategoryPicker
          mode="compact"
          showHeading={false}
          value={businessCategory}
          onChange={setBusinessCategory}
        />

        {mode === 'edit' && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={applyingPreset}
              onClick={() => void handleApplyPreset()}
              className="group cursor-pointer transition-transform hover:-translate-y-0.5 disabled:opacity-50"
            >
              <BrushBadge
                variant="eyebrow"
                brushClassName="text-[#18181B] group-hover:text-[#EA580C] transition-colors"
                className="px-6 py-2.5"
                contentClassName="gap-1.5 text-[11px] font-black uppercase tracking-wider text-white whitespace-nowrap"
              >
                {applyingPreset ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                )}
                Load Recommended Offers &amp; AI Prompts for My Store Type
              </BrushBadge>
            </button>
            <span className="text-[11px] text-stone-500">
              Updates Wheel prizes, welcome offer &amp; AI prompt focus
            </span>
          </div>
        )}
      </div>

      {/* Restaurant Profile Image / Logo */}
      <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4 flex flex-wrap items-center gap-4">
        <RestaurantAvatar
          name={name || 'Restaurant'}
          logoUrl={logoUrl}
          primaryColor={brandPrimaryColor}
          sizeClass="h-16 w-16"
          textClass="text-2xl"
          roundedClass="rounded-2xl"
        />
        <div className="flex-1 min-w-[220px] space-y-2">
          <div>
            <p className="text-xs font-bold text-stone-800">Business Profile Image / Logo</p>
            <p className="text-[11px] text-stone-500">
              Shown on your counter, chair, or table QR hub, welcome offer, digital VIP pass, and admin header (PNG/JPG/WebP, max 2 MB).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mode === 'edit' && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-stone-800 transition">
                {uploadingLogo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {uploadingLogo ? 'Uploading...' : 'Upload Image'}
                  <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  disabled={uploadingLogo}
                  onChange={(e) => void handleImageUpload(e, 'logo')}
                  className="hidden"
                />
              </label>
            )}
            {logoUrl && (
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => void handleRemoveImage('logo')}
                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            )}
            <input
              type="url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="Or paste image URL (https://...)"
              className="flex-1 min-w-[180px] rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Restaurant Cover Banner */}
      <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-stone-800">
              Restaurant Cover Banner (Wolt-style Hero Header)
            </p>
            <p className="text-[11px] text-stone-500">
              Wide banner photo displayed behind your circular logo at the top of your guest menu (PNG/JPG/WebP, max 4 MB).
            </p>
          </div>
          <div className="flex items-center gap-2">
            {mode === 'edit' && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-stone-800 transition">
                {uploadingCover ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {uploadingCover ? 'Uploading...' : 'Upload Cover'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  disabled={uploadingCover}
                  onChange={(e) => void handleImageUpload(e, 'cover')}
                  className="hidden"
                />
              </label>
            )}
            {coverImageUrl && (
              <button
                type="button"
                disabled={uploadingCover}
                onClick={() => void handleRemoveImage('cover')}
                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            )}
          </div>
        </div>

        <div className="h-28 w-full overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-r from-amber-600 via-orange-600 to-stone-900">
          {coverImageUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={coverImageUrl}
              alt={`${name || 'Restaurant'} cover banner`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs font-semibold text-white/85">
              Default warm hospitality gradient banner (upload an appetizing photo above)
            </div>
          )}
        </div>

        <input
          type="url"
          value={coverImageUrl}
          onChange={(e) => setCoverImageUrl(e.target.value)}
          placeholder="Or paste cover photo URL (https://...)"
          className="w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
        />
      </div>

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

        <div className="sm:col-span-2 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 space-y-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
              Social Media Contacts (Shown on Customer Menu &amp; Digital Pass)
            </h3>
            <p className="text-[11px] text-stone-500">
              Enter a full profile URL or just your @username.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Instagram</label>
              <input
                type="text"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="@yourrestaurant or URL"
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Facebook</label>
              <input
                type="text"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder="facebook.com/yourpage"
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">TikTok</label>
              <input
                type="text"
                value={tiktokUrl}
                onChange={(e) => setTiktokUrl(e.target.value)}
                placeholder="@yourrestaurant or URL"
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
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

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Default Guest Language (QR Menu, Bookings &amp; Digital Pass)
          </label>
          <select
            value={defaultLanguage}
            onChange={(e) => setDefaultLanguage(e.target.value === 'hu' ? 'hu' : 'en')}
            className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-semibold"
          >
            <option value="en">English (EN)</option>
            <option value="hu">Magyar / Hungarian (HU)</option>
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
        className="group cursor-pointer transition-transform hover:-translate-y-0.5 disabled:opacity-60"
      >
        <BrushBadge
          variant="eyebrow"
          brushClassName="text-[#EA580C] group-hover:text-[#F97316] transition-colors"
          className="px-7 py-3"
          contentClassName="gap-2 text-xs sm:text-sm font-black uppercase tracking-wider text-white whitespace-nowrap"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {mode === 'create' ? 'Create Business & Launch' : 'Save Business Settings'}
        </BrushBadge>
      </button>
    </form>
  );
}
