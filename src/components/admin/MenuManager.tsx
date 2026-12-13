'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ChefHat,
  Check,
  Edit3,
  Loader2,
  Package,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SUPPORTED_CURRENCIES, formatPrice, getCurrencySymbol } from '@/lib/currency';
import { useLanguage } from '@/lib/i18n';
import { DishThumbnail } from '@/components/DishThumbnail';
import { BrushBadge } from '@/components/BrushBadge';
import { InventoryManager } from '@/components/admin/InventoryManager';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import type { MenuItem, PaymentTiming } from '@/types/database';

interface MenuManagerProps {
  initialItems: MenuItem[];
  currency: string;
  paymentTiming?: PaymentTiming;
  restaurantSlug?: string;
  onCurrencyChange: (newCurrency: string) => void;
  onPaymentTimingChange?: (newTiming: PaymentTiming) => void;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseMenuImportText(
  rawText: string,
  tr: (en: string, hu: string) => string
) {
  const trimmed = rawText.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed) ? parsed : parsed.items;
    if (!Array.isArray(list)) {
      throw new Error(
        tr(
          'JSON must be an array of dishes or { "items": [...] }',
          'A JSON-nak ételek tömbjének vagy { "items": [...] } objektumnak kell lennie'
        )
      );
    }
    return list.map((item) => ({
      category: String(item.category || 'Mains'),
      name: String(item.name || '').trim(),
      description: String(item.description || ''),
      price: Number(item.price || 0),
      ingredients: String(item.ingredients || ''),
      allergens: Array.isArray(item.allergens)
        ? item.allergens.map(String)
        : String(item.allergens || '')
            .split(/[;|]/)
            .map((s) => s.trim())
            .filter(Boolean),
      dietary_tags: Array.isArray(item.dietary_tags)
        ? item.dietary_tags.map(String)
        : String(item.dietary_tags || '')
            .split(/[;|]/)
            .map((s) => s.trim())
            .filter(Boolean),
      image_url: String(item.image_url || ''),
      is_available: item.is_available !== false,
    }));
  }

  // Parse CSV: category,name,description,price,ingredients,allergens,dietary_tags
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error(
      tr(
        'CSV must contain a header row and at least one dish row.',
        'A CSV-nek tartalmaznia kell egy fejlécsort és legalább egy ételsort.'
      )
    );
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (key: string) => headers.indexOf(key);

  return lines.slice(1).map((line) => {
    const cols = splitCsvLine(line);
    const get = (key: string) => {
      const i = idx(key);
      return i >= 0 ? cols[i] ?? '' : '';
    };
    return {
      category: get('category') || 'Mains',
      name: get('name'),
      description: get('description'),
      price: Number(get('price') || 0),
      ingredients: get('ingredients'),
      allergens: get('allergens')
        .split(/[;|]/)
        .map((s) => s.trim())
        .filter(Boolean),
      dietary_tags: get('dietary_tags')
        .split(/[;|]/)
        .map((s) => s.trim())
        .filter(Boolean),
      image_url: get('image_url'),
      is_available: true,
    };
  });
}

