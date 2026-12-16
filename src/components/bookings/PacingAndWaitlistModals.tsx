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
import { useLanguage } from '@/lib/i18n';
import type { SlotAlert } from '@/types/database';

interface PacingSettingsModalProps {
  initialPacing: RestaurantPacingConfig;
  currency?: string;
  onSaved: (pacing: RestaurantPacingConfig) => void;
  onClose: () => void;
}

export function PacingSettingsModal({
  initialPacing,
  currency = 'HUF',
  onSaved,
  onClose,
}: PacingSettingsModalProps) {
  const { tr } = useLanguage();
  const currencySymbol = getCurrencySymbol(currency);
  const [maxGuestsPerSlot, setMaxGuestsPerSlot] = useState(initialPacing.maxGuestsPerSlot);
  const [minPartySize, setMinPartySize] = useState(initialPacing.minPartySize);
  const [maxPartySize, setMaxPartySize] = useState(initialPacing.maxPartySize);
  const [autoAssignTable, setAutoAssignTable] = useState(initialPacing.autoAssignTable);
  const [depositEnabled, setDepositEnabled] = useState(initialPacing.depositEnabled);
  const [depositMinGuests, setDepositMinGuests] = useState(initialPacing.depositMinGuests || 4);
  const [depositAmount, setDepositAmount] = useState(
    String(initialPacing.depositAmount > 0 ? initialPacing.depositAmount : 2500)
  );
  const [depositPerGuest, setDepositPerGuest] = useState(initialPacing.depositPerGuest);
  const [depositCutoffHours, setDepositCutoffHours] = useState(
    initialPacing.depositCutoffHours ?? 24
  );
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
          booking_deposit_cutoff_hours: Math.max(0, Number(depositCutoffHours) || 24),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        pacing?: RestaurantPacingConfig;
        error?: string;
      };
      if (!res.ok || !data.pacing) {
        setError(data.error || tr('Could not save pacing settings.', 'Nem sikerült menteni a kapacitási beállításokat.'));
        return;
      }
      onSaved(data.pacing);
      onClose();
    } catch {
      setError(tr('Network error saving settings.', 'Hálózati hiba a beállítások mentésekor.'));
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
              {tr('AVAILABILITY SETTINGS', 'ELÉRHETŐSÉGI BEÁLLÍTÁSOK')}
            </BrushBadge>
            <h3
              id="pacing-title"
              className="mt-2 font-display text-xl font-black uppercase text-[#18181B]"
            >
              {tr('Pacing & Smart Auto-Assign', 'Ütemezés és intelligens asztalkiosztás')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-200"
            aria-label={tr('Close pacing modal', 'Ütemezési ablak bezárása')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
              {tr('Max Guests per 30-Min Interval', 'Max. vendégszám 30 perces idősávonként')}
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
              {tr(
                'Once a time slot reaches this limit, guests automatically see "Slot Full — Notify Me".',
                'Amint egy idősáv eléri ezt a határt, a vendégek automatikusan az „Idősáv betelt — Értesíts” gombot látják.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                {tr('Min Party Size', 'Min. létszám')}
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
                {tr('Max Party Size', 'Max. létszám')}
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
                {tr('Smart Auto-Assign Floor Table', 'Intelligens automatikus asztalkiosztás')}
              </span>
              <p className="mt-0.5 text-stone-600">
                {tr(
                  'Automatically matches each new online booking to the smallest available table on your floor plan that fits the party size.',
                  'Automatikusan az alaprajz legkisebb szabad, létszámnak megfelelő asztalához rendeli az új online foglalásokat.'
                )}
              </p>
            </div>
          </label>

          {/* Large-Group Reservation Deposit */}
          <div className="rounded-2xl border border-stone-200 bg-white p-3.5 space-y-3">
            <ActionTooltip
              text={tr(
                'Requires guests to pay an advance deposit via Stripe (credited to their bill) when booking large tables.',
                'Nagyobb asztalok foglalásakor Stripe-on keresztül előleg fizetését kéri a vendégektől (amely levonódik a végszámlából).'
              )}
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
                    {tr('Large-Group Reservation Deposit', 'Nagy létszámú foglalási előleg')}
                  </span>
                  <p className="mt-0.5 text-stone-500">
                    {tr(
                      'OFF by default. Collect a Stripe deposit on large bookings; credited to the final bill upon arrival.',
                      'Alapértelmezés szerint KI. Nagyobb foglalásoknál Stripe előleget kér, amely érkezéskor jóváíródik a végszámlában.'
                    )}
                  </p>
                </div>
              </label>
            </ActionTooltip>

            {depositEnabled && (
              <div className="space-y-2.5 border-t border-stone-100 pt-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-stone-600">
                      {tr('Minimum Guests', 'Minimum létszám (fő)')}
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
                      {tr('Deposit Amount', 'Előleg összege')} ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value)}
                      className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-stone-600">
                    {tr('Pricing Type', 'Számítási mód')}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-stone-100 p-1">
                    <button
                      type="button"
                      onClick={() => setDepositPerGuest(true)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                        depositPerGuest
                          ? 'bg-[#EA580C] text-white shadow-xs'
                          : 'text-stone-600 hover:text-[#18181B]'
                      }`}
                    >
                      {tr('Per Person', 'Főnként')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDepositPerGuest(false)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                        !depositPerGuest
                          ? 'bg-[#EA580C] text-white shadow-xs'
                          : 'text-stone-600 hover:text-[#18181B]'
                      }`}
                    >
                      {tr('Flat per Group / Table', 'Fix összeg / Asztal')}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-stone-600">
                    {tr('Free Cancellation Cutoff (Hours)', 'Ingyenes lemondási határidő (óra)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={168}
                    value={depositCutoffHours}
                    onChange={(e) =>
                      setDepositCutoffHours(Math.max(0, Math.min(168, Number(e.target.value) || 0)))
                    }
                    className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                  />
                </div>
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
              {tr('Cancel', 'Mégse')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#EA580C] px-5 py-2.5 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] disabled:opacity-50 transition"
            >
              {saving ? tr('Saving...', 'Mentés...') : tr('Save Rules', 'Szabályok mentése')}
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
  const { tr } = useLanguage();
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
              ? tr(
                  `Sent Table Ready email to ${alert.guest_name} (${alert.guest_email}).`,
                  `Asztal kész e-mail elküldve: ${alert.guest_name} (${alert.guest_email}).`
                )
              : tr(
                  `Marked ${alert.guest_name} as Notified (check Resend key/sender for live email delivery).`,
                  `${alert.guest_name} értesítettként megjelölve (ellenőrizd a Resend kulcsot/feladót az élő küldéshez).`
                )
            : tr(
                `Dismissed waitlist entry for ${alert.guest_name}.`,
                `${alert.guest_name} várólistás bejegyzése elutasítva.`
              )
        );
      } else {
        setStatusMsg(data.error || tr('Failed to update alert.', 'Nem sikerült frissíteni az értesítést.'));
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
              {tr('WAITLIST & NOTIFY ME QUEUE', 'VÁRÓLISTA ÉS ÉRTESÍTÉSI SOR')}
            </BrushBadge>
            <h3
              id="waitlist-title"
              className="mt-2 font-display text-xl font-black uppercase text-[#18181B]"
            >
              {tr('Waiting Guests', 'Várakozó vendégek')} ({alerts.filter((a) => a.status === 'waiting').length} {tr('waiting', 'várakozik')})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-200"
            aria-label={tr('Close waitlist queue', 'Várólista bezárása')}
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
              {tr(
                'No guests waiting on full slots right now. When a time slot fills up, guests can request instant email alerts.',
                'Jelenleg nincs várakozó vendég betelt idősávokra. Ha egy idősáv betelik, a vendégek azonnali e-mail értesítést kérhetnek.'
              )}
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
                      {alert.party_size}{tr('G', ' fő')}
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
                      {alert.status === 'waiting'
                        ? tr('waiting', 'várakozik')
                        : alert.status === 'notified'
                          ? tr('notified', 'értesítve')
                          : tr('cancelled', 'törölve')}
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
                      {tr('Notify Ready', 'Értesítés küldése')}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === alert.id}
                      onClick={() => void handleAction(alert, 'cancel')}
                      aria-label={tr(`Dismiss ${alert.guest_name}`, `${alert.guest_name} elutasítása`)}
                      className="rounded-xl border border-stone-200 p-2 text-stone-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    {alert.status === 'notified'
                      ? tr('Alert Sent', 'Értesítés elküldve')
                      : tr('Cancelled', 'Törölve')}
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
