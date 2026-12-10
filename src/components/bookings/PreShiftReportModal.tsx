'use client';

import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Cake,
  CheckSquare,
  Crown,
  Printer,
  Square,
  Sun,
  Sunset,
  Users,
  X,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { formatBookingShortDate, getTodayIsoDate } from '@/lib/bookings';
import { useLanguage } from '@/lib/i18n';
import type { Booking, Customer, Restaurant } from '@/types/database';

interface PreShiftReportModalProps {
  restaurant: Pick<Restaurant, 'name' | 'business_category'>;
  bookings: Booking[];
  customers?: Pick<Customer, 'full_name' | 'email' | 'phone' | 'birth_month' | 'birth_day'>[];
  onClose: () => void;
}

function isBirthdaySoon(month: number, day: number): boolean {
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentDay = now.getDate();
  if (month === currentMonth && Math.abs(day - currentDay) <= 7) return true;
  return false;
}

export function PreShiftReportModal({
  restaurant,
  bookings,
  customers = [],
  onClose,
}: PreShiftReportModalProps) {
  const { tr } = useLanguage();
  const todayIso = getTodayIsoDate();
  const [checkedNoteIds, setCheckedNoteIds] = useState<Record<string, boolean>>({});

  const summary = useMemo(() => {
    const todays = bookings.filter(
      (b) => b.booking_date === todayIso && b.status !== 'cancelled' && b.status !== 'no_show'
    );

    const morningLunch = todays.filter((b) => {
      const hour = Number(b.time_slot.split(':')[0]);
      return !Number.isNaN(hour) && hour < 15;
    });
    const afternoonDinner = todays.filter((b) => {
      const hour = Number(b.time_slot.split(':')[0]);
      return Number.isNaN(hour) || hour >= 15;
    });

    const totalCovers = todays.reduce((acc, b) => acc + (b.party_size || 1), 0);
    const lunchCovers = morningLunch.reduce((acc, b) => acc + (b.party_size || 1), 0);
    const dinnerCovers = afternoonDinner.reduce((acc, b) => acc + (b.party_size || 1), 0);

    // Match VIPs & Birthdays
    const customerByEmail = new Map<string, (typeof customers)[number]>();
    for (const c of customers) {
      if (c.email) customerByEmail.set(c.email.toLowerCase(), c);
    }

    const vipAndBirthdayGuests = todays
      .map((b) => {
        const crm = b.guest_email ? customerByEmail.get(b.guest_email.toLowerCase()) : undefined;
        const hasUpcomingBirthday = crm ? isBirthdaySoon(crm.birth_month, crm.birth_day) : false;
        const mentionsBirthday = b.notes.toLowerCase().includes('birthday');
        return {
          booking: b,
          isVip: b.is_vip,
          isBirthday: hasUpcomingBirthday || mentionsBirthday,
          birthdayLabel: crm ? `${crm.birth_month}/${crm.birth_day}` : null,
        };
      })
      .filter((item) => item.isVip || item.isBirthday);

    const notesChecklist = todays.filter((b) => b.notes.trim().length > 0);

    return {
      todaysCount: todays.length,
      totalCovers,
      lunchCount: morningLunch.length,
      lunchCovers,
      dinnerCount: afternoonDinner.length,
      dinnerCovers,
      vipAndBirthdayGuests,
      notesChecklist,
    };
  }, [bookings, customers, todayIso]);

  function toggleNoteCheck(id: string) {
    setCheckedNoteIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preshift-title"
    >
      <div className="my-6 w-full max-w-3xl rounded-3xl border border-stone-200 bg-[#FAF8F5] shadow-2xl overflow-hidden print:shadow-none print:border-0">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#18181B] px-6 py-5 text-white">
          <div>
            <BrushBadge
              variant="tag"
              brushClassName="text-[#EA580C]"
              className="px-4 py-1"
              contentClassName="text-[10px] font-black uppercase tracking-wider text-white"
            >
              {tr('DAILY PRE-SHIFT BRIEFING', 'NAPI MŰSZAK ELŐTTI ELIGAZÍTÁS')}
            </BrushBadge>
            <h3
              id="preshift-title"
              className="mt-2 font-display text-xl sm:text-2xl font-black uppercase text-white"
            >
              {restaurant.name} · {formatBookingShortDate(todayIso)}
            </h3>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-3.5 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] transition"
            >
              <Printer className="h-3.5 w-3.5" />
              {tr('Print Sheet', 'Lap nyomtatása')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/20 bg-white/10 p-2 text-white hover:bg-white/20"
              aria-label={tr('Close Pre-Shift Report', 'Műszak előtti jelentés bezárása')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-6 space-y-6 print:max-h-none">
          {/* Shift Headcount Strip */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-stone-500">
                <span>{tr('Total Today', 'Mai összesen')}</span>
                <Users className="h-4 w-4 text-[#EA580C]" />
              </div>
              <p className="mt-2 font-display text-2xl font-black text-[#18181B]">
                {summary.todaysCount} {tr('bookings', 'foglalás')}
              </p>
              <p className="text-xs font-bold text-[#EA580C]">
                {summary.totalCovers} {tr('expected guests', 'várható vendég')}
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-stone-500">
                <span>{tr('Morning / Lunch', 'Délelőtt / Ebéd')}</span>
                <Sun className="h-4 w-4 text-[#F59E0B]" />
              </div>
              <p className="mt-2 font-display text-2xl font-black text-[#18181B]">
                {summary.lunchCount} {tr('bookings', 'foglalás')}
              </p>
              <p className="text-xs text-stone-600">
                {summary.lunchCovers} {tr('guests before 15:00', 'vendég 15:00 előtt')}
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-stone-500">
                <span>{tr('Afternoon / Dinner', 'Délután / Vacsora')}</span>
                <Sunset className="h-4 w-4 text-[#18181B]" />
              </div>
              <p className="mt-2 font-display text-2xl font-black text-[#18181B]">
                {summary.dinnerCount} {tr('bookings', 'foglalás')}
              </p>
              <p className="text-xs text-stone-600">
                {summary.dinnerCovers} {tr('guests 15:00+', 'vendég 15:00-tól')}
              </p>
            </div>
          </div>

          {/* VIP & Birthday Alerts */}
          <div className="rounded-2xl border border-[#F59E0B]/50 bg-[#F59E0B]/10 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-[#EA580C]" />
              <h4 className="text-xs font-black uppercase tracking-wider text-[#18181B]">
                {tr('VIP & Birthday Alerts', 'VIP és születésnapi értesítések')} ({summary.vipAndBirthdayGuests.length})
              </h4>
            </div>

            {summary.vipAndBirthdayGuests.length === 0 ? (
              <p className="text-xs text-stone-600">
                {tr('No flagged VIP or birthday visits today yet.', 'Még nincs jelölt VIP vagy születésnapi látogatás mára.')}
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {summary.vipAndBirthdayGuests.map(({ booking, isVip, isBirthday, birthdayLabel }) => (
                  <div
                    key={booking.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#F59E0B]/30 bg-white px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-black text-[#18181B]">{booking.guest_name}</p>
                      <p className="text-[11px] text-stone-500">
                        {booking.time_slot} · {booking.party_size}{tr('G', ' fő')}
                        {booking.service_or_table ? ` · ${booking.service_or_table}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isVip && (
                        <span className="rounded-full bg-[#EA580C] px-2 py-0.5 text-[10px] font-black text-white">
                          VIP
                        </span>
                      )}
                      {isBirthday && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">
                          <Cake className="h-3 w-3 text-[#EA580C]" />
                          {birthdayLabel
                            ? tr(`Bday ${birthdayLabel}`, `Szülinap ${birthdayLabel}`)
                            : tr('Birthday', 'Születésnap')}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Special Notes & Allergies Checklist */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-[#EA580C]" />
              <h4 className="text-xs font-black uppercase tracking-wider text-[#18181B]">
                {tr('Special Notes & Allergies Checklist', 'Különleges kérések és allergia lista')} ({summary.notesChecklist.length})
              </h4>
            </div>

            {summary.notesChecklist.length === 0 ? (
              <p className="text-xs text-stone-500">
                {tr(
                  'No special requests or dietary allergies noted for today.',
                  'Mára nincs különleges kérés vagy ételallergia rögzítve.'
                )}
              </p>
            ) : (
              <div className="space-y-2">
                {summary.notesChecklist.map((b) => {
                  const checked = Boolean(checkedNoteIds[b.id]);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => toggleNoteCheck(b.id)}
                      className={`w-full flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                        checked
                          ? 'border-emerald-200 bg-emerald-50/70 opacity-75'
                          : 'border-stone-200 bg-[#FAF8F5] hover:border-[#EA580C]/40'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                      )}
                      <div className="min-w-0 flex-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`font-black ${checked ? 'line-through text-stone-500' : 'text-[#18181B]'}`}>
                            {b.time_slot} · {b.guest_name}
                          </span>
                          {b.service_or_table && (
                            <span className="rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-bold text-stone-700">
                              {b.service_or_table}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-medium text-stone-700">{b.notes}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
