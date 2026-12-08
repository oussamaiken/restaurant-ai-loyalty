'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Banknote,
  Calendar,
  Clock,
  Download,
  Edit3,
  History,
  Loader2,
  Plus,
  Receipt,
  Search,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { formatPrice, getCurrencySymbol } from '@/lib/currency';
import type {
  StaffMember,
  StaffPayType,
  StaffPayment,
  StaffPaymentMethod,
  StaffPaymentType,
  StaffWorkLog,
} from '@/types/database';

interface WorkerPayrollSummary {
  staff_id: string;
  hoursWorked: number;
  shiftsLogged: number;
  tipsFromLogs: number;
  bonusPaid: number;
  tipsAndBonuses: number;
  baseEarned: number;
  grossEarned: number;
  advancesPaid: number;
  salariesPaid: number;
  totalPaid: number;
  netBalanceDue: number;
}

interface PayrollResponse {
  month: string;
  payrollTablesAvailable: boolean;
  members: StaffMember[];
  workLogs: StaffWorkLog[];
  payments: StaffPayment[];
  workerSummaries: WorkerPayrollSummary[];
  totals: {
    activeStaffCount: number;
    totalMonthlyPayrollCost: number;
    totalAdvancesPaid: number;
    totalSalariesPaid: number;
    totalRemainingBalanceDue: number;
  };
  error?: string;
}

interface StaffPayrollManagerProps {
  currency: string;
  restaurantName: string;
  restaurantSlug: string;
}

const ROLE_OPTIONS = ['Chef', 'Waiter', 'Cashier', 'Host', 'Cleaner', 'Manager'] as const;

