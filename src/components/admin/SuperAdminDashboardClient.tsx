'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  KeyRound,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { OurTabloLogo } from '@/components/Logo';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { formatPrice } from '@/lib/currency';
import { normalizePlan, type SubscriptionPlan } from '@/lib/plans';
import { useLanguage } from '@/lib/i18n';
import type {
  BillingSource,
  Restaurant,
  RestaurantAccountStatus,
  Subscription,
} from '@/types/database';

interface SuperAdminDashboardClientProps {
  adminEmail: string;
  initialRestaurants: Restaurant[];
  initialSubscriptions: Subscription[];
  initialUsageByRestaurant: Record<string, { ordersCount: number; tablesCount: number }>;
  initialBroadcastMessage: string;
}

const PLAN_PRICE_HUF: Record<SubscriptionPlan, number> = {
  starter: 12900,
  professional: 24900,
  ultimate: 49900,
};

const MAX_BRANCH_OPTIONS = [1, 3, 5, 10] as const;

export function SuperAdminDashboardClient({
  adminEmail,
  initialRestaurants,
  initialSubscriptions,
  initialUsageByRestaurant,
  initialBroadcastMessage,
}: SuperAdminDashboardClientProps) {
  const router = useRouter();
  const { tr } = useLanguage();
  const [restaurants, setRestaurants] = useState<Restaurant[]>(initialRestaurants);
  const [usageByRestaurant] = useState(initialUsageByRestaurant);
  const [search, setSearch] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Global Platform Broadcast Banner state
  const [broadcastDraft, setBroadcastDraft] = useState(initialBroadcastMessage);
  const [savingBroadcast, setSavingBroadcast] = useState(false);

  // Manual Client Onboarding Modal state
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPlan, setNewPlan] = useState<SubscriptionPlan>('professional');
  const [newCurrency, setNewCurrency] = useState('HUF');
  const [creating, setCreating] = useState(false);
  const [createdPasswordNote, setCreatedPasswordNote] = useState<string | null>(null);

  // Edit Restaurant Modal state
  const [editingRest, setEditingRest] = useState<Restaurant | null>(null);
  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editCurrency, setEditCurrency] = useState('HUF');
  const [editOwnerEmail, setEditOwnerEmail] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingEdit, setDeletingEdit] = useState(false);

  const subByUser = useMemo(
    () => new Map<string, Subscription>(initialSubscriptions.map((s) => [s.user_id, s])),
    [initialSubscriptions]
  );

  const kpis = useMemo(() => {
    const breakdown = { starter: 0, professional: 0, ultimate: 0 };
    let estimatedMrrHuf = 0;
    let activePaidAccounts = 0;

    for (const r of restaurants) {
      const plan = normalizePlan(r.subscription_plan);
      breakdown[plan] += 1;
      const acctStatus = r.status ?? 'active';
      if (acctStatus !== 'suspended') {
        estimatedMrrHuf += PLAN_PRICE_HUF[plan];
      }
      const sub = subByUser.get(r.owner_id);
      if (acctStatus !== 'suspended' && (!sub || sub.status === 'active' || sub.status === 'trialing')) {
        activePaidAccounts += 1;
      }
    }

    return {
      totalRestaurants: restaurants.length,
      activePaidAccounts,
      breakdown,
      estimatedMrrHuf,
    };
  }, [restaurants, subByUser]);

  const filteredRestaurants = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return restaurants;
    return restaurants.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        (r.owner_email || '').toLowerCase().includes(q)
    );
  }, [restaurants, search]);

  async function handleUpdateRestaurant(
    id: string,
    payload: {
      action?: 'extend_trial';
      days?: number;
      subscription_plan?: SubscriptionPlan;
      max_branches?: number;
      status?: RestaurantAccountStatus;
      billing_source?: BillingSource;
    }
  ) {
    setSavingId(id);
    setToast(null);
    try {
      const res = await fetch('/api/super-admin/restaurants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...payload }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        restaurant?: Restaurant;
        error?: string;
      };
      if (!res.ok || !json.restaurant) {
        setToast({ type: 'error', text: json.error || 'Could not update restaurant' });
        return;
      }
      setRestaurants((prev) => prev.map((r) => (r.id === id ? json.restaurant! : r)));
      setToast({
        type: 'success',
        text:
          payload.action === 'extend_trial'
            ? `Extended +14d trial for ${json.restaurant.name}.`
            : `Updated ${json.restaurant.name}.`,
      });
    } catch {
      setToast({ type: 'error', text: 'Network error updating restaurant' });
    } finally {
      setSavingId(null);
    }
  }

  async function handleSendPasswordReset(r: Restaurant) {
    if (!r.owner_email) {
      setToast({ type: 'error', text: `No owner email on ${r.name}.` });
      return;
    }
    setResettingId(r.id);
    setToast(null);
    try {
      const res = await fetch('/api/super-admin/restaurants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset_password', owner_email: r.owner_email }),
      });
      const json = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setToast({ type: 'error', text: json.error || 'Could not send reset email' });
        return;
      }
      setToast({
        type: 'success',
        text: json.message || `Password reset email sent to ${r.owner_email}`,
      });
    } catch {
      setToast({ type: 'error', text: 'Network error sending password reset' });
    } finally {
      setResettingId(null);
    }
  }

  async function handleSaveBroadcast(nextMsg: string) {
    setSavingBroadcast(true);
    setToast(null);
    try {
      const res = await fetch('/api/super-admin/restaurants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_broadcast', message: nextMsg }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        broadcastMessage?: string;
        error?: string;
      };
      if (!res.ok) {
        setToast({ type: 'error', text: json.error || 'Could not save broadcast message' });
        return;
      }
      setBroadcastDraft(json.broadcastMessage ?? '');
      setToast({
        type: 'success',
        text: nextMsg.trim()
          ? 'Platform broadcast banner published to all /admin dashboards.'
          : 'Platform broadcast banner cleared.',
      });
    } catch {
      setToast({ type: 'error', text: 'Network error updating broadcast banner' });
    } finally {
      setSavingBroadcast(false);
    }
  }

  async function handleOpenDashboard(restaurantId: string) {
    setOpeningId(restaurantId);
    try {
      const res = await fetch('/api/super-admin/restaurants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activeRestaurantId: restaurantId }),
      });
      if (res.ok) {
        router.push('/admin');
        router.refresh();
      }
    } finally {
      setOpeningId(null);
    }
  }

  function openEditModal(r: Restaurant) {
    setEditingRest(r);
    setEditName(r.name);
    setEditSlug(r.slug);
    setEditCurrency(r.currency || 'HUF');
    setEditOwnerEmail(r.owner_email || '');
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingRest) return;
    setSavingEdit(true);
    setToast(null);
    try {
      const res = await fetch('/api/super-admin/restaurants', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingRest.id,
          name: editName.trim(),
          slug: editSlug.trim().toLowerCase(),
          currency: editCurrency,
          owner_email: editOwnerEmail.trim().toLowerCase(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        restaurant?: Restaurant;
        error?: string;
      };
      if (!res.ok || !json.restaurant) {
        setToast({ type: 'error', text: json.error || 'Could not save restaurant changes' });
        return;
      }
      setRestaurants((prev) => prev.map((r) => (r.id === editingRest.id ? json.restaurant! : r)));
      setEditingRest(null);
      setToast({ type: 'success', text: `Saved changes for ${json.restaurant.name}.` });
    } catch {
      setToast({ type: 'error', text: 'Network error saving restaurant' });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteRestaurant() {
    if (!editingRest) return;
    const confirmed = window.confirm(
      `Permanently delete "${editingRest.name}" (/${editingRest.slug})? This cannot be undone.`
    );
    if (!confirmed) return;
    setDeletingEdit(true);
    setToast(null);
    try {
      const res = await fetch(
        `/api/super-admin/restaurants?id=${encodeURIComponent(editingRest.id)}`,
        { method: 'DELETE' }
      );
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setToast({ type: 'error', text: json.error || 'Could not delete restaurant' });
        return;
      }
      setRestaurants((prev) => prev.filter((r) => r.id !== editingRest.id));
      setToast({ type: 'success', text: `Deleted ${editingRest.name}.` });
      setEditingRest(null);
    } catch {
      setToast({ type: 'error', text: 'Network error deleting restaurant' });
    } finally {
      setDeletingEdit(false);
    }
  }

  async function handleCreateClient(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    setToast(null);
    setCreatedPasswordNote(null);

    try {
      const res = await fetch('/api/super-admin/restaurants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          slug: newSlug.trim().toLowerCase(),
          owner_email: newEmail.trim().toLowerCase(),
          subscription_plan: newPlan,
          max_branches: newPlan === 'ultimate' ? 3 : 1,
          billing_source: 'invoice_cash',
          currency: newCurrency,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        restaurant?: Restaurant;
        generatedPassword?: string | null;
        error?: string;
      };
      if (!res.ok || !json.restaurant) {
        setToast({ type: 'error', text: json.error || 'Could not create restaurant client' });
        return;
      }

      setRestaurants((prev) => [json.restaurant!, ...prev]);
      setToast({
        type: 'success',
        text: `Created ${json.restaurant.name} (/${json.restaurant.slug}) on ${newPlan.toUpperCase()} plan.`,
      });
      if (json.generatedPassword) {
        setCreatedPasswordNote(
          `Temporary owner login created for ${newEmail.trim()}: ${json.generatedPassword}`
        );
      } else {
        setAddOpen(false);
      }
      setNewName('');
      setNewSlug('');
      setNewEmail('');
    } catch {
      setToast({ type: 'error', text: 'Network error creating client' });
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#18181B]">
      {/* Dark Boss Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#18181B] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-white/20 transition"
            >
              <ArrowLeft className="h-4 w-4" />
              {tr('Back to Admin', 'Vissza az Adminba')}
            </Link>
            <Link href="/admin" className="shrink-0">
              <OurTabloLogo tone="on-dark" subtitle="Platform Boss Panel" />
            </Link>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
              <Crown className="h-3 w-3" />
              SUPER-ADMIN
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden md:inline text-xs font-medium text-stone-400">{adminEmail}</span>
            <LanguageToggle />
            <button
              type="button"
              onClick={() => {
                setCreatedPasswordNote(null);
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-black uppercase tracking-wide text-white shadow-sm hover:bg-[#DC4A05] transition"
            >
              <Plus className="h-4 w-4" />
              {tr('Add Restaurant Client', 'Új éttermi ügyfél')}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        {toast && (
          <div
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Top Row: SaaS KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-black uppercase tracking-wider text-stone-500">
                {tr('Total Restaurants', 'Összes étterem')}
              </p>
              <Building2 className="h-5 w-5 text-[#EA580C]" />
            </div>
            <p className="mt-2 text-3xl font-black text-[#18181B]">{kpis.totalRestaurants}</p>
            <p className="mt-1 text-xs font-medium text-stone-500">
              {tr('All venues on OurTablo', 'Összes regisztrált helyszín')}
            </p>
          </div>

          <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-black uppercase tracking-wider text-stone-500">
                {tr('Active Paid Accounts', 'Aktív fizetős fiókok')}
              </p>
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
            </div>
            <p className="mt-2 text-3xl font-black text-emerald-700">{kpis.activePaidAccounts}</p>
            <p className="mt-1 text-xs font-medium text-stone-500">
              {tr('Active Stripe or invoice plans', 'Aktív Stripe vagy átutalásos csomagok')}
            </p>
          </div>

          <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-black uppercase tracking-wider text-stone-500">
                {tr('Breakdown by Tier', 'Megoszlás csomagonként')}
              </p>
              <Crown className="h-5 w-5 text-[#F59E0B]" />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs font-black">
              <span className="rounded-lg bg-sky-50 border border-sky-200 px-2 py-1 text-sky-800">
                Starter: {kpis.breakdown.starter}
              </span>
              <span className="rounded-lg bg-cyan-50 border border-cyan-200 px-2 py-1 text-cyan-800">
                Pro: {kpis.breakdown.professional}
              </span>
              <span className="rounded-lg bg-amber-50 border border-amber-200 px-2 py-1 text-amber-900">
                Ultimate: {kpis.breakdown.ultimate}
              </span>
            </div>
          </div>

          <div className="rounded-3xl border border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-black uppercase tracking-wider text-[#EA580C]">
                {tr('Estimated MRR (HUF)', 'Becsült havi bevétel (MRR)')}
              </p>
              <TrendingUp className="h-5 w-5 text-[#EA580C]" />
            </div>
            <p className="mt-2 text-3xl font-black text-[#EA580C]">
              {formatPrice(kpis.estimatedMrrHuf, 'HUF')}
            </p>
            <p className="mt-1 text-xs font-semibold text-stone-600">
              {tr('12 900 / 24 900 / 49 900 Ft tiers', '12 900 / 24 900 / 49 900 Ft csomagok alapján')}
            </p>
          </div>
        </div>

        {/* Global Announcement Banner ("Platform Broadcast Message") */}
        <div className="rounded-3xl border border-amber-200/90 bg-white p-4 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 shrink-0">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-[#EA580C]">
                <Megaphone className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-black text-[#18181B]">
                  {tr('Platform Broadcast Message', 'Globális üzenetsáv (/admin)')}
                </p>
                <p className="text-[10px] text-stone-500">
                  {tr('Shown inside /admin for all owners', 'Minden tulajdonosnak megjelenik az /admin-ban')}
                </p>
              </div>
            </div>
            <input
              type="text"
              value={broadcastDraft}
              onChange={(e) => setBroadcastDraft(e.target.value)}
              placeholder={tr(
                'e.g. New NTAK & Számlázz.hu e-invoicing is live! Configure your Agent Key in Settings.',
                'pl. Éles a Számlázz.hu és NTAK modul! Állítsd be az Agent kulcsot a Beállításokban.'
              )}
              className="flex-1 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold outline-none focus:border-[#EA580C]"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={savingBroadcast}
                onClick={() => void handleSaveBroadcast(broadcastDraft)}
                className="rounded-xl bg-[#18181B] px-3.5 py-2 text-xs font-black text-[#F59E0B] hover:bg-stone-800 disabled:opacity-50"
              >
                {savingBroadcast ? '...' : tr('Publish', 'Közzététel')}
              </button>
              {broadcastDraft.trim() && (
                <button
                  type="button"
                  disabled={savingBroadcast}
                  onClick={() => void handleSaveBroadcast('')}
                  className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-bold text-stone-600 hover:bg-stone-50"
                >
                  {tr('Clear', 'Törlés')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* All Restaurants Management Table */}
        <div className="rounded-3xl border border-stone-200 bg-white shadow-xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
            <div>
              <h2 className="text-base font-black text-[#18181B]">
                {tr('All OurTablo Restaurants', 'Összes OurTablo étterem')} ({filteredRestaurants.length})
              </h2>
              <p className="text-xs text-stone-500">
                {tr(
                  'Manage plans, account status, trials, usage activity, password resets, and jump straight into any workspace.',
                  'Kezeld a csomagokat, státuszokat, próbaidőket, aktivitást, jelszó-visszaállítást és lépj be bármely ügyfélhez.'
                )}
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr('Search name, slug, or email...', 'Keresés név, slug vagy e-mail...')}
                className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] py-2 pl-9 pr-3 text-xs font-semibold outline-none focus:border-[#EA580C]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-100 bg-[#FAF8F5] text-[10px] font-black uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3">{tr('Restaurant & Owner', 'Étterem és Tulajdonos')}</th>
                  <th className="px-3 py-3">{tr('Status & Trial', 'Státusz és Próba')}</th>
                  <th className="px-3 py-3">{tr('Plan & Branches', 'Csomag és Üzletek')}</th>
                  <th className="px-3 py-3">{tr('Usage Activity', 'Aktivitás')}</th>
                  <th className="px-4 py-3 text-right">{tr('Actions', 'Műveletek')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredRestaurants.map((r) => {
                  const plan = normalizePlan(r.subscription_plan);
                  const maxB = r.max_branches ?? (plan === 'ultimate' ? 3 : 1);
                  const acctStatus: RestaurantAccountStatus = r.status ?? 'active';
                  const billingSource: BillingSource = r.billing_source ?? 'stripe';
                  const usage = usageByRestaurant[r.id] ?? { ordersCount: 0, tablesCount: 0 };
                  const isBusy = savingId === r.id;

                  return (
                    <tr key={r.id} className="hover:bg-[#FAF8F5]/70 transition">
                      <td className="px-4 py-3.5">
                        <p className="font-black text-[#18181B]">{r.name}</p>
                        <p className="font-mono text-[11px] text-stone-500">
                          /{r.slug} • {r.currency || 'HUF'}
                        </p>
                        <p className="text-[11px] font-semibold text-stone-600 mt-0.5">
                          {r.owner_email || '—'}
                        </p>
                      </td>

                      <td className="px-3 py-3.5 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label={`Status for ${r.name}`}
                            disabled={isBusy}
                            value={acctStatus}
                            onChange={(e) =>
                              void handleUpdateRestaurant(r.id, {
                                status: e.target.value as RestaurantAccountStatus,
                              })
                            }
                            className={`rounded-lg border px-2 py-1 text-[11px] font-black outline-none ${
                              acctStatus === 'active'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : acctStatus === 'trial'
                                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                                  : 'border-red-200 bg-red-50 text-red-700'
                            }`}
                          >
                            <option value="active">Active</option>
                            <option value="trial">Trial</option>
                            <option value="suspended">Suspended</option>
                          </select>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleUpdateRestaurant(r.id, { action: 'extend_trial', days: 14 })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-black text-amber-900 hover:bg-amber-100 transition whitespace-nowrap"
                          >
                            <Clock className="h-3 w-3" />
                            +14d Trial
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleUpdateRestaurant(r.id, {
                                billing_source:
                                  billingSource === 'stripe' ? 'invoice_cash' : 'stripe',
                              })
                            }
                            title="Click to toggle Billing Source"
                            className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase border ${
                              billingSource === 'stripe'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-stone-100 text-stone-700 border-stone-300'
                            }`}
                          >
                            {billingSource === 'stripe' ? 'Stripe' : 'Invoice / Cash'}
                          </button>
                          {r.trial_ends_at && (
                            <span className="text-[10px] font-semibold text-amber-700">
                              ends {new Date(r.trial_ends_at).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3.5 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label={`Plan for ${r.name}`}
                            disabled={isBusy}
                            value={plan}
                            onChange={(e) => {
                              const nextPlan = e.target.value as SubscriptionPlan;
                              void handleUpdateRestaurant(r.id, {
                                subscription_plan: nextPlan,
                                max_branches: nextPlan === 'ultimate' ? Math.max(3, maxB) : 1,
                              });
                            }}
                            className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-bold outline-none focus:border-[#EA580C]"
                          >
                            <option value="starter">Starter (12 900 Ft)</option>
                            <option value="professional">Pro (24 900 Ft)</option>
                            <option value="ultimate">Ultimate (49 900 Ft)</option>
                          </select>
                          <select
                            aria-label={`Max branches for ${r.name}`}
                            disabled={isBusy}
                            value={MAX_BRANCH_OPTIONS.includes(maxB as 1 | 3 | 5 | 10) ? maxB : 1}
                            onChange={(e) =>
                              void handleUpdateRestaurant(r.id, {
                                max_branches: Number(e.target.value),
                              })
                            }
                            className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-bold outline-none focus:border-[#EA580C]"
                          >
                            {MAX_BRANCH_OPTIONS.map((num) => (
                              <option key={num} value={num}>
                                {num} br
                              </option>
                            ))}
                          </select>
                        </div>
                        <p className="text-[10px] text-stone-400">
                          Joined {new Date(r.created_at).toLocaleDateString()}
                        </p>
                      </td>

                      <td className="px-3 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-lg border border-stone-200 bg-[#FAF8F5] px-2 py-1 text-[11px] font-black text-[#18181B]">
                            {usage.ordersCount} {tr('Orders', 'Rendelés')}
                          </span>
                          <span className="rounded-lg border border-stone-200 bg-[#FAF8F5] px-2 py-1 text-[11px] font-bold text-stone-700">
                            {usage.tablesCount} {tr('Tables', 'Asztal')}
                          </span>
                        </div>
                        {usage.ordersCount === 0 && (
                          <span className="mt-1 inline-block rounded bg-stone-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-stone-500">
                            {tr('Inactive / New', 'Inaktív / Új')}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(r)}
                            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:border-[#EA580C] hover:text-[#EA580C] transition"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {tr('Edit', 'Szerk.')}
                          </button>
                          <button
                            type="button"
                            disabled={resettingId === r.id || !r.owner_email}
                            onClick={() => void handleSendPasswordReset(r)}
                            title={`Send password reset email to ${r.owner_email || 'owner'}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:border-[#EA580C] hover:text-[#EA580C] transition disabled:opacity-40"
                          >
                            {resettingId === r.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <KeyRound className="h-3.5 w-3.5" />
                            )}
                            {tr('Reset PW', 'Jelszó')}
                          </button>
                          <button
                            type="button"
                            disabled={openingId === r.id}
                            onClick={() => void handleOpenDashboard(r.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#18181B] px-3 py-1.5 text-[11px] font-black text-[#F59E0B] hover:bg-stone-800 transition disabled:opacity-50"
                          >
                            {openingId === r.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <ExternalLink className="h-3.5 w-3.5" />
                            )}
                            {tr('Open', 'Megnyit')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredRestaurants.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-stone-500 font-semibold">
                      No matching restaurants found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Edit / Delete Restaurant Modal */}
      {editingRest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-xs"
          onClick={() => setEditingRest(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-[#18181B] px-6 py-4 text-white">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                  Super-Admin Client Editor
                </p>
                <h3 className="text-base font-black">Edit {editingRest.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingRest(null)}
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700">
                  Restaurant Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700">URL Slug</label>
                <input
                  type="text"
                  required
                  value={editSlug}
                  onChange={(e) => setEditSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 font-mono text-sm outline-none focus:border-[#EA580C]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-700">Currency</label>
                  <select
                    value={editCurrency}
                    onChange={(e) => setEditCurrency(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                  >
                    <option value="HUF">HUF (Ft)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-700">Owner Email</label>
                  <input
                    type="email"
                    required
                    value={editOwnerEmail}
                    onChange={(e) => setEditOwnerEmail(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
                <button
                  type="button"
                  disabled={deletingEdit}
                  onClick={() => void handleDeleteRestaurant()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-black text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {deletingEdit ? 'Deleting...' : 'Delete'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingRest(null)}
                    className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-5 py-2 text-xs font-black uppercase text-white hover:bg-[#DC4A05] disabled:opacity-50"
                  >
                    {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Client Onboarding Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-xs"
          onClick={() => setAddOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-[#18181B] px-6 py-4 text-white">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                  {tr('Manual Bank Transfer / Invoice Client', 'Manuális átutalásos ügyfél')}
                </p>
                <h3 className="text-base font-black">
                  {tr('Add Restaurant Client', 'Új éttermi ügyfél hozzáadása')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateClient} className="p-6 space-y-4">
              {createdPasswordNote && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                  <div>
                    <p>{createdPasswordNote}</p>
                    <p className="mt-1 text-[11px] font-normal text-emerald-700">
                      Share these credentials with the restaurant owner so they can log in at /login.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700">
                  {tr('Restaurant Name', 'Étterem neve')}
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => {
                    const v = e.target.value;
                    setNewName(v);
                    setNewSlug(
                      v
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-+|-+$/g, '')
                        .slice(0, 60)
                    );
                  }}
                  placeholder="e.g. Budapest Bistro"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700">
                  {tr('URL Slug', 'URL azonosító (slug)')}
                </label>
                <input
                  type="text"
                  required
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="budapest-bistro"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 font-mono text-sm outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700">
                  {tr('Owner Email', 'Tulajdonos e-mail címe')}
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="owner@restaurant.hu"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-700">
                    {tr('Package Tier', 'Csomag')}
                  </label>
                  <select
                    value={newPlan}
                    onChange={(e) => setNewPlan(e.target.value as SubscriptionPlan)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                  >
                    <option value="starter">Starter (12 900 Ft)</option>
                    <option value="professional">Professional (24 900 Ft)</option>
                    <option value="ultimate">Ultimate (49 900 Ft)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-700">
                    {tr('Currency', 'Pénznem')}
                  </label>
                  <select
                    value={newCurrency}
                    onChange={(e) => setNewCurrency(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                  >
                    <option value="HUF">HUF (Ft)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-50"
                >
                  {tr('Close', 'Bezárás')}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-5 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#DC4A05] disabled:opacity-50"
                >
                  {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {tr('Create & Activate', 'Létrehozás és aktiválás')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
