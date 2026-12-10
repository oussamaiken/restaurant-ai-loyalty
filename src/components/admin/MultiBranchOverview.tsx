'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck,
  Check,
  Copy,
  Edit3,
  Layers,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Store,
  TrendingUp,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { useLanguage } from '@/lib/i18n';
import { SUPPORTED_CURRENCIES, formatPrice } from '@/lib/currency';
import type { InventoryUnit, Restaurant } from '@/types/database';

interface BranchLowStockAlert {
  id: string;
  branch_id: string;
  branch_name: string;
  restaurant_name: string;
  ingredient_name: string;
  unit: InventoryUnit;
  current_stock: number;
  min_stock_alert: number;
  supplier_name: string;
}

interface BranchMetricsRow {
  id: string;
  name: string;
  slug: string;
  branch_label: string;
  group_name: string;
  is_primary: boolean;
  currency: string;
  timezone: string;
  logo_url: string;
  business_category: string;
  today_sales: number;
  monthly_sales: number;
  monthly_expenses: number;
  monthly_payroll: number;
  monthly_net_profit: number;
  active_tables_count: number;
  total_tables_count: number;
  today_bookings_count: number;
  low_stock_count: number;
}

interface ChainTotals {
  total_branches: number;
  today_sales: number;
  monthly_sales: number;
  monthly_expenses: number;
  monthly_payroll: number;
  monthly_net_profit: number;
  active_tables_count: number;
  total_tables_count: number;
  today_bookings_count: number;
  low_stock_count: number;
  primary_currency: string;
}

const COMMON_TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Budapest',
  'Africa/Casablanca',
  'Asia/Dubai',
  'Asia/Tokyo',
  'UTC',
];

