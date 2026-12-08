'use client';

import { useState } from 'react';
import { BellRing, Check, Send, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import {
  formatBookingShortDate,
  type RestaurantPacingConfig,
} from '@/lib/bookings';
import { getCurrencySymbol } from '@/lib/currency';
import type { SlotAlert } from '@/types/database';

interface PacingSettingsModalProps {
  initialPacing: RestaurantPacingConfig;
  currency?: string;
  onSaved: (pacing: RestaurantPacingConfig) => void;
  onClose: () => void;
}

export function PacingSettingsModal({
  initialPacing,
  currency = 'USD',
  onSaved,
  onClose,
}: PacingSettingsModalProps) {
  const currencySymbol = getCurrencySymbol(currency);
  const [maxGuestsPerSlot, setMaxGuestsPerSlot] = useState(initialPacing.maxGuestsPerSlot);
  const [minPartySize, setMinPartySize] = useState(initialPacing.minPartySize);
  const [maxPartySize, setMaxPartySize] = useState(initialPacing.maxPartySize);
  const [autoAssignTable, setAutoAssignTable] = useState(initialPacing.autoAssignTable);
  const [depositEnabled, setDepositEnabled] = useState(initialPacing.depositEnabled);
  const [depositMinGuests, setDepositMinGuests] = useState(initialPacing.depositMinGuests);
  const [depositAmount, setDepositAmount] = useState(String(initialPacing.depositAmount || 20));
  const [depositPerGuest, setDepositPerGuest] = useState(initialPacing.depositPerGuest);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/admin/bookings/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          booking_max_guests_per_slot: maxGuestsPerSlot,
          booking_min_party_size: minPartySize,
          booking_max_party_size: maxPartySize,
          booking_auto_assign_table: autoAssignTable,
          booking_deposit_enabled: depositEnabled,
          booking_deposit_min_guests: Math.max(1, Number(depositMinGuests) || 4),
          booking_deposit_amount: Math.max(0, Number(depositAmount) || 0),
          booking_deposit_per_guest: depositPerGuest,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        pacing?: RestaurantPacingConfig;
        error?: string;
      };
      if (!res.ok || !data.pacing) {
        setError(data.error || 'Could not save pacing settings.');
        return;
      }
      onSaved(data.pacing);
      onClose();
    } catch {
      setError('Network error saving settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pacing-title"
    >
      <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-[#FAF8F5] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 pb-4">
          <div>
            <BrushBadge
              variant="tag"
              brushClassName="text-[#EA580C]/15"
              className="px-3 py-0.5"
              contentClassName="gap-1 text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
            >
              <SlidersHorizontal className="h-3 w-3" />
              AVAILABILITY SETTINGS
            </BrushBadge>
            <h3
              id="pacing-title"
              className="mt-2 font-display text-xl font-black uppercase text-[#18181B]"
            >
              Pacing &amp; Smart Auto-Assign
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-200"
            aria-label="Close pacing modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
              Max Guests per 30-Min Interval
            </label>
            <input
              type="number"
              min={1}
              max={500}
              required
              value={maxGuestsPerSlot}
              onChange={(e) => setMaxGuestsPerSlot(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-bold text-[#18181B] focus:border-[#EA580C] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-stone-500">
              Once a time slot reaches this limit, guests automatically see &ldquo;Slot Full — Notify Me&rdquo;.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                Min Party Size
              </label>
              <input
                type="number"
                min={1}
                max={50}
                required
                value={minPartySize}
                onChange={(e) => setMinPartySize(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-bold text-[#18181B] focus:border-[#EA580C] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                Max Party Size
              </label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={maxPartySize}
                onChange={(e) => setMaxPartySize(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-bold text-[#18181B] focus:border-[#EA580C] focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-start gap-3 rounded-2xl border border-[#EA580C]/25 bg-white p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={autoAssignTable}
              onChange={(e) => setAutoAssignTable(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#EA580C]"
            />
            <div className="text-xs">
              <span className="inline-flex items-center gap-1 font-black text-[#18181B]">
                <Sparkles className="h-3.5 w-3.5 text-[#EA580C]" />
                Smart Auto-Assign Floor Table
              </span>
              <p className="mt-0.5 text-stone-600">
                Automatically matches each new online booking to the smallest available table on your floor plan that fits the party size.
              </p>
            </div>
          </label>

          {/* No-Show Deposit Protection */}
          <div className="rounded-2xl border border-stone-200 bg-white p-3.5 space-y-3">
            <ActionTooltip
              text="Requires guests to pay an advance deposit (credited to their bill) when booking large tables."
              className="w-full"
            >
              <label className="flex w-full items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={depositEnabled}
                  onChange={(e) => setDepositEnabled(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#EA580C]"
                />
                <div className="text-xs">
                  <span className="inline-flex items-center gap-1 font-black text-[#18181B]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#EA580C]" />
                    No-Show Deposit Protection
                  </span>
                  <p className="mt-0.5 text-stone-500">
                    Collect a booking deposit on larger tables and automatically subtract it from
                    their POS check.
                  </p>
                </div>
              </label>
            </ActionTooltip>

            {depositEnabled && (
              <div className="grid grid-cols-2 gap-2.5 border-t border-stone-100 pt-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-stone-600">
                    Starting From (Guests)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={depositMinGuests}
                    onChange={(e) => setDepositMinGuests(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-stone-600">
                    Deposit ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                  />
                </div>
                <label className="col-span-2 inline-flex cursor-pointer items-center gap-2 text-[11px] font-bold text-stone-700">
                  <input
                    type="checkbox"
                    checked={depositPerGuest}
                    onChange={(e) => setDepositPerGuest(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#EA580C]"
                  />
                  Charge per guest (unchecked = flat rate per booking)
                </label>
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-stone-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#EA580C] px-5 py-2.5 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] disabled:opacity-50 transition"
            >
              {saving ? 'Saving...' : 'Save Rules'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface WaitlistQueueModalProps {
  alerts: SlotAlert[];
  restaurantSlug: string;
  mode: 'admin' | 'staff';
  onAlertUpdated: (alert: SlotAlert) => void;
  onClose: () => void;
}

export function WaitlistQueueModal({
  alerts,
  restaurantSlug,
  mode,
  onAlertUpdated,
  onClose,
}: WaitlistQueueModalProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const endpoint = mode === 'admin' ? '/api/admin/slot-alerts' : '/api/staff/slot-alerts';

  async function handleAction(alert: SlotAlert, action: 'notify_ready' | 'cancel') {
    setBusyId(alert.id);
    setStatusMsg('');
    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug,
          id: alert.id,
          action,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        alert?: SlotAlert;
        emailSent?: boolean;
        error?: string;
      };
      if (res.ok && data.alert) {
        onAlertUpdated(data.alert);
        setStatusMsg(
          action === 'notify_ready'
            ? data.emailSent
              ? `Sent Table Ready email to ${alert.guest_name} (${alert.guest_email}).`
              : `Marked ${alert.guest_name} as Notified (check Resend key/sender for live email delivery).`
            : `Dismissed waitlist entry for ${alert.guest_name}.`
        );
      } else {
        setStatusMsg(data.error || 'Failed to update alert.');
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="waitlist-title"
    >
      <div className="w-full max-w-2xl rounded-3xl border border-stone-200 bg-[#FAF8F5] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 pb-4">
          <div>
            <BrushBadge
              variant="tag"
              brushClassName="text-[#F59E0B]/25"
              className="px-3 py-0.5"
              contentClassName="gap-1 text-[10px] font-black uppercase tracking-wider text-[#92400E]"
            >
              <BellRing className="h-3 w-3 text-[#EA580C]" />
              WAITLIST &amp; NOTIFY ME QUEUE
            </BrushBadge>
            <h3
              id="waitlist-title"
              className="mt-2 font-display text-xl font-black uppercase text-[#18181B]"
            >
              Waiting Guests ({alerts.filter((a) => a.status === 'waiting').length} waiting)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-200"
            aria-label="Close waitlist queue"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {statusMsg && (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
            {statusMsg}
          </div>
        )}

        <div className="mt-4 max-h-96 space-y-2.5 overflow-y-auto pr-1">
          {alerts.length === 0 ? (
            <p className="py-8 text-center text-xs text-stone-500">
              No guests waiting on full slots right now. When a time slot fills up, guests can request instant email alerts.
            </p>
          ) : (
            alerts.map((alert) => (
              <div
                key={alert.id}
                className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-[#18181B]">{alert.guest_name}</span>
                    <span className="rounded-md bg-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#F59E0B]">
                      {formatBookingShortDate(alert.booking_date)} · {alert.time_slot}
                    </span>
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                      {alert.party_size}G
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                        alert.status === 'waiting'
                          ? 'bg-amber-100 text-amber-800'
                          : alert.status === 'notified'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-100 text-stone-500'
                      }`}
                    >
                      {alert.status}
                    </span>
                  </div>
                  <p className="text-stone-500">
                    {alert.guest_email}
                    {alert.guest_phone ? ` · ${alert.guest_phone}` : ''}
                  </p>
                </div>

                {alert.status === 'waiting' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === alert.id}
                      onClick={() => void handleAction(alert, 'notify_ready')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-3.5 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] disabled:opacity-50 transition"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Notify Ready
                    </button>
                    <button
                      type="button"
                      disabled={busyId === alert.id}
                      onClick={() => void handleAction(alert, 'cancel')}
                      aria-label={`Dismiss ${alert.guest_name}`}
                      className="rounded-xl border border-stone-200 p-2 text-stone-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    {alert.status === 'notified' ? 'Alert Sent' : alert.status}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
