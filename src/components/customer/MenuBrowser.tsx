'use client';

import { useMemo, useState } from 'react';
import { Search, AlertTriangle, Sparkles, UtensilsCrossed } from 'lucide-react';
import { formatPrice } from '@/lib/currency';
import { DishThumbnail } from '@/components/DishThumbnail';
import { useLanguage } from '@/lib/i18n';
import type { MenuItem } from '@/types/database';

interface MenuBrowserProps {
  menuItems: MenuItem[];
  currency: string;
  primaryColor: string;
  onAskAboutDish: (dishName: string) => void;
}

export function MenuBrowser({ menuItems, currency, primaryColor, onAskAboutDish }: MenuBrowserProps) {
  const { tr } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedDietary, setSelectedDietary] = useState<string>('All');

  const categories = useMemo(() => {
    const set = new Set<string>();
    menuItems.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return ['All', ...Array.from(set)];
  }, [menuItems]);

  const dietaryOptions = useMemo(() => {
    const set = new Set<string>();
    menuItems.forEach((item) => {
      item.dietary_tags?.forEach((tag) => set.add(tag));
    });
    return ['All', ...Array.from(set)];
  }, [menuItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (
        selectedDietary !== 'All' &&
        !item.dietary_tags?.some((t) => t.toLowerCase() === selectedDietary.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.ingredients.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [menuItems, searchQuery, selectedCategory, selectedDietary]);

  const groupedByCategory = useMemo(() => {
    const groups = new Map<string, MenuItem[]>();
    filteredItems.forEach((item) => {
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    });
    return Array.from(groups.entries());
  }, [filteredItems]);

  return (
    <div className="space-y-4">
      {/* Search & Filter Controls */}
      <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr('Search dishes, ingredients, or flavors...', 'Keresés ételek, összetevők vagy ízek között...')}
            className="w-full rounded-xl border border-stone-200 bg-stone-50 pl-9 pr-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none"
          />
        </div>

        {/* Category Pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'text-white shadow-xs'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
                style={active ? { backgroundColor: primaryColor } : undefined}
              >
                {cat === 'All' ? tr('All', 'Összes') : cat}
              </button>
            );
          })}
        </div>

        {/* Dietary Filter Chips */}
        {dietaryOptions.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-400 mr-1">
              {tr('Dietary:', 'Étrend:')}
            </span>
            {dietaryOptions.map((tag) => {
              const active = selectedDietary === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedDietary(tag)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition ${
                    active
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  {tag === 'All' ? tr('All', 'Összes') : tag}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Menu List */}
      {groupedByCategory.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
          <UtensilsCrossed className="mx-auto h-8 w-8 text-stone-300" />
          <p className="mt-2 text-sm font-medium text-stone-600">
            {menuItems.length === 0
              ? tr('No menu items have been published yet.', 'Még nem jelentek meg tételek az étlapon.')
              : tr('No dishes match your current filters.', 'Nincs a jelenlegi szűrőknek megfelelő étel.')}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByCategory.map(([category, items]) => (
            <section key={category} className="space-y-2.5">
              <h3 className="px-1 text-sm font-bold uppercase tracking-wider text-stone-500">
                {category}
              </h3>
              <div className="space-y-2.5">
                {items.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs transition hover:border-stone-300 hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h4 className="text-base font-extrabold text-stone-900">{item.name}</h4>
                          <span className="shrink-0 font-mono text-sm font-extrabold text-orange-700 bg-orange-50 px-2.5 py-0.5 rounded-lg">
                            {formatPrice(item.price, currency)}
                          </span>
                        </div>

                        {item.description && (
                          <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">
                            {item.description}
                          </p>
                        )}

                        {item.ingredients && (
                          <p className="mt-1.5 text-xs text-stone-500">
                            <span className="font-semibold text-stone-600">{tr('Ingredients:', 'Összetevők:')}</span>{' '}
                            {item.ingredients}
                          </p>
                        )}
                      </div>

                      <DishThumbnail
                        name={item.name}
                        imageUrl={item.image_url}
                        sizeClass="h-22 w-22 sm:h-24 sm:w-24"
                        roundedClass="rounded-2xl"
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {item.dietary_tags?.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200"
                          >
                            {tag === 'All' ? tr('All', 'Összes') : tag}
                          </span>
                        ))}
                        {item.allergens?.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                            <AlertTriangle className="h-3 w-3" />
                            {tr('Contains:', 'Tartalmaz:')} {item.allergens.join(', ')}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onAskAboutDish(item.name)}
                        className="inline-flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-200 transition"
                      >
                        <Sparkles className="h-3 w-3 text-amber-600" />
                        {tr('Ask AI', 'Kérdezd az AI-t')}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
