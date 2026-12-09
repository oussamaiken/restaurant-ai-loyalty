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
        setError(data.error || 'Failed to update wheel mode');
        return;
      }
      setGamificationEnabled(next);
      onGamificationChange(next);
      setStatusMsg(
        next
          ? 'Spin-the-Wheel mode enabled for counter, chair, and table QR scans.'
          : 'Static Welcome Offer mode enabled.'
      );
    } catch {
      setError('Network error updating wheel mode');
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
        setError(json.error || 'Could not upload custom card background');
        return;
      }
      setStampCardBg(json.image_url);
      setStatusMsg('Custom background uploaded! Click "Save Card Design" to publish to customers.');
    } catch {
      setError('Network error uploading custom background');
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
        setError(data.error || 'Could not save Digital Stamp Card settings');
        return;
      }
      if (data.restaurant) {
        onRestaurantUpdated?.(data.restaurant);
      }
      setStatusMsg(
        stampEnabled
          ? `Card Design saved! Eat ${safeTarget} times -> ${stampRewardTitle}`
          : 'Digital Stamp Card disabled.'
      );
    } catch {
      setError('Network error updating Stamp Card settings');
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
        setError(data.error || 'Failed to add prize');
        return;
      }
      setPrizes((prev) => [...prev, data.prize]);
      setNewLabel('');
      setNewWeight('25');
      setStatusMsg(`Added prize "${data.prize.label}"`);
    } catch {
      setError('Network error adding prize');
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
        setError(data.error || 'Failed to save prize');
        return;
      }
      setPrizes((prev) => prev.map((p) => (p.id === prize.id ? data.prize : p)));
      setStatusMsg(`Saved "${data.prize.label}"`);
    } catch {
      setError('Network error saving prize');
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
        setError(data.error || 'Failed to delete prize');
      }
    } catch {
      setError('Network error deleting prize');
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
            Gamified Lead Capture
          </BrushBadge>
          <h2 className="text-lg font-black uppercase tracking-tight text-[#18181B]">
            Spin-the-Wheel Reward Mode
          </h2>
          <p className="text-xs text-stone-500">
            {gamificationEnabled
              ? 'Guests spin your customized prize wheel after entering their details.'
              : `Wheel is OFF — guests receive your static offer: "${restaurant.welcome_offer_text}"`}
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
          {gamificationEnabled ? 'Spin Wheel: ON' : 'Spin Wheel: OFF'}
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
              LOYALTY CARD DESIGN STUDIO
            </BrushBadge>
            <h3 className="mt-1.5 text-base sm:text-lg font-black uppercase tracking-tight text-[#18181B]">
              Digital Stamp Card (&ldquo;Eat {stampTarget} Times, Get #{stampTarget + 1} Free&rdquo;)
            </h3>
            <p className="text-xs text-stone-500">
              Customize your vector background, stamp icon, contrast tint, and reward goal — and test
              every stamp live on the phone preview.
            </p>
          </div>

          <ActionTooltip
            text="Rewards repeat guests with a free dish after they complete a set number of paid visits."
            placement="left"
          >
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-stone-200 bg-[#FAF8F5] px-4 py-2 text-xs font-black text-[#18181B]">
              <input
                type="checkbox"
                checked={stampEnabled}
                onChange={(e) => setStampEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#EA580C]"
              />
              {stampEnabled ? 'Stamp Card Active' : 'Stamp Card Off'}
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
                  1. Choose Card Background
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-1.5 text-[11px] font-bold text-[#18181B] hover:border-[#EA580C] hover:text-[#EA580C] transition">
                  {uploadingCustomBg ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EA580C]" />
                  ) : (
                    <Upload className="h-3.5 w-3.5 text-[#EA580C]" />
                  )}
                  {uploadingCustomBg ? 'Uploading...' : 'Upload Custom Background (.svg / .png)'}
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
                          alt="Custom Background"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#EA580C] text-white shadow">
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                      </div>
                      <p className="truncate px-1.5 py-1 text-[10px] font-bold text-[#EA580C]">
                        Custom Upload
                      </p>
                    </button>
                  )}
              </div>
            </div>

            {/* 2. Choose Stamp Icon */}
            <div className="space-y-2">
              <label className="block text-xs font-black uppercase tracking-wider text-[#18181B]">
                2. Choose Stamp Icon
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
                  3. Text Readability Tint
                </label>
                <span className="rounded-full bg-[#18181B] px-2.5 py-0.5 font-mono text-[11px] font-black text-[#F59E0B]">
                  {Math.round(stampBgOverlay * 100)}% Dark Tint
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
                <span>15% (Vibrant Vector)</span>
                <span>35% (Balanced)</span>
                <span>65% (High Contrast)</span>
              </div>
            </div>

            {/* 4. Visits Target & Reward Name + Save Button */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  4. Visits Target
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
                      {n} paid visits ({n + 1}th dish FREE)
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-7">
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  Unlocked Reward Label
                </label>
                <input
                  type="text"
                  required
                  value={stampRewardTitle}
                  onChange={(e) => setStampRewardTitle(e.target.value)}
                  placeholder="Free Main Dish on Your Next Visit"
                  className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <ActionTooltip text="Saves your stamp card background, icon, readability tint, visit target, and reward text.">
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
                  {savingStamp ? 'Saving Card Design...' : 'Save Card Design'}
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
                  Live Phone Preview
                </span>
                <div className="h-1.5 w-12 rounded-full bg-stone-300" />
                <span className="font-mono text-[10px] font-bold text-emerald-700">
                  {previewFreeDishes > 0 ? 'UNLOCKED' : `${previewStamps}/${stampTarget}`}
                </span>
              </div>

              <DigitalWalletCard
                compact
                hideWalletButton
                restaurantName={restaurant.name}
                restaurantLogoUrl={restaurant.logo_url}
                brandPrimaryColor={restaurant.brand_primary_color || '#EA580C'}
                customerName="Sofia Rossi (VIP Preview)"
                walletSerial="VL-PREVIEW1"
                visitStamps={previewStamps}
                stampTarget={stampTarget}
                freeDishesAvailable={previewFreeDishes}
                rewardTitle={stampRewardTitle || 'Free Main Dish on Your Next Visit'}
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
                  Simulate Customer Visit (+1 Stamp)
                </button>
                <button
                  type="button"
                  onClick={handleResetPreview}
                  title="Reset simulator stamps"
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
              <h3 className="text-sm font-extrabold text-stone-900">Live Wheel Preview</h3>
              <p className="text-xs text-stone-500">
                Showing {activePrizes.length} active prize slice{activePrizes.length === 1 ? '' : 's'}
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
            <h3 className="text-sm font-extrabold text-stone-900">Add Wheel Prize Slice</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Prize Label
                </label>
                <input
                  type="text"
                  required
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Free Espresso"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Probability Weight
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
                  Slice Color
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
                        aria-label={`Select color ${c}`}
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
                Add Slice to Wheel
              </BrushBadge>
            </button>
          </form>

          {/* Existing Prizes List */}
          <div className="rounded-2xl border border-[#18181B]/10 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-[#18181B]/10 bg-[#FAF8F5] px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-black uppercase tracking-tight text-[#18181B]">
                Wheel Slices ({prizes.length})
              </h3>
              <span className="text-xs text-stone-500">Total active weight: {totalActiveWeight}</span>
            </div>

            <div className="divide-y divide-stone-100">
              {prizes.length === 0 ? (
                <div className="p-6 text-center text-xs text-stone-500">
                  No prizes configured yet. Add your first slice above.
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
                          {getChancePercent(prize)} chance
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
                          Active
                        </label>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMove(idx, -1)}
                          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                          title="Move up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === prizes.length - 1}
                          onClick={() => void handleMove(idx, 1)}
                          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                          title="Move down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === prize.id}
                          onClick={() => void handleDelete(prize.id)}
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40"
                          title="Delete slice"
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
                          title="Probability weight"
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
                          Save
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
