'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Banknote,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  History,
  Loader2,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { formatPrice, getCurrencySymbol } from '@/lib/currency';
import { useLanguage } from '@/lib/i18n';
import type {
  StaffMember,
  StaffPayType,
  StaffPayment,
  StaffPaymentMethod,
  StaffPaymentType,
  StaffPayoutFrequency,
  StaffSalaryCalcMode,
  StaffSchedule,
  StaffScheduleStatus,
  StaffWorkLog,
} from '@/types/database';

interface WorkerPayrollSummary {
  staff_id: string;
  scheduledHours: number;
  regularHours: number;
  extraHours: number;
  hoursWorked: number;
  shiftsLogged: number;
  effectiveHourlyRate: number;
  overtimeEarned: number;
  extraMoney: number;
  tipsFromLogs: number;
  bonusPaid: number;
  tipsAndBonuses: number;
  extraPayTotal: number;
  baseEarned: number;
  grossEarned: number;
  advancesPaid: number;
  salariesPaid: number;
  totalPaid: number;
  netBalanceDue: number;
  suggestedInstallment: number;
}

interface PayrollResponse {
  month: string;
  payrollTablesAvailable: boolean;
  scheduleTablesAvailable: boolean;
  members: StaffMember[];
  workLogs: StaffWorkLog[];
  payments: StaffPayment[];
  schedules: StaffSchedule[];
  workerSummaries: WorkerPayrollSummary[];
  totals: {
    activeStaffCount: number;
    totalMonthlyPayrollCost: number;
    totalAdvancesPaid: number;
    totalSalariesPaid: number;
    totalRemainingBalanceDue: number;
    totalOvertimeAndExtra?: number;
  };
  error?: string;
}

interface StaffPayrollManagerProps {
  currency: string;
  restaurantName: string;
  restaurantSlug: string;
}

const ROLE_OPTIONS = [
  'Chef',
  'Sous Chef',
  'Line Cook',
  'Pastry Chef',
  'Prep Cook',
  'Kitchen Porter',
  'Dishwasher',
  'Barista',
  'Waiter / Server',
  'Head Waiter',
  'Runner',
  'Busser',
  'Cashier',
  'Host / Hostess',
  'Shift Supervisor',
  'Cleaner',
  'Delivery Driver',
  'Storekeeper',
  'Manager',
] as const;

const PAYOUT_SHORT_LABELS: Record<StaffPayoutFrequency, string> = {
  monthly: 'Monthly',
  every_10_days: 'Every 10d',
  biweekly: 'Bi-Weekly',
  weekly: 'Weekly',
  daily: 'Daily',
};

const SHIFT_PRESETS = [
  { labelEn: 'Morning 8h', labelHu: 'Reggeli 8ó', start: '08:00', end: '16:00', brk: 0 },
  { labelEn: 'Mid 8h', labelHu: 'Napközi 8ó', start: '10:00', end: '18:00', brk: 0 },
  { labelEn: 'Evening 8h', labelHu: 'Esti 8ó', start: '14:00', end: '22:00', brk: 0 },
  { labelEn: 'Late 8h', labelHu: 'Késői 8ó', start: '16:00', end: '00:00', brk: 0 },
  { labelEn: 'Long 10h', labelHu: 'Hosszú 10ó', start: '09:00', end: '19:00', brk: 0 },
  { labelEn: 'Half 4h', labelHu: 'Fél 4ó', start: '09:00', end: '13:00', brk: 0 },
] as const;

const STATION_OPTIONS = [
  'Main Dining',
  'Kitchen',
  'Coffee & Pastry Bar',
  'Terrace',
  'Cashier / Counter',
  'Prep & Cleaning',
] as const;