export function MenuManager({
  initialItems,
  currency,
  paymentTiming = 'pay_after',
  restaurantSlug,
  onCurrencyChange,
  onPaymentTimingChange,
}: MenuManagerProps) {
  const { tr } = useLanguage();
  const [items, setItems] = useState<MenuItem[]>(initialItems);
  const [menuSubTab, setMenuSubTab] = useState<'catalog' | 'inventory'>('catalog');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [currentPaymentTiming, setCurrentPaymentTiming] = useState<PaymentTiming>(paymentTiming);
  const [savingPaymentTiming, setSavingPaymentTiming] = useState(false);

  const [category, setCategory] = useState('Mains');
  const [ntakCategory, setNtakCategory] = useState<'ETEL' | 'ALKOHOLMENTES' | 'ALKOHOLOS' | 'EGYEB'>('ETEL');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [allergensText, setAllergensText] = useState('');
  const [dietaryText, setDietaryText] = useState('');
  const [upsellHint, setUpsellHint] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);

  const [todayPosSummary, setTodayPosSummary] = useState<{
    revenue: number;
    paidCount: number;
    openCount: number;
  } | null>(null);
  const [seedingMenu, setSeedingMenu] = useState(false);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingCurrency, setSavingCurrency] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantSlug) return;
    let active = true;
    fetch(
      `/api/staff/orders?restaurantSlug=${encodeURIComponent(restaurantSlug)}&includeTodaySummary=true`,
      { cache: 'no-store' }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { todaySummary?: { revenue: number; paidCount: number; openCount: number } } | null) => {
        if (active && data?.todaySummary) {
          setTodayPosSummary(data.todaySummary);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [restaurantSlug]);

  async function refreshMenuItems() {
    try {
      const res = await fetch('/api/admin/menu', { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as { items?: MenuItem[] };
      if (res.ok && Array.isArray(data.items)) {
        setItems(data.items);
      }
    } catch {
      // Ignore refresh error
    }
  }

  async function handleDishPhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('kind', 'menu');

      const res = await fetch('/api/admin/logo', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Could not upload dish photo', 'Nem sikerült feltölteni az ételfotót'));
        return;
      }
      setImageUrl(data.image_url);
      setStatusMsg(tr('Dish photo uploaded — click Save / Add Dish to apply.', 'Ételfotó feltöltve — kattints a Mentés / Hozzáadás gombra az alkalmazáshoz.'));
    } catch {
      setError(tr('Network error uploading dish photo', 'Hálózati hiba az ételfotó feltöltésekor'));
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleCurrencySelect(nextCurrency: string) {
    setError(null);
    setStatusMsg(null);
    setSavingCurrency(true);
    try {
      const res = await fetch('/api/admin/restaurant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currency: nextCurrency }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Could not update currency', 'Nem sikerült frissíteni a pénznemet'));
        return;
      }
      onCurrencyChange(nextCurrency);
      setStatusMsg(tr(`Store currency updated to ${nextCurrency}`, `Üzlet pénzneme frissítve: ${nextCurrency}`));
    } catch {
      setError(tr('Network error updating currency', 'Hálózati hiba a pénznem frissítésekor'));
    } finally {
      setSavingCurrency(false);
    }
  }

  async function handlePaymentTimingSelect(nextTiming: PaymentTiming) {
    if (nextTiming === currentPaymentTiming || savingPaymentTiming) return;
    setError(null);
    setStatusMsg(null);
    setSavingPaymentTiming(true);
    try {
      const res = await fetch('/api/admin/restaurant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_timing: nextTiming }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Could not update billing workflow mode', 'Nem sikerült frissíteni a számlázási módot'));
        return;
      }
      setCurrentPaymentTiming(nextTiming);
      onPaymentTimingChange?.(nextTiming);
      setStatusMsg(
        nextTiming === 'pay_before'
          ? tr(
              'Billing Workflow updated: Pay Before Eating (Counter / Fast-Casual / Café)',
              'Számlázási mód frissítve: Fizetés rendeléskor (Pultos / Gyorsétterem / Kávézó)'
            )
          : tr(
              'Billing Workflow updated: Pay After Eating (Full-Service Restaurant)',
              'Számlázási mód frissítve: Fizetés étkezés után (Asztalszervizes étterem)'
            )
      );
    } catch {
      setError(tr('Network error updating billing workflow mode', 'Hálózati hiba a számlázási mód frissítésekor'));
    } finally {
      setSavingPaymentTiming(false);
    }
  }

  function resetForm() {
    setEditingId(null);
    setCategory('Mains');
    setNtakCategory('ETEL');
    setName('');
    setPrice('');
    setDescription('');
    setIngredients('');
    setAllergensText('');
    setDietaryText('');
    setUpsellHint('');
    setImageUrl('');
    setIsAvailable(true);
  }

  function startEdit(item: MenuItem) {
    setEditingId(item.id);
    setCategory(item.category);
    setNtakCategory(item.ntak_category ?? 'ETEL');
    setName(item.name);
    setPrice(String(item.price));
    setDescription(item.description);
    setIngredients(item.ingredients);
    setAllergensText(item.allergens.join(', '));
    setDietaryText(item.dietary_tags.join(', '));
    setUpsellHint(item.upsell_hint || '');
    setImageUrl(item.image_url || '');
    setIsAvailable(item.is_available);
    setError(null);
  }

  async function handleSaveItem(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setSaving(true);

    const payload = {
      ...(editingId ? { id: editingId } : {}),
      category,
      ntak_category: ntakCategory,
      name,
      description,
      price: Number(price),
      ingredients,
      allergens: allergensText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      dietary_tags: dietaryText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      upsell_hint: upsellHint.trim() || null,
      image_url: imageUrl.trim(),
      is_available: isAvailable,
    };

    try {
      const res = await fetch('/api/admin/menu', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Failed to save dish', 'Nem sikerült menteni a fogást'));
        return;
      }

      if (editingId) {
        setItems((prev) => prev.map((it) => (it.id === editingId ? data.item : it)));
        setStatusMsg(tr(`Updated "${data.item.name}"`, `Frissítve: "${data.item.name}"`));
      } else {
        setItems((prev) => [...prev, data.item]);
        setStatusMsg(tr(`Added "${data.item.name}"`, `Hozzáadva: "${data.item.name}"`));
      }
      resetForm();
    } catch {
      setError(tr('Network error saving menu item', 'Hálózati hiba a menüelem mentésekor'));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleAvailability(item: MenuItem) {
    const res = await fetch('/api/admin/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, is_available: !item.is_available }),
    });
    const data = await res.json();
    if (res.ok && data.item) {
      setItems((prev) => prev.map((it) => (it.id === item.id ? data.item : it)));
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/admin/menu?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setItems((prev) => prev.filter((it) => it.id !== id));
    }
  }

  async function handleBulkFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setBulkText(text);
  }

  async function handleBulkImport() {
    setError(null);
    setStatusMsg(null);
    setSaving(true);
    try {
      const parsedItems = parseMenuImportText(bulkText, tr);
      const res = await fetch('/api/admin/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: parsedItems }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Bulk import failed', 'A tömeges importálás sikertelen'));
        return;
      }
      setItems((prev) => [...prev, ...(data.items || [])]);
      setStatusMsg(tr(`Imported ${data.items?.length ?? 0} menu items!`, `${data.items?.length ?? 0} menüelem importálva!`));
      setBulkText('');
      setBulkOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Invalid CSV/JSON format', 'Érvénytelen CSV/JSON formátum'));
    } finally {
      setSaving(false);
    }
  }

  async function handleSeedStarterMenu() {
    setError(null);
    setStatusMsg(null);
    setSeedingMenu(true);
    try {
      const res = await fetch('/api/admin/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seedSampleMenu: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Could not seed starter menu', 'Nem sikerült betölteni a kezdő menüt'));
        return;
      }
      setItems((prev) => [...prev, ...(data.items || [])]);
      setStatusMsg(
        tr(
          `Seeded ${data.items?.length ?? 8} restaurant & café dishes for your POS!`,
          `${data.items?.length ?? 8} éttermi és kávézói tétel betöltve a kasszába!`
        )
      );
    } catch {
      setError(tr('Network error seeding starter menu', 'Hálózati hiba a kezdő menü betöltésekor'));
    } finally {
      setSeedingMenu(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Live POS Revenue Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#18181B]/10 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              {tr("Today's POS Sales", 'Mai kasszaforgalom')}
            </span>
            <Receipt className="h-4 w-4 text-[#EA580C]" />
          </div>
          <p className="mt-1 text-2xl font-black text-[#18181B]">
            {formatPrice(todayPosSummary?.revenue ?? 0, currency)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-stone-500">
            {todayPosSummary?.paidCount ?? 0} {tr('settled', 'lezárt')} • {todayPosSummary?.openCount ?? 0} {tr('open checks', 'nyitott asztal')}
          </p>
        </div>

        <div className="rounded-2xl border border-[#18181B]/10 bg-white p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            {tr('Active Menu & POS Catalog', 'Aktív étlap és kasszakatalógus')}
          </span>
          <p className="mt-1 text-2xl font-black text-[#18181B]">
            {items.length} {tr('Items', 'tétel')}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-stone-500">
            {items.filter((i) => i.is_available).length}{' '}
            {tr('available for Table POS & AI Concierge', 'elérhető az asztali kasszában és az AI Concierge-ben')}
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-stone-800 bg-[#18181B] p-4 text-white shadow-xs">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#F59E0B]">
              {tr('Live Service Tools', 'Élő kiszolgálási eszközök')}
            </span>
            <p className="mt-1 text-xs text-stone-300">
              {tr(
                'Open the Kitchen Display or start table checks from Bookings -> Floor Plan.',
                'Nyisd meg a konyhai kijelzőt vagy indíts asztalszámlákat a Foglalások -> Alaprajz nézetből.'
              )}
            </p>
          </div>
          <ActionTooltip
            text={tr(
              'Opens the live kitchen screen where chefs mark orders as Preparing or Ready.',
              'Megnyitja az élő konyhai kijelzőt, ahol a szakácsok Készül vagy Kész állapotra állíthatják a rendeléseket.'
            )}
          >
            <Link
              href={
                restaurantSlug
                  ? `/staff/kitchen?slug=${encodeURIComponent(restaurantSlug)}`
                  : '/staff/kitchen'
              }
              className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-xl bg-[#EA580C] px-3.5 py-2 text-xs font-black text-white transition hover:bg-[#C2410C]"
            >
              <ChefHat className="h-3.5 w-3.5" />
              {tr('Launch Kitchen Display (KDS)', 'Konyhai kijelző (KDS) megnyitása')}
            </Link>
          </ActionTooltip>
        </div>
      </div>

      {/* Sub-Tab Bar: Catalog & POS Settings vs Inventory & Recipes */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200/80 bg-white p-2 shadow-xs">
        <button
          type="button"
          onClick={() => setMenuSubTab('catalog')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wide transition ${
            menuSubTab === 'catalog'
              ? 'bg-[#18181B] text-[#F59E0B] shadow-xs'
              : 'text-stone-600 hover:bg-[#FAF8F5] hover:text-[#18181B]'
          }`}
        >
          <ChefHat className="h-4 w-4" />
          {tr('Catalog & POS Settings', 'Katalógus és kasszabeállítások')} ({items.length})
        </button>
        <ActionTooltip
          text={tr(
            'Manage raw ingredient stockroom levels and build per-dish recipes with profit margins.',
            'Kezeld az alapanyagok raktárkészletét és állíts össze receptúrákat haszonkulccsal.'
          )}
        >
          <button
            type="button"
            onClick={() => setMenuSubTab('inventory')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wide transition ${
              menuSubTab === 'inventory'
                ? 'bg-[#EA580C] text-white shadow-xs'
                : 'text-stone-600 hover:bg-[#FAF8F5] hover:text-[#18181B]'
            }`}
          >
            <Package className="h-4 w-4" />
            {tr('Inventory & Recipes', 'Készlet és receptúrák')}
          </button>
        </ActionTooltip>
      </div>

      {menuSubTab === 'inventory' ? (
        <InventoryManager currency={currency} onMenuSynced={() => void refreshMenuItems()} />
      ) : (
        <>
      {/* Billing Workflow Mode Selector (Pay After vs Pay Before Eating) */}
      <div className="rounded-2xl border border-[#18181B]/10 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black uppercase tracking-tight text-[#18181B]">
              {tr('POS Billing Workflow Mode', 'Kassza számlázási munkamenet')}
            </h2>
            <p className="text-xs text-stone-500">
              {tr(
                'Choose whether guests settle the bill after dining or pay upfront when placing their order.',
                'Válaszd ki, hogy a vendégek étkezés után fizessenek, vagy előre, a rendelés leadásakor.'
              )}
            </p>
          </div>
          {savingPaymentTiming && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#EA580C]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {tr('Saving mode...', 'Mód mentése...')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <button
            type="button"
            disabled={savingPaymentTiming}
            onClick={() => void handlePaymentTimingSelect('pay_after')}
            className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
              currentPaymentTiming === 'pay_after'
                ? 'border-[#EA580C] bg-orange-50/70 ring-2 ring-[#EA580C]/20'
                : 'border-stone-200 bg-[#FAF8F5] hover:border-stone-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black text-[#18181B]">
                  {tr('1. Pay After Eating (Full-Service)', '1. Fizetés étkezés után (Asztalszerviz)')}
                </span>
                {currentPaymentTiming === 'pay_after' && (
                  <span className="rounded-full bg-[#EA580C] px-2.5 py-0.5 text-[10px] font-black uppercase text-white">
                    {tr('Active', 'Aktív')}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-stone-600">
                {tr(
                  'Staff open table checks, send dishes to the kitchen, and collect payment after guests finish dining (table automatically switches to Needs Cleaning).',
                  'A személyzet megnyitja az asztalszámlát, elküldi az ételeket a konyhára, és étkezés után szedi be a fizetést (az asztal automatikusan Takarításra vár állapotba vált).'
                )}
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={savingPaymentTiming}
            onClick={() => void handlePaymentTimingSelect('pay_before')}
            className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
              currentPaymentTiming === 'pay_before'
                ? 'border-[#EA580C] bg-orange-50/70 ring-2 ring-[#EA580C]/20'
                : 'border-stone-200 bg-[#FAF8F5] hover:border-stone-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black text-[#18181B]">
                  {tr('2. Pay Before Eating (Counter / Café)', '2. Fizetés rendeléskor (Pult / Kávézó)')}
                </span>
                {currentPaymentTiming === 'pay_before' && (
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black uppercase text-white">
                    {tr('Active', 'Aktív')}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-stone-600">
                {tr(
                  'Guests pay upfront when ordering. Completing payment sends the order straight to the kitchen, prints the Order Tracker QR receipt, and keeps the table Occupied (PAID) until guests leave.',
                  'A vendégek rendeléskor előre fizetnek. A fizetés lezárása azonnal továbbítja a rendelést a konyhára, kinyomtatja a rendeléskövető QR-blokkot, és az asztalt Foglalt (FIZETVE) állapotban tartja távozásig.'
                )}
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Add / Edit Item Form */}
      <div className="rounded-2xl border border-[#18181B]/10 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-black uppercase tracking-tight text-[#18181B]">
            {editingId
              ? tr('Edit Menu / POS Dish', 'Étlap / Kassza tétel szerkesztése')
              : tr('Add New Menu / POS Dish', 'Új étlap / kassza tétel hozzáadása')}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <ActionTooltip
              text={tr(
                'Adds sample dishes and drinks with one click so you can test the POS right away.',
                'Egy kattintással mintaételeket és italokat ad hozzá, hogy azonnal kipróbálhasd a kasszát.'
              )}
            >
              <button
                type="button"
                disabled={seedingMenu}
                onClick={() => void handleSeedStarterMenu()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-300 px-3 py-1.5 text-xs font-black text-[#EA580C] hover:bg-amber-100 disabled:opacity-50 transition"
              >
                {seedingMenu ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {seedingMenu
                  ? tr('Seeding...', 'Betöltés...')
                  : tr('Seed Starter Menu', 'Kezdő menü betöltése')}
              </button>
            </ActionTooltip>
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600">
              {tr('Currency:', 'Pénznem:')}
              <select
                value={currency}
                disabled={savingCurrency}
                onChange={(e) => void handleCurrencySelect(e.target.value)}
                aria-label={tr('Store Currency', 'Üzlet pénzneme')}
                className="rounded-xl border border-stone-200 bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-bold text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </label>
            <ActionTooltip
              text={tr(
                'Imports multiple dishes at once from a CSV spreadsheet or JSON payload.',
                'Több ételt importál egyszerre CSV-táblázatból vagy JSON-fájlból.'
              )}
            >
              <button
                type="button"
                onClick={() => setBulkOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-100"
              >
                <Upload className="h-3.5 w-3.5" />
                {tr('Bulk Import CSV / JSON', 'Tömeges CSV / JSON import')}
              </button>
            </ActionTooltip>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            {statusMsg}
          </div>
        )}

        {bulkOpen && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-stone-700">
                {tr('Upload a', 'Tölts fel egy')} <code>.csv</code> {tr('or', 'vagy')}{' '}
                <code>.json</code> {tr('file, or paste below. CSV columns:', 'fájlt, vagy illeszd be alább. CSV oszlopok:')}{' '}
                <code>category,name,description,price,ingredients,allergens,dietary_tags</code>{' '}
                ({tr('separate multiple allergens/tags with', 'több allergént/címkét válassz el')}{' '}
                <code>;</code> {tr('', 'jellel')}).
              </p>
              <input
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={(e) => void handleBulkFileUpload(e)}
                className="text-xs text-stone-600"
              />
            </div>
            <textarea
              rows={5}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={`category,name,description,price,ingredients,allergens,dietary_tags\nAppetizers,Crispy Calamari,Served with lemon aioli,14.50,"squid, flour, egg, lemon",shellfish;gluten;eggs,\nMains,Roasted Cauliflower Bowl,Tahini herb drizzle,18.00,"cauliflower, chickpeas, tahini",sesame,vegan;gluten-free`}
              className="w-full rounded-xl border border-stone-300 bg-white p-3 font-mono text-xs text-stone-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-600"
              >
                {tr('Cancel', 'Mégse')}
              </button>
              <button
                type="button"
                disabled={saving || !bulkText.trim()}
                onClick={() => void handleBulkImport()}
                className="group cursor-pointer disabled:opacity-50"
              >
                <BrushBadge
                  variant="eyebrow"
                  brushClassName="text-[#18181B] group-hover:text-[#EA580C] transition-colors"
                  className="px-6 py-2"
                  contentClassName="text-xs font-black uppercase tracking-wider text-white"
                >
                  {saving ? tr('Importing...', 'Importálás...') : tr('Import Items', 'Tételek importálása')}
                </BrushBadge>
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSaveItem} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              {tr('Category', 'Kategória')}
            </label>
            <input
              type="text"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder={tr('Appetizers, Mains, Drinks', 'Előételek, Főételek, Italok')}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              {tr('Dish Name', 'Étel / tétel neve')}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tr('Truffle Mushroom Risotto', 'Szarvasgombás rizottó')}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              {tr('Price', 'Ár')} ({getCurrencySymbol(currency)})
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="19.50"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              {tr('NTAK Category', 'NTAK kategória')}
            </label>
            <select
              value={ntakCategory}
              onChange={(e) =>
                setNtakCategory(
                  e.target.value as 'ETEL' | 'ALKOHOLMENTES' | 'ALKOHOLOS' | 'EGYEB'
                )
              }
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ETEL">{tr('ETEL — Food (5% Dine-In)', 'ÉTEL — Étel (5% helyben)')}</option>
              <option value="ALKOHOLMENTES">
                {tr('ALKOHOLMENTES — Non-Alc Drink (5%)', 'ALKOHOLMENTES — Alkoholmentes ital (5%)')}
              </option>
              <option value="ALKOHOLOS">
                {tr('ALKOHOLOS — Alcoholic Drink (27%)', 'ALKOHOLOS — Alkoholos ital (27%)')}
              </option>
              <option value="EGYEB">{tr('EGYEB — Other / Packaging (27%)', 'EGYÉB — Egyéb (27%)')}</option>
            </select>
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300"
              />
              {tr('Available on live menu', 'Elérhető az élő étlapon')}
            </label>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              {tr('Description', 'Leírás')}
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tr(
                'Creamy arborio rice with wild mushrooms & aged parmesan',
                'Krémes arborio rizs erdei gombával és érlelt parmezánnal'
              )}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              {tr('Ingredients', 'Összetevők')}
            </label>
            <input
              type="text"
              value={ingredients}
              onChange={(e) => setIngredients(e.target.value)}
              placeholder={tr(
                'arborio rice, mushrooms, butter, parmesan, truffle oil',
                'arborio rizs, gomba, vaj, parmezán, szarvasgombaolaj'
              )}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              {tr('Allergens (comma-separated)', 'Allergének (vesszővel elválasztva)')}
            </label>
            <input
              type="text"
              value={allergensText}
              onChange={(e) => setAllergensText(e.target.value)}
              placeholder={tr('dairy, nuts, gluten, shellfish', 'tej, diófélék, glutén, rákfélék')}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              {tr('Dietary Tags (comma-separated)', 'Diétás címkék (vesszővel elválasztva)')}
            </label>
            <input
              type="text"
              value={dietaryText}
              onChange={(e) => setDietaryText(e.target.value)}
              placeholder={tr('vegan, gluten-free, halal, spicy', 'vegán, gluténmentes, halal, csípős')}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              {tr('POS Smart Server Upsell Pairing (optional)', 'Kassza okos ajánlási párosítás (opcionális)')}
            </label>
            <input
              type="text"
              value={upsellHint}
              onChange={(e) => setUpsellHint(e.target.value)}
              placeholder={tr(
                'e.g. Pair with Artisan Iced Matcha Latte or Truffle Fries',
                'pl. Ajánld mellé a Jeges Matcha Lattét vagy a Szarvasgombás hasábburgonyát'
              )}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-stone-200 bg-stone-50/70 p-3 flex flex-wrap items-center gap-3">
            <DishThumbnail
              name={name || tr('Dish', 'Étel')}
              imageUrl={imageUrl}
              sizeClass="h-14 w-14"
              roundedClass="rounded-xl"
            />
            <div className="flex-1 min-w-[200px] space-y-1.5">
              <label className="block text-xs font-semibold text-stone-700">
                {tr('Dish Food Photo (optional)', 'Ételfotó (opcionális)')}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-stone-800 transition">
                  {uploadingPhoto ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {uploadingPhoto ? tr('Uploading...', 'Feltöltés...') : tr('Upload Photo', 'Fotó feltöltése')}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    disabled={uploadingPhoto}
                    onChange={(e) => void handleDishPhotoUpload(e)}
                    className="hidden"
                  />
                </label>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    {tr('Clear', 'Törlés')}
                  </button>
                )}
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder={tr('Or paste photo URL (https://...)', 'Vagy illeszd be a kép URL-jét (https://...)')}
                  className="flex-1 min-w-[180px] rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-1">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-600"
              >
                <X className="h-3.5 w-3.5" />
                {tr('Cancel Edit', 'Szerkesztés megszakítása')}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="group cursor-pointer transition-transform hover:-translate-y-0.5 disabled:opacity-50"
            >
              <BrushBadge
                variant="eyebrow"
                brushClassName="text-[#EA580C] group-hover:text-[#F97316] transition-colors"
                className="px-7 py-2.5"
                contentClassName="gap-1.5 text-xs font-black uppercase tracking-wider text-white whitespace-nowrap"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : editingId ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                {editingId ? tr('Save Changes', 'Módosítások mentése') : tr('Add to Catalog', 'Hozzáadás a katalógushoz')}
              </BrushBadge>
            </button>
          </div>
        </form>
      </div>

      {/* Menu Table */}
      <div className="rounded-2xl border border-[#18181B]/10 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-[#18181B]/10 bg-[#FAF8F5] px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-tight text-[#18181B]">
            {tr('Catalog Knowledge Base', 'Katalógus tudásbázis')} ({items.length} {tr('items', 'tétel')})
          </h3>
          <span className="text-xs font-medium text-stone-500">
            {tr('AI Concierge reads only available items', 'Az AI Concierge csak az elérhető tételeket olvassa')}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-stone-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">{tr('Dish', 'Tétel')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Category', 'Kategória')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Price', 'Ár')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Allergens & Tags', 'Allergének és címkék')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Status', 'Állapot')}</th>
                <th className="px-4 py-3 font-semibold text-right">{tr('Actions', 'Műveletek')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-stone-500">
                    {tr(
                      'No dishes added yet. Add dishes above or bulk import via CSV/JSON.',
                      'Még nincs hozzáadott étel. Adj hozzá fent vagy importálj CSV/JSON-ból.'
                    )}
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <DishThumbnail
                          name={item.name}
                          imageUrl={item.image_url}
                          sizeClass="h-11 w-11"
                          roundedClass="rounded-xl"
                        />
                        <div>
                          <div className="font-bold text-stone-900">{item.name}</div>
                          {item.ingredients && (
                            <div className="text-[11px] text-stone-500 line-clamp-1">
                              {item.ingredients}
                            </div>
                          )}
                          {item.upsell_hint && (
                            <div className="mt-0.5 text-[10px] font-bold text-[#EA580C]">
                              {tr('Upsell:', 'Ajánlás:')} {item.upsell_hint}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-stone-700">{item.category}</td>
                    <td className="px-4 py-3 font-mono font-bold text-stone-900">
                      {formatPrice(item.price, currency)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {item.allergens.map((a) => (
                          <span
                            key={a}
                            className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                          >
                            {a}
                          </span>
                        ))}
                        {item.dietary_tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleAvailability(item)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          item.is_available
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {item.is_available ? tr('Available', 'Elérhető') : tr('Hidden', 'Rejtett')}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="inline-flex items-center rounded-lg p-1.5 text-stone-600 hover:bg-stone-100"
                        title={tr('Edit dish', 'Étel szerkesztése')}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        className="inline-flex items-center rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        title={tr('Delete dish', 'Étel törlése')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
