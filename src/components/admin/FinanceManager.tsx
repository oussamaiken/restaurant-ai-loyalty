'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Banknote,
  Calendar,
  Download,
  ExternalLink,
  Loader2,
  PackagePlus,
  Plus,
  Receipt,
  Save,
  Trash2,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { ZReportModal } from '@/components/pos/ZReportModal';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { formatPrice, getCurrencySymbol } from '@/lib/currency';
import type {
  BusinessExpense,
  DailyZReport,
  ExpenseCategory,
  ExpensePaymentMethod,
  InventoryUnit,
} from '@/types/database';

interface DailyBreakdownRow {
  date: string;
  grossSales: number;
  ordersCount: number;
  expenses: number;
  payrollPaid: number;
  netProfit: number;
}

interface InventoryOption {
  id: string;
  name: string;
  unit: InventoryUnit;
  current_stock: number;
  unit_cost: number;
}

interface VatSummaryData {
  dineInRate: number;
  takeawayRate: number;
  dineInOrdersCount: number;
  dineInGross: number;
  dineInNet: number;
  dineInVat: number;
  takeawayOrdersCount: number;
  takeawayGross: number;
  takeawayNet: number;
  takeawayVat: number;
  totalVatCollected: number;
  totalNetSales: number;
  totalGrossSales: number;
}

interface VatOrderLedgerRow {
  id: string;
  date: string;
  tracking_code: string;
  order_type: string;
  payment_method: string;
  net_amount: number;
  vat_rate_percent: number;
  vat_amount: number;
  total: number;
  deposit_credited: number;
}

interface FinanceResponse {
  mode: 'month' | 'date';
  periodLabel: string;
  month: string;
  financeTablesAvailable: boolean;
  zReportTablesAvailable: boolean;
  summary: {
    grossPosSales: number;
    cashSales: number;
    cardSales: number;
    splitSales: number;
    totalOrdersCount: number;
    totalExpenses: number;
    staffPayroll: number;
    trueNetProfit: number;
    profitMarginPct: number;
  };
  expenses: BusinessExpense[];
  dailyBreakdown: DailyBreakdownRow[];
  zReports: DailyZReport[];
  vatSettings?: {
    vat_dine_in_percent: number;
    vat_takeaway_percent: number;
  };
  vatSummary?: VatSummaryData;
  vatOrderLedger?: VatOrderLedgerRow[];
  inventoryOptions: InventoryOption[];
  error?: string;
}

interface FinanceManagerProps {
  currency: string;
  restaurantName: string;
  restaurantSlug: string;
  restaurantId: string;
}

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  supplier_stock: 'Supplier Stock / Ingredients',
  utilities: 'Utilities (Electric / Water / Gas)',
  rent: 'Rent & Lease',
  maintenance: 'Equipment & Maintenance',
  marketing: 'Marketing & Promos',
  other: 'Other Operating Expense',
};

