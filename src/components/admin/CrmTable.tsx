'use client';

import { useMemo, useState } from 'react';
import { Search, AlertTriangle, Cake, Award, Trash2, Loader2 } from 'lucide-react';
import { formatDateTimeUtc, formatDateUtc } from '@/lib/date';
import { useLanguage } from '@/lib/i18n';
import type { Customer, Reward } from '@/types/database';
import type { NegativeFeedbackAlert } from './AnalyticsOverview';

export interface CrmCustomerRow extends Customer {
  rewards: Reward[];
}

interface CrmTableProps {
  customers: CrmCustomerRow[];
  negativeAlerts: NegativeFeedbackAlert[];
  onDeleteCustomer: (customerId: string) => void;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_SHORT_HU = [
  'jan.',
  'febr.',
  'márc.',
  'ápr.',
  'máj.',
  'jún.',
  'júl.',
  'aug.',
  'szept.',
  'okt.',
  'nov.',
  'dec.',
];

export function CrmTable({ customers, negativeAlerts, onDeleteCustomer }: CrmTableProps) {
  const { tr, lang } = useLanguage();
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.full_name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        c.referral_code.toLowerCase().includes(q)
    );
  }, [customers, query]);

  async function handleConfirmDelete(customerId: string) {
    setError(null);
    setDeletingId(customerId);
    try {
      const res = await fetch(`/api/admin/customers?id=${encodeURIComponent(customerId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Could not delete customer', 'Nem sikerült törölni a vendéget'));
        return;
      }
      setConfirmId(null);
      onDeleteCustomer(customerId);
    } catch {
      setError(tr('Network error deleting customer', 'Hálózati hiba a vendég törlésekor'));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Private Negative Feedback Alerts */}
      <section className="rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-stone-200 bg-red-50/70 px-5 py-3.5 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-red-600" />
          <h3 className="text-sm font-bold text-red-950">
            {tr(
              `Private Negative Feedback Alerts (${negativeAlerts.length})`,
              `Privát negatív visszajelzések (${negativeAlerts.length})`
            )}
          </h3>
        </div>

        {negativeAlerts.length === 0 ? (
          <div className="p-5 text-xs text-stone-500">
            {tr(
              'No negative (1–3 star) feedback alerts recorded yet.',
              'Még nem érkezett negatív (1–3 csillagos) visszajelzés.'
            )}
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {negativeAlerts.map((alert) => {
              const parsedAlertDate = new Date(alert.created_at);
              const alertTimestamp =
                lang === 'hu' && !Number.isNaN(parsedAlertDate.getTime())
                  ? new Intl.DateTimeFormat('hu-HU', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'UTC',
                    }).format(parsedAlertDate)
                  : formatDateTimeUtc(alert.created_at);
              return (
                <div key={alert.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
                        {alert.rating} / 5 {tr('Stars', 'Csillag')}
                      </span>
                      <span className="text-xs font-bold text-stone-900">
                        {alert.customer?.full_name ||
                          alert.guest_name ||
                          tr('Table Guest', 'Asztali vendég')}
                      </span>
                      {alert.customer ? (
                        <span className="text-xs text-stone-500">
                          {alert.customer.phone ? `${alert.customer.phone} · ` : ''}
                          {alert.customer.email}
                        </span>
                      ) : (
                        alert.guest_email && (
                          <span className="text-xs text-stone-500">{alert.guest_email}</span>
                        )
                      )}
                    </div>
                    <p className="text-sm text-stone-700">
                      {alert.comment ||
                        tr('(No written comment provided)', '(Nem adott meg írásos megjegyzést)')}
                    </p>
                  </div>
                  <span className="text-[11px] text-stone-400">{alertTimestamp}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Customer CRM List */}
      <section className="rounded-2xl border border-[#18181B]/10 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-[#18181B]/10 bg-[#FAF8F5] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-black uppercase tracking-tight text-[#18181B]">
            {tr(
              `VIP Customer Directory (${filtered.length})`,
              `VIP vendégnyilvántartás (${filtered.length})`
            )}
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-stone-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr(
                'Search name, phone, email, ref...',
                'Keresés név, telefon, e-mail, kód...'
              )}
              className="w-full rounded-xl border border-stone-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-[#EA580C] focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-stone-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">{tr('Guest', 'Vendég')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Contact', 'Elérhetőség')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Birthday', 'Születésnap')}</th>
                <th className="px-4 py-3 font-semibold">
                  {tr('Visits & Points', 'Látogatások és pontok')}
                </th>
                <th className="px-4 py-3 font-semibold">{tr('Rewards', 'Jutalmak')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Referral Code', 'Ajánlókód')}</th>
                <th className="px-4 py-3 font-semibold text-right">{tr('Actions', 'Műveletek')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
                    {tr('No customers match your search.', 'Nincs a keresésnek megfelelő vendég.')}
                  </td>
                </tr>
              ) : (
                filtered.map((customer) => {
                  const parsedJoined = new Date(customer.created_at);
                  const joinedLabel =
                    lang === 'hu' && !Number.isNaN(parsedJoined.getTime())
                      ? new Intl.DateTimeFormat('hu-HU', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          timeZone: 'UTC',
                        }).format(parsedJoined)
                      : formatDateUtc(customer.created_at);
                  return (
                    <tr key={customer.id} className="hover:bg-stone-50/60">
                      <td className="px-4 py-3">
                        <div className="font-bold text-stone-900">{customer.full_name}</div>
                        <div className="text-[11px] text-stone-400">
                          {tr('Joined', 'Csatlakozott:')} {joinedLabel}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-stone-600">
                        <div>{customer.email}</div>
                        {customer.phone && (
                          <div className="text-[11px] text-stone-400">{customer.phone}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-stone-700">
                          <Cake className="h-3.5 w-3.5 text-amber-600" />
                          {lang === 'hu'
                            ? `${customer.birth_year ? `${customer.birth_year}. ` : ''}${MONTH_SHORT_HU[customer.birth_month - 1]} ${customer.birth_day}.`
                            : `${MONTH_SHORT[customer.birth_month - 1]} ${customer.birth_day}${customer.birth_year ? `, ${customer.birth_year}` : ''}`}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1 font-bold text-stone-900">
                          <Award className="h-3.5 w-3.5 text-amber-600" />
                          {customer.loyalty_points} {tr('pts', 'pont')}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {lang === 'hu'
                            ? `${customer.visit_count} látogatás`
                            : `${customer.visit_count} visit${customer.visit_count === 1 ? '' : 's'}`}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {customer.rewards.map((r) => (
                            <span
                              key={r.id}
                              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                r.status === 'active'
                                  ? 'bg-amber-100 text-amber-900'
                                  : r.status === 'redeemed'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-stone-100 text-stone-500'
                              }`}
                            >
                              {r.code} (
                              {r.status === 'active'
                                ? tr('active', 'aktív')
                                : r.status === 'redeemed'
                                  ? tr('redeemed', 'beváltva')
                                  : tr('expired', 'lejárt')}
                              )
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-stone-700">
                        {customer.referral_code}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {confirmId === customer.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingId === customer.id}
                              onClick={() => void handleConfirmDelete(customer.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700 disabled:opacity-50"
                            >
                              {deletingId === customer.id && (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              {tr('Delete', 'Törlés')}
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === customer.id}
                              onClick={() => setConfirmId(null)}
                              className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-600 hover:bg-stone-50"
                            >
                              {tr('Cancel', 'Mégse')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmId(customer.id)}
                            className="inline-flex items-center gap-1 rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                            title={tr(`Delete ${customer.email}`, `${customer.email} törlése`)}
                            aria-label={tr(`Delete ${customer.email}`, `${customer.email} törlése`)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
