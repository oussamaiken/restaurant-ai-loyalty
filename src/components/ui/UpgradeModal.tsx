'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Crown, Lock, Mail, Sparkles, X } from 'lucide-react';
import {
  FEATURE_META,
  PLAN_META,
  type PlanFeature,
  type SubscriptionPlan,
} from '@/lib/plans';
import { useLanguage } from '@/lib/i18n';

interface UpgradeModalProps {
  feature: PlanFeature;
  currentPlan: SubscriptionPlan;
  restaurantName: string;
  onClose: () => void;
}

export function UpgradeModal({
  feature,
  currentPlan,
  restaurantName,
  onClose,
}: UpgradeModalProps) {
  const { tr } = useLanguage();
  const [requesting, setRequesting] = useState(false);
  const [confirmedMsg, setConfirmedMsg] = useState<string | null>(null);

  const info = FEATURE_META[feature];
  const targetPlan = PLAN_META[info.requiredPlan];
  const currentMeta = PLAN_META[currentPlan];
  const isUltimate = targetPlan.id === 'ultimate';

  const mailtoHref = `mailto:hello@ourtablo.com?subject=${encodeURIComponent(
    `Upgrade Request: ${restaurantName} -> ${targetPlan.nameEn}`
  )}&body=${encodeURIComponent(
    `Hello OurTablo Team,\n\nWe would like to upgrade "${restaurantName}" from ${currentMeta.nameEn} to ${targetPlan.nameEn} (${targetPlan.priceDisplayEn}) to unlock ${info.labelEn}.\n\nPlease activate our upgrade.\n`
  )}`;

  async function handleRequestUpgrade() {
    setRequesting(true);
    try {
      const res = await fetch('/api/admin/upgrade-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetPlan: targetPlan.id,
          feature,
          restaurantName,
        }),
      });
      if (res.ok) {
        setConfirmedMsg(
          tr(
            `Upgrade request sent to hello@ourtablo.com for ${targetPlan.nameEn}! Our team will activate it shortly.`,
            `Frissítési kérelem elküldve a hello@ourtablo.com címre (${targetPlan.nameHu})! Csapatunk hamarosan aktiválja.`
          )
        );
      } else {
        window.location.href = mailtoHref;
      }
    } catch {
      window.location.href = mailtoHref;
    } finally {
      setRequesting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Colored Header */}
        <div
          className={`relative px-6 py-5 text-white ${
            isUltimate
              ? 'bg-gradient-to-br from-amber-500 via-orange-500 to-amber-600'
              : 'bg-gradient-to-br from-cyan-600 via-teal-600 to-emerald-600'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="absolute right-4 top-4 rounded-xl bg-white/15 p-1.5 text-white hover:bg-white/25 transition"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-[10px] font-black uppercase tracking-wider">
            <Lock className="h-3 w-3" />
            <span>
              {targetPlan.badge} {tr('FEATURE', 'FUNKCIÓ')}
            </span>
          </div>
          <h3 className="mt-2.5 text-xl font-black tracking-tight">
            {tr(info.labelEn, info.labelHu)}
          </h3>
          <p className="mt-1 text-xs font-medium text-white/90">
            {tr(info.descEn, info.descHu)}
          </p>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-3.5">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-stone-500">
                {tr('Unlocks with', 'Elérhető ezzel a csomaggal:')}
              </p>
              <p className="flex items-center gap-1.5 text-base font-black text-[#18181B]">
                <Crown className="h-4 w-4 text-[#F59E0B]" />
                {tr(targetPlan.nameEn, targetPlan.nameHu)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-lg font-black text-[#EA580C]">{targetPlan.priceHuf} Ft</p>
              <p className="text-[10px] font-bold uppercase text-stone-500">
                {tr('/ month + VAT', '/ hó + ÁFA')}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-stone-500">
              {tr('Included in this plan', 'A csomag kiemelt tartalma')}
            </p>
            <ul className="space-y-2">
              {targetPlan.highlightsEn.map((hl, idx) => (
                <li key={hl} className="flex items-start gap-2 text-xs font-semibold text-stone-700">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-100 text-[#EA580C]">
                    <Check className="h-3 w-3" />
                  </span>
                  <span>{tr(hl, targetPlan.highlightsHu[idx] ?? hl)}</span>
                </li>
              ))}
            </ul>
          </div>

          {confirmedMsg && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
              {confirmedMsg}
            </div>
          )}

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={requesting}
              onClick={() => void handleRequestUpgrade()}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-4 py-3 text-xs font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-[#DC4A05] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {requesting
                ? tr('Sending Request...', 'Kérelem küldése...')
                : tr('Request Upgrade Now', 'Csomagváltás igénylése')}
            </button>
            <Link
              href="/#pricing"
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-3 text-xs font-black text-[#18181B] transition hover:border-[#EA580C] hover:text-[#EA580C]"
            >
              {tr('Compare Plans', 'Csomagok összehasonlítása')}
            </Link>
          </div>

          <div className="text-center">
            <a
              href={mailtoHref}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-stone-500 hover:text-[#EA580C]"
            >
              <Mail className="h-3.5 w-3.5" />
              hello@ourtablo.com
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