function csvEscape(val: string | number): string {
  const s = String(val);
  if (/[,"\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function FinanceManager({
  currency,
  restaurantName,
  restaurantSlug,
  restaurantId,
}: FinanceManagerProps) {
  const currencySymbol = getCurrencySymbol(currency);
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [todayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [subTab, setSubTab] = useState<'expenses' | 'daily' | 'zreports'>('expenses');

  const [loading, setLoading] = useState(true);
  const [tablesAvailable, setTablesAvailable] = useState(true);
  const [summary, setSummary] = useState<FinanceResponse['summary']>({
    grossPosSales: 0,
    cashSales: 0,
    cardSales: 0,
    splitSales: 0,
    totalOrdersCount: 0,
    totalExpenses: 0,
    staffPayroll: 0,
    trueNetProfit: 0,
    profitMarginPct: 0,
  });
  const [expenses, setExpenses] = useState<BusinessExpense[]>([]);
  const [dailyBreakdown, setDailyBreakdown] = useState<DailyBreakdownRow[]>([]);
  const [zReports, setZReports] = useState<DailyZReport[]>([]);
  const [inventoryOptions, setInventoryOptions] = useState<InventoryOption[]>([]);
  const [vatSummary, setVatSummary] = useState<VatSummaryData | null>(null);
  const [vatOrderLedger, setVatOrderLedger] = useState<VatOrderLedgerRow[]>([]);
  const [dineInVatInput, setDineInVatInput] = useState('27');
  const [takeawayVatInput, setTakeawayVatInput] = useState('5');
  const [savingVat, setSavingVat] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [showZReportModal, setShowZReportModal] = useState(false);

  // Expense form state
  const [expDate, setExpDate] = useState(todayDate);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('supplier_stock');
  const [expVendor, setExpVendor] = useState('');
  const [expInvoiceNo, setExpInvoiceNo] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState<ExpensePaymentMethod>('cash');
  const [expRestockId, setExpRestockId] = useState('');
  const [expRestockQty, setExpRestockQty] = useState('');
  const [expReceiptUrl, setExpReceiptUrl] = useState('');
  const [expNotes, setExpNotes] = useState('');

  const loadFinance = useCallback(async (month: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/finance?month=${encodeURIComponent(month)}`, {
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as FinanceResponse;
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not load finance report');
        return;
      }
      setTablesAvailable(json.financeTablesAvailable);
      if (json.summary) setSummary(json.summary);
      setExpenses(json.expenses ?? []);
      setDailyBreakdown(json.dailyBreakdown ?? []);
      setZReports(json.zReports ?? []);
      setInventoryOptions(json.inventoryOptions ?? []);
      if (json.vatSummary) setVatSummary(json.vatSummary);
      setVatOrderLedger(json.vatOrderLedger ?? []);
      if (json.vatSettings) {
        setDineInVatInput(String(json.vatSettings.vat_dine_in_percent ?? 27));
        setTakeawayVatInput(String(json.vatSettings.vat_takeaway_percent ?? 5));
      }
    } catch {
      setErrorMsg('Network error loading finance data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadFinance(selectedMonth);
    });
    return () => {
      active = false;
    };
  }, [selectedMonth, loadFinance]);

  async function handleReceiptUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingReceipt(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('kind', 'receipt');
      const res = await fetch('/api/admin/logo', {
        method: 'POST',
        body: fd,
      });
      const json = (await res.json().catch(() => ({}))) as { image_url?: string; error?: string };
      if (!res.ok || !json.image_url) {
        setErrorMsg(json.error || 'Could not upload receipt photo');
        return;
      }
      setExpReceiptUrl(json.image_url);
      setStatusMsg('Invoice photo uploaded and attached.');
    } catch {
      setErrorMsg('Network error uploading receipt photo');
    } finally {
      setUploadingReceipt(false);
    }
  }

  async function handleSaveExpense(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const res = await fetch('/api/admin/finance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expense_date: expDate,
          category: expCategory,
          vendor_name: expVendor,
          invoice_number: expInvoiceNo,
          amount: Number(expAmount || 0),
          payment_method: expMethod,
          receipt_image_url: expReceiptUrl,
          restock_inventory_id: expRestockId || null,
          restock_quantity: expRestockId ? Number(expRestockQty || 0) : 0,
          notes: expNotes,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not save expense');
        return;
      }
      setStatusMsg(
        `Logged ${CATEGORY_LABELS[expCategory]} expense (${formatPrice(Number(expAmount || 0), currency)})${expRestockId && Number(expRestockQty) > 0 ? ' + restocked inventory' : ''}`
      );
      setExpVendor('');
      setExpInvoiceNo('');
      setExpAmount('');
      setExpRestockId('');
      setExpRestockQty('');
      setExpReceiptUrl('');
      setExpNotes('');
      await loadFinance(selectedMonth);
    } catch {
      setErrorMsg('Network error recording expense');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteExpense(id: string) {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/finance?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(json.error || 'Could not delete expense');
        return;
      }
      await loadFinance(selectedMonth);
    } catch {
      setErrorMsg('Network error deleting expense');
    }
  }

  function handleExportCsv() {
    const headers = [
      'Date',
      'Category',
      'Vendor',
      'Invoice #',
      'Amount',
      'Payment Method',
      'Notes',
    ];
    const rows = expenses.map((e) =>
      [
        e.expense_date,
        CATEGORY_LABELS[e.category],
        e.vendor_name,
        e.invoice_number,
        e.amount.toFixed(2),
        e.payment_method,
        e.notes,
      ]
        .map(csvEscape)
        .join(',')
    );
    const csvContent = [headers.map(csvEscape).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${restaurantSlug}-finance-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSaveVatSettings(e: FormEvent) {
    e.preventDefault();
    setSavingVat(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/restaurant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vat_dine_in_percent: Number(dineInVatInput || 0),
          vat_takeaway_percent: Number(takeawayVatInput || 0),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not update VAT settings');
        return;
      }
      setStatusMsg(
        `VAT rates updated: Dine-In ${dineInVatInput}% • Takeaway ${takeawayVatInput}%`
      );
      await loadFinance(selectedMonth);
    } catch {
      setErrorMsg('Network error updating VAT settings');
    } finally {
      setSavingVat(false);
    }
  }

  function handleExportAccountantCsv() {
    const headers = [
      'Date',
      'Order #',
      'Type',
      'Payment Method',
      'Net Amount',
      'VAT %',
      'VAT Amount',
      'Gross Total',
      'Deposit Credited',
    ];
    const rows = vatOrderLedger.map((r) =>
      [
        r.date,
        r.tracking_code,
        r.order_type === 'takeaway' ? 'Takeaway' : 'Dine-In',
        r.payment_method,
        r.net_amount.toFixed(2),
        `${r.vat_rate_percent}%`,
        r.vat_amount.toFixed(2),
        r.total.toFixed(2),
        r.deposit_credited.toFixed(2),
      ]
        .map(csvEscape)
        .join(',')
    );
    const csvContent = [headers.map(csvEscape).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${restaurantSlug}-accountant-vat-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-4 rounded-3xl border border-stone-200/80 bg-white p-5 sm:p-6 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <BrushBadge
            variant="tag"
            brushClassName="text-[#EA580C]/15"
            className="px-3.5 py-0.5"
            contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
          >
            FINANCE, SUPPLIER INVOICES &amp; NET PROFIT
          </BrushBadge>
          <h2 className="font-display text-2xl font-black uppercase tracking-tight text-[#18181B]">
            Profit, Expenses &amp; Cash Closing
          </h2>
          <p className="text-xs text-stone-500">
            Track gross POS sales vs supplier bills, utility expenses, staff payroll, and Z-Report
            closings for <strong>{restaurantName}</strong> ({currency}).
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
              aria-label="Finance month"
            />
          </label>

          <ActionTooltip
            text="Counts the cash drawer at closing time and compares expected vs. actual cash."
            placement="bottom"
          >
            <button
              type="button"
              onClick={() => setShowZReportModal(true)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#18181B] px-4 py-2.5 text-xs font-black uppercase tracking-wide text-[#F59E0B] shadow-xs hover:bg-stone-800 transition"
            >
              <Receipt className="h-4 w-4" />
              End-of-Day Z-Report
            </button>
          </ActionTooltip>

          <ActionTooltip
            text="Downloads this month's logged supplier invoices and expenses as a CSV spreadsheet."
            placement="bottom"
          >
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={expenses.length === 0}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-black text-[#18181B] shadow-xs hover:border-[#EA580C] hover:text-[#EA580C] disabled:opacity-45"
            >
              <Download className="h-4 w-4 text-[#EA580C]" />
              Export Expenses CSV
            </button>
          </ActionTooltip>
        </div>
      </div>

      {!tablesAvailable && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
          Finance tables (<code>business_expenses</code>, <code>daily_z_reports</code>) have not
          been migrated in Supabase yet. Run{' '}
          <code>supabase/migrations/add_inventory_finance_zreport.sql</code> in Supabase.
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

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Gross POS Sales
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#EA580C]">
              <Receipt className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {formatPrice(summary.grossPosSales, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {summary.totalOrdersCount} paid orders • Cash{' '}
            {formatPrice(summary.cashSales, currency)} / Card{' '}
            {formatPrice(summary.cardSales, currency)}
          </p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Supplier &amp; Bills Expenses
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100 text-[#18181B]">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {formatPrice(summary.totalExpenses, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {expenses.length} recorded invoices &amp; bills ({selectedMonth})
          </p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Staff Payroll
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100 text-[#EA580C]">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {formatPrice(summary.staffPayroll, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-500">Salaries, advances &amp; bonuses paid</p>
        </div>

        <div
          className={`rounded-3xl border p-5 shadow-xs ${
            summary.trueNetProfit >= 0
              ? 'border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-white'
              : 'border-red-200 bg-gradient-to-br from-red-50/80 to-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-extrabold uppercase tracking-wider ${
                summary.trueNetProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              True Net Profit
            </span>
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-xl text-white ${
                summary.trueNetProfit >= 0 ? 'bg-emerald-600' : 'bg-red-600'
              }`}
            >
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p
            className={`mt-3 font-display text-3xl font-black ${
              summary.trueNetProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {formatPrice(summary.trueNetProfit, currency)}
          </p>
          <p className="mt-1 text-xs font-bold text-stone-600">
            Net Margin: {summary.profitMarginPct.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Accountant VAT Summary & Tax Rates */}
      <div className="rounded-3xl border border-stone-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <BrushBadge
              variant="tag"
              brushClassName="text-[#EA580C]/15"
              className="px-3.5 py-0.5"
              contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
            >
              AUTOMATIC VAT SPLITTING
            </BrushBadge>
            <h3 className="mt-1 text-base font-black uppercase tracking-tight text-[#18181B]">
              Tax Settings &amp; Accountant VAT Summary
            </h3>
            <p className="text-xs text-stone-500">
              POS orders automatically apply Dine-In vs. Takeaway VAT rates and export ready-to-file
              bookkeeping CSVs.
            </p>
          </div>

          <ActionTooltip
            text="Exports monthly sales split by Dine-In and Takeaway VAT rates for your accountant."
            placement="left"
          >
            <button
              type="button"
              disabled={vatOrderLedger.length === 0}
              onClick={handleExportAccountantCsv}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#18181B] px-4 py-2.5 text-xs font-black uppercase tracking-wide text-[#F59E0B] hover:bg-stone-800 disabled:opacity-45 transition"
            >
              <Download className="h-4 w-4" />
              Download Accountant Report (CSV)
            </button>
          </ActionTooltip>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleSaveVatSettings}
            className="lg:col-span-5 grid grid-cols-2 gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4"
          >
            <div>
              <label className="mb-1 block text-[11px] font-bold text-stone-600">
                Dine-In VAT %
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={dineInVatInput}
                onChange={(e) => setDineInVatInput(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-black outline-none focus:border-[#EA580C]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-stone-600">
                Takeaway VAT %
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={takeawayVatInput}
                onChange={(e) => setTakeawayVatInput(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-black outline-none focus:border-[#EA580C]"
              />
            </div>
            <div className="col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={savingVat}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingVat ? 'Saving...' : 'Save VAT Rates'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-stone-500">
                Dine-In ({vatSummary?.dineInRate ?? Number(dineInVatInput)}%)
              </p>
              <p className="mt-1 font-mono text-base font-black text-[#18181B]">
                {formatPrice(vatSummary?.dineInGross ?? 0, currency)}
              </p>
              <p className="mt-0.5 text-[11px] text-stone-600">
                Net {formatPrice(vatSummary?.dineInNet ?? 0, currency)} · VAT{' '}
                {formatPrice(vatSummary?.dineInVat ?? 0, currency)}
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-stone-500">
                Takeaway ({vatSummary?.takeawayRate ?? Number(takeawayVatInput)}%)
              </p>
              <p className="mt-1 font-mono text-base font-black text-[#18181B]">
                {formatPrice(vatSummary?.takeawayGross ?? 0, currency)}
              </p>
              <p className="mt-0.5 text-[11px] text-stone-600">
                Net {formatPrice(vatSummary?.takeawayNet ?? 0, currency)} · VAT{' '}
                {formatPrice(vatSummary?.takeawayVat ?? 0, currency)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#EA580C]/25 bg-orange-50/70 p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
                Total VAT Collected
              </p>
              <p className="mt-1 font-mono text-base font-black text-[#EA580C]">
                {formatPrice(vatSummary?.totalVatCollected ?? 0, currency)}
              </p>
              <p className="mt-0.5 text-[11px] font-bold text-stone-600">
                Pre-Tax Net: {formatPrice(vatSummary?.totalNetSales ?? 0, currency)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Log Expense / Supplier Invoice Form */}
      <div className="rounded-3xl border border-stone-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black uppercase tracking-tight text-[#18181B]">
              Log Supplier Invoice or Daily Expense
            </h3>
            <p className="text-xs text-stone-500">
              Optionally link a supplier invoice to auto-increment raw ingredient stock and restore
              sold-out dishes.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveExpense} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">Date *</label>
            <input
              type="date"
              required
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">Category *</label>
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
            >
              {(Object.entries(CATEGORY_LABELS) as [ExpenseCategory, string][]).map(
                ([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">Vendor / Payee *</label>
            <input
              type="text"
              required
              value={expVendor}
              onChange={(e) => setExpVendor(e.target.value)}
              placeholder="Metro Wholesale, Electric Co..."
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">
              Amount ({currencySymbol}) *
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="250.00"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">Invoice #</label>
            <input
              type="text"
              value={expInvoiceNo}
              onChange={(e) => setExpInvoiceNo(e.target.value)}
              placeholder="INV-2026-041"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">Payment Method</label>
            <select
              value={expMethod}
              onChange={(e) => setExpMethod(e.target.value as ExpensePaymentMethod)}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
            >
              <option value="cash">Cash (Deducts from Drawer)</option>
              <option value="card">Business Card</option>
              <option value="bank_transfer">Bank Transfer</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">
              Auto-Restock Ingredient (Optional)
            </label>
            <select
              value={expRestockId}
              onChange={(e) => setExpRestockId(e.target.value)}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
            >
              <option value="">None (Expense only)</option>
              {inventoryOptions.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.name} ({inv.current_stock} {inv.unit})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">
              Restock Qty
            </label>
            <input
              type="number"
              min="0"
              step="0.001"
              disabled={!expRestockId}
              value={expRestockQty}
              onChange={(e) => setExpRestockQty(e.target.value)}
              placeholder="e.g. 20"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C] disabled:bg-stone-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-stone-600">Notes</label>
            <input
              type="text"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder="Weekly mozzarella & flour delivery..."
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
            />
          </div>

          <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs font-bold text-[#18181B] hover:border-[#EA580C]">
              {uploadingReceipt ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EA580C]" />
              ) : (
                <Upload className="h-3.5 w-3.5 text-[#EA580C]" />
              )}
              {expReceiptUrl ? 'Invoice Attached' : 'Attach Invoice Photo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                disabled={uploadingReceipt}
                onChange={(e) => void handleReceiptUpload(e)}
                className="hidden"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-5 py-2 text-xs font-black uppercase tracking-wide text-white shadow-xs hover:bg-[#C2410C] disabled:opacity-50 transition"
            >
              <Plus className="h-4 w-4" />
              {submitting ? 'Saving...' : 'Record Expense'}
            </button>
          </div>
        </form>
      </div>

      {/* Sub-Tabs for Ledger / Daily P&L / Z-Reports */}
      <div className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-[#FAF8F5] px-5 py-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['expenses', `Expense & Invoice Ledger (${expenses.length})`],
                ['daily', `Daily Profit Breakdown (${dailyBreakdown.length})`],
                ['zreports', `Cash Z-Report History (${zReports.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSubTab(key)}
                className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${
                  subTab === key
                    ? 'bg-[#18181B] text-[#F59E0B]'
                    : 'bg-white text-stone-600 border border-stone-200 hover:text-[#18181B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#EA580C]" />
            Loading finance ledger...
          </div>
        ) : subTab === 'expenses' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-100 bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-black">Date</th>
                  <th className="px-4 py-3 font-black">Vendor &amp; Category</th>
                  <th className="px-4 py-3 font-black">Invoice #</th>
                  <th className="px-4 py-3 font-black">Method</th>
                  <th className="px-4 py-3 font-black">Amount</th>
                  <th className="px-4 py-3 font-black">Restock / Receipt</th>
                  <th className="px-4 py-3 font-black text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {expenses.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-stone-500">
                      No expenses recorded for {selectedMonth}.
                    </td>
                  </tr>
                ) : (
                  expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-[#FAF8F5]/70">
                      <td className="px-4 py-3 font-semibold text-stone-700">{exp.expense_date}</td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#18181B]">{exp.vendor_name}</p>
                        <p className="text-[11px] text-stone-500">{CATEGORY_LABELS[exp.category]}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-stone-600">
                        {exp.invoice_number || '—'}
                      </td>
                      <td className="px-4 py-3 uppercase text-[10px] font-bold text-stone-600">
                        {exp.payment_method.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3 font-mono font-black text-[#18181B]">
                        {formatPrice(exp.amount, currency)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {exp.restock_quantity > 0 && (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <PackagePlus className="h-3 w-3" />+{exp.restock_quantity} stock
                            </span>
                          )}
                          {exp.receipt_image_url && (
                            <a
                              href={exp.receipt_image_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-[#EA580C] hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Invoice
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteExpense(exp.id)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete expense"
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
        ) : subTab === 'daily' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-100 bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-black">Date</th>
                  <th className="px-4 py-3 font-black">Paid Orders</th>
                  <th className="px-4 py-3 font-black">Gross Sales</th>
                  <th className="px-4 py-3 font-black">Expenses</th>
                  <th className="px-4 py-3 font-black">Payroll Paid</th>
                  <th className="px-4 py-3 font-black text-right">Net Day Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {dailyBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                      No POS orders, expenses, or payroll entries yet in {selectedMonth}.
                    </td>
                  </tr>
                ) : (
                  dailyBreakdown.map((day) => (
                    <tr key={day.date} className="hover:bg-[#FAF8F5]/70">
                      <td className="px-4 py-3 font-bold text-[#18181B]">{day.date}</td>
                      <td className="px-4 py-3 text-stone-600">{day.ordersCount}</td>
                      <td className="px-4 py-3 font-mono font-bold text-[#18181B]">
                        {formatPrice(day.grossSales, currency)}
                      </td>
                      <td className="px-4 py-3 font-mono text-amber-800">
                        -{formatPrice(day.expenses, currency)}
                      </td>
                      <td className="px-4 py-3 font-mono text-amber-800">
                        -{formatPrice(day.payrollPaid, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-black">
                        <span
                          className={
                            day.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
                          }
                        >
                          {formatPrice(day.netProfit, currency)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-100 bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-black">Report Date</th>
                  <th className="px-4 py-3 font-black">Closed By</th>
                  <th className="px-4 py-3 font-black">Gross Sales</th>
                  <th className="px-4 py-3 font-black">Expected Cash</th>
                  <th className="px-4 py-3 font-black">Counted Cash</th>
                  <th className="px-4 py-3 font-black text-right">Cash Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {zReports.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                      No End-of-Day Z-Reports saved in {selectedMonth}. Click{' '}
                      <strong>End-of-Day Z-Report</strong> above to close today&apos;s drawer.
                    </td>
                  </tr>
                ) : (
                  zReports.map((z) => (
                    <tr key={z.id} className="hover:bg-[#FAF8F5]/70">
                      <td className="px-4 py-3 font-bold text-[#18181B]">{z.report_date}</td>
                      <td className="px-4 py-3 text-stone-700">{z.closed_by}</td>
                      <td className="px-4 py-3 font-mono font-bold text-[#18181B]">
                        {formatPrice(z.total_gross_sales, currency)} ({z.total_orders_count})
                      </td>
                      <td className="px-4 py-3 font-mono text-stone-600">
                        {formatPrice(z.opening_float + z.expected_cash_sales, currency)}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-[#18181B]">
                        {formatPrice(z.counted_cash, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-black">
                        <span
                          className={
                            z.cash_difference < 0
                              ? 'text-red-600'
                              : z.cash_difference === 0
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                          }
                        >
                          {z.cash_difference > 0 ? '+' : ''}
                          {formatPrice(z.cash_difference, currency)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showZReportModal && (
        <ZReportModal
          restaurant={{
            id: restaurantId,
            name: restaurantName,
            slug: restaurantSlug,
            currency,
          }}
          onClose={() => setShowZReportModal(false)}
          onSaved={() => {
            void loadFinance(selectedMonth);
          }}
        />
      )}
    </div>
  );
}
