'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Lock,
  Unlock,
  QrCode,
  Search,
  CheckCircle2,
  XCircle,
  Loader2,
  Award,
  Camera,
  Sparkles,
} from 'lucide-react';
import { formatDateTimeUtc } from '@/lib/date';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import type { Customer, Reward } from '@/types/database';

interface StaffPortalClientProps {
  restaurant: {
    id: string;
    name: string;
    slug: string;
    brand_primary_color: string;
    brand_accent_color: string;
    logo_url?: string;
  };
  initialAuthenticated: boolean;
}

interface LookupResult {
  valid: boolean;
  reward: Pick<Reward, 'id' | 'code' | 'type' | 'description' | 'status' | 'expires_at' | 'redeemed_at'>;
  customer: Customer;
  error: string | null;
}

interface RedemptionSuccess {
  reward: Reward;
  customer: Customer;
  referrerCredited: boolean;
}

export function StaffPortalClient({
  restaurant,
  initialAuthenticated,
}: StaffPortalClientProps) {
  const { tr, lang } = useLanguage();
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingPin, setVerifyingPin] = useState(false);

  const [codeInput, setCodeInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [redeeming, setRedeeming] = useState(false);
  const [redemptionSuccess, setRedemptionSuccess] = useState<RedemptionSuccess | null>(null);

  const [scanningCamera, setScanningCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const primaryColor = restaurant.brand_primary_color || '#D97706';

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanningCamera(false);
  }

  async function startQrScanner() {
    setLookupError(null);
    if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
      setLookupError(
        tr(
          'Live camera QR scanning is not supported in this browser. Please type the promo code from the guest pass.',
          'Az élő kamerás QR-olvasás nem támogatott ebben a böngészőben. Kérjük, írd be a promóciós kódot a vendégkártyáról.'
        )
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanningCamera(true);

      requestAnimationFrame(async () => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        // @ts-expect-error BarcodeDetector is an experimental browser API
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });

        const tick = async () => {
          if (!streamRef.current || !videoRef.current) return;
          try {
            const barcodes = await detector.detect(videoRef.current);
            if (barcodes.length > 0 && barcodes[0]?.rawValue) {
              const scannedCode = String(barcodes[0].rawValue).trim().toUpperCase();
              setCodeInput(scannedCode);
              stopCamera();
              await performLookup(scannedCode);
              return;
            }
          } catch {
            // Continue scanning frames
          }
          if (streamRef.current) {
            requestAnimationFrame(tick);
          }
        };

        requestAnimationFrame(tick);
      });
    } catch {
      setLookupError(
        tr(
          'Camera permission denied or unavailable. Enter the promo code manually.',
          'A kameraengedély megtagadva vagy a kamera nem elérhető. Add meg a promóciós kódot manuálisan.'
        )
      );
      stopCamera();
    }
  }

  async function handlePinSubmit(e: FormEvent) {
    e.preventDefault();
    setPinError(null);
    setVerifyingPin(true);

    try {
      const res = await fetch('/api/staff/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restaurantSlug: restaurant.slug, pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPinError(data.error || tr('Incorrect PIN', 'Hibás PIN-kód'));
        return;
      }
      setAuthenticated(true);
      setPin('');
    } catch {
      setPinError(tr('Network error while verifying PIN.', 'Hálózati hiba a PIN ellenőrzésekor.'));
    } finally {
      setVerifyingPin(false);
    }
  }

  async function handleLock() {
    await fetch(`/api/staff/verify-pin?restaurantSlug=${encodeURIComponent(restaurant.slug)}`, {
      method: 'DELETE',
    });
    setAuthenticated(false);
    setLookupResult(null);
    setRedemptionSuccess(null);
    setCodeInput('');
  }

  async function performLookup(codeToCheck: string) {
    const clean = codeToCheck.trim().toUpperCase();
    if (!clean) return;

    setLookingUp(true);
    setLookupError(null);
    setLookupResult(null);
    setRedemptionSuccess(null);

    try {
      const res = await fetch(
        `/api/staff/redeem?restaurantSlug=${encodeURIComponent(restaurant.slug)}&code=${encodeURIComponent(clean)}`
      );
      const data = await res.json();

      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      if (!res.ok) {
        setLookupError(data.error || tr('Code not found.', 'A kód nem található.'));
        return;
      }

      setLookupResult(data);
    } catch {
      setLookupError(tr('Network error looking up code.', 'Hálózati hiba a kód keresésekor.'));
    } finally {
      setLookingUp(false);
    }
  }

  async function handleLookupSubmit(e: FormEvent) {
    e.preventDefault();
    await performLookup(codeInput);
  }

  async function handleRedeem() {
    if (!lookupResult?.reward?.code) return;
    setRedeeming(true);
    setLookupError(null);

    try {
      const res = await fetch('/api/staff/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          code: lookupResult.reward.code,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || tr('Redemption failed.', 'A beváltás sikertelen.'));
        return;
      }

      setRedemptionSuccess({
        reward: data.reward,
        customer: data.customer,
        referrerCredited: Boolean(data.referrerCredited),
      });
      setLookupResult(null);
      setCodeInput('');
    } catch {
      setLookupError(tr('Network error during redemption.', 'Hálózati hiba a beváltás során.'));
    } finally {
      setRedeeming(false);
    }
  }

  return (
    <div className="min-h-screen bg-stone-100 px-4 py-8">
      <div className="mx-auto max-w-md space-y-5">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 border border-stone-200 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <RestaurantAvatar
              name={restaurant.name}
              logoUrl={restaurant.logo_url}
              primaryColor={primaryColor}
              sizeClass="h-10 w-10"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                {tr('Staff Validation Portal', 'Személyzeti Beváltó Portál')}
              </p>
              <h1 className="truncate text-lg font-extrabold text-stone-900">{restaurant.name}</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <LanguageToggle />
            <a
              href={`/staff/bookings?slug=${encodeURIComponent(restaurant.slug)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EA580C]/30 bg-[#EA580C]/10 px-3 py-2 text-xs font-bold text-[#EA580C] hover:bg-[#EA580C]/15 transition"
            >
              {tr('Bookings Check-In', 'Vendégérkeztetés')}
            </a>
            {authenticated ? (
              <button
                type="button"
                onClick={() => void handleLock()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                <Lock className="h-3.5 w-3.5" />
                {tr('Lock', 'Zárolás')}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                <Lock className="h-3 w-3" />
                {tr('Locked', 'Zárolva')}
              </span>
            )}
          </div>
        </header>

        {/* PIN Gate */}
        {!authenticated ? (
          <form
            onSubmit={handlePinSubmit}
            className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm space-y-5"
          >
            <div className="text-center space-y-1.5">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-900 text-white">
                <Unlock className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-extrabold text-stone-900">
                {tr('Enter Staff 4-Digit PIN', 'Add meg a 4 jegyű személyzeti PIN-t')}
              </h2>
              <p className="text-xs text-stone-500">
                {tr(
                  'Ask your restaurant manager for the staff validation PIN.',
                  'Kérd el az étteremvezetőtől a személyzeti beváltási PIN-kódot.'
                )}
              </p>
            </div>

            {pinError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 text-center">
                {pinError}
              </div>
            )}

            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full rounded-2xl border border-stone-300 bg-stone-50 py-4 text-center font-mono text-3xl font-black tracking-[0.6em] text-stone-900 focus:border-amber-500 focus:bg-white focus:outline-none"
            />

            <button
              type="submit"
              disabled={verifyingPin || pin.length !== 4}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
              style={{ backgroundColor: primaryColor }}
            >
              {verifyingPin ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {tr('Verifying PIN...', 'PIN ellenőrzése...')}
                </>
              ) : (
                tr('Unlock Staff Terminal', 'Személyzeti terminál feloldása')
              )}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Code Entry & Scanner */}
            <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
              <form onSubmit={handleLookupSubmit} className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-500">
                  {tr('Enter Guest Promo Code', 'Vendég promóciós kód megadása')}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="APP-8X92"
                    className="flex-1 rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-3 font-mono text-lg font-bold tracking-wider text-stone-900 uppercase placeholder:text-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={lookingUp || !codeInput.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-3 text-sm font-bold text-white hover:bg-stone-800 disabled:opacity-50"
                  >
                    {lookingUp ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    {tr('Check', 'Ellenőrzés')}
                  </button>
                </div>
              </form>

              <div className="flex items-center justify-between border-t border-stone-100 pt-3">
                <span className="text-xs text-stone-500">
                  {tr("Or scan the guest's pass QR", 'Vagy olvasd be a vendég QR-kódját')}
                </span>
                {scanningCamera ? (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700"
                  >
                    {tr('Stop Camera', 'Kamera leállítása')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startQrScanner()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {tr('Scan Pass QR', 'QR-kód beolvasása')}
                  </button>
                )}
              </div>

              {scanningCamera && (
                <div className="overflow-hidden rounded-2xl border border-stone-200 bg-black">
                  <video ref={videoRef} className="w-full h-56 object-cover" muted playsInline />
                </div>
              )}
            </div>

            {lookupError && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
                <XCircle className="h-5 w-5 shrink-0 text-red-600" />
                <span>{lookupError}</span>
              </div>
            )}

            {/* Lookup Preview */}
            {lookupResult && (
              <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-stone-700">
                      <QrCode className="h-3 w-3" />
                      {lookupResult.reward.type} {tr('Reward', 'Jutalom')}
                    </span>
                    <h3 className="mt-2 font-mono text-2xl font-black text-stone-900">
                      {lookupResult.reward.code}
                    </h3>
                    <p className="text-sm font-semibold text-stone-700">
                      {lookupResult.reward.description}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                      lookupResult.valid
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {lookupResult.valid
                      ? tr('Valid', 'Érvényes')
                      : lookupResult.reward.status === 'redeemed'
                        ? tr('redeemed', 'beváltva')
                        : lookupResult.reward.status === 'expired'
                          ? tr('expired', 'lejárt')
                          : lookupResult.reward.status}
                  </span>
                </div>

                <div className="rounded-2xl bg-stone-50 p-3.5 text-xs text-stone-600 space-y-1">
                  <div>
                    <strong className="text-stone-900">{tr('Guest:', 'Vendég:')}</strong>{' '}
                    {lookupResult.customer.full_name} ({lookupResult.customer.phone || lookupResult.customer.email})
                  </div>
                  <div>
                    <strong className="text-stone-900">{tr('Visits:', 'Látogatások:')}</strong>{' '}
                    {lookupResult.customer.visit_count} ·{' '}
                    <strong className="text-stone-900">{tr('Points:', 'Pontok:')}</strong>{' '}
                    {lookupResult.customer.loyalty_points}
                  </div>
                  <div>
                    <strong className="text-stone-900">{tr('Expires:', 'Lejár:')}</strong>{' '}
                    {lang === 'hu'
                      ? new Intl.DateTimeFormat('hu-HU', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          timeZone: 'UTC',
                        }).format(new Date(lookupResult.reward.expires_at))
                      : formatDateTimeUtc(lookupResult.reward.expires_at)}
                  </div>
                </div>

                {lookupResult.valid ? (
                  <button
                    type="button"
                    disabled={redeeming}
                    onClick={() => void handleRedeem()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {redeeming ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {tr('Redeeming Reward...', 'Jutalom beváltása...')}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        {tr('Redeem Reward (+50 Pts)', 'Jutalom beváltása (+50 pont)')}
                      </>
                    )}
                  </button>
                ) : (
                  <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    {lookupResult.error || tr('This reward cannot be redeemed.', 'Ez a jutalom nem váltható be.')}
                  </div>
                )}
              </div>
            )}

            {/* Redemption Success */}
            {redemptionSuccess && (
              <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 space-y-3 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <Award className="h-7 w-7" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-emerald-950">
                    {lang === 'hu'
                      ? `A(z) ${redemptionSuccess.reward.code} jutalom beváltva!`
                      : `Reward ${redemptionSuccess.reward.code} Redeemed!`}
                  </h3>
                  <p className="mt-1 text-xs text-emerald-800">
                    {lang === 'hu' ? (
                      <>
                        {redemptionSuccess.customer.full_name} jelenlegi egyenlege:{' '}
                        <strong>{redemptionSuccess.customer.visit_count} látogatás</strong> és{' '}
                        <strong>{redemptionSuccess.customer.loyalty_points} hűségpont</strong>.
                      </>
                    ) : (
                      <>
                        {redemptionSuccess.customer.full_name} now has{' '}
                        <strong>{redemptionSuccess.customer.visit_count} visits</strong> and{' '}
                        <strong>{redemptionSuccess.customer.loyalty_points} loyalty points</strong>.
                      </>
                    )}
                  </p>
                </div>

                <div className="rounded-xl bg-white/80 p-3 text-xs text-stone-700 space-y-1">
                  <div className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                    <Sparkles className="h-3.5 w-3.5" />
                    {tr(
                      'Viral Referral Offer sent to guest via SMS & Email!',
                      'Ajánlói kedvezmény elküldve a vendégnek SMS-ben és e-mailben!'
                    )}
                  </div>
                  {redemptionSuccess.referrerCredited && (
                    <div className="font-semibold text-amber-800">
                      {tr(
                        '+100 Referral Bonus credited to their friend!',
                        '+100 ajánlási bónuszpont jóváírva az ismerősének!'
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
