'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Star,
  ExternalLink,
  CheckCircle2,
  MessageSquareWarning,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

interface FeedbackFunnelProps {
  customerToken?: string | null;
  restaurantSlug?: string;
  restaurantName: string;
  googleReviewUrl: string;
  primaryColor: string;
  onPointsAwarded?: (newTotalPoints: number) => void;
}

export function FeedbackFunnel({
  customerToken,
  restaurantSlug,
  restaurantName,
  googleReviewUrl,
  primaryColor,
  onPointsAwarded,
}: FeedbackFunnelProps) {
  const { tr, lang } = useLanguage();
  const [selectedRating, setSelectedRating] = useState<number>(0);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<'select' | 'negative_form' | 'positive_done' | 'negative_done'>(
    'select'
  );
  const [feedbackId, setFeedbackId] = useState<string | null>(null);
  const [bonusClaimed, setBonusClaimed] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('rate=1')) {
      document.getElementById('rate-experience')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  async function handleStarClick(rating: number) {
    setSelectedRating(rating);
    setError(null);

    if (rating <= 3) {
      setStage('negative_form');
      return;
    }

    // 4 or 5 stars: save rating (+10 bonus points if registered) and redirect straight to Google Maps
    setSubmitting(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          customerToken: customerToken || null,
          restaurantSlug: restaurantSlug || null,
          rating,
          comment: '',
          autoRedirect: Boolean(googleReviewUrl),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Could not record your rating.', 'Nem sikerült rögzíteni az értékelésedet.'));
        return;
      }

      setFeedbackId(data.feedback?.id || null);
      if (data.bonusAwarded && typeof data.loyaltyPoints === 'number') {
        setBonusClaimed(true);
        onPointsAwarded?.(data.loyaltyPoints);
      }
      setStage('positive_done');

      const targetUrl = data.googleReviewUrl || googleReviewUrl;
      if (targetUrl) {
        window.location.assign(targetUrl);
      }
    } catch {
      setError(tr('Network error while submitting rating.', 'Hálózati hiba történt az értékelés elküldésekor.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleNegativeSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerToken: customerToken || null,
          restaurantSlug: restaurantSlug || null,
          guestName,
          guestEmail,
          rating: selectedRating,
          comment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Could not submit feedback.', 'Nem sikerült elküldeni a visszajelzést.'));
        return;
      }
      setStage('negative_done');
    } catch {
      setError(tr('Network error while sending feedback.', 'Hálózati hiba történt a visszajelzés küldésekor.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleReviewClick() {
    if (customerToken && feedbackId && !bonusClaimed) {
      try {
        const res = await fetch('/api/feedback', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customerToken, feedbackId }),
        });
        const data = await res.json();
        if (res.ok && data.awarded) {
          setBonusClaimed(true);
          onPointsAwarded?.(data.loyaltyPoints);
        }
      } catch {
        // Still allow navigation to Google Maps
      }
    }

    if (googleReviewUrl) {
      window.location.assign(googleReviewUrl);
    }
  }

  const displayRating = hoveredRating || selectedRating;

  return (
    <section
      id="rate-experience"
      className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-4"
    >
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-extrabold text-stone-900">
            {tr('Rate Your Experience', 'Értékeld az élményt')}
          </h3>
          <p className="text-xs text-stone-500">
            {lang === 'hu'
              ? `Elégedett voltál itt: ${restaurantName}? Koppints 4–5 csillagra a Google Térkép-értékeléshez!`
              : `Loved ${restaurantName}? Tap 4–5 stars to review us on Google Maps!`}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {stage === 'select' && (
        <div className="flex flex-col items-center py-2 space-y-2">
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => {
              const filled = star <= displayRating;
              return (
                <button
                  key={star}
                  type="button"
                  disabled={submitting}
                  onMouseEnter={() => setHoveredRating(star)}
                  onMouseLeave={() => setHoveredRating(0)}
                  onClick={() => void handleStarClick(star)}
                  aria-label={
                    lang === 'hu'
                      ? `${star} csillag értékelés`
                      : `Rate ${star} star${star > 1 ? 's' : ''}`
                  }
                  className="rounded-xl p-1.5 transition hover:scale-110 disabled:opacity-50"
                >
                  <Star
                    className={`h-9 w-9 transition ${
                      filled ? 'fill-amber-400 text-amber-400' : 'text-stone-300'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          {submitting && (
            <p className="inline-flex items-center gap-1.5 text-xs text-stone-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {tr('Opening Google Maps...', 'Google Térkép megnyitása...')}
            </p>
          )}
        </div>
      )}

      {stage === 'positive_done' && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-center space-y-3">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-base font-bold text-stone-900">
              {lang === 'hu'
                ? `Köszönjük az értékelést (${selectedRating} csillag)!`
                : `Thank you for the ${selectedRating}-star rating!`}
            </h4>
            <p className="mt-1 text-xs text-stone-600">
              {googleReviewUrl
                ? tr('Redirecting you to Google Maps now...', 'Átirányítás a Google Térképre...')
                : tr('Thank you for dining with us!', 'Köszönjük, hogy nálunk jártál!')}
              {customerToken && bonusClaimed && (
                <>
                  {' '}
                  <strong className="text-emerald-700">
                    {tr('(+10 bonus loyalty points added!)', '(+10 bónusz hűségpont jóváírva!)')}
                  </strong>
                </>
              )}
            </p>
          </div>

          {googleReviewUrl && (
            <button
              type="button"
              onClick={() => void handleGoogleReviewClick()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
              style={{ backgroundColor: primaryColor }}
            >
              {tr('Open Google Maps Review', 'Google Térkép értékelés megnyitása')}
              <ExternalLink className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {stage === 'negative_form' && (
        <form onSubmit={handleNegativeSubmit} className="space-y-3">
          <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
            <MessageSquareWarning className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              {lang === 'hu'
                ? `${selectedRating} csillagot választottál. Küldj privát üzenetet közvetlenül a(z) ${restaurantName} üzletvezetőjének, hogy kijavíthassuk a hibát.`
                : `You selected ${selectedRating} star${selectedRating > 1 ? 's' : ''}. Send a private message directly to the ${restaurantName} manager so we can fix it.`}
            </span>
          </div>

          {!customerToken && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder={tr('Your name (optional)', 'Neved (opcionális)')}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
              />
              <input
                type="email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                placeholder={tr('Email for reply (optional)', 'E-mail-cím válaszhoz (opcionális)')}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
              />
            </div>
          )}

          <textarea
            required
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={tr(
              'Tell the restaurant manager what happened so we can make it right...',
              'Írd meg az üzletvezetőnek, mi történt, hogy helyrehozhassuk...'
            )}
            className="w-full rounded-xl border border-stone-300 bg-white p-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setStage('select');
                setSelectedRating(0);
              }}
              className="rounded-xl border border-stone-200 px-4 py-2.5 text-xs font-semibold text-stone-600 hover:bg-stone-50"
            >
              {tr('Back', 'Vissza')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-stone-800 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {tr('Sending to Manager...', 'Küldés az üzletvezetőnek...')}
                </>
              ) : (
                tr('Send Message to Manager', 'Üzenet küldése az üzletvezetőnek')
              )}
            </button>
          </div>
        </form>
      )}

      {stage === 'negative_done' && (
        <div className="rounded-2xl bg-stone-100 border border-stone-200 p-4 text-center space-y-2">
          <CheckCircle2 className="mx-auto h-7 w-7 text-stone-700" />
          <h4 className="text-sm font-bold text-stone-900">
            {tr('Message sent to the manager', 'Üzenet elküldve az üzletvezetőnek')}
          </h4>
          <p className="text-xs text-stone-600">
            {lang === 'hu'
              ? `Privát üzeneted közvetlenül megérkezett a(z) ${restaurantName} tulajdonosához/vezetőjéhez, hogy mielőbb rendezhessük a helyzetet.`
              : `Your private message has been delivered directly to the ${restaurantName} owner/admin so we can make things right.`}
          </p>
        </div>
      )}
    </section>
  );
}
