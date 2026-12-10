'use client';

import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  Loader2,
  Sparkles,
  CheckCircle2,
  Check,
  Palette,
  RotateCcw,
  Smartphone,
  Upload,
} from 'lucide-react';
import { SpinWheel } from '@/components/customer/SpinWheel';
import { DigitalWalletCard } from '@/components/loyalty/DigitalWalletCard';
import { BrushBadge } from '@/components/BrushBadge';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import {
  DEFAULT_CARD_BACKGROUNDS,
  DEFAULT_STAMP_ICONS,
  clampBgOverlay,
  resolveCardBackgroundUrl,
  resolveStampIconUrl,
  type LoyaltyAssetOption,
} from '@/lib/loyalty-cards';
import { useLanguage } from '@/lib/i18n';
import type { Restaurant, WheelPrize } from '@/types/database';

interface WheelManagerProps {
  restaurant: Restaurant;
  initialPrizes: WheelPrize[];
  availableCardBackgrounds?: LoyaltyAssetOption[];
  availableStampIcons?: LoyaltyAssetOption[];
  onGamificationChange: (enabled: boolean) => void;
  onRestaurantUpdated?: (updated: Restaurant) => void;
}

const PRESET_COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#EC4899', '#8B5CF6', '#EF4444'];

export function WheelManager({
  restaurant,
  initialPrizes,
  availableCardBackgrounds = DEFAULT_CARD_BACKGROUNDS,
  availableStampIcons = DEFAULT_STAMP_ICONS,
  onGamificationChange,
  onRestaurantUpdated,
}: WheelManagerProps) {
  const { tr } = useLanguage();
  const [gamificationEnabled, setGamificationEnabled] = useState(
    restaurant.gamification_enabled
  );
  const [stampEnabled, setStampEnabled] = useState(restaurant.stamp_card_enabled !== false);
  const [stampTarget, setStampTarget] = useState(Number(restaurant.stamp_card_target ?? 4));
  const [stampRewardTitle, setStampRewardTitle] = useState(
    restaurant.stamp_card_reward_title || 'Free Main Dish on Your Next Visit'
  );
  const [stampCardBg, setStampCardBg] = useState(
    restaurant.stamp_card_bg || 'abstract-timekeeper.svg'
  );
  const [stampCardIcon, setStampCardIcon] = useState(
    restaurant.stamp_card_icon || 'coffee.svg'
  );
  const [stampBgOverlay, setStampBgOverlay] = useState(
    clampBgOverlay(restaurant.stamp_card_bg_overlay)
  );
  const [uploadingCustomBg, setUploadingCustomBg] = useState(false);
  const [savingStamp, setSavingStamp] = useState(false);

  // Interactive phone preview state
  const [previewStamps, setPreviewStamps] = useState(2);
  const [previewFreeDishes, setPreviewFreeDishes] = useState(0);

  const [prizes, setPrizes] = useState<WheelPrize[]>(initialPrizes);
  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState('#8B5CF6');
  const [newWeight, setNewWeight] = useState('25');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingToggle, setSavingToggle] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const activePrizes = useMemo(() => prizes.filter((p) => p.is_active), [prizes]);
  const totalActiveWeight = useMemo(
    () => activePrizes.reduce((sum, p) => sum + Math.max(1, p.probability_weight), 0),
    [activePrizes]
  );

  function getChancePercent(prize: WheelPrize): string {
    if (!prize.is_active || totalActiveWeight <= 0) return '0.0%';
    return `${((Math.max(1, prize.probability_weight) / totalActiveWeight) * 100).toFixed(1)}%`;
  }

  async function handleToggleGamification() {
    const next = !gamificationEnabled;
    setSavingToggle(true);
    setError(null);
    setStatusMsg(null);

    try {
      const res = await fetch('/api/admin/wheel', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gamification_enabled: next }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Failed to update wheel mode', 'Nem sikerült frissíteni a szerencsekerék módot'));
        return;
      }
      setGamificationEnabled(next);
      onGamificationChange(next);
      setStatusMsg(
        next
          ? tr(
              'Spin-the-Wheel mode enabled for counter, chair, and table QR scans.',
              'Szerencsekerék mód engedélyezve a pultos, székes és asztali QR-beolvasásokhoz.'
            )
          : tr('Static Welcome Offer mode enabled.', 'Statikus üdvözlő ajánlat mód engedélyezve.')
      );
    } catch {
      setError(tr('Network error updating wheel mode', 'Hálózati hiba a szerencsekerék mód frissítésekor'));
    } finally {
      setSavingToggle(false);
    }
  }

  async function handleUploadCustomCardBg(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingCustomBg(true);
    setError(null);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('kind', 'stamp_bg');
      const res = await fetch('/api/admin/logo', {
        method: 'POST',
        body: fd,
      });
      const json = (await res.json().catch(() => ({}))) as {
        image_url?: string;
        error?: string;
      };
      if (!res.ok || !json.image_url) {
        setError(json.error || tr('Could not upload custom card background', 'Nem sikerült feltölteni az egyedi kártyahátteret'));
        return;
      }
      setStampCardBg(json.image_url);
      setStatusMsg(
        tr(
          'Custom background uploaded! Click "Save Card Design" to publish to customers.',
          'Egyedi háttér feltöltve! Kattints a „Kártyadizájn mentése” gombra a közzétételhez.'
        )
      );
    } catch {
      setError(tr('Network error uploading custom background', 'Hálózati hiba az egyedi háttér feltöltésekor'));
    } finally {
      setUploadingCustomBg(false);
    }
  }

  function handleSimulateVisit() {
    const safeTarget = Math.max(1, Number(stampTarget) || 4);
    const next = previewStamps + 1;
    if (next >= safeTarget) {
      setPreviewStamps(0);
      setPreviewFreeDishes((prev) => prev + 1);
    } else {
      setPreviewStamps(next);
    }
  }

  function handleResetPreview() {
    setPreviewStamps(0);
    setPreviewFreeDishes(0);
  }

  async function handleSaveStampSettings(e: FormEvent) {
    e.preventDefault();
    setSavingStamp(true);
    setError(null);
    setStatusMsg(null);
    try {
      const safeTarget = Math.max(1, Math.min(30, Number(stampTarget) || 4));
      const safeOverlay = clampBgOverlay(stampBgOverlay);
      const res = await fetch('/api/admin/restaurant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stamp_card_enabled: stampEnabled,
          stamp_card_target: safeTarget,
          stamp_card_reward_title: stampRewardTitle.trim() || 'Free Main Dish on Your Next Visit',
          stamp_card_bg: stampCardBg.trim() || 'abstract-timekeeper.svg',
          stamp_card_icon: stampCardIcon.trim() || 'coffee.svg',
          stamp_card_bg_overlay: safeOverlay,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        restaurant?: Restaurant;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || tr('Could not save Digital Stamp Card settings', 'Nem sikerült menteni a digitális pecsétkártya beállításait'));
        return;
      }
      if (data.restaurant) {
        onRestaurantUpdated?.(data.restaurant);
      }
      setStatusMsg(
        stampEnabled
          ? tr(
              `Card Design saved! Eat ${safeTarget} times -> ${stampRewardTitle}`,
              `Kártyadizájn mentve! ${safeTarget} látogatás után -> ${stampRewardTitle}`
            )
          : tr('Digital Stamp Card disabled.', 'Digitális pecsétkártya kikapcsolva.')
      );
    } catch {
      setError(tr('Network error updating Stamp Card settings', 'Hálózati hiba a pecsétkártya beállításainak frissítésekor'));
    } finally {
      setSavingStamp(false);
    }
  }

  async function handleAddPrize(e: FormEvent) {
    e.preventDefault();
    setAdding(true);
    setError(null);
    setStatusMsg(null);

    try {
      const res = await fetch('/api/admin/wheel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: newLabel,
          color: newColor,
          probability_weight: Number(newWeight) || 25,
          is_active: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Failed to add prize', 'Nem sikerült hozzáadni a nyereményt'));
        return;
      }
      setPrizes((prev) => [...prev, data.prize]);
      setNewLabel('');
      setNewWeight('25');
      setStatusMsg(tr(`Added prize "${data.prize.label}"`, `Nyeremény hozzáadva: "${data.prize.label}"`));
    } catch {
      setError(tr('Network error adding prize', 'Hálózati hiba a nyeremény hozzáadásakor'));
    } finally {
      setAdding(false);
    }
  }

  async function handleUpdatePrize(prize: WheelPrize) {
    setBusyId(prize.id);
    setError(null);
    setStatusMsg(null);

    try {
      const res = await fetch('/api/admin/wheel', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: prize.id,
          label: prize.label,
          color: prize.color,
          probability_weight: Math.max(1, Number(prize.probability_weight) || 1),
          is_active: prize.is_active,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Failed to save prize', 'Nem sikerült menteni a nyereményt'));
        return;
      }
      setPrizes((prev) => prev.map((p) => (p.id === prize.id ? data.prize : p)));
      setStatusMsg(tr(`Saved "${data.prize.label}"`, `Mentve: "${data.prize.label}"`));
    } catch {
      setError(tr('Network error saving prize', 'Hálózati hiba a nyeremény mentésekor'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= prizes.length) return;

    const reordered = [...prizes];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setPrizes(reordered);

    try {
      const res = await fetch('/api/admin/wheel', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: reordered.map((p) => p.id) }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.prizes)) {
        setPrizes(data.prizes);
      }
    } catch {
      // Keep optimistic order if transient network hiccup
    }
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/wheel?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setPrizes((prev) => prev.filter((p) => p.id !== id));
      } else {
        const data = await res.json();
        setError(data.error || tr('Failed to delete prize', 'Nem sikerült törölni a nyereményt'));
      }
    } catch {
      setError(tr('Network error deleting prize', 'Hálózati hiba a nyeremény törlésekor'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Mode Toggle Banner */}
      <div className="rounded-2xl border border-[#18181B]/10 bg-white p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <BrushBadge
            variant="tag"
            brushClassName="text-[#EA580C]/20"
            className="px-4 py-1"
            contentClassName="gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
          >
            <Sparkles className="h-3 w-3" />
            {tr('Gamified Lead Capture', 'Játékosított vendégszerzés')}
          </BrushBadge>
          <h2 className="text-lg font-black uppercase tracking-tight text-[#18181B]">
            {tr('Spin-the-Wheel Reward Mode', 'Szerencsekerék jutalmazási mód')}
          </h2>
          <p className="text-xs text-stone-500">
            {gamificationEnabled
              ? tr(
                  'Guests spin your customized prize wheel after entering their details.',
                  'A vendégek adataik megadása után megpörgethetik az egyedi nyereménykereket.'
                )
              : tr(
                  `Wheel is OFF — guests receive your static offer: "${restaurant.welcome_offer_text}"`,
                  `A kerék KI van kapcsolva — a vendégek a statikus ajánlatot kapják: "${restaurant.welcome_offer_text}"`
                )}
          </p>
        </div>

        <button
          type="button"
          disabled={savingToggle}
          onClick={() => void handleToggleGamification()}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold transition ${
            gamificationEnabled
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
          }`}
        >
          {savingToggle && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {gamificationEnabled
            ? tr('Spin Wheel: ON', 'Szerencsekerék: BE')
            : tr('Spin Wheel: OFF', 'Szerencsekerék: KI')}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {statusMsg}
        </div>
      )}

      {/* Loyalty Card Design Studio & Live Customer Phone Preview */}
      <form
        onSubmit={handleSaveStampSettings}
        className="rounded-3xl border border-[#EA580C]/20 bg-white p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <BrushBadge
              variant="tag"
              brushClassName="text-[#EA580C]/15"
              className="px-3.5 py-0.5"
              contentClassName="gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
            >
              <Palette className="h-3 w-3" />
              {tr('LOYALTY CARD DESIGN STUDIO', 'HŰSÉGKÁRTYA TERVEZŐ STÚDIÓ')}
            </BrushBadge>
            <h3 className="mt-1.5 text-base sm:text-lg font-black uppercase tracking-tight text-[#18181B]">
              {tr(
                `Digital Stamp Card ("Eat ${stampTarget} Times, Get #${stampTarget + 1} Free")`,
                `Digitális pecsétkártya („Fogyassz ${stampTarget}×, a ${stampTarget + 1}. ingyenes”)`
              )}
            </h3>
            <p className="text-xs text-stone-500">
              {tr(
                'Customize your vector background, stamp icon, contrast tint, and reward goal — and test every stamp live on the phone preview.',
                'Szabd testre a vektorhátteret, a pecsétikont, a kontraszt-árnyalatot és a jutalomcélt — és teszteld minden pecsétet élőben a telefonos előnézeten.'
              )}
            </p>
          </div>

          <ActionTooltip
            text={tr(
              'Rewards repeat guests with a free dish after they complete a set number of paid visits.',
              'Ingyenes fogással jutalmazza a visszatérő vendégeket meghatározott számú fizetett látogatás után.'
            )}
            placement="left"
          >
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-stone-200 bg-[#FAF8F5] px-4 py-2 text-xs font-black text-[#18181B]">
              <input
                type="checkbox"
                checked={stampEnabled}
                onChange={(e) => setStampEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#EA580C]"
              />
              {stampEnabled ? tr('Stamp Card Active', 'Pecsétkártya aktív') : tr('Stamp Card Off', 'Pecsétkártya ki')}
            </label>
          </ActionTooltip>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* LEFT SIDE — OWNER CONTROLS */}
          <div className="space-y-5 lg:col-span-7">
            {/* 1. Choose Card Background */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-black uppercase tracking-wider text-[#18181B]">
                  {tr('1. Choose Card Background', '1. Válassz kártyahátteret')}
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-1.5 text-[11px] font-bold text-[#18181B] hover:border-[#EA580C] hover:text-[#EA580C] transition">
                  {uploadingCustomBg ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EA580C]" />
                  ) : (
                    <Upload className="h-3.5 w-3.5 text-[#EA580C]" />
                  )}
                  {uploadingCustomBg
                    ? tr('Uploading...', 'Feltöltés...')
                    : tr('Upload Custom Background (.svg / .png)', 'Egyedi háttér feltöltése (.svg / .png)')}
                  <input
                    type="file"
                    accept=".svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp"
                    disabled={uploadingCustomBg}
                    onChange={(e) => void handleUploadCustomCardBg(e)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {availableCardBackgrounds.map((bg) => {
                  const selected = stampCardBg === bg.file;
                  return (
                    <button
                      key={bg.file}
                      type="button"
                      onClick={() => setStampCardBg(bg.file)}
                      className={`group relative overflow-hidden rounded-2xl border-2 p-0.5 text-left transition ${
                        selected
                          ? 'border-[#EA580C] ring-2 ring-[#EA580C]/25 shadow-sm'
                          : 'border-stone-200 hover:border-stone-400'
                      }`}
                    >
                      <div className="relative h-14 w-full overflow-hidden rounded-[12px] bg-[#18181B]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveCardBackgroundUrl(bg.file)}
                          alt={bg.label}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <div
                          className="absolute inset-0"
                          style={{
                            backgroundColor: `rgba(24, 24, 27, ${stampBgOverlay})`,
                          }}
                        />
                        {selected && (
                          <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#EA580C] text-white shadow">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <p className="truncate px-1.5 py-1 text-[10px] font-bold text-[#18181B]">
                        {bg.label}
                      </p>
                    </button>
                  );
                })}

                {!availableCardBackgrounds.some((bg) => bg.file === stampCardBg) &&
                  stampCardBg.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStampCardBg(stampCardBg)}
                      className="relative overflow-hidden rounded-2xl border-2 border-[#EA580C] ring-2 ring-[#EA580C]/25 p-0.5 text-left shadow-sm"
                    >
                      <div className="relative h-14 w-full overflow-hidden rounded-[12px] bg-[#18181B]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveCardBackgroundUrl(stampCardBg)}
                          alt={tr('Custom Background', 'Egyedi háttér')}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#EA580C] text-white shadow">
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                      </div>
                      <p className="truncate px-1.5 py-1 text-[10px] font-bold text-[#EA580C]">
                        {tr('Custom Upload', 'Egyedi feltöltés')}
                      </p>
                    </button>
                  )}
              </div>
            </div>

            {/* 2. Choose Stamp Icon */}
            <div className="space-y-2">
              <label className="block text-xs font-black uppercase tracking-wider text-[#18181B]">
                {tr('2. Choose Stamp Icon', '2. Válassz pecsétikont')}
              </label>
              <div className="flex flex-wrap gap-2.5">
                {availableStampIcons.map((icon) => {
                  const selected = stampCardIcon === icon.file;
                  return (
                    <button
                      key={icon.file}
                      type="button"
                      onClick={() => setStampCardIcon(icon.file)}
                      className={`inline-flex items-center gap-2.5 rounded-2xl border-2 px-3.5 py-2 text-xs font-bold transition ${
                        selected
                          ? 'border-[#EA580C] bg-orange-50/70 text-[#18181B] shadow-xs'
                          : 'border-stone-200 bg-[#FAF8F5] text-stone-700 hover:border-stone-400'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-full ${
                          selected
                            ? 'bg-[#EA580C] text-white'
                            : 'bg-[#18181B] text-white'
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveStampIconUrl(icon.file)}
                          alt={icon.label}
                          className="h-4 w-4 brightness-0 invert"
                        />
                      </span>
                      <span>{icon.label}</span>
                      {selected && <Check className="h-3.5 w-3.5 text-[#EA580C]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Text Readability Tint Slider */}
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="stamp-bg-overlay-slider"
                  className="font-black uppercase tracking-wider text-[#18181B]"
                >
                  {tr('3. Text Readability Tint', '3. Szöveg olvashatósági árnyalat')}
                </label>
                <span className="rounded-full bg-[#18181B] px-2.5 py-0.5 font-mono text-[11px] font-black text-[#F59E0B]">
                  {Math.round(stampBgOverlay * 100)}% {tr('Dark Tint', 'Sötétítés')}
                </span>
              </div>
              <input
                id="stamp-bg-overlay-slider"
                type="range"
                min={0.15}
                max={0.65}
                step={0.05}
                value={stampBgOverlay}
                onChange={(e) => setStampBgOverlay(clampBgOverlay(Number(e.target.value)))}
                className="w-full cursor-pointer accent-[#EA580C]"
              />
              <div className="flex justify-between text-[10px] font-semibold text-stone-500">
                <span>{tr('15% (Vibrant Vector)', '15% (Élénk vektor)')}</span>
                <span>{tr('35% (Balanced)', '35% (Kiegyensúlyozott)')}</span>
                <span>{tr('65% (High Contrast)', '65% (Magas kontraszt)')}</span>
              </div>
            </div>

            {/* 4. Visits Target & Reward Name + Save Button */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {tr('4. Visits Target', '4. Látogatási cél')}
                </label>
                <select
                  value={stampTarget}
                  onChange={(e) => {
                    const nextTarget = Number(e.target.value);
                    setStampTarget(nextTarget);
                    setPreviewStamps((prev) => Math.min(prev, Math.max(0, nextTarget - 1)));
                  }}
                  className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-sm font-bold text-[#18181B] outline-none focus:border-[#EA580C]"
                >
                  {[3, 4, 5, 6, 8, 9, 10].map((n) => (
                    <option key={n} value={n}>
                      {tr(`${n} paid visits (${n + 1}th dish FREE)`, `${n} fizetett látogatás (${n + 1}. fogás INGYENES)`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-7">
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {tr('Unlocked Reward Label', 'Elérhető jutalom megnevezése')}
                </label>
                <input
                  type="text"
                  required
                  value={stampRewardTitle}
                  onChange={(e) => setStampRewardTitle(e.target.value)}
                  placeholder={tr('Free Main Dish on Your Next Visit', 'Ingyenes főétel a következő látogatáskor')}
                  className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <ActionTooltip
                text={tr(
                  'Saves your stamp card background, icon, readability tint, visit target, and reward text.',
                  'Menti a pecsétkártya hátterét, ikonját, olvashatósági árnyalatát, látogatási célját és jutalomszövegét.'
                )}
              >
                <button
                  type="submit"
                  disabled={savingStamp}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#18181B] px-5 py-3 text-xs font-black uppercase tracking-wide text-[#F59E0B] shadow-sm hover:bg-stone-800 disabled:opacity-50 transition"
                >
                  {savingStamp ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {savingStamp
                    ? tr('Saving Card Design...', 'Kártyadizájn mentése...')
                    : tr('Save Card Design', 'Kártyadizájn mentése')}
                </button>
              </ActionTooltip>
            </div>
          </div>

          {/* RIGHT SIDE — LIVE CUSTOMER PHONE PREVIEW */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-[360px] rounded-[36px] border-[7px] border-[#18181B] bg-[#FAF8F5] p-3.5 shadow-xl">
              {/* Top Phone Speaker Notch */}
              <div className="mb-3 flex items-center justify-between px-2">
                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-stone-500">
                  <Smartphone className="h-3 w-3 text-[#EA580C]" />
                  {tr('Live Phone Preview', 'Élő telefonos előnézet')}
                </span>
                <div className="h-1.5 w-12 rounded-full bg-stone-300" />
                <span className="font-mono text-[10px] font-bold text-emerald-700">
                  {previewFreeDishes > 0 ? tr('UNLOCKED', 'FELOLDVA') : `${previewStamps}/${stampTarget}`}
                </span>
              </div>

              <DigitalWalletCard
                compact
                hideWalletButton
                restaurantName={restaurant.name}
                restaurantLogoUrl={restaurant.logo_url}
                brandPrimaryColor={restaurant.brand_primary_color || '#EA580C'}
                customerName={tr('Sofia Rossi (VIP Preview)', 'Kovács Anna (VIP előnézet)')}
                walletSerial="VL-PREVIEW1"
                visitStamps={previewStamps}
                stampTarget={stampTarget}
                freeDishesAvailable={previewFreeDishes}
                rewardTitle={stampRewardTitle || tr('Free Main Dish on Your Next Visit', 'Ingyenes főétel a következő látogatáskor')}
                cardBg={stampCardBg}
                stampIcon={stampCardIcon}
                bgOverlay={stampBgOverlay}
              />

              {/* Interactive Visit Simulator Bar */}
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSimulateVisit}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#EA580C] px-3 py-2.5 text-xs font-black text-white shadow-xs hover:bg-[#C2410C] active:scale-[0.98] transition"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {tr('Simulate Customer Visit (+1 Stamp)', 'Vendéglátogatás szimulálása (+1 pecsét)')}
                </button>
                <button
                  type="button"
                  onClick={handleResetPreview}
                  title={tr('Reset simulator stamps', 'Szimulátor pecsétjeinek visszaállítása')}
                  className="inline-flex items-center justify-center rounded-2xl border border-stone-200 bg-white p-2.5 text-stone-600 hover:bg-stone-100 transition"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Live Wheel Preview */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs text-center space-y-4 lg:sticky lg:top-24">
            <div>
              <h3 className="text-sm font-extrabold text-stone-900">
                {tr('Live Wheel Preview', 'Élő kerék előnézet')}
              </h3>
              <p className="text-xs text-stone-500">
                {tr(
                  `Showing ${activePrizes.length} active prize slice${activePrizes.length === 1 ? '' : 's'}`,
                  `${activePrizes.length} aktív nyereményszelet látható`
                )}
              </p>
            </div>
            <SpinWheel
              prizes={activePrizes}
              restaurantName={restaurant.name}
              logoUrl={restaurant.logo_url}
              primaryColor={restaurant.brand_primary_color || '#D97706'}
              mode="idle"
              size={280}
            />
          </div>
        </div>

        {/* Right: Prize Manager */}
        <div className="lg:col-span-7 space-y-5">
          {/* Add Prize Form */}
          <form
            onSubmit={handleAddPrize}
            className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs space-y-4"
          >
            <h3 className="text-sm font-extrabold text-stone-900">
              {tr('Add Wheel Prize Slice', 'Új kerékszelet hozzáadása')}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  {tr('Prize Label', 'Nyeremény neve')}
                </label>
                <input
                  type="text"
                  required
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder={tr('Free Espresso', 'Ingyenes eszpresszó')}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  {tr('Probability Weight', 'Valószínűségi súly')}
                </label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  required
                  value={newWeight}
                  onChange={(e) => setNewWeight(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  {tr('Slice Color', 'Szelet színe')}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={newColor}
                    onChange={(e) => setNewColor(e.target.value)}
                    className="h-9 w-11 rounded-lg border border-stone-300 cursor-pointer"
                  />
                  <div className="flex flex-wrap gap-1">
                    {PRESET_COLORS.slice(0, 4).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewColor(c)}
                        className="h-4 w-4 rounded-full border border-black/10"
                        style={{ backgroundColor: c }}
                        aria-label={tr(`Select color ${c}`, `Szín kiválasztása: ${c}`)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={adding || !newLabel.trim()}
              className="group cursor-pointer transition-transform hover:-translate-y-0.5 disabled:opacity-50"
            >
              <BrushBadge
                variant="eyebrow"
                brushClassName="text-[#EA580C] group-hover:text-[#F97316] transition-colors"
                className="px-6 py-2.5"
                contentClassName="gap-1.5 text-xs font-black uppercase tracking-wider text-white whitespace-nowrap"
              >
                {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                {tr('Add Slice to Wheel', 'Szelet hozzáadása a kerékhez')}
              </BrushBadge>
            </button>
          </form>

          {/* Existing Prizes List */}
          <div className="rounded-2xl border border-[#18181B]/10 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-[#18181B]/10 bg-[#FAF8F5] px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-black uppercase tracking-tight text-[#18181B]">
                {tr('Wheel Slices', 'Kerékszeletek')} ({prizes.length})
              </h3>
              <span className="text-xs text-stone-500">
                {tr('Total active weight:', 'Összes aktív súly:')} {totalActiveWeight}
              </span>
            </div>

            <div className="divide-y divide-stone-100">
              {prizes.length === 0 ? (
                <div className="p-6 text-center text-xs text-stone-500">
                  {tr(
                    'No prizes configured yet. Add your first slice above.',
                    'Még nincs beállított nyeremény. Add hozzá az első szeletet fent.'
                  )}
                </div>
              ) : (
                prizes.map((prize, idx) => (
                  <div key={prize.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block h-4 w-4 rounded-full border border-black/10"
                          style={{ backgroundColor: prize.color }}
                        />
                        <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                          {getChancePercent(prize)} {tr('chance', 'esély')}
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={prize.is_active}
                            onChange={(e) => {
                              const updated = { ...prize, is_active: e.target.checked };
                              setPrizes((prev) =>
                                prev.map((p) => (p.id === prize.id ? updated : p))
                              );
                              void handleUpdatePrize(updated);
                            }}
                            className="h-3.5 w-3.5 rounded border-stone-300"
                          />
                          {tr('Active', 'Aktív')}
                        </label>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMove(idx, -1)}
                          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                          title={tr('Move up', 'Mozgatás fel')}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === prizes.length - 1}
                          onClick={() => void handleMove(idx, 1)}
                          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                          title={tr('Move down', 'Mozgatás le')}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === prize.id}
                          onClick={() => void handleDelete(prize.id)}
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40"
                          title={tr('Delete slice', 'Szelet törlése')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center">
                      <div className="sm:col-span-6">
                        <input
                          type="text"
                          value={prize.label}
                          onChange={(e) =>
                            setPrizes((prev) =>
                              prev.map((p) =>
                                p.id === prize.id ? { ...p, label: e.target.value } : p
                              )
                            )
                          }
                          className="w-full rounded-xl border border-stone-300 px-3 py-1.5 text-sm font-medium"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          value={prize.probability_weight}
                          onChange={(e) =>
                            setPrizes((prev) =>
                              prev.map((p) =>
                                p.id === prize.id
                                  ? { ...p, probability_weight: Number(e.target.value) || 1 }
                                  : p
                              )
                            )
                          }
                          className="w-full rounded-xl border border-stone-300 px-2.5 py-1.5 text-sm font-mono"
                          title={tr('Probability weight', 'Valószínűségi súly')}
                        />
                      </div>
                      <div className="sm:col-span-2 flex items-center gap-1.5">
                        <input
                          type="color"
                          value={prize.color}
                          onChange={(e) =>
                            setPrizes((prev) =>
                              prev.map((p) =>
                                p.id === prize.id ? { ...p, color: e.target.value } : p
                              )
                            )
                          }
                          className="h-8 w-10 rounded-lg border border-stone-300 cursor-pointer"
                        />
                      </div>
                      <div className="sm:col-span-2 text-right">
                        <button
                          type="button"
                          disabled={busyId === prize.id}
                          onClick={() => void handleUpdatePrize(prize)}
                          className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-stone-800 disabled:opacity-50"
                        >
                          {busyId === prize.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Save className="h-3 w-3" />
                          )}
                          {tr('Save', 'Mentés')}
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