function csvEscape(val: string | number): string {
  const s = String(val);
  if (/[,"\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function StaffPayrollManager({
  currency,
  restaurantName,
  restaurantSlug,
}: StaffPayrollManagerProps) {
  const currencySymbol = getCurrencySymbol(currency);
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [todayDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [loading, setLoading] = useState(true);
  const [tablesAvailable, setTablesAvailable] = useState(true);
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [workLogs, setWorkLogs] = useState<StaffWorkLog[]>([]);
  const [payments, setPayments] = useState<StaffPayment[]>([]);
  const [summaries, setSummaries] = useState<WorkerPayrollSummary[]>([]);
  const [totals, setTotals] = useState<PayrollResponse['totals']>({
    activeStaffCount: 0,
    totalMonthlyPayrollCost: 0,
    totalAdvancesPaid: 0,
    totalSalariesPaid: 0,
    totalRemainingBalanceDue: 0,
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
  const [wRole, setWRole] = useState('Waiter');
  const [wPhone, setWPhone] = useState('');
  const [wPayType, setWPayType] = useState<StaffPayType>('monthly');
  const [wBaseRate, setWBaseRate] = useState('');
  const [wIsActive, setWIsActive] = useState(true);
  const [wNotes, setWNotes] = useState('');

  // Log Shift / Hours modal state
  const [shiftModalMember, setShiftModalMember] = useState<StaffMember | null>(null);
  const [sDate, setSDate] = useState(todayDate);
  const [sHours, setSHours] = useState('8');
  const [sShifts, setSShifts] = useState('1');
  const [sTips, setSTips] = useState('0');
  const [sNotes, setSNotes] = useState('');

  // Record Advance / Salary Payment modal state
  const [payModalMember, setPayModalMember] = useState<StaffMember | null>(null);
  const [pDate, setPDate] = useState(todayDate);
  const [pType, setPType] = useState<StaffPaymentType>('advance');
  const [pAmount, setPAmount] = useState('');
  const [pMethod, setPMethod] = useState<StaffPaymentMethod>('cash');
  const [pNotes, setPNotes] = useState('');

  // Worker History drawer state
  const [historyMember, setHistoryMember] = useState<StaffMember | null>(null);

  const loadPayroll = useCallback(async (month: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/payroll?month=${encodeURIComponent(month)}`, {
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as PayrollResponse;
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not load payroll data');
        return;
      }
      setTablesAvailable(json.payrollTablesAvailable);
      setMembers(json.members ?? []);
      setWorkLogs(json.workLogs ?? []);
      setPayments(json.payments ?? []);
      setSummaries(json.workerSummaries ?? []);
      setTotals(
        json.totals ?? {
          activeStaffCount: 0,
          totalMonthlyPayrollCost: 0,
          totalAdvancesPaid: 0,
          totalSalariesPaid: 0,
          totalRemainingBalanceDue: 0,
        }
      );
    } catch {
      setErrorMsg('Network error loading staff payroll data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPayroll(selectedMonth);
  }, [selectedMonth, loadPayroll]);

  const summaryByStaffId = useMemo(() => {
    const map = new Map<string, WorkerPayrollSummary>();
    for (const row of summaries) {
      map.set(row.staff_id, row);
    }
    return map;
  }, [summaries]);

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
    setWRole('Waiter');
    setWPhone('');
    setWPayType('monthly');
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
    setWBaseRate(String(member.base_rate));
    setWIsActive(member.is_active);
    setWNotes(member.notes || '');
    setWorkerModalOpen(true);
  }

  function openShiftModal(member: StaffMember) {
    setShiftModalMember(member);
    setSDate(selectedMonth === todayDate.slice(0, 7) ? todayDate : `${selectedMonth}-01`);
    setSHours('8');
    setSShifts('1');
    setSTips('0');
    setSNotes('');
  }

  function openPaymentModal(member: StaffMember, defaultType: StaffPaymentType = 'advance') {
    const summary = summaryByStaffId.get(member.id);
    setPayModalMember(member);
    setPDate(selectedMonth === todayDate.slice(0, 7) ? todayDate : `${selectedMonth}-01`);
    setPType(defaultType);
    setPAmount(
      defaultType === 'salary' && summary && summary.netBalanceDue > 0
        ? String(summary.netBalanceDue)
        : ''
    );
    setPMethod('cash');
    setPNotes('');
  }

  async function handleSaveWorker(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const payload = editingMember
        ? {
            entity: 'member' as const,
            id: editingMember.id,
            full_name: wName,
            role: wRole,
            phone: wPhone,
            pay_type: wPayType,
            base_rate: Number(wBaseRate || 0),
            is_active: wIsActive,
            notes: wNotes,
          }
        : {
            entity: 'member' as const,
            full_name: wName,
            role: wRole,
            phone: wPhone,
            pay_type: wPayType,
            base_rate: Number(wBaseRate || 0),
            is_active: wIsActive,
            notes: wNotes,
          };

      const res = await fetch('/api/admin/payroll', {
        method: editingMember ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not save worker');
        return;
      }

      setStatusMsg(editingMember ? `Updated ${wName}` : `Added ${wName} to roster`);
      setWorkerModalOpen(false);
      await loadPayroll(selectedMonth);
    } catch {
      setErrorMsg('Network error saving staff member');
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
          shifts_count: Number(sShifts || 0),
          tips_or_bonus: Number(sTips || 0),
          notes: sNotes,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not log shift');
        return;
      }
      setStatusMsg(`Logged shift for ${shiftModalMember.full_name}`);
      setShiftModalMember(null);
      await loadPayroll(selectedMonth);
    } catch {
      setErrorMsg('Network error logging shift');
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
        setErrorMsg(json.error || 'Could not record payment');
        return;
      }
      setStatusMsg(
        `Recorded ${pType} of ${formatPrice(Number(pAmount || 0), currency)} for ${payModalMember.full_name}`
      );
      setPayModalMember(null);
      await loadPayroll(selectedMonth);
    } catch {
      setErrorMsg('Network error recording payment');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteEntry(entity: 'member' | 'work_log' | 'payment', id: string) {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/admin/payroll?entity=${encodeURIComponent(entity)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(json.error || 'Could not delete record');
        return;
      }
      if (entity === 'member' && historyMember?.id === id) {
        setHistoryMember(null);
      }
      await loadPayroll(selectedMonth);
    } catch {
      setErrorMsg('Network error deleting record');
    }
  }

  function handleExportCsv() {
    const headers = [
      'Month',
      'Worker Name',
      'Role',
      'Status',
      'Pay Type',
      'Base Rate',
      'Hours Logged',
      'Shifts Logged',
      'Base Earned',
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
        m.base_rate.toFixed(2),
        (s?.hoursWorked ?? 0).toFixed(2),
        (s?.shiftsLogged ?? 0).toFixed(1),
        (s?.baseEarned ?? 0).toFixed(2),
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

  return (
    <div className="space-y-6">
      {/* Editorial Section Header & Action Toolbar */}
      <div className="flex flex-col gap-4 rounded-3xl border border-stone-200/80 bg-white p-5 sm:p-6 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <BrushBadge
            variant="tag"
            brushClassName="text-[#EA580C]/15"
            className="px-3.5 py-0.5"
            contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
          >
            TEAM ROSTER &amp; PAYROLL
          </BrushBadge>
          <h2 className="font-display text-2xl font-black uppercase tracking-tight text-[#18181B]">
            Staff, Shifts &amp; Monthly Payroll
          </h2>
          <p className="text-xs text-stone-500">
            Track kitchen &amp; floor hours, cash advances, tips, and remaining salary balances for{' '}
            <strong>{restaurantName}</strong> ({currency}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2 text-xs font-bold text-[#18181B]">
            <Calendar className="h-4 w-4 text-[#EA580C]" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent font-bold outline-none"
              aria-label="Payroll month"
            />
          </label>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={visibleMembers.length === 0}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-black text-[#18181B] shadow-xs transition hover:border-[#EA580C] hover:text-[#EA580C] disabled:opacity-45"
          >
            <Download className="h-4 w-4 text-[#EA580C]" />
            Export Monthly Payroll (CSV)
          </button>

          <button
            type="button"
            onClick={openAddWorkerModal}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#EA580C] px-4 py-2.5 text-xs font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-[#C2410C]"
          >
            <Plus className="h-4 w-4" />
            Add Worker
          </button>
        </div>
      </div>

      {!tablesAvailable && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
          Staff &amp; Payroll tables (<code>staff_members</code>, <code>staff_work_logs</code>,{' '}
          <code>staff_payments</code>) have not been migrated in Supabase yet. Run{' '}
          <code>supabase/migrations/add_staff_payroll.sql</code> in the Supabase SQL Editor.
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-bold underline">
            Dismiss
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="font-bold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* 4 Top KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Total Active Staff
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF8F5] text-[#EA580C]">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {totals.activeStaffCount}
          </p>
          <p className="mt-1 text-xs text-stone-500">{members.length} total on roster</p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Monthly Payroll Cost
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#F59E0B]">
              <Wallet className="h-4 w-4 text-[#EA580C]" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {formatPrice(totals.totalMonthlyPayrollCost, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-500">Base earned + tips &amp; bonuses ({selectedMonth})</p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Advances Paid
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100 text-[#18181B]">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {formatPrice(totals.totalAdvancesPaid, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            + {formatPrice(totals.totalSalariesPaid, currency)} salaries settled
          </p>
        </div>

        <div className="rounded-3xl border border-[#EA580C]/25 bg-gradient-to-br from-orange-50/80 to-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#EA580C]">
              Remaining Balance Due
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EA580C] text-white">
              <Receipt className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#EA580C]">
            {formatPrice(totals.totalRemainingBalanceDue, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-600">Net payroll remaining for {selectedMonth}</p>
        </div>
      </div>

      {/* Filter & Search Bar + Worker Payroll Table */}
      <div className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search worker name, role, phone..."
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
            Show Inactive Workers
          </label>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-xs font-semibold text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#EA580C]" />
            Loading roster &amp; payroll...
          </div>
        ) : visibleMembers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Users className="mb-3 h-10 w-10 text-[#EA580C]/60" />
            <h3 className="text-base font-black text-[#18181B]">No Staff Members Yet</h3>
            <p className="mt-1 max-w-md text-xs text-stone-500">
              Click <strong>Add Worker</strong> above to register your chefs, waiters, cashiers,
              hosts, and managers so you can log shifts, advances, and monthly salaries.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-100">
                <tr>
                  <th className="px-4 py-3 font-black">Worker</th>
                  <th className="px-4 py-3 font-black">Role</th>
                  <th className="px-4 py-3 font-black">Pay Rate</th>
                  <th className="px-4 py-3 font-black">Hours / Shifts</th>
                  <th className="px-4 py-3 font-black">Tips / Bonuses</th>
                  <th className="px-4 py-3 font-black">Advances</th>
                  <th className="px-4 py-3 font-black">Net Pay Due</th>
                  <th className="px-4 py-3 font-black text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visibleMembers.map((member) => {
                  const s = summaryByStaffId.get(member.id);
                  const netDue = s?.netBalanceDue ?? 0;
                  const payUnit =
                    member.pay_type === 'hourly'
                      ? '/hr'
                      : member.pay_type === 'daily'
                        ? '/shift'
                        : '/mo';

                  return (
                    <tr key={member.id} className="hover:bg-[#FAF8F5]/70 transition">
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
                                  Inactive
                                </span>
                              )}
                            </div>
                            {member.phone && (
                              <p className="text-[11px] text-stone-500">{member.phone}</p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="rounded-lg border border-stone-200 bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-bold text-[#18181B]">
                          {member.role}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 font-mono font-bold text-[#18181B]">
                        {formatPrice(member.base_rate, currency)}
                        <span className="text-[10px] font-normal text-stone-500">{payUnit}</span>
                      </td>

                      <td className="px-4 py-3.5 text-stone-700 font-semibold">
                        {(s?.hoursWorked ?? 0).toFixed(1)}h · {(s?.shiftsLogged ?? 0).toFixed(1)}{' '}
                        shifts
                      </td>

                      <td className="px-4 py-3.5 font-mono font-bold text-emerald-700">
                        {formatPrice(s?.tipsAndBonuses ?? 0, currency)}
                      </td>

                      <td className="px-4 py-3.5 font-mono font-bold text-amber-800">
                        {formatPrice(s?.advancesPaid ?? 0, currency)}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-1 font-mono text-xs font-black ${
                            netDue > 0
                              ? 'bg-orange-50 text-[#EA580C] border border-[#EA580C]/25'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {formatPrice(netDue, currency)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openShiftModal(member)}
                            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#18181B] hover:border-[#EA580C] hover:text-[#EA580C] transition"
                          >
                            <Clock className="h-3.5 w-3.5 text-[#EA580C]" />
                            + Log Shift / Hours
                          </button>

                          <button
                            type="button"
                            onClick={() => openPaymentModal(member, 'advance')}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#EA580C] px-2.5 py-1.5 text-[11px] font-black text-white hover:bg-[#C2410C] transition"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                            + Advance / Pay Salary
                          </button>

                          <button
                            type="button"
                            onClick={() => setHistoryMember(member)}
                            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-[#FAF8F5] px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-100 transition"
                          >
                            <History className="h-3.5 w-3.5" />
                            History
                          </button>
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

      {/* ADD / EDIT WORKER MODAL */}
      {workerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-lg font-black text-[#18181B]">
                {editingMember ? `Edit ${editingMember.full_name}` : 'Add Staff Member'}
              </h3>
              <button
                type="button"
                onClick={() => setWorkerModalOpen(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveWorker} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={wName}
                    onChange={(e) => setWName(e.target.value)}
                    placeholder="e.g. Marco Rossi"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">Role *</label>
                  <input
                    type="text"
                    required
                    list="visitloop-staff-roles"
                    value={wRole}
                    onChange={(e) => setWRole(e.target.value)}
                    placeholder="Chef, Waiter, Cashier..."
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                  <datalist id="visitloop-staff-roles">
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">Pay Type</label>
                  <select
                    value={wPayType}
                    onChange={(e) => setWPayType(e.target.value as StaffPayType)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#EA580C]"
                  >
                    <option value="monthly">Monthly Salary</option>
                    <option value="daily">Daily Shift Rate</option>
                    <option value="hourly">Hourly Rate</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    Base Rate ({currencySymbol}) *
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
                  <label className="mb-1 block text-xs font-bold text-stone-600">Phone</label>
                  <input
                    type="tel"
                    value={wPhone}
                    onChange={(e) => setWPhone(e.target.value)}
                    placeholder="+36 30 ..."
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">Notes</label>
                <input
                  type="text"
                  value={wNotes}
                  onChange={(e) => setWNotes(e.target.value)}
                  placeholder="Schedule preferences, bank IBAN, uniform size..."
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
                Active worker on current roster
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWorkerModalOpen(false)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#EA580C] px-5 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingMember ? 'Save Changes' : 'Add Worker'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LOG SHIFT / HOURS MODAL */}
      {shiftModalMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
                  Log Shift &amp; Tips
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">Work Date *</label>
                  <input
                    type="date"
                    required
                    value={sDate}
                    onChange={(e) => setSDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    Hours Worked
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
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    Shifts Count
                  </label>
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
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    Tips / Shift Bonus ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={sTips}
                    onChange={(e) => setSTips(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">Notes</label>
                <input
                  type="text"
                  value={sNotes}
                  onChange={(e) => setSNotes(e.target.value)}
                  placeholder="Evening dinner service, double shift..."
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShiftModalMember(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#18181B] px-5 py-2 text-xs font-black uppercase tracking-wide text-[#F59E0B] hover:bg-stone-800 disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Shift Log'}
                </button>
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
                  Record Payment / Advance ({selectedMonth})
                </p>
                <h3 className="text-lg font-black text-[#18181B]">
                  {payModalMember.full_name}
                </h3>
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
                <div className="mt-3 flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-stone-700">Remaining Net Balance Due:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPType('salary');
                      if (s.netBalanceDue > 0) setPAmount(String(s.netBalanceDue));
                    }}
                    className="font-mono font-black text-[#EA580C] underline"
                  >
                    {formatPrice(s.netBalanceDue, currency)} (Click to Fill)
                  </button>
                </div>
              );
            })()}

            <form onSubmit={handleSavePayment} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    Payment Type
                  </label>
                  <select
                    value={pType}
                    onChange={(e) => setPType(e.target.value as StaffPaymentType)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#EA580C]"
                  >
                    <option value="advance">Cash Advance</option>
                    <option value="salary">Monthly Salary Payout</option>
                    <option value="bonus">Extra Bonus</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">Method</label>
                  <select
                    value={pMethod}
                    onChange={(e) => setPMethod(e.target.value as StaffPaymentMethod)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#EA580C]"
                  >
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-600">
                    Amount ({currencySymbol}) *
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
                    Payment Date *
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
                <label className="mb-1 block text-xs font-bold text-stone-600">Notes</label>
                <input
                  type="text"
                  value={pNotes}
                  onChange={(e) => setPNotes(e.target.value)}
                  placeholder="Mid-month cash advance, IBAN transfer ref..."
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModalMember(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#EA580C] px-5 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] disabled:opacity-50"
                >
                  {submitting ? 'Recording...' : 'Record Payment'}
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
                  Worker Statement • {selectedMonth}
                </p>
                <h3 className="text-lg font-black text-[#18181B]">
                  {historyMember.full_name} ({historyMember.role})
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditWorkerModal(historyMember)}
                  className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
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
                      <span className="text-stone-500">Base Earned</span>
                      <p className="font-mono text-sm font-black text-[#18181B]">
                        {formatPrice(s.baseEarned, currency)}
                      </p>
                    </div>
                    <div>
                      <span className="text-stone-500">Tips &amp; Bonuses</span>
                      <p className="font-mono text-sm font-black text-emerald-700">
                        +{formatPrice(s.tipsAndBonuses, currency)}
                      </p>
                    </div>
                    <div>
                      <span className="text-stone-500">Advances &amp; Paid</span>
                      <p className="font-mono text-sm font-black text-amber-800">
                        -{formatPrice(s.totalPaid, currency)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#EA580C] font-bold">Net Balance Due</span>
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
                    Shifts &amp; Hours Logged ({historyLogs.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => openShiftModal(historyMember)}
                    className="text-xs font-bold text-[#EA580C] hover:underline"
                  >
                    + Log Shift
                  </button>
                </div>
                {historyLogs.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-stone-200 bg-white p-4 text-xs text-stone-500">
                    No shifts logged for {selectedMonth}.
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
                            {log.work_date} • {log.hours_worked}h ({log.shifts_count} shift
                            {log.shifts_count === 1 ? '' : 's'})
                          </p>
                          <p className="text-[11px] text-stone-500">
                            Tips/Bonus: {formatPrice(log.tips_or_bonus, currency)}
                            {log.notes ? ` • ${log.notes}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteEntry('work_log', log.id)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete shift log"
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
                    Advances &amp; Salary Payments ({historyPayments.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => openPaymentModal(historyMember, 'advance')}
                    className="text-xs font-bold text-[#EA580C] hover:underline"
                  >
                    + Add Payment
                  </button>
                </div>
                {historyPayments.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-stone-200 bg-white p-4 text-xs text-stone-500">
                    No advances or salary payments recorded for {selectedMonth}.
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
                              {pay.payment_type}
                            </span>
                            <span className="text-[10px] uppercase text-stone-500">
                              {pay.payment_method.replace('_', ' ')}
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
                          title="Delete payment entry"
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
                Delete Worker
              </button>
              <button
                type="button"
                onClick={() => setHistoryMember(null)}
                className="rounded-xl bg-[#18181B] px-4 py-2 text-xs font-bold text-white"
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
