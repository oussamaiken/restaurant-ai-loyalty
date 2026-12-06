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
import { SUPPORTED_CURRENCIES } from '@/lib/currency';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';

interface OnboardingWizardClientProps {
  userEmail: string;
  checkoutSuccess: boolean;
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

type BusinessType =
  | 'barber'
  | 'restaurant'
  | 'gym'
  | 'clinic'
  | 'retail'
  | 'other';

const BUSINESS_TYPES: { id: BusinessType; label: string; samplePlaceholder: string; slugHint: string }[] = [
  { id: 'barber', label: 'Barbershop / Salon', samplePlaceholder: 'Maison Trim & Co.', slugHint: 'maison-trim' },
  { id: 'restaurant', label: 'Restaurant / Café', samplePlaceholder: 'Trattoria Maestrale', slugHint: 'bistro-maestrale' },
  { id: 'gym', label: 'Fitness / Gym', samplePlaceholder: 'PulseForm Studio', slugHint: 'pulseform-studio' },
  { id: 'clinic', label: 'Clinic / Healthcare', samplePlaceholder: 'Lumina Skin Clinic', slugHint: 'lumina-clinic' },
  { id: 'retail', label: 'Retail / Shop', samplePlaceholder: 'Veloce Concept Store', slugHint: 'veloce-store' },
  { id: 'other', label: 'Other Local Business', samplePlaceholder: 'Avenue Studio', slugHint: 'avenue-studio' },
];

const DEFAULT_PRIZES: WizardPrize[] = [
  { label: 'Complimentary Drink', color: '#10B981', probability_weight: 40 },
  { label: 'Free Express Add-On', color: '#3B82F6', probability_weight: 30 },
  { label: '15% OFF Next Visit', color: '#EA580C', probability_weight: 20 },
  { label: 'VIP Mystery Gift', color: '#EC4899', probability_weight: 10 },
];

const SAMPLE_ITEMS_BY_TYPE: Record<BusinessType, WizardMenuItem[]> = {
  barber: [
    {
      category: 'Cuts',
      name: 'Signature Skin Fade & Style',
      description: 'Precision scissor & clipper cut with straight-razor finish and warm towel.',
      price: 38,
      ingredients: 'cut, hot towel, neck shave, styling clay',
    },
    {
      category: 'Beard',
      name: 'Beard Sculpt & Hot Towel',
      description: 'Hot eucalyptus steam towel, razor line-up, and cedarwood beard oil.',
      price: 26,
      ingredients: 'eucalyptus towel, razor line-up, beard oil',
    },
    {
      category: 'Retail',
      name: 'Matte Texture Styling Clay',
      description: 'Strong-hold natural matte finish formulated without parabens.',
      price: 24,
      ingredients: 'kaolin clay, beeswax, essential oils',
    },
    {
      category: 'Refreshments',
      name: 'Artisan Double Espresso',
      description: 'Freshly pulled single-origin espresso served at your chair.',
      price: 4,
      ingredients: 'arabica espresso',
    },
  ],
  restaurant: [
    {
      category: 'Appetizers',
      name: 'Bruschetta al Pomodoro',
      description: 'Toasted sourdough topped with vine tomatoes, garlic, basil, and olive oil.',
      price: 9.5,
      ingredients: 'sourdough, tomatoes, garlic, basil, olive oil',
    },
    {
      category: 'Main',
      name: 'Truffle Tagliatelle',
      description: 'Fresh egg ribbon pasta in black truffle cream and aged parmigiano.',
      price: 21.0,
      ingredients: 'pasta, black truffle, cream, parmesan, butter',
    },
    {
      category: 'Desserts',
      name: 'Classic Tiramisu',
      description: 'Espresso-soaked ladyfingers layered with whipped mascarpone cream.',
      price: 8.5,
      ingredients: 'mascarpone, espresso, eggs, sugar, cocoa',
    },
    {
      category: 'Drinks',
      name: 'Blood Orange Spritz',
      description: 'Sparkling Sicilian blood orange mocktail with rosemary sprig.',
      price: 7.0,
      ingredients: 'blood orange juice, sparkling water, rosemary',
    },
  ],
  gym: [
    {
      category: 'Coaching',
      name: '1-on-1 Personal Training Session',
      description: '50-minute custom strength, mobility, and body-composition coaching.',
      price: 65,
      ingredients: '50-min coaching, movement screen, program tracking',
    },
    {
      category: 'Classes',
      name: 'Signature HIIT & Conditioning',
      description: 'High-energy 45-minute coached circuit with heart-rate recovery zones.',
      price: 24,
      ingredients: '45-min coached class, chilled eucalyptus towel',
    },
    {
      category: 'Recovery',
      name: 'Whey Isolate Protein Shake',
      description: 'Velvety cacao & banana recovery blend with 32g grass-fed protein.',
      price: 8.5,
      ingredients: 'whey isolate, cacao, banana, almond milk',
    },
    {
      category: 'Passes',
      name: 'Weekend Recovery Lounge Pass',
      description: 'Access to infrared sauna, cold plunge, and percussion therapy.',
      price: 30,
      ingredients: 'sauna, cold plunge, massage gun',
    },
  ],
  clinic: [
    {
      category: 'Treatments',
      name: 'HydraFacial Glow Session',
      description: 'Deep pore extraction, lymphatic drainage, and peptide hydration infusion.',
      price: 120,
      ingredients: 'hyaluronic acid, peptides, gentle exfoliation',
    },
    {
      category: 'Consults',
      name: '3D Skin & Wellness Assessment',
      description: 'Full skin barrier imaging and personalized treatment roadmap.',
      price: 45,
      ingredients: 'skin imaging, specialist consult, custom plan',
    },
    {
      category: 'Add-Ons',
      name: 'Red LED Collagen Therapy',
      description: '20-minute calming medical-grade red & near-infrared light session.',
      price: 35,
      ingredients: 'red LED 633nm, calming mist',
    },
    {
      category: 'Skincare',
      name: 'Barrier Defense SPF 50 Serum',
      description: 'Featherlight zinc & niacinamide daily sun protection (no white cast).',
      price: 42,
      ingredients: 'zinc oxide, niacinamide, ceramides',
    },
  ],
  retail: [
    {
      category: 'Best Sellers',
      name: 'Signature Discovery Gift Box',
      description: 'Curated set of three full-size house favorites wrapped ready to gift.',
      price: 55,
      ingredients: 'gift packaging, card note, travel pouch',
    },
    {
      category: 'Apparel',
      name: 'Heavyweight Studio Canvas Tote',
      description: 'Reinforced 16oz organic cotton everyday tote with interior pocket.',
      price: 28,
      ingredients: '100% organic cotton',
    },
    {
      category: 'Care',
      name: 'Botanical Room & Linen Mist',
      description: 'Bergamot, cedarwood, and vetiver blend in refillable amber glass.',
      price: 22,
      ingredients: 'bergamot, cedarwood, vetiver',
    },
    {
      category: 'VIP Perks',
      name: 'Gift Wrapping & Express Pickup',
      description: 'Complimentary same-day counter hold and embossed ribbon finish.',
      price: 0,
      ingredients: 'embossed ribbon, gift tag',
    },
  ],
  other: [
    {
      category: 'Services',
      name: 'Signature Express Package',
      description: 'Our most popular customer experience completed in 30 minutes.',
      price: 35,
      ingredients: 'priority check-in, personalized service',
    },
    {
      category: 'Featured',
      name: 'VIP Full Experience',
      description: 'Complete service session with complimentary upgrade and follow-up.',
      price: 75,
      ingredients: 'full session, priority slot, gift pass',
    },
    {
      category: 'Add-Ons',
      name: 'Starter Care Kit',
      description: 'Take-home essentials curated by our team for longer-lasting results.',
      price: 20,
      ingredients: 'travel kit, care guide',
    },
    {
      category: 'Perks',
      name: 'Bring-a-Friend Welcome Pass',
      description: 'Shareable VIP invite with 20% off for both you and a friend.',
      price: 0,
      ingredients: 'referral pass',
    },
  ],
};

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
}: OnboardingWizardClientProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Brand & Imagery
  const [businessType, setBusinessType] = useState<BusinessType>('barber');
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
  const [welcomeOfferText, setWelcomeOfferText] = useState(
    'Spin the wheel for an instant welcome gift!'
  );
  const [prizes, setPrizes] = useState<WizardPrize[]>(DEFAULT_PRIZES);

  // Step 3: Staff PIN & Starter Services / Menu Items
  const [staffPin, setStaffPin] = useState('1234');
  const [menuItems, setMenuItems] = useState<WizardMenuItem[]>([]);
  const [newDishCategory, setNewDishCategory] = useState('Featured');
  const [newDishName, setNewDishName] = useState('');
  const [newDishPrice, setNewDishPrice] = useState('25');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-check slug availability whenever slug changes
  useEffect(() => {
    const cleaned = toSlug(slug);
    if (cleaned.length < 2) {
      setSlugStatus('idle');
      setSlugMessage(null);
      return;
    }

    setSlugStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/onboarding/check-slug?slug=${encodeURIComponent(cleaned)}`
        );
        const data = await res.json();
        if (res.ok) {
          setSlugStatus(data.available ? 'available' : 'taken');
          setSlugMessage(data.available ? `/r/${data.normalizedSlug} is available!` : data.reason);
        }
      } catch {
        setSlugStatus('idle');
      }
    }, 320);

    return () => window.clearTimeout(timer);
  }, [slug]);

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
        setError(data.error || 'Upload failed');
        return;
      }

      if (kind === 'cover' && data.cover_image_url) {
        setCoverImageUrl(data.cover_image_url);
      } else if (kind === 'logo' && data.logo_url) {
        setLogoUrl(data.logo_url);
      }
    } catch {
      setError('Network error while uploading image');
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
      setError('Please enter your business name and a valid URL slug.');
      setStep(1);
      return;
    }
    if (!/^\d{4}$/.test(staffPin)) {
      setError('Staff PIN must be exactly 4 digits.');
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
          wheel_prizes: prizes.filter((p) => p.label.trim().length > 0),
          menu_items: menuItems,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not finish setup.');
        return;
      }

      router.push('/admin');
      router.refresh();
    } catch {
      setError('Network error while saving your restaurant.');
    } finally {
      setSubmitting(false);
    }
  }

  const activeBusinessMeta = BUSINESS_TYPES.find((b) => b.id === businessType) ?? BUSINESS_TYPES[0];
  const stepsMeta = [
    { id: 1 as const, label: 'Business & URL', icon: Shop },
    { id: 2 as const, label: 'Wheel & Reviews', icon: Gift },
    { id: 3 as const, label: 'PIN & Items', icon: Reserve },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-16">
      <header className="bg-[#18181B] text-white border-b border-white/10">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 sm:px-6 py-4">
          <div className="flex items-center gap-2.5">
            <VisitLoopMark className="h-8 w-8" />
            <div>
              <p className="text-sm font-black tracking-tight">VisitLoop Setup</p>
              <p className="text-[11px] text-stone-400">
                1 / 1 Business Slot Ready · {userEmail}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-3 py-1 text-[11px] font-bold text-emerald-300">
            Starter Plan Active
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-8 space-y-6">
        {checkoutSuccess && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-xs font-bold text-emerald-900 flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            Payment confirmed via Stripe! Complete the 3 quick steps below to launch your VisitLoop dashboard.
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
                    Step {s.id}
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
                    1. Name your business &amp; claim your QR URL
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    Your account includes 1 dedicated VisitLoop hub for your counter, chair, or table QR codes.
                  </p>
                </div>

                {/* Business Type Selector */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-2">
                    Business Type *
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {BUSINESS_TYPES.map((bt) => {
                      const selected = businessType === bt.id;
                      return (
                        <button
                          key={bt.id}
                          type="button"
                          onClick={() => setBusinessType(bt.id)}
                          className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                            selected
                              ? 'border-[#EA580C] bg-orange-50 text-[#EA580C] shadow-2xs'
                              : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                          }`}
                        >
                          {bt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Business Name *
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
                      Public VisitLoop URL Slug *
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
                        {slugMessage || 'Checking availability...'}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">Currency</label>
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
                    <label className="block text-xs font-bold text-stone-700 mb-1">Timezone</label>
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
                      Wolt-Style Cover Banner (Optional)
                    </p>
                    {coverImageUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={coverImageUrl}
                        alt="Cover preview"
                        className="h-24 w-full rounded-xl object-cover border border-stone-200"
                      />
                    ) : (
                      <div className="h-24 w-full rounded-xl bg-gradient-to-r from-[#EA580C] to-amber-500 flex items-center justify-center text-xs font-bold text-white/90">
                        Cover Preview
                      </div>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white border border-stone-300 px-3.5 py-2 text-xs font-bold text-stone-800 hover:bg-stone-50">
                      {uploadingCover ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {uploadingCover ? 'Uploading...' : 'Upload Cover Photo'}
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
                      Circular Restaurant Logo (Optional)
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
                        {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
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
                    Next: Wheel &amp; Reviews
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
                    2. Customize Spin-the-Wheel Gifts &amp; Google Reviews
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    4–5 star ratings route guests directly to your Google Maps review link.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Google Review URL (Optional)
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
                      Welcome Offer Headline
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
                      Wheel Prize Slices
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setPrizes((prev) => [
                          ...prev,
                          { label: 'Free Coffee', color: '#8B5CF6', probability_weight: 20 },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Slice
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
                        aria-label="Slice color"
                      />
                      <input
                        type="text"
                        value={prize.label}
                        onChange={(e) =>
                          setPrizes((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, label: e.target.value } : p))
                          )
                        }
                        placeholder="Prize label"
                        className="flex-1 min-w-[160px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold"
                      />
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-bold text-stone-500">Wt:</span>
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
                          aria-label="Remove slice"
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
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#18181B] px-6 py-3 text-sm font-black text-white hover:bg-[#EA580C] transition"
                  >
                    Next: Staff PIN &amp; Services / Menu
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
                    3. Set Your 4-Digit Staff PIN &amp; Starter Services or Menu Items
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    Team members use this PIN at the counter, chair, or table to redeem rewards in 2 seconds.
                  </p>
                </div>

                <div className="max-w-xs">
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Staff Portal 4-Digit PIN *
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
                        Starter Services or Menu Items ({menuItems.length})
                      </p>
                      <p className="text-[11px] text-stone-500">
                        Presets adapt to {activeBusinessMeta.label}. Edit, upload photos, or import CSV later.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMenuItems(SAMPLE_ITEMS_BY_TYPE[businessType])}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 border border-amber-300 px-3.5 py-2 text-xs font-black text-amber-900 hover:bg-amber-200 transition"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      1-Click Load {activeBusinessMeta.label.split(' ')[0]} Presets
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
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newDishName}
                      onChange={(e) => setNewDishName(e.target.value)}
                      placeholder="Service or item name (e.g. Signature Cut)"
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
                      Add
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
                              {item.category} · {currency} {item.price}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setMenuItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-stone-400 hover:text-red-600 p-1"
                            aria-label="Remove dish"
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
                    Back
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
                        Creating Business...
                      </>
                    ) : (
                      <>
                        Launch My Business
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