function csvEscape(val: string | number): string {
  const s = String(val);
  if (/[,"\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function getMondayOfWeek(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0 Sun .. 6 Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMon);
  return dt.toISOString().slice(0, 10);
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function formatDayColumn(isoDate: string, lang: string): { dow: string; md: string } {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const locale = lang === 'hu' ? 'hu-HU' : 'en-US';
  const dow = dt.toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' });
  const md = dt.toLocaleDateString(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return { dow, md };
}

function calcShiftHours(startTime: string, endTime: string, breakMins: number): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if (
    !Number.isFinite(sh) ||
    !Number.isFinite(sm) ||
    !Number.isFinite(eh) ||
    !Number.isFinite(em)
  ) {
    return 0;
  }
  const start = sh * 60 + sm;
  let end = eh * 60 + em;
  if (end <= start) end += 24 * 60;
  const mins = Math.max(0, end - start - Math.max(0, breakMins));
  return Math.round((mins / 60) * 100) / 100;
}

export function StaffPayrollManager({
  currency,
  restaurantName,
  restaurantSlug,
}: StaffPayrollManagerProps) {
  const { tr, lang } = useLanguage();
  const currencySymbol = getCurrencySymbol(currency);

  function getPayoutFreqLabel(freq: StaffPayoutFrequency): string {
    switch (freq) {
      case 'monthly':
        return tr('Monthly (1×/mo)', 'Havi (1×/hó)');
      case 'every_10_days':
        return tr('Every 10 Days (3×/mo)', '10 naponta (3×/hó)');
      case 'biweekly':
        return tr('Every 2 Weeks', 'Kéthetente');
      case 'weekly':
        return tr('Weekly (~4×/mo)', 'Hetente (~4×/hó)');
      case 'daily':
        return tr('Daily Shift Payout', 'Napi műszak utáni kifizetés');
    }
  }

  function getPayoutShortLabel(freq: StaffPayoutFrequency): string {
    switch (freq) {
      case 'monthly':
        return tr('Monthly', 'Havi');
      case 'every_10_days':
        return tr('Every 10d', '10 naponta');
      case 'biweekly':
        return tr('Bi-Weekly', 'Kétheti');
      case 'weekly':
        return tr('Weekly', 'Heti');
      case 'daily':
        return tr('Daily', 'Napi');
    }
  }

  function getPaymentTypeLabel(type: StaffPaymentType): string {
    switch (type) {
      case 'salary':
        return tr('salary', 'fizetés');
      case 'advance':
        return tr('advance', 'előleg');
      case 'bonus':
        return tr('bonus', 'bónusz');
    }
  }

  function getPaymentMethodLabel(method: StaffPaymentMethod): string {
    return method === 'cash' ? tr('Cash', 'Készpénz') : tr('Bank Transfer', 'Banki átutalás');
  }
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [todayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [viewMode, setViewMode] = useState<'payroll' | 'schedule'>('payroll');
  const [weekStart, setWeekStart] = useState(() =>
    getMondayOfWeek(new Date().toISOString().slice(0, 10))
  );

  const [loading, setLoading] = useState(true);
  const [tablesAvailable, setTablesAvailable] = useState(true);
  const [scheduleTablesAvailable, setScheduleTablesAvailable] = useState(true);
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [workLogs, setWorkLogs] = useState<StaffWorkLog[]>([]);
  const [payments, setPayments] = useState<StaffPayment[]>([]);
  const [schedules, setSchedules] = useState<StaffSchedule[]>([]);
  const [summaries, setSummaries] = useState<WorkerPayrollSummary[]>([]);
  const [totals, setTotals] = useState<PayrollResponse['totals']>({
    activeStaffCount: 0,
    totalMonthlyPayrollCost: 0,
    totalAdvancesPaid: 0,
    totalSalariesPaid: 0,
    totalRemainingBalanceDue: 0,
    totalOvertimeAndExtra: 0,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Add/Edit Worker modal state
  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [wName, setWName] = useState('');
  const [wRole, setWRole] = useState('Waiter / Server');
  const [wPhone, setWPhone] = useState('');
  const [wPayType, setWPayType] = useState<StaffPayType>('monthly');
  const [wPayoutFreq, setWPayoutFreq] = useState<StaffPayoutFrequency>('monthly');
  const [wDefaultMethod, setWDefaultMethod] = useState<StaffPaymentMethod>('cash');
  const [wCalcMode, setWCalcMode] = useState<StaffSalaryCalcMode>('fixed');
  const [wStdDailyHours, setWStdDailyHours] = useState('8');
  const [wMonthDays, setWMonthDays] = useState('26');
  const [wBaseRate, setWBaseRate] = useState('');
  const [wIsActive, setWIsActive] = useState(true);
  const [wNotes, setWNotes] = useState('');

  // Log Shift / Extra Hours & Extra Money modal state
  const [shiftModalMember, setShiftModalMember] = useState<StaffMember | null>(null);
  const [sDate, setSDate] = useState(todayDate);
  const [sHours, setSHours] = useState('8');
  const [sExtraHours, setSExtraHours] = useState('0');
  const [sOtMultiplier, setSOtMultiplier] = useState('1.5');
  const [sShifts, setSShifts] = useState('1');
  const [sTips, setSTips] = useState('0');
  const [sExtraMoney, setSExtraMoney] = useState('0');
  const [sNotes, setSNotes] = useState('');

  // Record Advance / Salary Payment modal state
  const [payModalMember, setPayModalMember] = useState<StaffMember | null>(null);
  const [pDate, setPDate] = useState(todayDate);
  const [pType, setPType] = useState<StaffPaymentType>('advance');
  const [pAmount, setPAmount] = useState('');
  const [pMethod, setPMethod] = useState<StaffPaymentMethod>('cash');
  const [pNotes, setPNotes] = useState('');

  // Schedule Cell Edit modal state
  const [schedModalTarget, setSchedModalTarget] = useState<{
    member: StaffMember;
    date: string;
    existing: StaffSchedule | null;
  } | null>(null);
  const [scStart, setScStart] = useState('09:00');
  const [scEnd, setScEnd] = useState('17:00');
  const [scBreak, setScBreak] = useState('0');
  const [scExtraHours, setScExtraHours] = useState('0');
  const [scOtMult, setScOtMult] = useState('1.5');
  const [scExtraMoney, setScExtraMoney] = useState('0');
  const [scStation, setScStation] = useState('');
  const [scStatus, setScStatus] = useState<StaffScheduleStatus>('scheduled');
  const [scNotes, setScNotes] = useState('');

  // Worker History drawer state
  const [historyMember, setHistoryMember] = useState<StaffMember | null>(null);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(weekStart, i)),
    [weekStart]
  );

  const loadPayroll = useCallback(
    async (month: string, wkStart: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const wkEnd = addDaysIso(wkStart, 6);
        const res = await fetch(
          `/api/admin/payroll?month=${encodeURIComponent(month)}&scheduleStart=${encodeURIComponent(wkStart)}&scheduleEnd=${encodeURIComponent(wkEnd)}`,
          { cache: 'no-store' }
        );
        const json = (await res.json().catch(() => ({}))) as PayrollResponse;
        if (!res.ok) {
          setErrorMsg(json.error || tr('Could not load payroll data', 'Nem sikerült betölteni a bérszámfejtési adatokat'));
          return;
        }
        setTablesAvailable(json.payrollTablesAvailable);
        setScheduleTablesAvailable(json.scheduleTablesAvailable ?? true);
        setMembers(json.members ?? []);
        setWorkLogs(json.workLogs ?? []);
        setPayments(json.payments ?? []);
        setSchedules(json.schedules ?? []);
        setSummaries(json.workerSummaries ?? []);
        setTotals(
          json.totals ?? {
            activeStaffCount: 0,
            totalMonthlyPayrollCost: 0,
            totalAdvancesPaid: 0,
            totalSalariesPaid: 0,
            totalRemainingBalanceDue: 0,
            totalOvertimeAndExtra: 0,
          }
        );
      } catch {
        setErrorMsg(tr('Network error loading staff payroll data', 'Hálózati hiba a bérszámfejtési adatok betöltésekor'));
      } finally {
        setLoading(false);
      }
    },
    [tr]
  );

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadPayroll(selectedMonth, weekStart);
    });
    return () => {
      active = false;
    };
  }, [selectedMonth, weekStart, loadPayroll]);

  const summaryByStaffId = useMemo(() => {
    const map = new Map<string, WorkerPayrollSummary>();
    for (const row of summaries) {
      map.set(row.staff_id, row);
    }
    return map;
  }, [summaries]);

  const scheduleMap = useMemo(() => {
    const map = new Map<string, StaffSchedule>();
    for (const sc of schedules) {
      map.set(`${sc.staff_id}|${sc.shift_date}`, sc);
    }
    return map;
  }, [schedules]);

  const visibleMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (!showInactive && !m.is_active) return false;
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q)
      );
    });
  }, [members, showInactive, searchQuery]);

  function openAddWorkerModal() {
    setEditingMember(null);
    setWName('');
    setWRole(tr('Waiter / Server', 'Felszolgáló'));
    setWPhone('');
    setWPayType('monthly');
    setWPayoutFreq('monthly');
    setWDefaultMethod('cash');
    setWCalcMode('fixed');
    setWStdDailyHours('8');
    setWMonthDays('26');
    setWBaseRate('');
    setWIsActive(true);
    setWNotes('');
    setWorkerModalOpen(true);
  }

  function openEditWorkerModal(member: StaffMember) {
    setEditingMember(member);
    setWName(member.full_name);
    setWRole(member.role);
    setWPhone(member.phone || '');
    setWPayType(member.pay_type);
    setWPayoutFreq(member.payout_frequency ?? 'monthly');
    setWDefaultMethod(member.default_payment_method ?? 'cash');
    setWCalcMode(member.salary_calc_mode ?? 'fixed');
    setWStdDailyHours(String(member.standard_daily_hours ?? 8));
    setWMonthDays(String(member.monthly_working_days ?? 26));
    setWBaseRate(String(member.base_rate));
    setWIsActive(member.is_active);
    setWNotes(member.notes || '');
    setWorkerModalOpen(true);
  }

  function openShiftModal(member: StaffMember, presetMode: 'shift' | 'extra' = 'shift') {
    setShiftModalMember(member);
    setSDate(selectedMonth === todayDate.slice(0, 7) ? todayDate : `${selectedMonth}-01`);
    if (presetMode === 'extra') {
      setSHours('0');
      setSShifts('0');
      setSExtraHours('2');
      setSNotes(tr('Extra overtime / bonus', 'Túlóra / extra bónusz'));
    } else {
      setSHours(String(member.standard_daily_hours ?? 8));
      setSShifts('1');
      setSExtraHours('0');
      setSNotes('');
    }
    setSOtMultiplier('1.5');
    setSTips('0');
    setSExtraMoney('0');
  }

  function openPaymentModal(member: StaffMember, defaultType: StaffPaymentType = 'salary') {
    const summary = summaryByStaffId.get(member.id);
    setPayModalMember(member);
    setPDate(selectedMonth === todayDate.slice(0, 7) ? todayDate : `${selectedMonth}-01`);
    setPType(defaultType);
    const freq = member.payout_frequency ?? 'monthly';
    const suggested =
      defaultType === 'salary' && summary
        ? freq === 'monthly'
          ? summary.netBalanceDue
          : summary.suggestedInstallment
        : 0;
    setPAmount(suggested > 0 ? String(suggested) : '');
    setPMethod(member.default_payment_method ?? 'cash');
    setPNotes(
      defaultType === 'salary' && freq !== 'monthly'
        ? `${getPayoutShortLabel(freq)} ${tr('payout', 'kifizetés')}`
        : ''
    );
  }

  function openScheduleCellModal(member: StaffMember, date: string) {
    const existing = scheduleMap.get(`${member.id}|${date}`) ?? null;
    setSchedModalTarget({ member, date, existing });
    if (existing) {
      setScStart(existing.start_time);
      setScEnd(existing.end_time);
      setScBreak(String(existing.break_minutes));
      setScExtraHours(String(existing.extra_hours || 0));
      setScOtMult(String(existing.overtime_multiplier ?? 1.5));
      setScExtraMoney(String(existing.extra_money || 0));
      setScStation(existing.station || '');
      setScStatus(existing.status);
      setScNotes(existing.notes || '');
    } else {
      setScStart('09:00');
      setScEnd('17:00');
      setScBreak('0');
      setScExtraHours('0');
      setScOtMult('1.5');
      setScExtraMoney('0');
      setScStation(member.role);
      setScStatus('scheduled');
      setScNotes('');
    }
  }

  async function handleSaveWorker(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const common = {
        full_name: wName,
        role: wRole,
        phone: wPhone,
        pay_type: wPayType,
        payout_frequency: wPayoutFreq,
        default_payment_method: wDefaultMethod,
        salary_calc_mode: wPayType === 'hourly' ? ('schedule_hours' as const) : wCalcMode,
        standard_daily_hours: Number(wStdDailyHours || 8),
        monthly_working_days: Number(wMonthDays || 26),
        base_rate: Number(wBaseRate || 0),
        is_active: wIsActive,
        notes: wNotes,
      };

      const payload = editingMember
        ? { entity: 'member' as const, id: editingMember.id, ...common }
        : { entity: 'member' as const, ...common };

      const res = await fetch('/api/admin/payroll', {
        method: editingMember ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || tr('Could not save worker', 'Nem sikerült menteni a munkavállalót'));
        return;
      }

      setStatusMsg(
        editingMember
          ? tr(`Updated ${wName}`, `Frissítve: ${wName}`)
          : tr(`Added ${wName} to roster`, `${wName} hozzáadva a listához`)
      );
      setWorkerModalOpen(false);
      await loadPayroll(selectedMonth, weekStart);
    } catch {
      setErrorMsg(tr('Network error saving staff member', 'Hálózati hiba a munkavállaló mentésekor'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveShift(e: FormEvent) {
    e.preventDefault();
    if (!shiftModalMember) return;
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const res = await fetch('/api/admin/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'work_log',
          staff_id: shiftModalMember.id,
          work_date: sDate,
          hours_worked: Number(sHours || 0),
          extra_hours: Number(sExtraHours || 0),
          overtime_multiplier: Number(sOtMultiplier || 1.5),
          shifts_count: Number(sShifts || 0),
          tips_or_bonus: Number(sTips || 0),
          extra_money: Number(sExtraMoney || 0),
          notes: sNotes,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || tr('Could not save work log / extra entry', 'Nem sikerült menteni a munkaidő-bejegyzést'));
        return;
      }
      setStatusMsg(
        tr(
          `Saved hours & extra pay for ${shiftModalMember.full_name}`,
          `Órák és extra juttatás mentve: ${shiftModalMember.full_name}`
        )
      );
      setShiftModalMember(null);
      await loadPayroll(selectedMonth, weekStart);
    } catch {
      setErrorMsg(tr('Network error logging shift', 'Hálózati hiba a műszak rögzítésekor'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSavePayment(e: FormEvent) {
    e.preventDefault();
    if (!payModalMember) return;
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const res = await fetch('/api/admin/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'payment',
          staff_id: payModalMember.id,
          payment_date: pDate,
          period_month: selectedMonth,
          payment_type: pType,
          amount: Number(pAmount || 0),
          payment_method: pMethod,
          notes: pNotes,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || tr('Could not record payment', 'Nem sikerült rögzíteni a kifizetést'));
        return;
      }
      setStatusMsg(
        tr(
          `Recorded ${pType} of ${formatPrice(Number(pAmount || 0), currency)} (${pMethod.replace('_', ' ')}) for ${payModalMember.full_name}`,
          `Rögzítve (${getPaymentTypeLabel(pType)}): ${formatPrice(Number(pAmount || 0), currency)} (${getPaymentMethodLabel(pMethod)}) — ${payModalMember.full_name}`
        )
      );
      setPayModalMember(null);
      await loadPayroll(selectedMonth, weekStart);
    } catch {
      setErrorMsg(tr('Network error recording payment', 'Hálózati hiba a kifizetés rögzítésekor'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveScheduleCell(e: FormEvent) {
    e.preventDefault();
    if (!schedModalTarget) return;
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const plannedHours =
        scStatus === 'absent' || scStatus === 'day_off'
          ? 0
          : calcShiftHours(scStart, scEnd, Number(scBreak || 0));

      const res = await fetch('/api/admin/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'schedule',
          staff_id: schedModalTarget.member.id,
          shift_date: schedModalTarget.date,
          start_time: scStart,
          end_time: scEnd,
          break_minutes: Number(scBreak || 0),
          planned_hours: plannedHours,
          extra_hours: Number(scExtraHours || 0),
          overtime_multiplier: Number(scOtMult || 1.5),
          extra_money: Number(scExtraMoney || 0),
          station: scStation,
          status: scStatus,
          notes: scNotes,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || tr('Could not save scheduled shift', 'Nem sikerült menteni a beosztott műszakot'));
        return;
      }
      setStatusMsg(
        tr(
          `Saved ${schedModalTarget.date} schedule for ${schedModalTarget.member.full_name} (${plannedHours}h)`,
          `${schedModalTarget.date} beosztás mentve: ${schedModalTarget.member.full_name} (${plannedHours} ó)`
        )
      );
      setSchedModalTarget(null);
      await loadPayroll(selectedMonth, weekStart);
    } catch {
      setErrorMsg(tr('Network error saving scheduled shift', 'Hálózati hiba a beosztott műszak mentésekor'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyPreviousWeek() {
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const prevWeekStart = addDaysIso(weekStart, -7);
      const res = await fetch('/api/admin/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'copy_week',
          source_week_start: prevWeekStart,
          target_week_start: weekStart,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        copiedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(json.error || tr('Could not copy previous week', 'Nem sikerült másolni az előző hetet'));
        return;
      }
      setStatusMsg(
        tr(
          `Copied ${json.copiedCount ?? 0} shifts from previous week`,
          `${json.copiedCount ?? 0} műszak átmásolva az előző hétről`
        )
      );
      await loadPayroll(selectedMonth, weekStart);
    } catch {
      setErrorMsg(tr('Network error copying previous week', 'Hálózati hiba az előző hét másolásakor'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteEntry(
    entity: 'member' | 'work_log' | 'payment' | 'schedule',
    id: string
  ) {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/admin/payroll?entity=${encodeURIComponent(entity)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(json.error || tr('Could not delete record', 'Nem sikerült törölni a bejegyzést'));
        return;
      }
      if (entity === 'member' && historyMember?.id === id) {
        setHistoryMember(null);
      }
      if (entity === 'schedule') {
        setSchedModalTarget(null);
      }
      await loadPayroll(selectedMonth, weekStart);
    } catch {
      setErrorMsg(tr('Network error deleting record', 'Hálózati hiba a bejegyzés törlésekor'));
    }
  }

  function handleExportCsv() {
    const headers = [
      'Month',
      'Worker Name',
      'Role',
      'Status',
      'Pay Type',
      'Salary Mode',
      'Payout Cadence',
      'Default Method',
      'Base Rate',
      'Regular Hours',
      'Extra Hours',
      'Base Earned',
      'Overtime Pay',
      'Extra Money',
      'Tips & Bonuses',
      'Gross Payroll Cost',
      'Advances Paid',
      'Salaries Paid',
      'Net Balance Due',
    ];

    const rows = visibleMembers.map((m) => {
      const s = summaryByStaffId.get(m.id);
      return [
        selectedMonth,
        m.full_name,
        m.role,
        m.is_active ? 'Active' : 'Inactive',
        m.pay_type,
        m.salary_calc_mode ?? 'fixed',
        PAYOUT_SHORT_LABELS[m.payout_frequency ?? 'monthly'],
        m.default_payment_method ?? 'cash',
        m.base_rate.toFixed(2),
        (s?.regularHours ?? 0).toFixed(2),
        (s?.extraHours ?? 0).toFixed(2),
        (s?.baseEarned ?? 0).toFixed(2),
        (s?.overtimeEarned ?? 0).toFixed(2),
        (s?.extraMoney ?? 0).toFixed(2),
        (s?.tipsAndBonuses ?? 0).toFixed(2),
        (s?.grossEarned ?? 0).toFixed(2),
        (s?.advancesPaid ?? 0).toFixed(2),
        (s?.salariesPaid ?? 0).toFixed(2),
        (s?.netBalanceDue ?? 0).toFixed(2),
      ]
        .map(csvEscape)
        .join(',');
    });

    const csvContent = [headers.map(csvEscape).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${restaurantSlug}-payroll-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const historyLogs = useMemo(
    () => (historyMember ? workLogs.filter((l) => l.staff_id === historyMember.id) : []),
    [historyMember, workLogs]
  );
  const historyPayments = useMemo(
    () => (historyMember ? payments.filter((p) => p.staff_id === historyMember.id) : []),
    [historyMember, payments]
  );

  // Worker modal live hourly equivalent helper
  const workerModalHourlyPreview = useMemo(() => {
    const rate = Number(wBaseRate || 0);
    const dailyH = Math.max(1, Number(wStdDailyHours || 8));
    const days = Math.max(1, Number(wMonthDays || 26));
    if (wPayType === 'hourly') return rate;
    if (wPayType === 'daily') return rate / dailyH;
    return rate / (days * dailyH);
  }, [wBaseRate, wStdDailyHours, wMonthDays, wPayType]);

  // Weekly Schedule totals per day column
  const dayColumnHours = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of weekDates) map.set(d, 0);
    for (const m of visibleMembers) {
      for (const d of weekDates) {
        const sc = scheduleMap.get(`${m.id}|${d}`);
        if (sc && (sc.status === 'scheduled' || sc.status === 'completed')) {
          map.set(d, (map.get(d) ?? 0) + sc.planned_hours + (sc.extra_hours ?? 0));
        }
      }
    }
    return map;
  }, [weekDates, visibleMembers, scheduleMap]);

  return (
    <div className="space-y-6">
      {/* Editorial Section Header & View Toggle */}
      <div className="flex flex-col gap-4 rounded-3xl border border-stone-200/80 bg-white p-5 sm:p-6 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <BrushBadge
            variant="tag"
            brushClassName="text-[#EA580C]/15"
            className="px-3.5 py-0.5"
            contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
          >
            {tr('TEAM ROSTER, SCHEDULE & PAYROLL', 'CSAPAT, BEOSZTÁS ÉS BÉRSZÁMFEJTÉS')}
          </BrushBadge>
          <h2 className="font-display text-2xl font-black uppercase tracking-tight text-[#18181B]">
            {tr('Staff, Shifts & Flexible Payroll', 'Személyzet, műszakok és rugalmas bérezés')}
          </h2>
          <p className="text-xs text-stone-500">
            {tr(
              'Plan daily/weekly shift schedules, auto-calculate hour-based or monthly salaries, track',
              'Tervezd meg a napi/heti beosztást, számolj automatikusan órabéres vagy havi fizetéseket, kövesd a'
            )}{' '}
            <strong>{tr('Weekly / 10-Day Cash Payouts', 'heti / 10 napos készpénzes kifizetéseket')}</strong>
            {tr(', overtime & extra bonuses for', ', túlórákat és extra bónuszokat:')}{' '}
            <strong>{restaurantName}</strong> ({currency}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-2xl border border-stone-200 bg-[#FAF8F5] p-1">
            <ActionTooltip
              text={tr(
                'View monthly salary totals, log cash advances, and track remaining balances owed.',
                'Havi bérösszesítők megtekintése, készpénzelőlegek rögzítése és fennmaradó egyenlegek követése.'
              )}
              placement="bottom"
            >
              <button
                type="button"
                onClick={() => setViewMode('payroll')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                  viewMode === 'payroll'
                    ? 'bg-[#18181B] text-[#F59E0B] shadow-xs'
                    : 'text-stone-600 hover:text-[#18181B]'
                }`}
              >
                <Wallet className="h-3.5 w-3.5" />
                {tr('Payroll & Payouts', 'Bérszámfejtés és kifizetések')}
              </button>
            </ActionTooltip>
            <ActionTooltip
              text={tr(
                'Assign daily shifts so hour-based salaries calculate automatically from worked hours.',
                'Napi műszakok kiosztása, hogy az órabéres fizetések automatikusan a ledolgozott órákból számolódjanak.'
              )}
              placement="bottom"
            >
              <button
                type="button"
                onClick={() => setViewMode('schedule')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                  viewMode === 'schedule'
                    ? 'bg-[#EA580C] text-white shadow-xs'
                    : 'text-stone-600 hover:text-[#18181B]'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                {tr('Weekly Schedule', 'Heti beosztás')}
              </button>
            </ActionTooltip>
          </div>

          <label className="inline-flex items-center gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2 text-xs font-bold text-[#18181B]">
            <Calendar className="h-4 w-4 text-[#EA580C]" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent font-bold outline-none"
              aria-label={tr('Payroll month', 'Bérszámfejtési hónap')}
            />
          </label>

          <ActionTooltip
            text={tr(
              "Downloads this month's staff payroll summary and cash payout balances as a CSV file.",
              'Letölti a hónap bérszámfejtési összesítőjét és kifizetési egyenlegeit CSV-fájlként.'
            )}
            placement="bottom"
          >
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={visibleMembers.length === 0}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-black text-[#18181B] shadow-xs transition hover:border-[#EA580C] hover:text-[#EA580C] disabled:opacity-45"
            >
              <Download className="h-4 w-4 text-[#EA580C]" />
              {tr('Export CSV', 'CSV exportálása')}
            </button>
          </ActionTooltip>

          <ActionTooltip
            text={tr(
              'Adds a new employee with their role, salary type, and weekly/10-day/monthly payout cycle.',
              'Új munkatárs felvétele munkakörrel, bérezési típussal és heti/10 napos/havi kifizetési ciklussal.'
            )}
            placement="bottom"
          >
            <button
              type="button"
              onClick={openAddWorkerModal}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#EA580C] px-4 py-2.5 text-xs font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-[#C2410C]"
            >
              <Plus className="h-4 w-4" />
              {tr('Add Worker', 'Munkatárs hozzáadása')}
            </button>
          </ActionTooltip>
        </div>
      </div>

      {(!tablesAvailable || !scheduleTablesAvailable) && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
          {!tablesAvailable
            ? tr(
                'Core Staff & Payroll tables are not migrated yet. Run supabase/migrations/add_staff_payroll.sql and add_staff_schedule_and_payout_cadence.sql in Supabase.',
                'Az alap személyzeti és bérszámfejtési táblák még nincsenek migrálva. Futtasd a supabase/migrations/add_staff_payroll.sql és add_staff_schedule_and_payout_cadence.sql fájlokat a Supabase-ben.'
              )
            : tr(
                'Weekly Schedule & Payout Cadence upgrade migration has not been applied yet. Run supabase/migrations/add_staff_schedule_and_payout_cadence.sql in Supabase.',
                'A heti beosztás és kifizetési ütemezés migrációja még nem lett lefuttatva. Futtasd a supabase/migrations/add_staff_schedule_and_payout_cadence.sql fájlt a Supabase-ben.'
              )}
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

      {/* 4 Top KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Total Active Staff', 'Aktív munkatársak')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF8F5] text-[#EA580C]">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {totals.activeStaffCount}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {members.length} {tr('total on roster', 'összesen a listán')}
          </p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Monthly Payroll Cost', 'Havi bérköltség')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#F59E0B]">
              <Wallet className="h-4 w-4 text-[#EA580C]" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {formatPrice(totals.totalMonthlyPayrollCost, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {tr('Includes', 'Tartalmaz')} {formatPrice(totals.totalOvertimeAndExtra ?? 0, currency)}{' '}
            {tr('OT & extra pay', 'túlórát és extra juttatást')}
          </p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Advances & Payouts', 'Előlegek és kifizetések')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100 text-[#18181B]">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {formatPrice(totals.totalAdvancesPaid + totals.totalSalariesPaid, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {formatPrice(totals.totalAdvancesPaid, currency)} {tr('adv', 'előleg')} •{' '}
            {formatPrice(totals.totalSalariesPaid, currency)} {tr('salary/bonus', 'bér/bónusz')}
          </p>
        </div>

        <div className="rounded-3xl border border-[#EA580C]/25 bg-gradient-to-br from-orange-50/80 to-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#EA580C]">
              {tr('Remaining Balance Due', 'Hátralévő fizetendő')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EA580C] text-white">
              <Receipt className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#EA580C]">
            {formatPrice(totals.totalRemainingBalanceDue, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            {tr('Net payroll remaining for', 'Fennmaradó nettó bér:')}{' '}
            {selectedMonth}
          </p>
        </div>
      </div>

      {/* Shared Search & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-stone-200/80 bg-white px-5 py-3.5 shadow-xs">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr('Search worker name, role, phone...', 'Név, munkakör vagy telefon keresése...')}
            className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] py-2 pl-9 pr-3 text-xs font-medium text-[#18181B] outline-none focus:border-[#EA580C] focus:bg-white"
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-stone-600">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            className="h-4 w-4 rounded accent-[#EA580C]"
          />
          {tr('Show Inactive Workers', 'Inaktív munkatársak megjelenítése')}
        </label>
      </div>

      {/* VIEW 1: PAYROLL & PAYOUTS TABLE */}
      {viewMode === 'payroll' && (
        <div className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs font-semibold text-stone-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#EA580C]" />
              {tr('Loading roster & payroll...', 'Személyzet és bérszámfejtés betöltése...')}
            </div>
          ) : visibleMembers.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <Users className="mb-3 h-10 w-10 text-[#EA580C]/60" />
              <h3 className="text-base font-black text-[#18181B]">
                {tr('No Staff Members Yet', 'Még nincs rögzített munkatárs')}
              </h3>
              <p className="mt-1 max-w-md text-xs text-stone-500">
                {tr('Click', 'Kattints a')}{' '}
                <strong>{tr('Add Worker', 'Munkatárs hozzáadása')}</strong>{' '}
                {tr(
                  'above to register chefs, baristas, waiters, cashiers, and managers with weekly, 10-day, or monthly payout schedules.',
                  'gombra fent a szakácsok, baristák, felszolgálók, pénztárosok és vezetők rögzítéséhez heti, 10 napos vagy havi kifizetési ütemezéssel.'
                )}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-100 bg-[#FAF8F5] text-[11px] uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-4 py-3 font-black">{tr('Worker & Role', 'Munkatárs és munkakör')}</th>
                    <th className="px-4 py-3 font-black">{tr('Rate & Payout Cadence', 'Bér és kifizetési ciklus')}</th>
                    <th className="px-4 py-3 font-black">{tr('Schedule / Hours', 'Beosztás / Órák')}</th>
                    <th className="px-4 py-3 font-black">{tr('Extra Hrs & Money', 'Túlóra és extra bér')}</th>
                    <th className="px-4 py-3 font-black">{tr('Paid So Far', 'Eddig kifizetve')}</th>
                    <th className="px-4 py-3 font-black">{tr('Net Pay Due', 'Fizetendő egyenleg')}</th>
                    <th className="px-4 py-3 font-black text-right">{tr('Quick Actions', 'Gyors műveletek')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {visibleMembers.map((member) => {
                    const s = summaryByStaffId.get(member.id);
                    const netDue = s?.netBalanceDue ?? 0;
                    const freq = member.payout_frequency ?? 'monthly';
                    const calcMode = member.salary_calc_mode ?? 'fixed';
                    const defMethod = member.default_payment_method ?? 'cash';
                    const payUnit =
                      member.pay_type === 'hourly'
                        ? tr('/hr', '/óra')
                        : member.pay_type === 'daily'
                          ? tr('/shift', '/műszak')
                          : tr('/mo', '/hó');

                    return (
                      <tr key={member.id} className="transition hover:bg-[#FAF8F5]/70">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#18181B] text-xs font-black text-[#F59E0B]">
                              {member.full_name.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5 font-black text-[#18181B]">
                                <span>{member.full_name}</span>
                                {!member.is_active && (
                                  <span className="rounded bg-stone-200 px-1.5 py-0.5 text-[9px] font-bold text-stone-600">
                                    {tr('Inactive', 'Inaktív')}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                <span className="rounded-md border border-stone-200 bg-[#FAF8F5] px-1.5 py-0.5 text-[10px] font-bold text-[#18181B]">
                                  {member.role}
                                </span>
                                {member.phone && (
                                  <span className="text-[10px] text-stone-400">{member.phone}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-mono font-bold text-[#18181B]">
                            {formatPrice(member.base_rate, currency)}
                            <span className="text-[10px] font-normal text-stone-500">
                              {payUnit}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <span className="rounded bg-amber-100/90 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                              {getPayoutShortLabel(freq)} •{' '}
                              {defMethod === 'cash' ? tr('Cash', 'Készpénz') : tr('Bank', 'Utalás')}
                            </span>
                            {calcMode === 'schedule_hours' && member.pay_type !== 'hourly' && (
                              <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-[#C2410C]">
                                {tr('Hour-based', 'Óraalapú')}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-stone-700">
                          <div className="font-bold">
                            {(s?.regularHours ?? 0).toFixed(1)}{tr('h', 'ó')}{' '}
                            <span className="text-[11px] font-normal text-stone-500">
                              ({(s?.shiftsLogged ?? 0).toFixed(0)} {tr('shifts', 'műszak')})
                            </span>
                          </div>
                          <div className="text-[11px] text-stone-500">
                            {tr('Base:', 'Alap:')} {formatPrice(s?.baseEarned ?? 0, currency)}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-mono font-bold text-emerald-700">
                            +{formatPrice(s?.extraPayTotal ?? 0, currency)}
                          </div>
                          <div className="text-[10px] text-stone-500">
                            {(s?.extraHours ?? 0) > 0
                              ? `${s?.extraHours.toFixed(1)}${tr('h OT', 'ó túlóra')}`
                              : tr('0h OT', '0ó túlóra')}
                            {(s?.extraMoney ?? 0) > 0
                              ? ` • +${formatPrice(s?.extraMoney ?? 0, currency)} ${tr('extra', 'extra')}`
                              : ''}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 font-mono font-bold text-stone-700">
                          {formatPrice(s?.totalPaid ?? 0, currency)}
                          {(s?.advancesPaid ?? 0) > 0 && (
                            <p className="text-[10px] font-normal text-amber-700">
                              {tr('incl.', 'ebből')} {formatPrice(s?.advancesPaid ?? 0, currency)} {tr('adv', 'előleg')}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-1 font-mono text-xs font-black ${
                              netDue > 0
                                ? 'border border-[#EA580C]/25 bg-orange-50 text-[#EA580C]'
                                : 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {formatPrice(netDue, currency)}
                          </span>
                          {freq !== 'monthly' && (s?.suggestedInstallment ?? 0) > 0 && (
                            <p className="mt-1 text-[10px] font-bold text-stone-500">
                              {getPayoutShortLabel(freq)}:{' '}
                              {formatPrice(s?.suggestedInstallment ?? 0, currency)}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <ActionTooltip
                              text={tr(
                                'Adds overtime hours, bonuses, or extra cash adjustments for this worker.',
                                'Túlórák, bónuszok vagy extra készpénzes kiegészítések hozzáadása.'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => openShiftModal(member, 'extra')}
                                className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-950 transition hover:bg-amber-100"
                              >
                                <Sparkles className="h-3.5 w-3.5 text-[#EA580C]" />
                                {tr('+ Extra Hrs / $', '+ Túlóra / Bónusz')}
                              </button>
                            </ActionTooltip>

                            <ActionTooltip
                              text={tr(
                                "Records completed work hours or an extra shift directly on this worker's ledger.",
                                'Teljesített munkaórák vagy plusz műszak rögzítése a munkatárs naplójába.'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => openShiftModal(member, 'shift')}
                                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#18181B] transition hover:border-[#EA580C] hover:text-[#EA580C]"
                              >
                                <Clock className="h-3.5 w-3.5 text-[#EA580C]" />
                                {tr('+ Log Shift', '+ Műszak')}
                              </button>
                            </ActionTooltip>

                            <ActionTooltip
                              text={tr(
                                'Logs a cash salary payment or mid-period advance given to this worker.',
                                'Készpénzes bérkifizetés vagy időközi előleg rögzítése.'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => openPaymentModal(member, 'salary')}
                                className="inline-flex items-center gap-1 rounded-xl bg-[#EA580C] px-2.5 py-1.5 text-[11px] font-black text-white transition hover:bg-[#C2410C]"
                              >
                                <Banknote className="h-3.5 w-3.5" />
                                {tr('+ Pay / Adv', '+ Kifizetés / Előleg')}
                              </button>
                            </ActionTooltip>

                            <ActionTooltip
                              text={tr(
                                'Opens the complete history of shifts, bonuses, and cash payouts for this worker.',
                                'Megnyitja a munkatárs műszakjainak, bónuszainak és kifizetéseinek teljes kimutatását.'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => setHistoryMember(member)}
                                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-[#FAF8F5] px-2.5 py-1.5 text-[11px] font-bold text-stone-700 transition hover:bg-stone-100"
                              >
                                <History className="h-3.5 w-3.5" />
                                {tr('Statement', 'Kimutatás')}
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
      )}

      {/* VIEW 2: WEEKLY SCHEDULE & HOUR-BASED SALARY PLANNER */}
      {viewMode === 'schedule' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-stone-200/80 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setWeekStart(addDaysIso(weekStart, -7))}
                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
              >
                <ChevronLeft className="h-4 w-4" />
                {tr('Prev Week', 'Előző hét')}
              </button>
              <button
                type="button"
                onClick={() => setWeekStart(getMondayOfWeek(todayDate))}
                className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
              >
                {tr('This Week', 'Aktuális hét')}
              </button>
              <button
                type="button"
                onClick={() => setWeekStart(addDaysIso(weekStart, 7))}
                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
              >
                {tr('Next Week', 'Következő hét')}
                <ChevronRight className="h-4 w-4" />
              </button>

              <span className="ml-2 text-xs font-black text-[#18181B]">
                {weekDates[0]} → {weekDates[6]}
              </span>
            </div>

            <ActionTooltip
              text={tr(
                "Duplicates last week's shift schedule across all staff into the current week.",
                'Átmásolja az előző heti műszakbeosztást minden munkatársra az aktuális hétre.'
              )}
              placement="left"
            >
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCopyPreviousWeek()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#EA580C]/30 bg-orange-50 px-3.5 py-2 text-xs font-black text-[#EA580C] hover:bg-orange-100 disabled:opacity-50"
              >
                <Copy className="h-3.5 w-3.5" />
                {tr('Copy Previous Week', 'Előző hét másolása')}
              </button>
            </ActionTooltip>
          </div>

          <div className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs">
            <div className="border-b border-stone-100 bg-[#FAF8F5] px-4 py-2.5 text-[11px] font-semibold text-stone-600">
              {tr(
                'Click any day cell to assign shift hours, mark absent/day off, or add extra overtime & extra money. Shifts marked',
                'Kattints bármelyik napi cellára műszakórák beosztásához, hiányzás/szabadnap jelöléséhez vagy túlóra és extra bér hozzáadásához. A'
              )}{' '}
              <strong>{tr('Scheduled', 'Beosztva')}</strong> {tr('or', 'vagy')}{' '}
              <strong>{tr('Completed', 'Teljesítve')}</strong>{' '}
              {tr(
                'automatically count toward Payroll hours & hour-based salaries.',
                'állapotú műszakok automatikusan beleszámítanak a bérszámfejtési órákba és az óraalapú fizetésekbe.'
              )}
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-16 text-xs font-semibold text-stone-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#EA580C]" />
                {tr('Loading weekly schedule...', 'Heti beosztás betöltése...')}
              </div>
            ) : visibleMembers.length === 0 ? (
              <div className="py-12 text-center text-xs text-stone-500">
                {tr(
                  'Add active staff members first to build their weekly schedule.',
                  'Először adj hozzá aktív munkatársakat a heti beosztás elkészítéséhez.'
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-[#FAF8F5] text-[11px] uppercase tracking-wider text-stone-500">
                      <th className="sticky left-0 z-10 w-48 bg-[#FAF8F5] px-4 py-3 font-black">
                        {tr('Staff Member', 'Munkatárs')}
                      </th>
                      {weekDates.map((d) => {
                        const { dow, md } = formatDayColumn(d, lang);
                        const isToday = d === todayDate;
                        return (
                          <th
                            key={d}
                            className={`px-2 py-3 text-center font-black ${
                              isToday ? 'bg-orange-50/70 text-[#EA580C]' : ''
                            }`}
                          >
                            <div>{dow}</div>
                            <div className="text-[10px] font-semibold text-stone-400">{md}</div>
                          </th>
                        );
                      })}
                      <th className="px-4 py-3 text-right font-black">
                        {tr('Week Hours & Pay', 'Heti órák és bér')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {visibleMembers.map((member) => {
                      const s = summaryByStaffId.get(member.id);
                      const effHourly = s?.effectiveHourlyRate ?? 0;

                      let wkRegHours = 0;
                      let wkExtraHours = 0;
                      let wkExtraMoney = 0;
                      let wkEstimatedPay = 0;

                      for (const d of weekDates) {
                        const sc = scheduleMap.get(`${member.id}|${d}`);
                        if (sc && (sc.status === 'scheduled' || sc.status === 'completed')) {
                          wkRegHours += sc.planned_hours;
                          wkExtraHours += sc.extra_hours ?? 0;
                          wkExtraMoney += sc.extra_money ?? 0;
                          if (
                            member.pay_type === 'hourly' ||
                            member.salary_calc_mode === 'schedule_hours'
                          ) {
                            wkEstimatedPay += sc.planned_hours * effHourly;
                          } else if (member.pay_type === 'daily') {
                            wkEstimatedPay += member.base_rate;
                          }
                          wkEstimatedPay +=
                            (sc.extra_hours ?? 0) * effHourly * (sc.overtime_multiplier ?? 1.5) +
                            (sc.extra_money ?? 0);
                        }
                      }

                      if (
                        member.pay_type === 'monthly' &&
                        member.salary_calc_mode !== 'schedule_hours'
                      ) {
                        wkEstimatedPay += member.base_rate / 4;
                      }

                      return (
                        <tr key={member.id} className="hover:bg-[#FAF8F5]/40">
                          <td className="sticky left-0 z-10 border-r border-stone-100 bg-white px-4 py-3">
                            <p className="font-black text-[#18181B]">{member.full_name}</p>
                            <p className="text-[10px] font-semibold text-stone-500">
                              {member.role} • {getPayoutShortLabel(member.payout_frequency ?? 'monthly')}
                            </p>
                          </td>

                          {weekDates.map((d) => {
                            const sc = scheduleMap.get(`${member.id}|${d}`);
                            const isToday = d === todayDate;

                            return (
                              <td
                                key={d}
                                className={`p-1.5 text-center align-middle ${
                                  isToday ? 'bg-orange-50/30' : ''
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => openScheduleCellModal(member, d)}
                                  className={`w-full rounded-xl border p-2 text-center transition ${
                                    !sc
                                      ? 'border-dashed border-stone-200 bg-[#FAF8F5]/60 text-stone-400 hover:border-[#EA580C] hover:text-[#EA580C]'
                                      : sc.status === 'day_off'
                                        ? 'border-stone-200 bg-stone-100 text-stone-500'
                                        : sc.status === 'absent'
                                          ? 'border-red-200 bg-red-50 text-red-700'
                                          : sc.status === 'completed'
                                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                            : 'border-[#EA580C]/30 bg-orange-50/80 text-[#18181B] hover:border-[#EA580C]'
                                  }`}
                                >
                                  {!sc ? (
                                    <span className="text-[10px] font-bold">{tr('+ Assign', '+ Beoszt')}</span>
                                  ) : sc.status === 'day_off' ? (
                                    <span className="text-[10px] font-extrabold uppercase">
                                      {tr('Day Off', 'Szabadnap')}
                                    </span>
                                  ) : sc.status === 'absent' ? (
                                    <span className="text-[10px] font-extrabold uppercase">
                                      {tr('Absent', 'Hiányzott')}
                                    </span>
                                  ) : (
                                    <div className="space-y-0.5">
                                      <p className="font-mono text-[10px] font-black">
                                        {sc.start_time}–{sc.end_time}
                                      </p>
                                      <p className="text-[10px] font-bold text-[#EA580C]">
                                        {sc.planned_hours}{tr('h', 'ó')}
                                        {(sc.extra_hours ?? 0) > 0
                                          ? ` +${sc.extra_hours}${tr('h', 'ó')}`
                                          : ''}
                                      </p>
                                      {(sc.extra_money ?? 0) > 0 && (
                                        <p className="text-[9px] font-black text-emerald-700">
                                          +{formatPrice(sc.extra_money, currency)}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </button>
                              </td>
                            );
                          })}

                          <td className="px-4 py-3 text-right">
                            <p className="font-mono font-black text-[#18181B]">
                              {(wkRegHours + wkExtraHours).toFixed(1)}{tr('h', 'ó')}
                            </p>
                            <p className="text-[10px] font-bold text-[#EA580C]">
                              ~{formatPrice(wkEstimatedPay, currency)}
                            </p>
                            {wkExtraMoney > 0 && (
                              <p className="text-[9px] text-emerald-700">
                                {tr('incl.', 'ebből')} +{formatPrice(wkExtraMoney, currency)}
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-stone-200 bg-[#FAF8F5] text-[11px] font-black text-[#18181B]">
                      <td className="sticky left-0 z-10 bg-[#FAF8F5] px-4 py-3">
                        {tr('Daily Total Hrs', 'Napi összes óra')}
                      </td>
                      {weekDates.map((d) => (
                        <td key={d} className="px-2 py-3 text-center font-mono text-[#EA580C]">
                          {(dayColumnHours.get(d) ?? 0).toFixed(1)}{tr('h', 'ó')}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right font-mono">
                        {Array.from(dayColumnHours.values())
                          .reduce((a, b) => a + b, 0)
                          .toFixed(1)}
                        {tr('h total', 'ó összesen')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD / EDIT WORKER MODAL */}
      {workerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-lg font-black text-[#18181B]">
                {editingMember
                  ? tr(`Edit ${editingMember.full_name}`, `${editingMember.full_name} szerkesztése`)
                  : tr('Add Staff Member', 'Új munkatárs felvétele')}
              </h3>
              <button
                type="button"
                onClick={() => setWorkerModalOpen(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveWorker} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Full Name *', 'Teljes név *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={wName}
                    onChange={(e) => setWName(e.target.value)}
                    placeholder={tr('e.g. Marco Rossi', 'pl. Kovács János')}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Role *', 'Munkakör *')}
                  </label>
                  <input
                    type="text"
                    required
                    list="visitloop-staff-roles"
                    value={wRole}
                    onChange={(e) => setWRole(e.target.value)}
                    placeholder={tr('Select or type role...', 'Válassz vagy írj be munkakört...')}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                  <datalist id="visitloop-staff-roles">
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Quick role selector pills */}
              <div className="flex flex-wrap gap-1">
                {ROLE_OPTIONS.slice(0, 12).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setWRole(role)}
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold transition ${
                      wRole === role
                        ? 'bg-[#18181B] text-[#F59E0B]'
                        : 'border border-stone-200 bg-[#FAF8F5] text-stone-600 hover:border-[#EA580C]'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Salary Agreement', 'Bérezési megállapodás')}
                  </label>
                  <select
                    value={wPayType}
                    onChange={(e) => setWPayType(e.target.value as StaffPayType)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#EA580C]"
                  >
                    <option value="monthly">{tr('Monthly Salary', 'Havi fizetés')}</option>
                    <option value="daily">{tr('Daily Shift Rate', 'Napi műszakdíj')}</option>
                    <option value="hourly">{tr('Hourly Rate', 'Órabér')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Base Rate', 'Alapbér')} ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={wBaseRate}
                    onChange={(e) => setWBaseRate(e.target.value)}
                    placeholder="2200"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Phone', 'Telefon')}
                  </label>
                  <input
                    type="tel"
                    value={wPhone}
                    onChange={(e) => setWPhone(e.target.value)}
                    placeholder="+36 30 ..."
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              {/* Payout Cadence & Cash/Bank Preference */}
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-3">
                <p className="text-[11px] font-black uppercase tracking-wider text-amber-900">
                  {tr(
                    'Payout Schedule & Method (e.g. Monthly Salary Paid Weekly or Every 10 Days in Cash)',
                    'Kifizetési ütemezés és mód (pl. havi bér hetente vagy 10 naponta készpénzben)'
                  )}
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-stone-700">
                      {tr('How Often Do They Get Paid?', 'Milyen gyakran kap fizetést?')}
                    </label>
                    <select
                      value={wPayoutFreq}
                      onChange={(e) => setWPayoutFreq(e.target.value as StaffPayoutFrequency)}
                      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                    >
                      {(
                        ['monthly', 'every_10_days', 'biweekly', 'weekly', 'daily'] as StaffPayoutFrequency[]
                      ).map((k) => (
                        <option key={k} value={k}>
                          {getPayoutFreqLabel(k)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-stone-700">
                      {tr('Default Payout Method', 'Alapértelmezett kifizetési mód')}
                    </label>
                    <select
                      value={wDefaultMethod}
                      onChange={(e) => setWDefaultMethod(e.target.value as StaffPaymentMethod)}
                      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                    >
                      <option value="cash">{tr('Cash Hand-Off', 'Készpénzes kifizetés')}</option>
                      <option value="bank_transfer">{tr('Bank Transfer', 'Banki átutalás')}</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Schedule-based vs Fixed Salary Calculation */}
              {wPayType !== 'hourly' && (
                <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3.5 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-stone-700">
                      {tr('How Should Salary Be Counted?', 'Hogyan számolódjon a fizetés?')}
                    </label>
                    <select
                      value={wCalcMode}
                      onChange={(e) => setWCalcMode(e.target.value as StaffSalaryCalcMode)}
                      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                    >
                      <option value="fixed">
                        {wPayType === 'monthly'
                          ? tr('Fixed Monthly Salary (Independent of exact daily hours)', 'Fix havi bér (napi óraszámtól független)')
                          : tr('Fixed Per-Shift Rate (Independent of exact daily hours)', 'Fix műszakdíj (napi óraszámtól független)')}
                      </option>
                      <option value="schedule_hours">
                        {tr(
                          'Count Salary from Schedule & Day Hours (Prorated by hours worked)',
                          'Beosztás és napi órák alapján (ledolgozott órákkal arányosan)'
                        )}
                      </option>
                    </select>
                  </div>

                  {wCalcMode === 'schedule_hours' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-stone-600">
                          {tr('Standard Day Hours', 'Normál napi óraszám')}
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="24"
                          step="0.5"
                          value={wStdDailyHours}
                          onChange={(e) => setWStdDailyHours(e.target.value)}
                          className="w-full rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold outline-none focus:border-[#EA580C]"
                        />
                      </div>
                      {wPayType === 'monthly' && (
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-stone-600">
                            {tr('Target Workdays / Month', 'Cél munkanap / hó')}
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="31"
                            value={wMonthDays}
                            onChange={(e) => setWMonthDays(e.target.value)}
                            className="w-full rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold outline-none focus:border-[#EA580C]"
                          />
                        </div>
                      )}
                      <p className="col-span-2 text-[11px] font-semibold text-[#EA580C]">
                        {tr('Effective hourly rate from schedule:', 'Tényleges órabér a beosztásból:')}{' '}
                        {formatPrice(workerModalHourlyPreview, currency)}{tr('/hr', '/óra')}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Notes', 'Megjegyzés')}</label>
                <input
                  type="text"
                  value={wNotes}
                  onChange={(e) => setWNotes(e.target.value)}
                  placeholder={tr('Preferred shifts, IBAN, contract details...', 'Preferált műszakok, bankszámlaszám, szerződés...')}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-stone-700">
                <input
                  type="checkbox"
                  checked={wIsActive}
                  onChange={(e) => setWIsActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#EA580C]"
                />
                {tr('Active worker on current roster', 'Aktív munkatárs a jelenlegi listán')}
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWorkerModalOpen(false)}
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
                    : editingMember
                      ? tr('Save Changes', 'Módosítások mentése')
                      : tr('Add Worker', 'Munkatárs hozzáadása')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LOG SHIFT / EXTRA HOURS / EXTRA MONEY MODAL */}
      {shiftModalMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
                  {tr('Log Hours, Extra Overtime & Extra Money', 'Munkaórák, túlóra és extra juttatás rögzítése')}
                </p>
                <h3 className="text-lg font-black text-[#18181B]">
                  {shiftModalMember.full_name} ({shiftModalMember.role})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShiftModalMember(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveShift} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-1">
                  <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Date *', 'Dátum *')}</label>
                  <input
                    type="date"
                    required
                    value={sDate}
                    onChange={(e) => setSDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs font-semibold outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Regular Hrs', 'Normál órák')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="24"
                    step="0.25"
                    required
                    value={sHours}
                    onChange={(e) => setSHours(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Shifts', 'Műszakok')}</label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    step="0.5"
                    required
                    value={sShifts}
                    onChange={(e) => setSShifts(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-amber-950">
                    {tr('Extra Hours (OT)', 'Túlóra (ó)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="24"
                    step="0.25"
                    value={sExtraHours}
                    onChange={(e) => setSExtraHours(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-amber-950">
                    {tr('OT Rate Multiplier', 'Túlóra szorzó')}
                  </label>
                  <select
                    value={sOtMultiplier}
                    onChange={(e) => setSOtMultiplier(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-[#EA580C]"
                  >
                    <option value="1">{tr('1.0× Regular', '1.0× Normál')}</option>
                    <option value="1.25">{tr('1.25× Extra', '1.25× Extra')}</option>
                    <option value="1.5">{tr('1.5× Overtime', '1.5× Túlóra')}</option>
                    <option value="2">{tr('2.0× Double', '2.0× Dupla')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Extra Money', 'Extra juttatás')} ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={sExtraMoney}
                    onChange={(e) => setSExtraMoney(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-bold outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Tips Share', 'Borravaló részesedés')} ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={sTips}
                    onChange={(e) => setSTips(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Notes', 'Megjegyzés')}</label>
                <input
                  type="text"
                  value={sNotes}
                  onChange={(e) => setSNotes(e.target.value)}
                  placeholder={tr('Busy Saturday catering, stayed 2h late...', 'Pörgős szombat, +2 óra maradás...')}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShiftModalMember(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-600"
                >
                  {tr('Cancel', 'Mégse')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#18181B] px-5 py-2 text-xs font-black uppercase tracking-wide text-[#F59E0B] hover:bg-stone-800 disabled:opacity-50"
                >
                  {submitting ? tr('Saving...', 'Mentés...') : tr('Save Entry', 'Bejegyzés mentése')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCHEDULE CELL EDITOR MODAL */}
      {schedModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
                  {tr('Shift Schedule', 'Műszakbeosztás')} • {schedModalTarget.date}
                </p>
                <h3 className="text-lg font-black text-[#18181B]">
                  {schedModalTarget.member.full_name} ({schedModalTarget.member.role})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSchedModalTarget(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveScheduleCell} className="mt-4 space-y-3.5">
              {/* Quick Shift Presets */}
              <div className="flex flex-wrap gap-1.5">
                {SHIFT_PRESETS.map((p) => (
                  <button
                    key={p.labelEn}
                    type="button"
                    onClick={() => {
                      setScStart(p.start);
                      setScEnd(p.end);
                      setScBreak(String(p.brk));
                      setScStatus('scheduled');
                    }}
                    className="rounded-lg border border-stone-200 bg-[#FAF8F5] px-2.5 py-1 text-[10px] font-bold text-[#18181B] hover:border-[#EA580C] hover:text-[#EA580C]"
                  >
                    {tr(p.labelEn, p.labelHu)}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {tr('Shift Status', 'Műszak állapota')}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['scheduled', tr('Scheduled', 'Beosztva')],
                      ['completed', tr('Completed', 'Teljesítve')],
                      ['absent', tr('Absent', 'Hiányzott')],
                      ['day_off', tr('Day Off', 'Szabadnap')],
                    ] as [StaffScheduleStatus, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setScStatus(val)}
                      className={`rounded-xl border px-2 py-2 text-[11px] font-black transition ${
                        scStatus === val
                          ? 'border-[#EA580C] bg-[#EA580C] text-white'
                          : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {scStatus !== 'absent' && scStatus !== 'day_off' && (
                <>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-stone-600">
                        {tr('Start', 'Kezdés')}
                      </label>
                      <input
                        type="time"
                        required
                        value={scStart}
                        onChange={(e) => setScStart(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-stone-600">
                        {tr('End', 'Befejezés')}
                      </label>
                      <input
                        type="time"
                        required
                        value={scEnd}
                        onChange={(e) => setScEnd(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-stone-600">
                        {tr('Break (min)', 'Szünet (perc)')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="240"
                        value={scBreak}
                        onChange={(e) => setScBreak(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
                      />
                    </div>
                  </div>

                  <p className="rounded-xl bg-[#FAF8F5] px-3 py-2 text-xs font-bold text-[#18181B]">
                    {tr('Countable Day Hours:', 'Elszámolható napi órák:')}{' '}
                    <span className="text-[#EA580C]">
                      {calcShiftHours(scStart, scEnd, Number(scBreak || 0))}{tr('h', 'ó')}
                    </span>
                  </p>

                  <div className="grid grid-cols-3 gap-2 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-amber-950">
                        {tr('Extra Hrs', 'Túlóra')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="24"
                        step="0.25"
                        value={scExtraHours}
                        onChange={(e) => setScExtraHours(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-bold outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-amber-950">
                        {tr('OT Mult.', 'Szorzó')}
                      </label>
                      <select
                        value={scOtMult}
                        onChange={(e) => setScOtMult(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 bg-white px-2 py-1.5 text-xs font-bold outline-none"
                      >
                        <option value="1">1.0×</option>
                        <option value="1.25">1.25×</option>
                        <option value="1.5">1.5×</option>
                        <option value="2">2.0×</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-amber-950">
                        {tr('Extra', 'Extra')} ({currencySymbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={scExtraMoney}
                        onChange={(e) => setScExtraMoney(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-bold outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {tr('Station / Area', 'Pult / Terület')}
                </label>
                <input
                  type="text"
                  list="visitloop-stations"
                  value={scStation}
                  onChange={(e) => setScStation(e.target.value)}
                  placeholder={tr('Main Dining, Kitchen, Barista...', 'Főtér, Konyha, Barista...')}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                />
                <datalist id="visitloop-stations">
                  {STATION_OPTIONS.map((st) => (
                    <option key={st} value={st} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">
                  {tr('Shift Notes', 'Műszak megjegyzés')}
                </label>
                <input
                  type="text"
                  value={scNotes}
                  onChange={(e) => setScNotes(e.target.value)}
                  placeholder={tr('Optional note...', 'Opcionális megjegyzés...')}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                {schedModalTarget.existing ? (
                  <button
                    type="button"
                    onClick={() =>
                      void handleDeleteEntry('schedule', schedModalTarget.existing!.id)
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {tr('Remove', 'Eltávolítás')}
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSchedModalTarget(null)}
                    className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-600"
                  >
                    {tr('Cancel', 'Mégse')}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-[#EA580C] px-5 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] disabled:opacity-50"
                  >
                    {submitting ? tr('Saving...', 'Mentés...') : tr('Save Shift', 'Műszak mentése')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD ADVANCE / SALARY PAYMENT MODAL */}
      {payModalMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
                  {tr('Record Payout / Advance', 'Kifizetés / Előleg rögzítése')} ({selectedMonth})
                </p>
                <h3 className="text-lg font-black text-[#18181B]">
                  {payModalMember.full_name}
                </h3>
                <p className="text-[11px] font-semibold text-stone-500">
                  {tr('Agreement:', 'Megállapodás:')}{' '}
                  {getPayoutFreqLabel(payModalMember.payout_frequency ?? 'monthly')} •{' '}
                  {getPaymentMethodLabel(payModalMember.default_payment_method ?? 'cash')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModalMember(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {(() => {
              const s = summaryByStaffId.get(payModalMember.id);
              if (!s) return null;
              return (
                <div className="mt-3 space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-stone-700">
                      {tr('Remaining Balance Due:', 'Hátralévő fizetendő:')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPType('salary');
                        if (s.netBalanceDue > 0) setPAmount(String(s.netBalanceDue));
                      }}
                      className="font-mono font-black text-[#EA580C] underline"
                    >
                      {formatPrice(s.netBalanceDue, currency)} ({tr('Full Balance', 'Teljes egyenleg')})
                    </button>
                  </div>

                  {/* Quick Weekly / 10-Day Cash Installments */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {s.suggestedInstallment > 0 &&
                      (payModalMember.payout_frequency ?? 'monthly') !== 'monthly' && (
                        <button
                          type="button"
                          onClick={() => {
                            setPType('salary');
                            setPAmount(String(s.suggestedInstallment));
                            setPNotes(
                              `${getPayoutShortLabel(payModalMember.payout_frequency ?? 'weekly')} ${tr('installment', 'részlet')}`
                            );
                          }}
                          className="rounded-lg bg-[#EA580C] px-2.5 py-1 text-[10px] font-black text-white"
                        >
                          {tr('Fill', 'Kitöltés')} {getPayoutShortLabel(payModalMember.payout_frequency ?? 'weekly')}:{' '}
                          {formatPrice(s.suggestedInstallment, currency)}
                        </button>
                      )}
                    {s.grossEarned > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setPType('salary');
                            setPAmount(String(Math.round((s.grossEarned / 4) * 100) / 100));
                            setPNotes(tr('Weekly cash installment', 'Heti készpénzes részlet'));
                          }}
                          className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-[10px] font-bold text-stone-700 hover:border-[#EA580C]"
                        >
                          {tr('1/4 Weekly', '1/4 Heti')} ({formatPrice(s.grossEarned / 4, currency)})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPType('salary');
                            setPAmount(String(Math.round((s.grossEarned / 3) * 100) / 100));
                            setPNotes(tr('10-day cash installment', '10 napos készpénzes részlet'));
                          }}
                          className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-[10px] font-bold text-stone-700 hover:border-[#EA580C]"
                        >
                          {tr('1/3 Every 10d', '1/3 10 naponta')} ({formatPrice(s.grossEarned / 3, currency)})
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })()}

            <form onSubmit={handleSavePayment} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Payment Type', 'Kifizetés típusa')}
                  </label>
                  <select
                    value={pType}
                    onChange={(e) => setPType(e.target.value as StaffPaymentType)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#EA580C]"
                  >
                    <option value="salary">{tr('Salary Payout / Installment', 'Bérkifizetés / Részlet')}</option>
                    <option value="advance">{tr('Cash Advance', 'Készpénzes előleg')}</option>
                    <option value="bonus">{tr('Extra Bonus', 'Extra bónusz')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Method', 'Mód')}</label>
                  <select
                    value={pMethod}
                    onChange={(e) => setPMethod(e.target.value as StaffPaymentMethod)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#EA580C]"
                  >
                    <option value="cash">{tr('Cash', 'Készpénz')}</option>
                    <option value="bank_transfer">{tr('Bank Transfer', 'Banki átutalás')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Amount', 'Összeg')} ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={pAmount}
                    onChange={(e) => setPAmount(e.target.value)}
                    placeholder="150.00"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-bold outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    {tr('Payment Date *', 'Kifizetés dátuma *')}
                  </label>
                  <input
                    type="date"
                    required
                    value={pDate}
                    onChange={(e) => setPDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Notes', 'Megjegyzés')}</label>
                <input
                  type="text"
                  value={pNotes}
                  onChange={(e) => setPNotes(e.target.value)}
                  placeholder={tr('Week 1 cash envelope, 10-day cycle...', '1. heti boríték, 10 napos ciklus...')}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModalMember(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-600"
                >
                  {tr('Cancel', 'Mégse')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#EA580C] px-5 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] disabled:opacity-50"
                >
                  {submitting ? tr('Recording...', 'Rögzítés...') : tr('Record Payment', 'Kifizetés rögzítése')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WORKER HISTORY DRAWER */}
      {historyMember && (
        <div className="fixed inset-0 z-50 flex justify-end bg-stone-950/60 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-lg flex-col bg-[#FAF8F5] shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 bg-white px-5 py-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
                  {tr('Worker Statement', 'Munkatársi kimutatás')} • {selectedMonth}
                </p>
                <h3 className="text-lg font-black text-[#18181B]">
                  {historyMember.full_name} ({historyMember.role})
                </h3>
                <p className="text-[11px] font-semibold text-stone-500">
                  {getPayoutFreqLabel(historyMember.payout_frequency ?? 'monthly')} •{' '}
                  {(historyMember.salary_calc_mode ?? 'fixed') === 'schedule_hours'
                    ? tr('Hour-based salary', 'Óraalapú bér')
                    : tr('Fixed base rate', 'Fix alapbér')}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditWorkerModal(historyMember)}
                  className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  {tr('Edit', 'Szerkesztés')}
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryMember(null)}
                  className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {(() => {
                const s = summaryByStaffId.get(historyMember.id);
                if (!s) return null;
                return (
                  <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-stone-200 bg-white p-4 text-xs">
                    <div>
                      <span className="text-stone-500">
                        {tr('Base Earned', 'Alapbér')} ({s.regularHours.toFixed(1)}{tr('h', 'ó')})
                      </span>
                      <p className="font-mono text-sm font-black text-[#18181B]">
                        {formatPrice(s.baseEarned, currency)}
                      </p>
                    </div>
                    <div>
                      <span className="text-stone-500">{tr('OT, Extra & Tips', 'Túlóra, extra és borravaló')}</span>
                      <p className="font-mono text-sm font-black text-emerald-700">
                        +{formatPrice(s.extraPayTotal, currency)}
                      </p>
                    </div>
                    <div>
                      <span className="text-stone-500">{tr('Advances & Paid', 'Előlegek és kifizetve')}</span>
                      <p className="font-mono text-sm font-black text-amber-800">
                        -{formatPrice(s.totalPaid, currency)}
                      </p>
                    </div>
                    <div>
                      <span className="font-bold text-[#EA580C]">{tr('Net Balance Due', 'Fizetendő egyenleg')}</span>
                      <p className="font-mono text-base font-black text-[#EA580C]">
                        {formatPrice(s.netBalanceDue, currency)}
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Work Logs List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#18181B]">
                    <Clock className="h-3.5 w-3.5 text-[#EA580C]" />
                    {tr('Shifts & Extra Hours', 'Műszakok és túlórák')} ({historyLogs.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => openShiftModal(historyMember, 'shift')}
                    className="text-xs font-bold text-[#EA580C] hover:underline"
                  >
                    {tr('+ Log Shift / Extra', '+ Műszak / Túlóra')}
                  </button>
                </div>
                {historyLogs.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-stone-200 bg-white p-4 text-xs text-stone-500">
                    {tr(
                      `No manual shift overrides logged for ${selectedMonth}. (Active weekly schedule hours are automatically counted.)`,
                      `Nincs manuális műszakmódosítás rögzítve erre a hónapra: ${selectedMonth}. (Az aktív heti beosztás órái automatikusan beleszámítanak.)`
                    )}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {historyLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-bold text-[#18181B]">
                            {log.work_date} • {log.hours_worked}{tr('h', 'ó')}
                            {(log.extra_hours ?? 0) > 0
                              ? ` + ${log.extra_hours}${tr('h OT', 'ó túlóra')} (${log.overtime_multiplier ?? 1.5}×)`
                              : ''}
                          </p>
                          <p className="text-[11px] text-stone-500">
                            {(log.extra_money ?? 0) > 0
                              ? `${tr('Extra:', 'Extra:')} ${formatPrice(log.extra_money ?? 0, currency)} • `
                              : ''}
                            {tr('Tips:', 'Borravaló:')} {formatPrice(log.tips_or_bonus, currency)}
                            {log.notes ? ` • ${log.notes}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteEntry('work_log', log.id)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          title={tr('Delete entry', 'Bejegyzés törlése')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Payments & Advances List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#18181B]">
                    <UserCheck className="h-3.5 w-3.5 text-[#EA580C]" />
                    {tr('Advances & Salary Payouts', 'Előlegek és bérkifizetések')} ({historyPayments.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => openPaymentModal(historyMember, 'salary')}
                    className="text-xs font-bold text-[#EA580C] hover:underline"
                  >
                    {tr('+ Add Payout', '+ Kifizetés hozzáadása')}
                  </button>
                </div>
                {historyPayments.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-stone-200 bg-white p-4 text-xs text-stone-500">
                    {tr(
                      `No advances or salary payments recorded for ${selectedMonth}.`,
                      `Nincs rögzített előleg vagy bérkifizetés erre a hónapra: ${selectedMonth}.`
                    )}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {historyPayments.map((pay) => (
                      <div
                        key={pay.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-[#18181B]">
                              {formatPrice(pay.amount, currency)}
                            </span>
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                              {getPaymentTypeLabel(pay.payment_type)}
                            </span>
                            <span className="text-[10px] uppercase text-stone-500">
                              {getPaymentMethodLabel(pay.payment_method)}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-500">
                            {pay.payment_date}
                            {pay.notes ? ` • ${pay.notes}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteEntry('payment', pay.id)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          title={tr('Delete payment entry', 'Kifizetés törlése')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-stone-200 bg-white px-5 py-3.5">
              <button
                type="button"
                onClick={() => void handleDeleteEntry('member', historyMember.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {tr('Delete Worker', 'Munkatárs törlése')}
              </button>
              <button
                type="button"
                onClick={() => setHistoryMember(null)}
                className="rounded-xl bg-[#18181B] px-4 py-2 text-xs font-bold text-white"
              >
                {tr('Close Drawer', 'Panel bezárása')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
