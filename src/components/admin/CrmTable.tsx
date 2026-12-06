'use client';

import { useMemo, useState } from 'react';
import { Search, AlertTriangle, Cake, Award, Trash2, Loader2 } from 'lucide-react';
import { formatDateTimeUtc, formatDateUtc } from '@/lib/date';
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

export function CrmTable({ customers, negativeAlerts, onDeleteCustomer }: CrmTableProps) {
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
        setError(data.error || 'Could not delete customer');
        return;
      }
      setConfirmId(null);
      onDeleteCustomer(customerId);
    } catch {
      setError('Network error deleting customer');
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
            Private Negative Feedback Alerts ({negativeAlerts.length})
          </h3>
        </div>

        {negativeAlerts.length === 0 ? (
          <div className="p-5 text-xs text-stone-500">
            No negative (1–3 star) feedback alerts recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {negativeAlerts.map((alert) => (
              <div key={alert.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
                      {alert.rating} / 5 Stars
                    </span>
                    <span className="text-xs font-bold text-stone-900">
                      {alert.customer?.full_name || alert.guest_name || 'Table Guest'}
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
                    {alert.comment || '(No written comment provided)'}
                  </p>
                </div>
                <span className="text-[11px] text-stone-400">
                  {formatDateTimeUtc(alert.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Customer CRM List */}
      <section className="rounded-2xl border border-[#18181B]/10 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-[#18181B]/10 bg-[#FAF8F5] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-black uppercase tracking-tight text-[#18181B]">
            VIP Customer Directory ({filtered.length})
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-stone-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone, email, ref..."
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
                <th className="px-4 py-3 font-semibold">Guest</th>
                <th className="px-4 py-3 font-semibold">Contact</th>
                <th className="px-4 py-3 font-semibold">Birthday</th>
                <th className="px-4 py-3 font-semibold">Visits &amp; Points</th>
                <th className="px-4 py-3 font-semibold">Rewards</th>
                <th className="px-4 py-3 font-semibold">Referral Code</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
                    No customers match your search.
                  </td>
                </tr>
              ) : (
                filtered.map((customer) => (
                  <tr key={customer.id} className="hover:bg-stone-50/60">
                    <td className="px-4 py-3">
                      <div className="font-bold text-stone-900">{customer.full_name}</div>
                      <div className="text-[11px] text-stone-400">
                        Joined {formatDateUtc(customer.created_at)}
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
                        {MONTH_SHORT[customer.birth_month - 1]} {customer.birth_day}
                        {customer.birth_year ? `, ${customer.birth_year}` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="inline-flex items-center gap-1 font-bold text-stone-900">
                        <Award className="h-3.5 w-3.5 text-amber-600" />
                        {customer.loyalty_points} pts
                      </div>
                      <div className="text-[11px] text-stone-500">
                        {customer.visit_count} visit{customer.visit_count === 1 ? '' : 's'}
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
                            {r.code} ({r.status})
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-stone-700">{customer.referral_code}</td>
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
                            Delete
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === customer.id}
                            onClick={() => setConfirmId(null)}
                            className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-600 hover:bg-stone-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmId(customer.id)}
                          className="inline-flex items-center gap-1 rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                          title={`Delete ${customer.email}`}
                          aria-label={`Delete ${customer.email}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
