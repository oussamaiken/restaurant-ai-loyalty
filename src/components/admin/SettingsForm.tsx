'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Save, Loader2, CheckCircle2, Upload, Trash2, Sparkles } from 'lucide-react';
import { SUPPORTED_CURRENCIES } from '@/lib/currency';
import { normalizeSocialUrl } from '@/lib/social';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { BrushBadge } from '@/components/BrushBadge';
import { IndustryCategoryPicker } from '@/components/IndustryCategoryPicker';
import { useLanguage } from '@/lib/i18n';
import {
  getIndustryPreset,
  normalizeBusinessCategory,
  type BusinessCategory,
} from '@/lib/industryPresets';
import type { MenuItem, Restaurant, VatMode, WheelPrize } from '@/types/database';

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
  planBadgeText,
  onSaved,
  onPresetApplied,
}: SettingsFormProps) {
  const { tr, lang } = useLanguage();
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
  const [currency, setCurrency] = useState(restaurant?.currency || 'HUF');
  const [logoUrl, setLogoUrl] = useState(restaurant?.logo_url || '');
  const [coverImageUrl, setCoverImageUrl] = useState(restaurant?.cover_image_url || '');
  const [reservationBgUrl, setReservationBgUrl] = useState(restaurant?.reservation_bg_url || '');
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
  const [szamlazzAgentKey, setSzamlazzAgentKey] = useState(
    restaurant?.szamlazz_agent_key || ''
  );
  const [szamlazzPrefix, setSzamlazzPrefix] = useState(
    restaurant?.szamlazz_prefix || 'OT'
  );
  const [vatMode, setVatMode] = useState<VatMode>(
    restaurant?.vat_mode === 'aam' ? 'aam' : 'standard_hu'
  );
  const [ntakRegNumber, setNtakRegNumber] = useState(
    restaurant?.ntak_reg_number || ''
  );

  const [saving, setSaving] = useState(false);
  const [applyingPreset, setApplyingPreset] = useState(false);
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingReservationBg, setUploadingReservationBg] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  async function handleImageUpload(
    e: ChangeEvent<HTMLInputElement>,
    kind: 'logo' | 'cover' | 'reservation_bg'
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setSavedNotice(false);
    if (kind === 'cover') setUploadingCover(true);
    else if (kind === 'reservation_bg') setUploadingReservationBg(true);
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
        setError(data.error || tr('Failed to upload image', 'Nem sikerült feltölteni a képet'));
        return;
      }

      if (kind === 'cover') {
        setCoverImageUrl(data.cover_image_url);
      } else if (kind === 'reservation_bg') {
        setReservationBgUrl(data.reservation_bg_url || '');
      } else {
        setLogoUrl(data.logo_url);
      }
      setSavedNotice(true);
      onSaved(data.restaurant);
    } catch {
      setError(
        tr('Network error while uploading image', 'Hálózati hiba a kép feltöltése közben')
      );
    } finally {
      if (kind === 'cover') setUploadingCover(false);
      else if (kind === 'reservation_bg') setUploadingReservationBg(false);
      else setUploadingLogo(false);
    }
  }

  async function handleRemoveImage(kind: 'logo' | 'cover' | 'reservation_bg') {
    setError(null);
    setSavedNotice(false);
    if (mode === 'create') {
      if (kind === 'cover') setCoverImageUrl('');
      else if (kind === 'reservation_bg') setReservationBgUrl('');
      else setLogoUrl('');
      return;
    }

    if (kind === 'cover') setUploadingCover(true);
    else if (kind === 'reservation_bg') setUploadingReservationBg(true);
    else setUploadingLogo(true);
    try {
      const res = await fetch(`/api/admin/logo?kind=${kind}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Failed to remove image', 'Nem sikerült eltávolítani a képet'));
        return;
      }
      if (kind === 'cover') setCoverImageUrl('');
      else if (kind === 'reservation_bg') setReservationBgUrl('');
      else setLogoUrl('');
      setSavedNotice(true);
      onSaved(data.restaurant);
    } catch {
      setError(
        tr('Network error while removing image', 'Hálózati hiba a kép eltávolítása közben')
      );
    } finally {
      if (kind === 'cover') setUploadingCover(false);
      else if (kind === 'reservation_bg') setUploadingReservationBg(false);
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
        setError(
          data.error ||
            tr('Could not apply store type preset', 'Nem sikerült alkalmazni az üzlettípus sablont')
        );
        return;
      }

      if (data.restaurant?.welcome_offer_text) {
        setWelcomeOfferText(data.restaurant.welcome_offer_text);
      }
      setPresetNotice(
        tr(
          `Loaded recommended Wheel Offers, QR Labels & AI Concierge prompts for ${data.presetLabel}!`,
          `Az ajánlott nyereménykerék-ajánlatok, QR-címkék és AI-pincér beállítások betöltve (${data.presetLabel})!`
        )
      );
      onSaved(data.restaurant);
      onPresetApplied?.({
        restaurant: data.restaurant,
        wheelPrizes: data.wheelPrizes ?? [],
        menuItems: data.menuItems ?? [],
      });
    } catch {
      setError(
        tr(
          'Network error while loading industry presets',
          'Hálózati hiba az iparági sablonok betöltésekor'
        )
      );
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
          reservation_bg_url: reservationBgUrl.trim() || null,
          instagram_url: normalizeSocialUrl(instagramUrl, 'instagram'),
          facebook_url: normalizeSocialUrl(facebookUrl, 'facebook'),
          tiktok_url: normalizeSocialUrl(tiktokUrl, 'tiktok'),
          owner_email: ownerEmail,
          brand_primary_color: brandPrimaryColor,
          brand_accent_color: brandAccentColor,
          sender_name: senderName,
          twilio_sender_number: twilioSenderNumber,
          default_language: defaultLanguage,
          szamlazz_agent_key: szamlazzAgentKey.trim() || null,
          szamlazz_prefix: (szamlazzPrefix.trim() || 'OT').toUpperCase(),
          vat_mode: vatMode,
          ntak_reg_number: ntakRegNumber.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error || tr('Could not save settings', 'Nem sikerült menteni a beállításokat')
        );
        return;
      }
      setSavedNotice(true);
      onSaved(data.restaurant);
    } catch {
      setError(
        tr('Network error while saving settings', 'Hálózati hiba a beállítások mentésekor')
      );
    } finally {
      setSaving(false);
    }
  }

  const activePreset = getIndustryPreset(businessCategory);
  const presetLabelDisplay =
    lang === 'hu'
      ? activePreset.id === 'cafe'
        ? 'Kávézó és Pékség'
        : 'Étterem és Bisztró'
      : activePreset.label;
  const presetQrLocationDisplay =
    lang === 'hu'
      ? activePreset.id === 'cafe'
        ? 'Asztal és Pult QR'
        : 'Asztali QR'
      : activePreset.qrLocationLabel;

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[#18181B]/10 bg-white p-6 shadow-xs space-y-5 max-w-3xl"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black uppercase tracking-tight text-[#18181B]">
            {mode === 'create'
              ? tr('Set Up Your Business', 'Üzlet beállítása')
              : tr('Business & Automation Settings', 'Üzleti és automatizálási beállítások')}
          </h2>
          <p className="text-xs text-stone-500">
            {tr(
              'Configure branding, Google Review funnel, Staff PIN, and messaging sender details.',
              'Állítsd be az arculatot, a Google-értékelés folyamatot, a személyzeti PIN-kódot és az üzenetküldő adatokat.'
            )}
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
              {tr('Active:', 'Aktív:')} {presetLabelDisplay}
            </BrushBadge>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              {planBadgeText ?? tr('1 / 1 Restaurant Active', '1 / 1 aktív üzlet')}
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
          {tr('Settings saved successfully!', 'Beállítások sikeresen mentve!')}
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
              {tr('Store Type & AI Concierge Preset', 'Üzlettípus és AI-asszisztens sablon')}
            </p>
            <p className="text-[11px] text-stone-500">
              {tr(
                'Switch categories or load tailored Wheel Offers, QR labels & AI prompts anytime.',
                'Bármikor válthatsz kategóriát, vagy betöltheted a testreszabott keréknyereményeket, QR-címkéket és AI-utasításokat.'
              )}
            </p>
          </div>
          <BrushBadge
            variant="tag"
            brushClassName="text-[#EA580C]/20"
            className="px-4 py-1"
            contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
          >
            {presetQrLocationDisplay}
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
                {tr(
                  'Load Recommended Offers & AI Prompts for My Store Type',
                  'Ajánlott ajánlatok és AI-utasítások betöltése az üzlettípusomhoz'
                )}
              </BrushBadge>
            </button>
            <span className="text-[11px] text-stone-500">
              {tr(
                'Updates Wheel prizes, welcome offer & AI prompt focus',
                'Frissíti a keréknyereményeket, az üdvözlő ajánlatot és az AI fókuszát'
              )}
            </span>
          </div>
        )}
      </div>

      {/* Restaurant Profile Image / Logo */}
      <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4 flex flex-wrap items-center gap-4">
        <RestaurantAvatar
          name={name || tr('Restaurant', 'Étterem')}
          logoUrl={logoUrl}
          primaryColor={brandPrimaryColor}
          sizeClass="h-16 w-16"
          textClass="text-2xl"
          roundedClass="rounded-2xl"
        />
        <div className="flex-1 min-w-[220px] space-y-2">
          <div>
            <p className="text-xs font-bold text-stone-800">
              {tr('Business Profile Image / Logo', 'Üzlet profilképe / Logó')}
            </p>
            <p className="text-[11px] text-stone-500">
              {tr(
                'Shown on your counter, chair, or table QR hub, welcome offer, digital VIP pass, and admin header (PNG/JPG/WebP, max 2 MB).',
                'Megjelenik a pult-, vagy asztali QR-oldalon, az üdvözlő ajánlatnál, a digitális VIP kártyán és az admin fejlécben (PNG/JPG/WebP, max. 2 MB).'
              )}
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
                {uploadingLogo ? tr('Uploading...', 'Feltöltés...') : tr('Upload Image', 'Kép feltöltése')}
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
                {tr('Remove', 'Eltávolítás')}
              </button>
            )}
            <input
              type="url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder={tr(
                'Or paste image URL (https://...)',
                'Vagy illeszd be a kép URL-jét (https://...)'
              )}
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
              {tr(
                'Restaurant Cover Banner (Wolt-style Hero Header)',
                'Éttermi borítókép (Wolt-stílusú fejléc)'
              )}
            </p>
            <p className="text-[11px] text-stone-500">
              {tr(
                'Wide banner photo displayed behind your circular logo at the top of your guest menu (PNG/JPG/WebP, max 4 MB).',
                'Széles borítókép, amely a kör alakú logó mögött jelenik meg a vendégétlap tetején (PNG/JPG/WebP, max. 4 MB).'
              )}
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
                {uploadingCover
                  ? tr('Uploading...', 'Feltöltés...')
                  : tr('Upload Cover', 'Borító feltöltése')}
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
                {tr('Remove', 'Eltávolítás')}
              </button>
            )}
          </div>
        </div>

        <div className="h-28 w-full overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-r from-amber-600 via-orange-600 to-stone-900">
          {coverImageUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={coverImageUrl}
              alt={tr(
                `${name || 'Restaurant'} cover banner`,
                `${name || 'Étterem'} borítókép`
              )}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs font-semibold text-white/85">
              {tr(
                'Default warm hospitality gradient banner (upload an appetizing photo above)',
                'Alapértelmezett meleg színátmenetes borító (tölts fel egy étvágygerjesztő fotót fent)'
              )}
            </div>
          )}
        </div>

        <input
          type="url"
          value={coverImageUrl}
          onChange={(e) => setCoverImageUrl(e.target.value)}
          placeholder={tr(
            'Or paste cover photo URL (https://...)',
            'Vagy illeszd be a borítókép URL-jét (https://...)'
          )}
          className="w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
        />
      </div>

      {/* Reservation Page Background Image (/book/[slug]) */}
      <div className="rounded-3xl border border-stone-200 bg-[#FAF8F5] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-black text-[#18181B]">
              {tr('Reservation Page Background Image', 'Asztalfoglalási oldal háttérképe')}
            </p>
            <p className="text-xs text-stone-500">
              {tr(
                'Full-bleed background photo behind your public /book/[slug] reservation page (JPG, PNG, or WebP).',
                'Teljes képernyős háttérfotó a nyilvános /book/[slug] foglalási oldal mögött (JPG, PNG vagy WebP).'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#18181B] px-3.5 py-2 text-xs font-black text-white hover:bg-stone-800 transition">
              {uploadingReservationBg ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5 text-[#F59E0B]" />
              )}
              <span>
                {uploadingReservationBg
                  ? tr('Uploading...', 'Feltöltés...')
                  : tr('Upload Background', 'Háttérkép feltöltése')}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingReservationBg}
                onChange={(e) => void handleImageUpload(e, 'reservation_bg')}
                className="sr-only"
              />
            </label>
            {reservationBgUrl && (
              <button
                type="button"
                disabled={uploadingReservationBg}
                onClick={() => void handleRemoveImage('reservation_bg')}
                className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 transition disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {tr('Remove Image', 'Kép eltávolítása')}
              </button>
            )}
          </div>
        </div>

        <div className="relative h-32 w-full overflow-hidden rounded-2xl border border-stone-200 bg-[#FAF8F5]">
          {reservationBgUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={reservationBgUrl}
                alt={tr(
                  `${name || 'Restaurant'} reservation page background`,
                  `${name || 'Étterem'} foglalási oldal háttere`
                )}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/45 backdrop-blur-[1px]">
                <span className="text-xs font-black uppercase tracking-wider text-white drop-shadow">
                  {tr('BOOK YOUR VISIT · Preview', 'FOGLALJ ASZTALT · Előnézet')}
                </span>
              </div>
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-xs font-semibold text-stone-500">
              {tr(
                'Default warm cream background (upload an interior or ambiance photo above)',
                'Alapértelmezett meleg krém háttér (tölts fel egy belső tér vagy hangulatfotót fent)'
              )}
            </div>
          )}
        </div>

        <input
          type="url"
          value={reservationBgUrl}
          onChange={(e) => setReservationBgUrl(e.target.value)}
          placeholder={tr(
            'Or paste reservation background image URL (https://...)',
            'Vagy illeszd be a foglalási háttérkép URL-jét (https://...)'
          )}
          className="w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            {tr('Restaurant Name', 'Étterem / Üzlet neve')}
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder={tr('Saffron & Oak Bistro', 'Sáfrány és Tölgy Bisztró')}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            {tr('URL Slug (used in /r/[slug])', 'URL azonosító (a /r/[slug] címben)')}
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
            {tr('Welcome Offer Headline', 'Üdvözlő ajánlat címsora')}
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
            {tr('Google Business Profile Review URL', 'Google Cégprofil értékelési URL')}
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
              {tr(
                'Social Media Contacts (Shown on Customer Menu & Digital Pass)',
                'Közösségi média linkek (megjelennek a vendégétlapon és a digitális kártyán)'
              )}
            </h3>
            <p className="text-[11px] text-stone-500">
              {tr(
                'Enter a full profile URL or just your @username.',
                'Add meg a teljes profil URL-t vagy csak a @felhasználónevedet.'
              )}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Instagram</label>
              <input
                type="text"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder={tr('@yourrestaurant or URL', '@ettermed vagy URL')}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Facebook</label>
              <input
                type="text"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder={tr('facebook.com/yourpage', 'facebook.com/oldalad')}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">TikTok</label>
              <input
                type="text"
                value={tiktokUrl}
                onChange={(e) => setTiktokUrl(e.target.value)}
                placeholder={tr('@yourrestaurant or URL', '@ettermed vagy URL')}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            {tr('Staff Portal 4-Digit PIN', 'Személyzeti portál 4 jegyű PIN-kódja')}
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
            {tr(
              'Restaurant Timezone (for 10 AM Cron Jobs)',
              'Étterem időzónája (10:00 órás automatizmusokhoz)'
            )}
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
            {tr('Menu Currency', 'Étlap pénzneme')}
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
            {tr(
              'Default Guest Language (QR Menu, Bookings & Digital Pass)',
              'Alapértelmezett vendégnyelv (QR-étlap, foglalás és digitális kártya)'
            )}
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
            {tr('Brand Primary Color', 'Elsődleges márkaszín')}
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
            {tr('Brand Accent Color', 'Kiegészítő márkaszín')}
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
            {tr(
              'Owner Alert Email (1–3 Star Private Feedback)',
              'Tulajdonosi értesítő e-mail (1–3 csillagos privát visszajelzéshez)'
            )}
          </label>
          <input
            type="email"
            value={ownerEmail}
            onChange={(e) => setOwnerEmail(e.target.value)}
            placeholder={tr('manager@restaurant.com', 'vezeto@etterem.hu')}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            {tr(
              'Resend Sender Display Name (optional)',
              'Resend feladó megjelenített neve (opcionális)'
            )}
          </label>
          <input
            type="text"
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            placeholder={tr('Saffron & Oak VIP', 'Sáfrány és Tölgy VIP')}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            {tr(
              'Custom Twilio SMS Sender Number (optional E.164 override)',
              'Egyedi Twilio SMS küldőszám (opcionális E.164 felülírás)'
            )}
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

      {/* Hungarian Tax & NTAK (Számlázz.hu) */}
      <div className="rounded-3xl border border-orange-200/80 bg-[#FAF8F5] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-[#EA580C]">
              {tr('Hungarian Fiscal Compliance', 'Magyar adóügyi megfelelés')}
            </p>
            <h3 className="text-base font-black text-[#18181B]">
              {tr('Hungarian Tax & NTAK (Számlázz.hu)', 'Magyar ÁFA, NAV és NTAK (Számlázz.hu)')}
            </h3>
            <p className="text-xs text-stone-500">
              {tr(
                'Connect your Számlázz.hu Agent Key for 1-click NAV e-invoicing and NTAK daily closing reports.',
                'Add meg a Számlázz.hu Számla Agent kulcsod az 1-kattintásos NAV e-számlázáshoz és NTAK napi záráshoz.'
              )}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-black ${
              szamlazzAgentKey.trim()
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                : 'bg-amber-100 text-amber-800 border border-amber-200'
            }`}
          >
            {szamlazzAgentKey.trim()
              ? tr('Agent Key Configured', 'Agent kulcs megadva')
              : tr('Demo Mode (No Key Yet)', 'Demó mód (Nincs kulcs)')}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              {tr('Számlázz.hu Agent Key (Számla Agent kulcs)', 'Számlázz.hu Számla Agent kulcs')}
            </label>
            <input
              type="password"
              value={szamlazzAgentKey}
              onChange={(e) => setSzamlazzAgentKey(e.target.value)}
              placeholder="e.g. a1b2c3d4e5f6..."
              autoComplete="off"
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 font-mono text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              {tr('Invoice Prefix (Számlaszám előtag)', 'Számlaszám előtag')}
            </label>
            <input
              type="text"
              value={szamlazzPrefix}
              onChange={(e) => setSzamlazzPrefix(e.target.value.toUpperCase().slice(0, 12))}
              placeholder="OT"
              maxLength={12}
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              {tr('Hungarian VAT Mode (ÁFA mód)', 'ÁFA mód')}
            </label>
            <select
              value={vatMode}
              onChange={(e) => setVatMode(e.target.value === 'aam' ? 'aam' : 'standard_hu')}
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-semibold"
            >
              <option value="standard_hu">
                {tr(
                  'Standard HU (5% Dine-In Food/Non-Alc, 27% Takeaway/Alcohol)',
                  'Normál HU (5% helyben étel/alkoholmentes, 27% elvitel/alkohol)'
                )}
              </option>
              <option value="aam">
                {tr('AAM — 0% Tax-Exempt (Alanyi adómentes)', 'AAM — 0% Alanyi adómentes')}
              </option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              {tr('NTAK Registration Number', 'NTAK regisztrációs szám')}
            </label>
            <input
              type="text"
              value={ntakRegNumber}
              onChange={(e) => setNtakRegNumber(e.target.value)}
              placeholder="e.g. ET26001234"
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 font-mono text-sm"
            />
          </div>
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
          {mode === 'create'
            ? tr('Create Business & Launch', 'Üzlet létrehozása és indítás')
            : tr('Save Business Settings', 'Üzleti beállítások mentése')}
        </BrushBadge>
      </button>
    </form>
  );
}