function slugifyBranch(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

interface AddBranchModalProps {
  existingBranches: Restaurant[];
  defaultBranchId: string;
  onCreated: (branch: Restaurant, summary: { clonedMenuCount: number; clonedTableCount: number }) => void;
  onClose: () => void;
}

export function AddBranchModal({
  existingBranches,
  defaultBranchId,
  onCreated,
  onClose,
}: AddBranchModalProps) {
  const { tr } = useLanguage();
  const sourceDefault =
    existingBranches.find((b) => b.id === defaultBranchId) ?? existingBranches[0] ?? null;

  const [name, setName] = useState(sourceDefault?.name || '');
  const [branchLabel, setBranchLabel] = useState('');
  const [groupName, setGroupName] = useState(sourceDefault?.group_name || '');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [businessCategory, setBusinessCategory] = useState(
    sourceDefault?.business_category || 'restaurant'
  );
  const [currency, setCurrency] = useState(sourceDefault?.currency || 'USD');
  const [timezone, setTimezone] = useState(sourceDefault?.timezone || 'America/New_York');
  const [cloneMenuAndFloor, setCloneMenuAndFloor] = useState(true);
  const [cloneFromBranchId, setCloneFromBranchId] = useState(sourceDefault?.id || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateAutoSlug(nextName: string, nextLabel: string) {
    if (slugEdited) return;
    const combined = [nextName.trim(), nextLabel.trim()].filter(Boolean).join(' ');
    setSlug(slugifyBranch(combined));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/admin/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          branch_label: branchLabel.trim() || 'New Branch',
          group_name: groupName.trim(),
          slug: slug.trim(),
          currency,
          timezone,
          business_category: businessCategory,
          cloneMenuAndFloor,
          cloneFromBranchId: cloneMenuAndFloor && cloneFromBranchId ? cloneFromBranchId : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        branch?: Restaurant;
        clonedMenuCount?: number;
        clonedTableCount?: number;
        error?: string;
      };
      if (!res.ok || !json.branch) {
        setError(json.error || tr('Could not create branch.', 'Nem sikerült létrehozni az egységet.'));
        return;
      }
      onCreated(json.branch, {
        clonedMenuCount: json.clonedMenuCount ?? 0,
        clonedTableCount: json.clonedTableCount ?? 0,
      });
    } catch {
      setError(tr('Network error while creating branch.', 'Hálózati hiba az egység létrehozásakor.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-branch-title"
    >
      <div className="my-6 w-full max-w-xl rounded-3xl border border-stone-200 bg-[#FAF8F5] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
          <div>
            <BrushBadge
              variant="tag"
              brushClassName="text-[#EA580C]/15"
              className="px-3.5 py-0.5"
              contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
            >
              {tr('MULTI-BRANCH EXPANSION', 'TÖBB EGYSÉGES BŐVÍTÉS')}
            </BrushBadge>
            <h3
              id="add-branch-title"
              className="mt-2 font-display text-xl font-black uppercase text-[#18181B]"
            >
              {tr('Add New Restaurant / Café Branch', 'Új étterem / kávézó egység hozzáadása')}
            </h3>
            <p className="text-xs text-stone-500">
              {tr(
                'Launch another location under your owner account and optionally clone your menu & floor plan in seconds.',
                'Indíts egy újabb helyszínt a tulajdonosi fiókod alatt, és másodpercek alatt klónozhatod az étlapot és az asztaltérképet.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-200/70"
            aria-label={tr('Close new branch modal', 'Új egység ablak bezárása')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                {tr('Venue / Brand Name *', 'Üzlet / Márkanév *')}
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  updateAutoSlug(val, branchLabel);
                }}
                placeholder={tr('e.g. Trattoria Maestrale', 'pl. Trattoria Maestrale')}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-[#18181B] outline-none focus:border-[#EA580C]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                {tr('Branch Location Label *', 'Egység helyszín megnevezése *')}
              </label>
              <input
                type="text"
                required
                value={branchLabel}
                onChange={(e) => {
                  const val = e.target.value;
                  setBranchLabel(val);
                  updateAutoSlug(name, val);
                }}
                placeholder={tr('e.g. City Center Café', 'pl. Belvárosi Kávézó')}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-[#18181B] outline-none focus:border-[#EA580C]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                {tr('Public URL Slug *', 'Nyilvános URL azonosító (slug) *')}
              </label>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(slugifyBranch(e.target.value));
                }}
                placeholder="maestrale-city-center"
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-mono text-xs font-bold text-[#18181B] outline-none focus:border-[#EA580C]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                {tr('Chain / Group Name (Optional)', 'Hálózat / Csoport neve (opcionális)')}
              </label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder={tr(
                  'e.g. Maestrale Hospitality Group',
                  'pl. Maestrale Vendéglátó Csoport'
                )}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#18181B] outline-none focus:border-[#EA580C]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                {tr('Category', 'Kategória')}
              </label>
              <select
                value={businessCategory}
                onChange={(e) => setBusinessCategory(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-[#18181B] outline-none focus:border-[#EA580C]"
              >
                <option value="restaurant">{tr('Restaurant & Bistro', 'Étterem és Bisztró')}</option>
                <option value="cafe">{tr('Café & Bakery', 'Kávézó és Pékség')}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                {tr('Currency', 'Pénznem')}
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-[#18181B] outline-none focus:border-[#EA580C]"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-stone-700">
                {tr('Timezone', 'Időzóna')}
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-[#18181B] outline-none focus:border-[#EA580C]"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {existingBranches.length > 0 && (
            <div className="rounded-2xl border border-[#EA580C]/30 bg-white p-4 space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cloneMenuAndFloor}
                  onChange={(e) => setCloneMenuAndFloor(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#EA580C]"
                />
                <div className="text-xs">
                  <span className="inline-flex items-center gap-1.5 font-black text-[#18181B]">
                    <Copy className="h-3.5 w-3.5 text-[#EA580C]" />
                    {tr(
                      'Clone Menu & Floor Layout from Existing Branch',
                      'Étlap és asztaltérkép klónozása meglévő egységből'
                    )}
                  </span>
                  <p className="mt-0.5 text-stone-500">
                    {tr(
                      'Automatically copies categories, menu items, table shapes/zones, and Spin Wheel prizes so this new location starts ready to serve.',
                      'Automatikusan átmásolja a kategóriákat, ételeket, asztaltérkép-zónákat és a Szerencsekerék nyereményeit, így az új egység azonnal üzemkész.'
                    )}
                  </p>
                </div>
              </label>

              {cloneMenuAndFloor && (
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-stone-600">
                    {tr('Source Branch to Clone From', 'Forrás egység a klónozáshoz')}
                  </label>
                  <select
                    value={cloneFromBranchId}
                    onChange={(e) => setCloneFromBranchId(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs font-bold text-[#18181B] outline-none focus:border-[#EA580C]"
                  >
                    {existingBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} —{' '}
                        {b.branch_label || (b.is_primary ? tr('Main Branch', 'Fő egység') : b.slug)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-bold text-stone-600 hover:bg-stone-100"
            >
              {tr('Cancel', 'Mégse')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-5 py-2.5 text-xs font-black uppercase tracking-wide text-white shadow-sm hover:bg-[#C2410C] disabled:opacity-50 transition"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {tr('Creating Branch...', 'Egység létrehozása...')}
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  {tr('Create & Open Branch', 'Egység létrehozása és megnyitása')}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface MultiBranchOverviewProps {
  activeBranchId: string;
  switchingBranchId?: string | null;
  refreshTrigger?: number;
  onOpenBranch: (branchId: string) => void | Promise<void>;
  onOpenAddBranchModal: () => void;
}

export function MultiBranchOverview({
  activeBranchId,
  switchingBranchId = null,
  refreshTrigger = 0,
  onOpenBranch,
  onOpenAddBranchModal,
}: MultiBranchOverviewProps) {
  const { tr, lang } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [branches, setBranches] = useState<BranchMetricsRow[]>([]);
  const [lowStockAlerts, setLowStockAlerts] = useState<BranchLowStockAlert[]>([]);
  const [totals, setTotals] = useState<ChainTotals>({
    total_branches: 0,
    today_sales: 0,
    monthly_sales: 0,
    monthly_expenses: 0,
    monthly_payroll: 0,
    monthly_net_profit: 0,
    active_tables_count: 0,
    total_tables_count: 0,
    today_bookings_count: 0,
    low_stock_count: 0,
    primary_currency: 'USD',
  });

  // Quick edit label modal
  const [editingBranch, setEditingBranch] = useState<BranchMetricsRow | null>(null);
  const [editLabelInput, setEditLabelInput] = useState('');
  const [editGroupInput, setEditGroupInput] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  const loadChainData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/branches', { cache: 'no-store' });
      const json = (await res.json().catch(() => ({}))) as {
        branches?: BranchMetricsRow[];
        lowStockAlerts?: BranchLowStockAlert[];
        totals?: ChainTotals;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(
          json.error ||
            tr('Could not load multi-branch overview.', 'Nem sikerült betölteni az egységek összesítőjét.')
        );
        return;
      }
      setBranches(json.branches ?? []);
      setLowStockAlerts(json.lowStockAlerts ?? []);
      if (json.totals) setTotals(json.totals);
    } catch {
      setErrorMsg(
        tr('Network error loading multi-branch metrics.', 'Hálózati hiba az egységek mutatóinak betöltésekor.')
      );
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadChainData();
    });
    return () => {
      active = false;
    };
  }, [loadChainData, refreshTrigger]);

  async function handleSaveBranchMeta(e: FormEvent) {
    e.preventDefault();
    if (!editingBranch) return;
    setSavingMeta(true);
    try {
      const res = await fetch('/api/admin/branches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId: editingBranch.id,
          branch_label: editLabelInput.trim() || editingBranch.name,
          group_name: editGroupInput.trim(),
        }),
      });
      if (res.ok) {
        setEditingBranch(null);
        await loadChainData();
      }
    } finally {
      setSavingMeta(false);
    }
  }

  const chainCurrency = totals.primary_currency || 'USD';
  const groupHeadline =
    branches.find((b) => b.group_name.trim().length > 0)?.group_name ||
    tr('Multi-Branch Chain Control', 'Több egységes láncirányítás');

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-4 rounded-3xl border border-stone-200/80 bg-white p-5 sm:p-6 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <BrushBadge
            variant="tag"
            brushClassName="text-[#EA580C]/15"
            className="px-3.5 py-0.5"
            contentClassName="gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
          >
            <Layers className="h-3 w-3" />
            {tr('ALL BRANCHES • CHAIN SUMMARY', 'ÖSSZES EGYSÉG • LÁNC ÖSSZESÍTŐ')}
          </BrushBadge>
          <h2 className="font-display text-2xl font-black uppercase tracking-tight text-[#18181B]">
            {groupHeadline} ({totals.total_branches}{' '}
            {lang === 'hu' ? 'helyszín' : totals.total_branches === 1 ? 'Location' : 'Locations'})
          </h2>
          <p className="text-xs text-stone-500">
            {tr(
              'Real-time combined sales, net profit, occupied tables, reservations, and stock alerts across every venue you own.',
              'Valós idejű összesített forgalom, nettó profit, foglalt asztalok, foglalások és készletriasztások minden egységedből.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ActionTooltip
            text={tr(
              'Reload live sales, tables, bookings, and low-stock counts across every branch.',
              'Élő forgalom, asztalok, foglalások és alacsony készletadatok frissítése minden egységben.'
            )}
          >
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadChainData()}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-2.5 text-xs font-bold text-[#18181B] hover:border-[#EA580C] disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#EA580C] ${loading ? 'animate-spin' : ''}`} />
              {tr('Refresh Chain', 'Lánc frissítése')}
            </button>
          </ActionTooltip>

          <ActionTooltip
            text={tr(
              'Launch a new branch location and optionally clone your existing menu & floor layout.',
              'Új egység indítása a meglévő étlap és asztaltérkép opcionális klónozásával.'
            )}
          >
            <button
              type="button"
              onClick={onOpenAddBranchModal}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#EA580C] px-4 py-2.5 text-xs font-black uppercase tracking-wide text-white shadow-sm hover:bg-[#C2410C] transition"
            >
              <Plus className="h-4 w-4" />
              {tr('Add New Branch', 'Új egység hozzáadása')}
            </button>
          </ActionTooltip>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {errorMsg}
        </div>
      )}

      {/* 4 Combined Chain KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Total Combined Sales', 'Összesített forgalom')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C]">
              <Store className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {formatPrice(totals.monthly_sales, chainCurrency)}
          </p>
          <p className="mt-1 text-xs font-semibold text-stone-500">
            {tr('Today across all branches:', 'Ma az összes egységben:')}{' '}
            <strong className="text-[#EA580C]">
              {formatPrice(totals.today_sales, chainCurrency)}
            </strong>
          </p>
        </div>

        <div
          className={`rounded-3xl border p-5 shadow-xs ${
            totals.monthly_net_profit >= 0
              ? 'border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-white'
              : 'border-red-200 bg-red-50/50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Combined Net Profit', 'Összesített nettó profit')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#18181B] text-[#F59E0B]">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p
            className={`mt-3 font-display text-3xl font-black ${
              totals.monthly_net_profit >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {totals.monthly_net_profit < 0 ? '-' : ''}
            {formatPrice(Math.abs(totals.monthly_net_profit), chainCurrency)}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            {lang === 'hu'
              ? `${formatPrice(totals.monthly_expenses + totals.monthly_payroll, chainCurrency)} kiadás és bér után`
              : `After ${formatPrice(totals.monthly_expenses + totals.monthly_payroll, chainCurrency)} expenses & payroll`}
          </p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr("Tables & Today's Bookings", 'Asztalok és mai foglalások')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#EA580C]">
              <CalendarCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {totals.active_tables_count}
            <span className="text-lg font-bold text-stone-400">/{totals.total_tables_count}</span>
          </p>
          <p className="mt-1 text-xs font-semibold text-stone-500">
            {tr('Occupied tables', 'Foglalt asztalok')} ·{' '}
            <strong className="text-[#18181B]">{totals.today_bookings_count}</strong>{' '}
            {tr('bookings today', 'mai foglalás')}
          </p>
        </div>

        <div
          className={`rounded-3xl border p-5 shadow-xs ${
            totals.low_stock_count > 0
              ? 'border-amber-300 bg-amber-50/70'
              : 'border-stone-200/80 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Chain Low-Stock Alerts', 'Lánc készletriasztások')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#EA580C] border border-stone-200">
              <Package className="h-4 w-4" />
            </span>
          </div>
          <p
            className={`mt-3 font-display text-3xl font-black ${
              totals.low_stock_count > 0 ? 'text-[#EA580C]' : 'text-emerald-700'
            }`}
          >
            {totals.low_stock_count}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            {totals.low_stock_count > 0
              ? tr(
                  'Ingredients below minimum stock across venues',
                  'Minimum szint alatti alapanyagok az egységekben'
                )
              : tr('All stockrooms healthy', 'Minden raktár készlete megfelelő')}
          </p>
        </div>
      </div>

      {/* Branch-by-Branch Performance Comparison Table */}
      <div className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-[#FAF8F5] px-5 py-4">
          <div>
            <h3 className="text-base font-black uppercase tracking-tight text-[#18181B]">
              {tr('Branch-by-Branch Performance Comparison', 'Egységenkénti teljesítmény-összehasonlítás')}
            </h3>
            <p className="text-xs text-stone-500">
              {tr(
                "Compare sales, expenses, payroll, tables, and jump directly into any location's dashboard.",
                'Hasonlítsd össze a forgalmat, kiadásokat, béreket, asztalokat, és ugorj közvetlenül bármelyik egység vezérlőpultjára.'
              )}
            </p>
          </div>
        </div>

        {loading && branches.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-14 text-xs font-semibold text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#EA580C]" />
            {tr('Loading chain metrics...', 'Lánc mutatók betöltése...')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-100 bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-black">{tr('Branch', 'Egység')}</th>
                  <th className="px-4 py-3 font-black">{tr("Today's Sales", 'Mai forgalom')}</th>
                  <th className="px-4 py-3 font-black">{tr('Month Sales', 'Havi forgalom')}</th>
                  <th className="px-4 py-3 font-black">
                    {tr('Expenses & Payroll', 'Kiadások és bérek')}
                  </th>
                  <th className="px-4 py-3 font-black">
                    {tr('Monthly Net Profit', 'Havi nettó profit')}
                  </th>
                  <th className="px-4 py-3 font-black">{tr('Tables', 'Asztalok')}</th>
                  <th className="px-4 py-3 font-black">{tr('Bookings', 'Foglalások')}</th>
                  <th className="px-4 py-3 font-black">{tr('Stock', 'Készlet')}</th>
                  <th className="px-4 py-3 font-black text-right">{tr('Manage', 'Kezelés')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {branches.map((b) => {
                  const isCurrent = b.id === activeBranchId;
                  const isSwitching = switchingBranchId === b.id;
                  return (
                    <tr
                      key={b.id}
                      className={isCurrent ? 'bg-orange-50/40' : 'hover:bg-[#FAF8F5]/70'}
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <RestaurantAvatar
                            name={b.name}
                            logoUrl={b.logo_url}
                            primaryColor="#EA580C"
                            sizeClass="h-9 w-9"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-black text-[#18181B]">{b.name}</span>
                              {b.is_primary && (
                                <span className="rounded-full bg-[#18181B] px-2 py-0.5 text-[9px] font-black uppercase text-[#F59E0B]">
                                  {tr('Primary', 'Elsődleges')}
                                </span>
                              )}
                              {isCurrent && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-black uppercase text-emerald-800">
                                  <Check className="h-2.5 w-2.5" />
                                  {tr('Active', 'Aktív')}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-stone-500">
                              <span className="font-semibold text-[#EA580C]">{b.branch_label}</span>
                              <span>·</span>
                              <span className="font-mono">{b.currency}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBranch(b);
                                  setEditLabelInput(b.branch_label);
                                  setEditGroupInput(b.group_name);
                                }}
                                className="rounded p-0.5 text-stone-400 hover:bg-stone-200/70 hover:text-[#18181B]"
                                title={tr('Edit branch label', 'Egység címkéjének szerkesztése')}
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 font-mono font-bold text-[#18181B]">
                        {formatPrice(b.today_sales, b.currency)}
                      </td>

                      <td className="px-4 py-3.5 font-mono font-black text-[#18181B]">
                        {formatPrice(b.monthly_sales, b.currency)}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-stone-600">
                        <div>{formatPrice(b.monthly_expenses + b.monthly_payroll, b.currency)}</div>
                        <div className="text-[10px] text-stone-400">
                          {tr('Exp', 'Kiad.')} {formatPrice(b.monthly_expenses, b.currency)} ·{' '}
                          {tr('Pay', 'Bér')} {formatPrice(b.monthly_payroll, b.currency)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 font-mono font-black">
                        <span
                          className={
                            b.monthly_net_profit >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }
                        >
                          {b.monthly_net_profit < 0 ? '-' : ''}
                          {formatPrice(Math.abs(b.monthly_net_profit), b.currency)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 font-bold text-[#18181B]">
                        <span className="inline-flex items-center gap-1">
                          <UtensilsCrossed className="h-3 w-3 text-[#EA580C]" />
                          {b.active_tables_count}/{b.total_tables_count}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 font-bold text-[#18181B]">
                        {b.today_bookings_count}
                      </td>

                      <td className="px-4 py-3.5">
                        {b.low_stock_count > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[10px] font-black text-red-700">
                            <AlertTriangle className="h-3 w-3" />
                            {b.low_stock_count} {tr('Low', 'Alacsony')}
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            {tr('OK', 'Rendben')}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isSwitching}
                          onClick={() => void onOpenBranch(b.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#18181B] px-3 py-1.5 text-[11px] font-black text-[#F59E0B] hover:bg-stone-800 disabled:opacity-50 transition"
                        >
                          {isSwitching ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              {tr('Opening...', 'Megnyitás...')}
                            </>
                          ) : (
                            <>
                              {tr('Open Branch', 'Egység megnyitása')}
                              <ArrowRight className="h-3 w-3" />
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Unified Chain-Wide Low-Stock Alert Feed */}
      <div className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-[#FAF8F5] px-5 py-4">
          <div className="flex items-center gap-2">
            <AlertTriangle
              className={`h-4 w-4 ${lowStockAlerts.length > 0 ? 'text-[#EA580C]' : 'text-emerald-600'}`}
            />
            <h3 className="text-base font-black uppercase tracking-tight text-[#18181B]">
              {tr(
                `Unified Low-Stock Alert Feed (${lowStockAlerts.length})`,
                `Összesített alacsony készletriasztások (${lowStockAlerts.length})`
              )}
            </h3>
          </div>
          <span className="text-xs text-stone-500">
            {tr(
              'Order supplies for all branches from one combined restock list.',
              'Rendelj alapanyagokat az összes egységhez egyetlen összesített listából.'
            )}
          </span>
        </div>

        {lowStockAlerts.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs font-semibold text-stone-500">
            {tr(
              'No low-stock ingredients detected across any branch right now.',
              'Jelenleg nincs minimum szint alatti alapanyag egyik egységben sem.'
            )}
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {lowStockAlerts.map((alert) => (
              <div
                key={alert.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs hover:bg-[#FAF8F5]/60"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#18181B] px-2.5 py-0.5 text-[10px] font-black text-[#F59E0B]">
                    <Building2 className="h-3 w-3" />
                    {alert.branch_name}
                  </span>
                  <span className="font-black text-[#18181B]">{alert.ingredient_name}</span>
                  <span className="rounded-md bg-red-50 px-2 py-0.5 font-mono font-bold text-red-700 border border-red-200">
                    {lang === 'hu'
                      ? `${alert.current_stock} ${alert.unit} maradt (min. ${alert.min_stock_alert} ${alert.unit})`
                      : `${alert.current_stock} ${alert.unit} left (min ${alert.min_stock_alert} ${alert.unit})`}
                  </span>
                  {alert.supplier_name && (
                    <span className="text-stone-500">
                      {tr('Supplier:', 'Beszállító:')} {alert.supplier_name}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void onOpenBranch(alert.branch_id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-[11px] font-bold text-[#18181B] hover:border-[#EA580C] hover:text-[#EA580C] transition"
                >
                  {tr('Open Branch Stock', 'Egység készletének megnyitása')}
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Edit Branch Label Modal */}
      {editingBranch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-base font-black text-[#18181B]">
                {tr(
                  `Edit Branch Label (${editingBranch.name})`,
                  `Egység címke szerkesztése (${editingBranch.name})`
                )}
              </h3>
              <button
                type="button"
                onClick={() => setEditingBranch(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBranchMeta} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {tr('Branch Label', 'Egység megnevezése')}
                </label>
                <input
                  type="text"
                  required
                  value={editLabelInput}
                  onChange={(e) => setEditLabelInput(e.target.value)}
                  placeholder={tr(
                    'e.g. Main Branch, City Center Café',
                    'pl. Fő egység, Belvárosi Kávézó'
                  )}
                  className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-sm font-semibold outline-none focus:border-[#EA580C]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {tr('Chain / Group Name', 'Hálózat / Csoport neve')}
                </label>
                <input
                  type="text"
                  value={editGroupInput}
                  onChange={(e) => setEditGroupInput(e.target.value)}
                  placeholder={tr('e.g. Maestrale Group', 'pl. Maestrale Csoport')}
                  className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingBranch(null)}
                  className="rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-bold text-stone-600"
                >
                  {tr('Cancel', 'Mégse')}
                </button>
                <button
                  type="submit"
                  disabled={savingMeta}
                  className="rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-black text-white hover:bg-[#C2410C] disabled:opacity-50"
                >
                  {savingMeta ? tr('Saving...', 'Mentés...') : tr('Save Label', 'Címke mentése')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
