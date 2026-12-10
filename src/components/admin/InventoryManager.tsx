'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  ChefHat,
  Edit3,
  Loader2,
  Package,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { formatPrice, getCurrencySymbol } from '@/lib/currency';
import { useLanguage } from '@/lib/i18n';
import type { InventoryItem, InventoryUnit } from '@/types/database';

interface RecipeLineSummary {
  id: string;
  inventory_item_id: string;
  ingredient_name: string;
  unit: InventoryUnit;
  current_stock: number;
  unit_cost: number;
  quantity_required: number;
  line_cost: number;
}

interface MenuCostSummary {
  menu_item_id: string;
  dish_name: string;
  category: string;
  price: number;
  is_available: boolean;
  recipeCost: number;
  foodCostPct: number;
  netDishProfit: number;
  ingredients: RecipeLineSummary[];
}

interface InventoryResponse {
  inventoryTablesAvailable: boolean;
  inventoryItems: InventoryItem[];
  lowStockItems: InventoryItem[];
  menuCostSummaries: MenuCostSummary[];
  error?: string;
}

interface InventoryManagerProps {
  currency: string;
  onMenuSynced?: () => void;
}

const UNITS: InventoryUnit[] = ['kg', 'g', 'L', 'ml', 'pcs'];

function getFoodCostBadge(
  pct: number,
  hasIngredients: boolean,
  tr: (en: string, hu: string) => string
): { label: string; cls: string } {
  if (!hasIngredients) {
    return { label: tr('No Recipe', 'Nincs recept'), cls: 'bg-stone-100 text-stone-500 border-stone-200' };
  }
  if (pct < 30) {
    return {
      label: `${pct.toFixed(1)}% (${tr('High Margin', 'Magas árrés')})`,
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (pct <= 38) {
    return {
      label: `${pct.toFixed(1)}% (${tr('Healthy', 'Egészséges')})`,
      cls: 'bg-amber-50 text-amber-800 border-amber-300',
    };
  }
  return {
    label: `${pct.toFixed(1)}% (${tr('High Cost', 'Magas költség')})`,
    cls: 'bg-red-50 text-red-700 border-red-200',
  };
}

export function InventoryManager({ currency, onMenuSynced }: InventoryManagerProps) {
  const { tr } = useLanguage();
  const currencySymbol = getCurrencySymbol(currency);
  const [loading, setLoading] = useState(true);
  const [tablesAvailable, setTablesAvailable] = useState(true);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [lowStockItems, setLowStockItems] = useState<InventoryItem[]>([]);
  const [menuCostSummaries, setMenuCostSummaries] = useState<MenuCostSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Add/Edit Ingredient Modal
  const [ingModalOpen, setIngModalOpen] = useState(false);
  const [editingIng, setEditingIng] = useState<InventoryItem | null>(null);
  const [iName, setIName] = useState('');
  const [iUnit, setIUnit] = useState<InventoryUnit>('kg');
  const [iStock, setIStock] = useState('');
  const [iMinAlert, setIMinAlert] = useState('5');
  const [iCost, setICost] = useState('');
  const [iSupplier, setISupplier] = useState('');

  // Quick Restock Modal
  const [restockTarget, setRestockTarget] = useState<InventoryItem | null>(null);
  const [restockQty, setRestockQty] = useState('10');
  const [restockCost, setRestockCost] = useState('');

  // Recipe & Margin Builder Modal
  const [recipeDish, setRecipeDish] = useState<MenuCostSummary | null>(null);
  const [draftLines, setDraftLines] = useState<{ inventory_item_id: string; quantity_required: string }[]>([]);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/inventory', { cache: 'no-store' });
      const json = (await res.json().catch(() => ({}))) as InventoryResponse;
      if (!res.ok) {
        setErrorMsg(json.error || tr('Could not load inventory', 'Nem sikerült betölteni a készletet'));
        return;
      }
      setTablesAvailable(json.inventoryTablesAvailable);
      setInventoryItems(json.inventoryItems ?? []);
      setLowStockItems(json.lowStockItems ?? []);
      setMenuCostSummaries(json.menuCostSummaries ?? []);
    } catch {
      setErrorMsg(tr('Network error loading inventory data', 'Hálózati hiba a készletadatok betöltésekor'));
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadInventory();
    });
    return () => {
      active = false;
    };
  }, [loadInventory]);

  const invById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of inventoryItems) map.set(item.id, item);
    return map;
  }, [inventoryItems]);

  const filteredIngredients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return inventoryItems;
    return inventoryItems.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.supplier_name.toLowerCase().includes(q) ||
        i.unit.toLowerCase().includes(q)
    );
  }, [inventoryItems, searchQuery]);

  function openAddIngredient() {
    setEditingIng(null);
    setIName('');
    setIUnit('kg');
    setIStock('10');
    setIMinAlert('5');
    setICost('');
    setISupplier('');
    setIngModalOpen(true);
  }

  function openEditIngredient(item: InventoryItem) {
    setEditingIng(item);
    setIName(item.name);
    setIUnit(item.unit);
    setIStock(String(item.current_stock));
    setIMinAlert(String(item.min_stock_alert));
    setICost(String(item.unit_cost));
    setISupplier(item.supplier_name || '');
    setIngModalOpen(true);
  }

  function openQuickRestock(item: InventoryItem) {
    setRestockTarget(item);
    setRestockQty('10');
    setRestockCost(String(item.unit_cost));
  }

  function openRecipeBuilder(dish: MenuCostSummary) {
    setRecipeDish(dish);
    if (dish.ingredients.length > 0) {
      setDraftLines(
        dish.ingredients.map((ing) => ({
          inventory_item_id: ing.inventory_item_id,
          quantity_required: String(ing.quantity_required),
        }))
      );
    } else if (inventoryItems.length > 0) {
      setDraftLines([{ inventory_item_id: inventoryItems[0].id, quantity_required: '0.2' }]);
    } else {
      setDraftLines([]);
    }
  }

  async function handleSaveIngredient(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const payload = editingIng
        ? {
            entity: 'ingredient' as const,
            id: editingIng.id,
            name: iName,
            unit: iUnit,
            current_stock: Number(iStock || 0),
            min_stock_alert: Number(iMinAlert || 0),
            unit_cost: Number(iCost || 0),
            supplier_name: iSupplier,
          }
        : {
            entity: 'ingredient' as const,
            name: iName,
            unit: iUnit,
            current_stock: Number(iStock || 0),
            min_stock_alert: Number(iMinAlert || 0),
            unit_cost: Number(iCost || 0),
            supplier_name: iSupplier,
          };

      const res = await fetch('/api/admin/inventory', {
        method: editingIng ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        enabledDishNames?: string[];
      };
      if (!res.ok) {
        setErrorMsg(json.error || tr('Could not save ingredient', 'Nem sikerült menteni az alapanyagot'));
        return;
      }

      const reEnabledMsg =
        json.enabledDishNames && json.enabledDishNames.length > 0
          ? ` — ${tr('Auto-restored dishes:', 'Automatikusan visszaállított ételek:')} ${json.enabledDishNames.join(', ')}`
          : '';
      setStatusMsg(
        `${editingIng ? tr('Updated', 'Frissítve:') : tr('Added', 'Hozzáadva:')} ${iName}${reEnabledMsg}`
      );
      setIngModalOpen(false);
      await loadInventory();
      onMenuSynced?.();
    } catch {
      setErrorMsg(tr('Network error saving ingredient', 'Hálózati hiba az alapanyag mentésekor'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRestockSubmit(e: FormEvent) {
    e.preventDefault();
    if (!restockTarget) return;
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const res = await fetch('/api/admin/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'restock',
          inventory_item_id: restockTarget.id,
          add_quantity: Number(restockQty || 0),
          unit_cost: restockCost.trim() ? Number(restockCost) : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        enabledDishNames?: string[];
      };
      if (!res.ok) {
        setErrorMsg(json.error || tr('Restock failed', 'A készletfeltöltés sikertelen'));
        return;
      }

      const restored =
        json.enabledDishNames && json.enabledDishNames.length > 0
          ? ` • ${tr('Re-enabled menu items:', 'Újraaktivált étlap tételek:')} ${json.enabledDishNames.join(', ')}`
          : '';
      setStatusMsg(
        tr(
          `Added +${restockQty} ${restockTarget.unit} to ${restockTarget.name}${restored}`,
          `Hozzáadva +${restockQty} ${restockTarget.unit} (${restockTarget.name})${restored}`
        )
      );
      setRestockTarget(null);
      await loadInventory();
      onMenuSynced?.();
    } catch {
      setErrorMsg(tr('Network error restocking ingredient', 'Hálózati hiba az alapanyag feltöltésekor'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveRecipe(e: FormEvent) {
    e.preventDefault();
    if (!recipeDish) return;
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      // Deduplicate by inventory_item_id keeping latest quantity
      const uniqueMap = new Map<string, number>();
      for (const row of draftLines) {
        const qty = Number(row.quantity_required || 0);
        if (row.inventory_item_id && qty > 0) {
          uniqueMap.set(row.inventory_item_id, qty);
        }
      }
      const items = Array.from(uniqueMap.entries()).map(([inventory_item_id, quantity_required]) => ({
        inventory_item_id,
        quantity_required,
      }));

      const res = await fetch('/api/admin/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'recipe',
          menu_item_id: recipeDish.menu_item_id,
          items,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        disabledDishNames?: string[];
        enabledDishNames?: string[];
      };
      if (!res.ok) {
        setErrorMsg(json.error || tr('Could not save recipe', 'Nem sikerült menteni a receptet'));
        return;
      }

      setStatusMsg(tr(`Saved recipe for ${recipeDish.dish_name}`, `Recept mentve: ${recipeDish.dish_name}`));
      setRecipeDish(null);
      await loadInventory();
      onMenuSynced?.();
    } catch {
      setErrorMsg(tr('Network error saving recipe', 'Hálózati hiba a recept mentésekor'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteIngredient(id: string) {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/inventory?entity=ingredient&id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(json.error || tr('Could not delete ingredient', 'Nem sikerült törölni az alapanyagot'));
        return;
      }
      await loadInventory();
    } catch {
      setErrorMsg(tr('Network error deleting ingredient', 'Hálózati hiba az alapanyag törlésekor'));
    }
  }

  // Live Recipe Cost Preview inside Recipe Builder Modal
  const liveRecipeCost = useMemo(() => {
    let total = 0;
    for (const row of draftLines) {
      const inv = invById.get(row.inventory_item_id);
      const qty = Number(row.quantity_required || 0);
      if (inv && qty > 0) {
        total += inv.unit_cost * qty;
      }
    }
    return Math.round(total * 100) / 100;
  }, [draftLines, invById]);

  const liveFoodCostPct = useMemo(() => {
    if (!recipeDish || recipeDish.price <= 0) return 0;
    return Math.round((liveRecipeCost / recipeDish.price) * 1000) / 10;
  }, [liveRecipeCost, recipeDish]);

  return (
    <div className="space-y-6">
      {!tablesAvailable && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
          {tr('Inventory tables', 'A készletkezelő táblák')} (<code>inventory_items</code>,{' '}
          <code>menu_item_recipes</code>){' '}
          {tr('are not migrated yet. Run', 'még nincsenek migrálva. Futtasd a')}{' '}
          <code>supabase/migrations/add_inventory_finance_zreport.sql</code>{' '}
          {tr('in Supabase.', 'fájlt a Supabase-ben.')}
        </div>
      )}

      {/* Low Stock Alert Banner */}
      {lowStockItems.length > 0 && (
        <div className="rounded-3xl border border-red-200 bg-gradient-to-r from-red-50 to-orange-50 p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-600 text-white">
                <AlertTriangle className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-black uppercase tracking-tight text-red-900">
                  {tr(
                    `Low Stock Alert (${lowStockItems.length} Ingredients Below Minimum)`,
                    `Alacsony készletszint (${lowStockItems.length} alapanyag a minimum alatt)`
                  )}
                </h3>
                <p className="text-xs text-red-700">
                  {tr(
                    'Dishes using out-of-stock ingredients automatically hide from POS & QR menus. Click Restock to restore availability instantly.',
                    'A kifogyott alapanyagokat használó ételek automatikusan elrejtésre kerülnek a kasszából és a QR-étlapról. Kattints a Feltöltés gombra az azonnali visszaállításhoz.'
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {lowStockItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-white px-3 py-2 text-xs shadow-2xs"
              >
                <div>
                  <p className="font-black text-[#18181B]">{item.name}</p>
                  <p className="font-mono text-[11px] font-bold text-red-600">
                    {item.current_stock} {item.unit} {tr('left', 'maradt')} ({tr('min', 'min.')} {item.min_stock_alert})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openQuickRestock(item)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#EA580C] px-2.5 py-1.5 text-[11px] font-black text-white hover:bg-[#C2410C] transition"
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  {tr('+ Quick Restock', '+ Gyors feltöltés')}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-bold underline">
            {tr('Dismiss', 'Bezárás')}
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="font-bold underline">
            {tr('Dismiss', 'Bezárás')}
          </button>
        </div>
      )}

      {/* Raw Ingredients Header + Table */}
      <div className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 bg-[#FAF8F5] px-5 py-4">
          <div>
            <BrushBadge
              variant="tag"
              brushClassName="text-[#EA580C]/15"
              className="px-3 py-0.5"
              contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
            >
              {tr('RAW INGREDIENTS & STOCK', 'ALAPANYAGOK ÉS RAKTÁRKÉSZLET')}
            </BrushBadge>
            <h3 className="mt-1 text-base font-black uppercase tracking-tight text-[#18181B]">
              {tr('Inventory Stockroom', 'Raktárkészlet')} ({inventoryItems.length} {tr('items', 'tétel')})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr('Filter ingredient or supplier...', 'Alapanyag vagy beszállító szűrése...')}
                className="w-full rounded-xl border border-stone-200 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-[#EA580C]"
              />
            </div>
            <button
              type="button"
              onClick={openAddIngredient}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#EA580C] px-4 py-2 text-xs font-black uppercase tracking-wide text-white shadow-xs hover:bg-[#C2410C] transition"
            >
              <Plus className="h-4 w-4" />
              {tr('Add Ingredient', 'Alapanyag hozzáadása')}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#EA580C]" />
            {tr('Loading stockroom & recipe costs...', 'Raktárkészlet és receptköltségek betöltése...')}
          </div>
        ) : filteredIngredients.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <Package className="mb-2 h-9 w-9 text-[#EA580C]/60" />
            <p className="text-sm font-black text-[#18181B]">
              {tr('No Raw Ingredients Added Yet', 'Még nincs hozzáadott alapanyag')}
            </p>
            <p className="mt-1 max-w-md text-xs text-stone-500">
              {tr(
                'Add ingredients like Flour, Mozzarella, Espresso Beans, or Takeaway Boxes to enable live recipe costing and automatic POS stock deduction.',
                'Adj hozzá alapanyagokat (pl. Liszt, Mozzarella, Kávébab vagy Elviteles doboz) az élő receptköltség-számításhoz és az automatikus kasszás készletlevonáshoz.'
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-100 bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-black">{tr('Ingredient', 'Alapanyag')}</th>
                  <th className="px-4 py-3 font-black">{tr('Unit', 'Egység')}</th>
                  <th className="px-4 py-3 font-black">{tr('Current Stock', 'Jelenlegi készlet')}</th>
                  <th className="px-4 py-3 font-black">{tr('Min Alert', 'Min. riasztás')}</th>
                  <th className="px-4 py-3 font-black">{tr('Unit Cost', 'Egységár')}</th>
                  <th className="px-4 py-3 font-black">{tr('Supplier', 'Beszállító')}</th>
                  <th className="px-4 py-3 font-black text-right">{tr('Actions', 'Műveletek')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredIngredients.map((item) => {
                  const isLow = item.current_stock <= item.min_stock_alert;
                  return (
                    <tr key={item.id} className="hover:bg-[#FAF8F5]/70">
                      <td className="px-4 py-3 font-bold text-[#18181B]">{item.name}</td>
                      <td className="px-4 py-3 font-semibold text-stone-600">{item.unit}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-xs font-black ${
                            isLow
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {item.current_stock} {item.unit}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-stone-500">
                        {item.min_stock_alert} {item.unit}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-[#18181B]">
                        {formatPrice(item.unit_cost, currency)}/{item.unit}
                      </td>
                      <td className="px-4 py-3 text-stone-600">
                        {item.supplier_name || '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <ActionTooltip
                            text={tr(
                              'Logs a quick stock delivery or manual count adjustment for this ingredient.',
                              'Gyors áruátvételt vagy kézi készletmódosítást rögzít ehhez az alapanyaghoz.'
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => openQuickRestock(item)}
                              className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-950 hover:bg-amber-100"
                            >
                              <PackagePlus className="h-3 w-3 text-[#EA580C]" />
                              {tr('+ Restock', '+ Feltöltés')}
                            </button>
                          </ActionTooltip>
                          <ActionTooltip
                            text={tr(
                              'Edit ingredient name, unit, unit cost, or low-stock alert threshold.',
                              'Alapanyag nevének, egységének, egységárának vagy alacsony készletküszöbének szerkesztése.'
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => openEditIngredient(item)}
                              className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100"
                              aria-label={tr(`Edit ${item.name}`, `${item.name} szerkesztése`)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          </ActionTooltip>
                          <ActionTooltip
                            text={tr(
                              'Remove this raw ingredient from your stockroom list.',
                              'Alapanyag eltávolítása a raktárlistáról.'
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => void handleDeleteIngredient(item.id)}
                              className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                              aria-label={tr(`Delete ${item.name}`, `${item.name} törlése`)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </ActionTooltip>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Dish Recipes & Food Cost Margins Table */}
      <div className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs">
        <div className="border-b border-stone-100 bg-[#FAF8F5] px-5 py-4">
          <h3 className="text-base font-black uppercase tracking-tight text-[#18181B]">
            {tr('Dish Recipes & Live Food Cost Margins', 'Ételreceptek és élő nyersanyaghányadok')} ({menuCostSummaries.length} {tr('dishes', 'étel')})
          </h3>
          <p className="text-xs text-stone-500">
            {tr(
              'Attach raw ingredients to each menu dish to calculate per-plate profitability and automatically deduct stock when orders go to the kitchen or settle.',
              'Rendelj alapanyagokat az egyes ételekhez az adagonkénti nyereségesség kiszámításához és a készlet automatikus levonásához.'
            )}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-100 bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-4 py-3 font-black">{tr('Menu Dish', 'Étel')}</th>
                <th className="px-4 py-3 font-black">{tr('Selling Price', 'Eladási ár')}</th>
                <th className="px-4 py-3 font-black">{tr('Recipe Cost', 'Receptköltség')}</th>
                <th className="px-4 py-3 font-black">{tr('Food Cost %', 'Nyersanyag %')}</th>
                <th className="px-4 py-3 font-black">{tr('Net Dish Profit', 'Nettó árrés')}</th>
                <th className="px-4 py-3 font-black">{tr('Stock Status', 'Készletállapot')}</th>
                <th className="px-4 py-3 font-black text-right">{tr('Recipe', 'Recept')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {menuCostSummaries.map((dish) => {
                const badge = getFoodCostBadge(dish.foodCostPct, dish.ingredients.length > 0, tr);
                return (
                  <tr key={dish.menu_item_id} className="hover:bg-[#FAF8F5]/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#18181B]">{dish.dish_name}</p>
                      <p className="text-[11px] text-stone-500">
                        {dish.category}
                        {dish.ingredients.length > 0
                          ? ` • ${dish.ingredients.map((i) => `${i.quantity_required}${i.unit} ${i.ingredient_name}`).join(', ')}`
                          : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#18181B]">
                      {formatPrice(dish.price, currency)}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-stone-700">
                      {formatPrice(dish.recipeCost, currency)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-black ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono font-black text-emerald-700">
                      {formatPrice(dish.netDishProfit, currency)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          dish.is_available
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {dish.is_available ? tr('In Stock', 'Készleten') : tr('Sold Out', 'Elfogyott')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <ActionTooltip
                        text={tr(
                          'Links raw ingredients to this dish to auto-deduct stock and calculate profit per plate.',
                          'Alapanyagokat kapcsol ehhez az ételhez az automatikus készletlevonáshoz és adagonkénti haszonkulcs-számításhoz.'
                        )}
                        placement="left"
                      >
                        <button
                          type="button"
                          onClick={() => openRecipeBuilder(dish)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#18181B] px-3 py-1.5 text-[11px] font-black text-[#F59E0B] hover:bg-stone-800 transition"
                        >
                          <ChefHat className="h-3.5 w-3.5" />
                          {dish.ingredients.length > 0
                            ? tr('Edit Recipe', 'Recept szerkesztése')
                            : tr('Build Recipe', 'Recept összeállítása')}
                        </button>
                      </ActionTooltip>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ADD / EDIT INGREDIENT MODAL */}
      {ingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-lg font-black text-[#18181B]">
                {editingIng
                  ? tr(`Edit ${editingIng.name}`, `${editingIng.name} szerkesztése`)
                  : tr('Add Raw Ingredient', 'Új alapanyag hozzáadása')}
              </h3>
              <button
                type="button"
                onClick={() => setIngModalOpen(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveIngredient} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Ingredient Name *', 'Alapanyag neve *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={iName}
                    onChange={(e) => setIName(e.target.value)}
                    placeholder={tr('Mozzarella, Coffee Beans...', 'Mozzarella, Kávébab...')}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Unit', 'Egység')}
                  </label>
                  <select
                    value={iUnit}
                    onChange={(e) => setIUnit(e.target.value as InventoryUnit)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-sm font-bold outline-none focus:border-[#EA580C]"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u === 'pcs' ? tr('pcs', 'db') : u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Current Stock', 'Jelenlegi készlet')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    required
                    value={iStock}
                    onChange={(e) => setIStock(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Min Alert', 'Min. riasztás')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    required
                    value={iMinAlert}
                    onChange={(e) => setIMinAlert(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Cost', 'Költség')} ({currencySymbol}/{iUnit})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={iCost}
                    onChange={(e) => setICost(e.target.value)}
                    placeholder="12.50"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {tr('Supplier Name', 'Beszállító neve')}
                </label>
                <input
                  type="text"
                  value={iSupplier}
                  onChange={(e) => setISupplier(e.target.value)}
                  placeholder={tr('Metro Wholesale, Local Dairy...', 'Metro Nagyker, Helyi Tejüzem...')}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIngModalOpen(false)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-600"
                >
                  {tr('Cancel', 'Mégse')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#EA580C] px-5 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] disabled:opacity-50"
                >
                  {submitting
                    ? tr('Saving...', 'Mentés...')
                    : editingIng
                      ? tr('Save Ingredient', 'Alapanyag mentése')
                      : tr('Add Ingredient', 'Alapanyag hozzáadása')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUICK RESTOCK MODAL */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
                  {tr('Quick Stock Replenishment', 'Gyors készletfeltöltés')}
                </p>
                <h3 className="text-lg font-black text-[#18181B]">
                  {restockTarget.name} ({restockTarget.current_stock} {restockTarget.unit} {tr('left', 'maradt')})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRestockSubmit} className="mt-4 space-y-3.5">
              <div className="flex flex-wrap gap-1.5">
                {['5', '10', '25', '50'].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setRestockQty(amt)}
                    className="rounded-lg border border-stone-200 bg-[#FAF8F5] px-3 py-1 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
                  >
                    +{amt} {restockTarget.unit}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {tr('Quantity to Add', 'Hozzáadandó mennyiség')} ({restockTarget.unit}) *
                </label>
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-bold outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {tr('Updated Unit Cost', 'Frissített egységár')} ({currencySymbol}/{restockTarget.unit})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={restockCost}
                  onChange={(e) => setRestockCost(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-600"
                >
                  {tr('Cancel', 'Mégse')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#EA580C] px-5 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C]"
                >
                  {submitting ? tr('Updating...', 'Frissítés...') : tr('Confirm Restock', 'Feltöltés megerősítése')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECIPE & MARGIN BUILDER MODAL */}
      {recipeDish && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
                  {tr('Recipe & Margin Builder', 'Recept és haszonkulcs szerkesztő')}
                </p>
                <h3 className="text-lg font-black text-[#18181B]">
                  {recipeDish.dish_name} • {formatPrice(recipeDish.price, currency)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRecipeDish(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {inventoryItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-stone-500">
                {tr(
                  'Add at least one raw ingredient in the Stockroom table first before building dish recipes.',
                  'Először adj hozzá legalább egy alapanyagot a raktárkészlet táblázatban, mielőtt ételreceptet állítasz össze.'
                )}
              </div>
            ) : (
              <form onSubmit={handleSaveRecipe} className="mt-4 space-y-4">
                <div className="space-y-2">
                  {draftLines.map((line, idx) => {
                    const inv = invById.get(line.inventory_item_id);
                    const lineCost =
                      inv && Number(line.quantity_required) > 0
                        ? inv.unit_cost * Number(line.quantity_required)
                        : 0;
                    return (
                      <div
                        key={idx}
                        className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-2.5"
                      >
                        <select
                          value={line.inventory_item_id}
                          onChange={(e) =>
                            setDraftLines((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, inventory_item_id: e.target.value } : r
                              )
                            )
                          }
                          className="flex-1 rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-xs font-bold outline-none"
                        >
                          {inventoryItems.map((invOpt) => (
                            <option key={invOpt.id} value={invOpt.id}>
                              {invOpt.name} ({invOpt.unit})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="0.001"
                          step="0.001"
                          required
                          value={line.quantity_required}
                          onChange={(e) =>
                            setDraftLines((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, quantity_required: e.target.value } : r
                              )
                            )
                          }
                          className="w-24 rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-xs font-bold outline-none"
                          placeholder={tr('Qty', 'Menny.')}
                        />
                        <span className="w-16 text-right font-mono text-[11px] font-bold text-stone-700">
                          {formatPrice(lineCost, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftLines((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() =>
                      setDraftLines((prev) => [
                        ...prev,
                        { inventory_item_id: inventoryItems[0].id, quantity_required: '0.1' },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-black text-[#EA580C] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {tr('Add Ingredient Line', 'Alapanyag sor hozzáadása')}
                  </button>
                </div>

                {/* Live Margin Preview */}
                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-stone-200 bg-[#18181B] p-3.5 text-white text-xs">
                  <div>
                    <span className="text-stone-400">{tr('Ingredient Cost', 'Alapanyagköltség')}</span>
                    <p className="font-mono text-sm font-black">
                      {formatPrice(liveRecipeCost, currency)}
                    </p>
                  </div>
                  <div>
                    <span className="text-stone-400">{tr('Food Cost %', 'Nyersanyag %')}</span>
                    <p
                      className={`font-mono text-sm font-black ${
                        liveFoodCostPct < 30
                          ? 'text-emerald-400'
                          : liveFoodCostPct <= 38
                            ? 'text-[#F59E0B]'
                            : 'text-red-400'
                      }`}
                    >
                      {liveFoodCostPct.toFixed(1)}%
                    </p>
                  </div>
                  <div>
                    <span className="text-stone-400">{tr('Profit / Plate', 'Haszon / adag')}</span>
                    <p className="font-mono text-sm font-black text-emerald-400">
                      {formatPrice(recipeDish.price - liveRecipeCost, currency)}
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setRecipeDish(null)}
                    className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-600"
                  >
                    {tr('Cancel', 'Mégse')}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-5 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {submitting
                      ? tr('Saving...', 'Mentés...')
                      : tr('Save Recipe & Cost', 'Recept és költség mentése')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
