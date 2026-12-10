'use client';

import { useEffect, useState, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { Gift, Reserve, Shop } from 'iconsax-reactjs';
import { VisitLoopMark } from '@/components/VisitLoopLogo';
import { BrushBadge } from '@/components/BrushBadge';
import { IndustryCategoryPicker } from '@/components/IndustryCategoryPicker';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import {
  getIndustryPreset,
  INDUSTRY_PRESETS,
  normalizeBusinessCategory,
  type BusinessCategory,
} from '@/lib/industryPresets';
import { SUPPORTED_CURRENCIES } from '@/lib/currency';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';

interface OnboardingWizardClientProps {
  userEmail: string;
  checkoutSuccess: boolean;
  initialCategory?: BusinessCategory;
}

interface WizardPrize {
  label: string;
  color: string;
  probability_weight: number;
}

interface WizardMenuItem {
  category: string;
  name: string;
  description: string;
  price: number;
  ingredients: string;
}

function toSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function OnboardingWizardClient({
  userEmail,
  checkoutSuccess,
  initialCategory = 'restaurant',
}: OnboardingWizardClientProps) {
  const router = useRouter();
  const { tr, lang } = useLanguage();
  const initialPreset = getIndustryPreset(initialCategory);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Industry, Brand & Imagery
  const [businessType, setBusinessType] = useState<BusinessCategory>(initialPreset.id);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [slugStatus, setSlugStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [slugMessage, setSlugMessage] = useState<string | null>(null);
  const [currency, setCurrency] = useState('USD');
  const [timezone, setTimezone] = useState('America/New_York');
  const [logoUrl, setLogoUrl] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  // Step 2: Wheel Prizes & Google Review URL
  const [googleReviewUrl, setGoogleReviewUrl] = useState('');
  const [welcomeOfferText, setWelcomeOfferText] = useState(initialPreset.welcomeOfferText);
  const [prizes, setPrizes] = useState<WizardPrize[]>(initialPreset.wheelPrizes);

  // Step 3: Staff PIN & Starter Services / Menu Items
  const [staffPin, setStaffPin] = useState('1234');
  const [menuItems, setMenuItems] = useState<WizardMenuItem[]>(initialPreset.catalogItems);
  const [newDishCategory, setNewDishCategory] = useState('Featured');
  const [newDishName, setNewDishName] = useState('');
  const [newDishPrice, setNewDishPrice] = useState('25');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const savedCategory = window.localStorage.getItem('visitloop_selected_category');
        if (savedCategory && initialCategory === 'restaurant') {
          const nextCat = normalizeBusinessCategory(savedCategory);
          const preset = getIndustryPreset(nextCat);
          setBusinessType(nextCat);
          setWelcomeOfferText(preset.welcomeOfferText);
          setPrizes(preset.wheelPrizes);
          setMenuItems(preset.catalogItems);
        }
      } catch {
        // Ignore storage access errors
      }
    });
    return () => {
      active = false;
    };
  }, [initialCategory]);

  function handleSelectCategory(nextCategory: BusinessCategory) {
    const preset = INDUSTRY_PRESETS[nextCategory];
    setBusinessType(nextCategory);
    setWelcomeOfferText(preset.welcomeOfferText);
    setPrizes(preset.wheelPrizes);
    setMenuItems(preset.catalogItems);
    try {
      window.localStorage.setItem('visitloop_selected_category', nextCategory);
    } catch {
      // Ignore storage errors
    }
  }

  // Auto-check slug availability whenever slug changes
  useEffect(() => {
    const cleaned = toSlug(slug);
    let active = true;

    const timer = window.setTimeout(async () => {
      if (!active) return;
      if (cleaned.length < 2) {
        setSlugStatus('idle');
        setSlugMessage(null);
        return;
      }

      setSlugStatus('checking');
      try {
        const res = await fetch(
          `/api/onboarding/check-slug?slug=${encodeURIComponent(cleaned)}`
        );
        const data = await res.json();
        if (res.ok && active) {
          setSlugStatus(data.available ? 'available' : 'taken');
          setSlugMessage(
            data.available
              ? `/r/${data.normalizedSlug} ${tr('is available!', 'elérhető!')}`
              : data.reason
          );
        }
      } catch {
        if (active) setSlugStatus('idle');
      }
    }, 320);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [slug, tr]);

  async function handleDraftUpload(
    e: ChangeEvent<HTMLInputElement>,
    kind: 'logo' | 'cover'
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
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
        setError(data.error || tr('Upload failed', 'A feltöltés sikertelen'));
        return;
      }

      if (kind === 'cover' && data.cover_image_url) {
        setCoverImageUrl(data.cover_image_url);
      } else if (kind === 'logo' && data.logo_url) {
        setLogoUrl(data.logo_url);
      }
    } catch {
      setError(tr('Network error while uploading image', 'Hálózati hiba a kép feltöltése közben'));
    } finally {
      if (kind === 'cover') setUploadingCover(false);
      else setUploadingLogo(false);
    }
  }

  function addCustomDish() {
    const trimmed = newDishName.trim();
    const numericPrice = Number(newDishPrice);
    if (!trimmed || Number.isNaN(numericPrice) || numericPrice < 0) return;

    setMenuItems((prev) => [
      ...prev,
      {
        category: newDishCategory,
        name: trimmed,
        description: '',
        price: numericPrice,
        ingredients: '',
      },
    ]);
    setNewDishName('');
  }

  async function handleLaunch() {
    setError(null);
    const cleanedSlug = toSlug(slug);
    if (name.trim().length < 2 || cleanedSlug.length < 2) {
      setError(
        tr(
          'Please enter your business name and a valid URL slug.',
          'Kérjük, add meg a vállalkozás nevét és egy érvényes URL-azonosítót.'
        )
      );
      setStep(1);
      return;
    }
    if (!/^\d{4}$/.test(staffPin)) {
      setError(
        tr(
          'Staff PIN must be exactly 4 digits.',
          'A személyzeti PIN-kódnak pontosan 4 számjegyből kell állnia.'
        )
      );
      setStep(3);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/onboarding/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          slug: cleanedSlug,
          logo_url: logoUrl,
          cover_image_url: coverImageUrl,
          currency,
          timezone,
          google_review_url: googleReviewUrl.trim(),
          welcome_offer_text: welcomeOfferText.trim(),
          staff_pin: staffPin,
          business_category: businessType,
          wheel_prizes: prizes.filter((p) => p.label.trim().length > 0),
          menu_items: menuItems,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Could not finish setup.', 'Nem sikerült befejezni a beállítást.'));
        return;
      }

      router.push('/admin');
      router.refresh();
    } catch {
      setError(
        tr(
          'Network error while saving your restaurant.',
          'Hálózati hiba a vállalkozás mentése közben.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  const activeBusinessMeta = getIndustryPreset(businessType);
  const businessLabel =
    lang === 'hu'
      ? businessType === 'cafe'
        ? 'Kávézó és pékség'
        : 'Étterem és bisztró'
      : activeBusinessMeta.label;
  const qrLocationLabel =
    lang === 'hu'
      ? businessType === 'cafe'
        ? 'Asztali és pultos QR'
        : 'Asztali QR'
      : activeBusinessMeta.qrLocationLabel;
  const categoryLabels: Record<string, string> = {
    Featured: tr('Featured', 'Kiemelt'),
    Services: tr('Services', 'Szolgáltatások'),
    Main: tr('Main', 'Főételek'),
    'Add-Ons': tr('Add-Ons', 'Extrák'),
    Drinks: tr('Drinks', 'Italok'),
    Retail: tr('Retail', 'Termékek'),
  };
  const stepsMeta = [
    { id: 1 as const, label: tr('Business & URL', 'Üzlet és URL'), icon: Shop },
    { id: 2 as const, label: tr('Wheel & Reviews', 'Kerék és értékelések'), icon: Gift },
    { id: 3 as const, label: tr('PIN & Items', 'PIN és tételek'), icon: Reserve },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-16">
      <header className="bg-[#18181B] text-white border-b border-white/10">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 sm:px-6 py-4">
          <div className="flex items-center gap-2.5">
            <VisitLoopMark className="h-8 w-8" />
            <div>
              <p className="text-sm font-black tracking-tight">
                {tr('VisitLoop Setup', 'VisitLoop beállítás')}
              </p>
              <p className="text-[11px] text-stone-400">
                {tr('1 / 1 Business Slot Ready', '1 / 1 üzleti hely készen áll')} · {userEmail}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <LanguageToggle />
            <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-3 py-1 text-[11px] font-bold text-emerald-300">
              {tr('Starter Plan Active', 'Starter csomag aktív')}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-8 space-y-6">
        {checkoutSuccess && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-xs font-bold text-emerald-900 flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            {tr(
              'Payment confirmed via Stripe! Complete the 3 quick steps below to launch your VisitLoop dashboard.',
              'A Stripe-fizetés megerősítve! Teljesítsd az alábbi 3 gyors lépést a VisitLoop vezérlőpult elindításához.'
            )}
          </div>
        )}

        {/* Stepper Bar */}
        <div className="grid grid-cols-3 gap-3">
          {stepsMeta.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id < step) setStep(s.id);
                }}
                className={`rounded-2xl border px-4 py-3 text-left transition flex items-center gap-2.5 ${
                  active
                    ? 'border-[#EA580C] bg-white shadow-sm'
                    : done
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                      : 'border-stone-200 bg-white/60 text-stone-400'
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                    active
                      ? 'bg-[#EA580C] text-white'
                      : done
                        ? 'bg-emerald-600 text-white'
                        : 'bg-stone-200 text-stone-600'
                  }`}
                >
                  {done ? '✓' : s.id}
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                    {tr(`Step ${s.id}`, `${s.id}. lépés`)}
                  </p>
                  <p className="truncate text-xs font-extrabold text-stone-900 flex items-center gap-1">
                    <span className="hidden sm:inline-flex shrink-0">
                      <Icon size={14} variant="Bulk" color="#EA580C" />
                    </span>
                    {s.label}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700">
            {error}
          </div>
        )}

        <div className="rounded-3xl border border-stone-200 bg-white p-6 sm:p-8 shadow-sm">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.22 }}
                className="space-y-5"
              >
                <div>
                  <h2 className="text-xl font-black text-stone-900">
                    {tr('1. Name your business & claim your QR URL', '1. Nevezd el a vállalkozásod és foglald le a QR URL-ed')}
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    {tr(
                      'Your account includes 1 dedicated VisitLoop hub for your counter, chair, or table QR codes.',
                      'A fiókod 1 dedikált VisitLoop központot tartalmaz a pultos, székes vagy asztali QR-kódjaidhoz.'
                    )}
                  </p>
                </div>

                {/* 1-Click Industry Category Picker */}
                <IndustryCategoryPicker
                  mode="full"
                  value={businessType}
                  onChange={handleSelectCategory}
                />

                <div className="rounded-2xl border border-[#EA580C]/25 bg-[#FFF7ED] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#18181B]">
                    <BrushBadge
                      variant="tag"
                      brushClassName="text-[#EA580C]"
                      className="px-4 py-1"
                      contentClassName="text-[10px] font-black uppercase tracking-wider text-white"
                    >
                      {tr('Starter Kit Ready', 'Kezdőcsomag kész')}
                    </BrushBadge>
                    <span>
                      {tr(
                        `Auto-loaded ${businessLabel} wheel prizes, ${qrLocationLabel} labels & catalog items!`,
                        `Betöltve: ${businessLabel} nyeremények, ${qrLocationLabel} címkék és kínálati tételek!`
                      )}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {tr('Business Name *', 'Vállalkozás neve *')}
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setName(val);
                        if (!slugManuallyEdited) setSlug(toSlug(val));
                      }}
                      placeholder={activeBusinessMeta.samplePlaceholder}
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-[#EA580C] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {tr('Public VisitLoop URL Slug *', 'Nyilvános VisitLoop URL-azonosító *')}
                    </label>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => {
                        setSlugManuallyEdited(true);
                        setSlug(toSlug(e.target.value));
                      }}
                      placeholder={activeBusinessMeta.slugHint}
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono focus:border-[#EA580C] focus:outline-none"
                    />
                    {slugStatus !== 'idle' && (
                      <p
                        className={`mt-1 text-[11px] font-bold flex items-center gap-1 ${
                          slugStatus === 'available'
                            ? 'text-emerald-700'
                            : slugStatus === 'taken'
                              ? 'text-red-600'
                              : 'text-stone-500'
                        }`}
                      >
                        {slugStatus === 'checking' && <Loader2 className="h-3 w-3 animate-spin" />}
                        {slugStatus === 'available' && <CheckCircle2 className="h-3 w-3" />}
                        {slugStatus === 'taken' && <XCircle className="h-3 w-3" />}
                        {slugMessage || tr('Checking availability...', 'Elérhetőség ellenőrzése...')}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {tr('Currency', 'Pénznem')}
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm"
                    >
                      {SUPPORTED_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {tr('Timezone', 'Időzóna')}
                    </label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm"
                    >
                      {[
                        'America/New_York',
                        'America/Chicago',
                        'America/Los_Angeles',
                        'Europe/London',
                        'Europe/Paris',
                        'Europe/Budapest',
                        'UTC',
                      ].map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Cover & Logo Uploads */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2">
                  <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-3">
                    <p className="text-xs font-extrabold text-stone-800">
                      {tr('Wolt-Style Cover Banner (Optional)', 'Wolt-stílusú borítókép (opcionális)')}
                    </p>
                    {coverImageUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={coverImageUrl}
                        alt={tr('Cover preview', 'Borítókép előnézete')}
                        className="h-24 w-full rounded-xl object-cover border border-stone-200"
                      />
                    ) : (
                      <div className="h-24 w-full rounded-xl bg-gradient-to-r from-[#EA580C] to-amber-500 flex items-center justify-center text-xs font-bold text-white/90">
                        {tr('Cover Preview', 'Borítókép előnézete')}
                      </div>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white border border-stone-300 px-3.5 py-2 text-xs font-bold text-stone-800 hover:bg-stone-50">
                      {uploadingCover ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {uploadingCover
                        ? tr('Uploading...', 'Feltöltés...')
                        : tr('Upload Cover Photo', 'Borítókép feltöltése')}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleDraftUpload(e, 'cover')}
                      />
                    </label>
                  </div>

                  <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-3">
                    <p className="text-xs font-extrabold text-stone-800">
                      {tr('Circular Restaurant Logo (Optional)', 'Kerek éttermi logó (opcionális)')}
                    </p>
                    <div className="flex items-center gap-3">
                      <RestaurantAvatar
                        name={name || 'R'}
                        logoUrl={logoUrl}
                        primaryColor="#EA580C"
                        sizeClass="h-16 w-16"
                      />
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white border border-stone-300 px-3.5 py-2 text-xs font-bold text-stone-800 hover:bg-stone-50">
                        {uploadingLogo ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        {uploadingLogo
                          ? tr('Uploading...', 'Feltöltés...')
                          : tr('Upload Logo', 'Logó feltöltése')}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleDraftUpload(e, 'logo')}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={name.trim().length < 2 || toSlug(slug).length < 2 || slugStatus === 'taken'}
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#18181B] px-6 py-3 text-sm font-black text-white hover:bg-[#EA580C] transition disabled:opacity-40"
                  >
                    {tr('Next: Wheel & Reviews', 'Tovább: Kerék és értékelések')}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.22 }}
                className="space-y-5"
              >
                <div>
                  <h2 className="text-xl font-black text-stone-900">
                    {tr(
                      '2. Customize Spin-the-Wheel Gifts & Google Reviews',
                      '2. Szerencsekerék ajándékok és Google-értékelések'
                    )}
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    {tr(
                      '4–5 star ratings route guests directly to your Google Maps review link.',
                      'A 4–5 csillagos értékelések közvetlenül a Google Térkép értékelő linkedre irányítják a vendégeket.'
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {tr('Google Review URL (Optional)', 'Google-értékelés URL (opcionális)')}
                    </label>
                    <input
                      type="url"
                      value={googleReviewUrl}
                      onChange={(e) => setGoogleReviewUrl(e.target.value)}
                      placeholder="https://g.page/r/your-place-id/review"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-[#EA580C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {tr('Welcome Offer Headline', 'Üdvözlő ajánlat címsora')}
                    </label>
                    <input
                      type="text"
                      value={welcomeOfferText}
                      onChange={(e) => setWelcomeOfferText(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-[#EA580C] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-stone-600">
                      {tr('Wheel Prize Slices', 'Szerencsekerék nyereményszeletek')}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setPrizes((prev) => [
                          ...prev,
                          {
                            label: tr('Free Coffee', 'Ingyen kávé'),
                            color: '#8B5CF6',
                            probability_weight: 20,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {tr('Add Slice', 'Szelet hozzáadása')}
                    </button>
                  </div>

                  {prizes.map((prize, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-2.5"
                    >
                      <input
                        type="color"
                        value={prize.color}
                        onChange={(e) =>
                          setPrizes((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, color: e.target.value } : p))
                          )
                        }
                        className="h-9 w-10 rounded-lg border border-stone-200 cursor-pointer"
                        aria-label={tr('Slice color', 'Szelet színe')}
                      />
                      <input
                        type="text"
                        value={prize.label}
                        onChange={(e) =>
                          setPrizes((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, label: e.target.value } : p))
                          )
                        }
                        placeholder={tr('Prize label', 'Nyeremény neve')}
                        className="flex-1 min-w-[160px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold"
                      />
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-bold text-stone-500">
                          {tr('Wt:', 'Súly:')}
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={prize.probability_weight}
                          onChange={(e) =>
                            setPrizes((prev) =>
                              prev.map((p, i) =>
                                i === idx
                                  ? { ...p, probability_weight: Math.max(1, Number(e.target.value) || 1) }
                                  : p
                              )
                            )
                          }
                          className="w-16 rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs font-semibold"
                        />
                      </div>
                      {prizes.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setPrizes((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded-lg p-2 text-stone-400 hover:text-red-600"
                          aria-label={tr('Remove slice', 'Szelet eltávolítása')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-stone-300 px-5 py-3 text-xs font-extrabold text-stone-700 hover:bg-stone-50"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    {tr('Back', 'Vissza')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#18181B] px-6 py-3 text-sm font-black text-white hover:bg-[#EA580C] transition"
                  >
                    {tr('Next: Staff PIN & Services / Menu', 'Tovább: Személyzeti PIN és étlap')}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.22 }}
                className="space-y-5"
              >
                <div>
                  <h2 className="text-xl font-black text-stone-900">
                    {tr(
                      '3. Set Your 4-Digit Staff PIN & Starter Services or Menu Items',
                      '3. 4 jegyű személyzeti PIN és kezdő tételek beállítása'
                    )}
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    {tr(
                      'Team members use this PIN at the counter, chair, or table to redeem rewards in 2 seconds.',
                      'A csapattagok ezzel a PIN-nel váltják be a vendégek nyereményeit 2 másodperc alatt a pultnál vagy az asztalnál.'
                    )}
                  </p>
                </div>

                <div className="max-w-xs">
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {tr('Staff Portal 4-Digit PIN *', 'Személyzeti portál 4 jegyű PIN *')}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={staffPin}
                    onChange={(e) => setStaffPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-base font-mono font-bold tracking-[0.35em]"
                  />
                </div>

                {/* Services or Menu Seeder */}
                <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-stone-900">
                        {tr('Starter Services or Menu Items', 'Kezdő szolgáltatások vagy étlaptételek')} ({menuItems.length})
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {tr(
                          `Presets adapt to ${businessLabel}. Edit, upload photos, or import CSV later.`,
                          `A sablonok illeszkednek ehhez: ${businessLabel}. Később szerkesztheted, fotókat tölthetsz fel vagy CSV-t importálhatsz.`
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMenuItems(activeBusinessMeta.catalogItems)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 border border-amber-300 px-3.5 py-2 text-xs font-black text-amber-900 hover:bg-amber-200 transition"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {tr(
                        `Reload ${businessLabel.split(' ')[0]} Presets`,
                        `${businessLabel.split(' ')[0]} sablon újratöltése`
                      )}
                    </button>
                  </div>

                  {/* Quick Add Row */}
                  <div className="flex flex-wrap sm:flex-nowrap gap-2">
                    <select
                      value={newDishCategory}
                      onChange={(e) => setNewDishCategory(e.target.value)}
                      className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold"
                    >
                      {['Featured', 'Services', 'Main', 'Add-Ons', 'Drinks', 'Retail'].map((c) => (
                        <option key={c} value={c}>
                          {categoryLabels[c] ?? c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newDishName}
                      onChange={(e) => setNewDishName(e.target.value)}
                      placeholder={tr(
                        'Service or item name (e.g. Signature Cut)',
                        'Szolgáltatás vagy tétel neve (pl. Házi tészta)'
                      )}
                      className="flex-1 min-w-[160px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={newDishPrice}
                      onChange={(e) => setNewDishPrice(e.target.value)}
                      className="w-24 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={addCustomDish}
                      className="rounded-xl bg-[#18181B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#EA580C]"
                    >
                      {tr('Add', 'Hozzáadás')}
                    </button>
                  </div>

                  {menuItems.length > 0 && (
                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                      {menuItems.map((item, idx) => (
                        <div
                          key={`${item.name}-${idx}`}
                          className="flex items-center justify-between rounded-xl bg-white border border-stone-200 px-3.5 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-stone-900">{item.name}</span>
                            <span className="ml-2 text-[11px] text-stone-500">
                              {categoryLabels[item.category] ?? item.category} · {currency} {item.price}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setMenuItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-stone-400 hover:text-red-600 p-1"
                            aria-label={tr('Remove dish', 'Tétel eltávolítása')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-stone-300 px-5 py-3 text-xs font-extrabold text-stone-700 hover:bg-stone-50"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    {tr('Back', 'Vissza')}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleLaunch()}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#EA580C] px-7 py-3.5 text-sm font-black text-white shadow-lg hover:bg-[#18181B] transition disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {tr('Creating Business...', 'Vállalkozás létrehozása...')}
                      </>
                    ) : (
                      <>
                        {tr('Launch My Business', 'Vállalkozás elindítása')}
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
