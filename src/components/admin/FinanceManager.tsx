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
import { useLanguage } from '@/lib/i18n';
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
  const { tr } = useLanguage();
  const currencySymbol = getCurrencySymbol(currency);

  function getCategoryLabel(cat: ExpenseCategory): string {
    switch (cat) {
      case 'supplier_stock':
        return tr('Supplier Stock / Ingredients', 'Beszállítói készlet / Alapanyagok');
      case 'utilities':
        return tr('Utilities (Electric / Water / Gas)', 'Rezsi (Áram / Víz / Gáz)');
      case 'rent':
        return tr('Rent & Lease', 'Bérleti díj és lízing');
      case 'maintenance':
        return tr('Equipment & Maintenance', 'Eszközök és karbantartás');
      case 'marketing':
        return tr('Marketing & Promos', 'Marketing és promóciók');
      case 'other':
        return tr('Other Operating Expense', 'Egyéb működési költség');
    }
  }

  function getPaymentMethodLabel(method: string): string {
    switch (method) {
      case 'cash':
        return tr('Cash', 'Készpénz');
      case 'card':
        return tr('Card', 'Kártya');
      case 'bank_transfer':
        return tr('Bank Transfer', 'Átutalás');
      default:
        return method.replace('_', ' ');
    }
  }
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
        setErrorMsg(json.error || tr('Could not load finance report', 'Nem sikerült betölteni a pénzügyi jelentést'));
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
      setErrorMsg(tr('Network error loading finance data', 'Hálózati hiba a pénzügyi adatok betöltésekor'));
    } finally {
      setLoading(false);
    }
  }, [tr]);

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
        setErrorMsg(json.error || tr('Could not upload receipt photo', 'Nem sikerült feltölteni a számlafotót'));
        return;
      }
      setExpReceiptUrl(json.image_url);
      setStatusMsg(tr('Invoice photo uploaded and attached.', 'Számlafotó feltöltve és csatolva.'));
    } catch {
      setErrorMsg(tr('Network error uploading receipt photo', 'Hálózati hiba a számlafotó feltöltésekor'));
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
        setErrorMsg(json.error || tr('Could not save expense', 'Nem sikerült menteni a kiadást'));
        return;
      }
      setStatusMsg(
        tr(
          `Logged ${CATEGORY_LABELS[expCategory]} expense (${formatPrice(Number(expAmount || 0), currency)})${expRestockId && Number(expRestockQty) > 0 ? ' + restocked inventory' : ''}`,
          `Rögzítve: ${getCategoryLabel(expCategory)} (${formatPrice(Number(expAmount || 0), currency)})${expRestockId && Number(expRestockQty) > 0 ? ' + készlet feltöltve' : ''}`
        )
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
      setErrorMsg(tr('Network error recording expense', 'Hálózati hiba a kiadás rögzítésekor'));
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
        setErrorMsg(json.error || tr('Could not delete expense', 'Nem sikerült törölni a kiadást'));
        return;
      }
      await loadFinance(selectedMonth);
    } catch {
      setErrorMsg(tr('Network error deleting expense', 'Hálózati hiba a kiadás törlésekor'));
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
        setErrorMsg(json.error || tr('Could not update VAT settings', 'Nem sikerült frissíteni az ÁFA-beállításokat'));
        return;
      }
      setStatusMsg(
        tr(
          `VAT rates updated: Dine-In ${dineInVatInput}% • Takeaway ${takeawayVatInput}%`,
          `ÁFA-kulcsok frissítve: Helyben fogyasztás ${dineInVatInput}% • Elvitel ${takeawayVatInput}%`
        )
      );
      await loadFinance(selectedMonth);
    } catch {
      setErrorMsg(tr('Network error updating VAT settings', 'Hálózati hiba az ÁFA-beállítások frissítésekor'));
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
            {tr('FINANCE, SUPPLIER INVOICES & NET PROFIT', 'PÉNZÜGYEK, BESZÁLLÍTÓI SZÁMLÁK ÉS NETTÓ PROFIT')}
          </BrushBadge>
          <h2 className="font-display text-2xl font-black uppercase tracking-tight text-[#18181B]">
            {tr('Profit, Expenses & Cash Closing', 'Profit, kiadások és pénztárzárás')}
          </h2>
          <p className="text-xs text-stone-500">
            {tr(
              'Track gross POS sales vs supplier bills, utility expenses, staff payroll, and Z-Report closings for',
              'Kövesd a bruttó kasszaforgalmat, beszállítói számlákat, rezsit, bérszámfejtést és Z-jelentéseket:'
            )}{' '}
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
              aria-label={tr('Finance month', 'Pénzügyi hónap')}
            />
          </label>

          <ActionTooltip
            text={tr(
              'Counts the cash drawer at closing time and compares expected vs. actual cash.',
              'Záráskor összeszámolja a kasszafiókot, és összehasonlítja a várt és a tényleges készpénzt.'
            )}
            placement="bottom"
          >
            <button
              type="button"
              onClick={() => setShowZReportModal(true)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#18181B] px-4 py-2.5 text-xs font-black uppercase tracking-wide text-[#F59E0B] shadow-xs hover:bg-stone-800 transition"
            >
              <Receipt className="h-4 w-4" />
              {tr('End-of-Day Z-Report', 'Napi Z-jelentés')}
            </button>
          </ActionTooltip>

          <ActionTooltip
            text={tr(
              "Downloads this month's logged supplier invoices and expenses as a CSV spreadsheet.",
              'Letölti a hónap rögzített beszállítói számláit és kiadásait CSV-táblázatként.'
            )}
            placement="bottom"
          >
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={expenses.length === 0}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-black text-[#18181B] shadow-xs hover:border-[#EA580C] hover:text-[#EA580C] disabled:opacity-45"
            >
              <Download className="h-4 w-4 text-[#EA580C]" />
              {tr('Export Expenses CSV', 'Kiadások exportálása (CSV)')}
            </button>
          </ActionTooltip>
        </div>
      </div>

      {!tablesAvailable && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
          {tr('Finance tables', 'A pénzügyi táblák')} (<code>business_expenses</code>,{' '}
          <code>daily_z_reports</code>){' '}
          {tr('have not been migrated in Supabase yet. Run', 'még nincsenek migrálva a Supabase-ben. Futtasd a')}{' '}
          <code>supabase/migrations/add_inventory_finance_zreport.sql</code>{' '}
          {tr('in Supabase.', 'fájlt a Supabase-ben.')}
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

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Gross POS Sales', 'Bruttó kasszaforgalom')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#EA580C]">
              <Receipt className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {formatPrice(summary.grossPosSales, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {summary.totalOrdersCount} {tr('paid orders', 'fizetett rendelés')} • {tr('Cash', 'Készpénz')}{' '}
            {formatPrice(summary.cashSales, currency)} / {tr('Card', 'Kártya')}{' '}
            {formatPrice(summary.cardSales, currency)}
          </p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Supplier & Bills Expenses', 'Beszállítói és egyéb kiadások')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100 text-[#18181B]">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {formatPrice(summary.totalExpenses, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {expenses.length} {tr('recorded invoices & bills', 'rögzített számla és tétel')} ({selectedMonth})
          </p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Staff Payroll', 'Személyzeti bérköltség')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100 text-[#EA580C]">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">
            {formatPrice(summary.staffPayroll, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {tr('Salaries, advances & bonuses paid', 'Kifizetett fizetések, előlegek és bónuszok')}
          </p>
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
              {tr('True Net Profit', 'Tényleges nettó profit')}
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
            {tr('Net Margin:', 'Nettó árrés:')} {summary.profitMarginPct.toFixed(1)}%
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
              {tr('AUTOMATIC VAT SPLITTING', 'AUTOMATIKUS ÁFA-MEGOSZTÁS')}
            </BrushBadge>
            <h3 className="mt-1 text-base font-black uppercase tracking-tight text-[#18181B]">
              {tr('Tax Settings & Accountant VAT Summary', 'Adóbeállítások és könyvelői ÁFA-összesítő')}
            </h3>
            <p className="text-xs text-stone-500">
              {tr(
                'POS orders automatically apply Dine-In vs. Takeaway VAT rates and export ready-to-file bookkeeping CSVs.',
                'A kasszarendelések automatikusan alkalmazzák a helyben fogyasztás vs. elviteli ÁFA-kulcsokat, és könyvelésre kész CSV-t exportálnak.'
              )}
            </p>
          </div>

          <ActionTooltip
            text={tr(
              'Exports monthly sales split by Dine-In and Takeaway VAT rates for your accountant.',
              'Exportálja a havi forgalmat helyben fogyasztási és elviteli ÁFA-kulcsok szerint a könyvelő számára.'
            )}
            placement="left"
          >
            <button
              type="button"
              disabled={vatOrderLedger.length === 0}
              onClick={handleExportAccountantCsv}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#18181B] px-4 py-2.5 text-xs font-black uppercase tracking-wide text-[#F59E0B] hover:bg-stone-800 disabled:opacity-45 transition"
            >
              <Download className="h-4 w-4" />
              {tr('Download Accountant Report (CSV)', 'Könyvelői jelentés letöltése (CSV)')}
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
                {tr('Dine-In VAT %', 'Helyben fogyasztás ÁFA %')}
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
                {tr('Takeaway VAT %', 'Elviteles ÁFA %')}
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
                {savingVat ? tr('Saving...', 'Mentés...') : tr('Save VAT Rates', 'ÁFA-kulcsok mentése')}
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-stone-500">
                {tr('Dine-In', 'Helyben')} ({vatSummary?.dineInRate ?? Number(dineInVatInput)}%)
              </p>
              <p className="mt-1 font-mono text-base font-black text-[#18181B]">
                {formatPrice(vatSummary?.dineInGross ?? 0, currency)}
              </p>
              <p className="mt-0.5 text-[11px] text-stone-600">
                {tr('Net', 'Nettó')} {formatPrice(vatSummary?.dineInNet ?? 0, currency)} · {tr('VAT', 'ÁFA')}{' '}
                {formatPrice(vatSummary?.dineInVat ?? 0, currency)}
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-stone-500">
                {tr('Takeaway', 'Elvitel')} ({vatSummary?.takeawayRate ?? Number(takeawayVatInput)}%)
              </p>
              <p className="mt-1 font-mono text-base font-black text-[#18181B]">
                {formatPrice(vatSummary?.takeawayGross ?? 0, currency)}
              </p>
              <p className="mt-0.5 text-[11px] text-stone-600">
                {tr('Net', 'Nettó')} {formatPrice(vatSummary?.takeawayNet ?? 0, currency)} · {tr('VAT', 'ÁFA')}{' '}
                {formatPrice(vatSummary?.takeawayVat ?? 0, currency)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#EA580C]/25 bg-orange-50/70 p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
                {tr('Total VAT Collected', 'Összes beszedett ÁFA')}
              </p>
              <p className="mt-1 font-mono text-base font-black text-[#EA580C]">
                {formatPrice(vatSummary?.totalVatCollected ?? 0, currency)}
              </p>
              <p className="mt-0.5 text-[11px] font-bold text-stone-600">
                {tr('Pre-Tax Net:', 'Adózás előtti nettó:')} {formatPrice(vatSummary?.totalNetSales ?? 0, currency)}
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
              {tr('Log Supplier Invoice or Daily Expense', 'Beszállítói számla vagy napi kiadás rögzítése')}
            </h3>
            <p className="text-xs text-stone-500">
              {tr(
                'Optionally link a supplier invoice to auto-increment raw ingredient stock and restore sold-out dishes.',
                'Opcionálisan köss össze egy beszállítói számlát az alapanyagkészlet automatikus növeléséhez és a kifogyott ételek visszaállításához.'
              )}
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveExpense} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Date *', 'Dátum *')}</label>
            <input
              type="date"
              required
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Category *', 'Kategória *')}</label>
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
            >
              {(Object.keys(CATEGORY_LABELS) as ExpenseCategory[]).map((key) => (
                <option key={key} value={key}>
                  {getCategoryLabel(key)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Vendor / Payee *', 'Szállító / Kedvezményezett *')}</label>
            <input
              type="text"
              required
              value={expVendor}
              onChange={(e) => setExpVendor(e.target.value)}
              placeholder={tr('Metro Wholesale, Electric Co...', 'Metro Nagyker, Áramszolgáltató...')}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">
              {tr('Amount', 'Összeg')} ({currencySymbol}) *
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
            <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Invoice #', 'Számlaszám')}</label>
            <input
              type="text"
              value={expInvoiceNo}
              onChange={(e) => setExpInvoiceNo(e.target.value)}
              placeholder="INV-2026-041"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Payment Method', 'Fizetési mód')}</label>
            <select
              value={expMethod}
              onChange={(e) => setExpMethod(e.target.value as ExpensePaymentMethod)}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
            >
              <option value="cash">{tr('Cash (Deducts from Drawer)', 'Készpénz (Kasszafiókból levonva)')}</option>
              <option value="card">{tr('Business Card', 'Céges kártya')}</option>
              <option value="bank_transfer">{tr('Bank Transfer', 'Banki átutalás')}</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">
              {tr('Auto-Restock Ingredient (Optional)', 'Automatikus alapanyag-feltöltés (Opcionális)')}
            </label>
            <select
              value={expRestockId}
              onChange={(e) => setExpRestockId(e.target.value)}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#EA580C]"
            >
              <option value="">{tr('None (Expense only)', 'Nincs (Csak kiadás)')}</option>
              {inventoryOptions.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.name} ({inv.current_stock} {inv.unit})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-600">
              {tr('Restock Qty', 'Feltöltési mennyiség')}
            </label>
            <input
              type="number"
              min="0"
              step="0.001"
              disabled={!expRestockId}
              value={expRestockQty}
              onChange={(e) => setExpRestockQty(e.target.value)}
              placeholder={tr('e.g. 20', 'pl. 20')}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C] disabled:bg-stone-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-stone-600">{tr('Notes', 'Megjegyzés')}</label>
            <input
              type="text"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder={tr('Weekly mozzarella & flour delivery...', 'Heti mozzarella és lisztszállítmány...')}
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
              {expReceiptUrl ? tr('Invoice Attached', 'Számla csatolva') : tr('Attach Invoice Photo', 'Számlafotó csatolása')}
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
              {submitting ? tr('Saving...', 'Mentés...') : tr('Record Expense', 'Kiadás rögzítése')}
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
                ['expenses', `${tr('Expense & Invoice Ledger', 'Kiadási és számlakönyv')} (${expenses.length})`],
                ['daily', `${tr('Daily Profit Breakdown', 'Napi profit bontás')} (${dailyBreakdown.length})`],
                ['zreports', `${tr('Cash Z-Report History', 'Készpénzes Z-jelentés előzmények')} (${zReports.length})`],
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
            {tr('Loading finance ledger...', 'Pénzügyi főkönyv betöltése...')}
          </div>
        ) : subTab === 'expenses' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-100 bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-black">{tr('Date', 'Dátum')}</th>
                  <th className="px-4 py-3 font-black">{tr('Vendor & Category', 'Szállító és kategória')}</th>
                  <th className="px-4 py-3 font-black">{tr('Invoice #', 'Számlaszám')}</th>
                  <th className="px-4 py-3 font-black">{tr('Method', 'Fizetési mód')}</th>
                  <th className="px-4 py-3 font-black">{tr('Amount', 'Összeg')}</th>
                  <th className="px-4 py-3 font-black">{tr('Restock / Receipt', 'Feltöltés / Számla')}</th>
                  <th className="px-4 py-3 font-black text-right">{tr('Actions', 'Műveletek')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {expenses.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-stone-500">
                      {tr(`No expenses recorded for ${selectedMonth}.`, `Nincs rögzített kiadás erre a hónapra: ${selectedMonth}.`)}
                    </td>
                  </tr>
                ) : (
                  expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-[#FAF8F5]/70">
                      <td className="px-4 py-3 font-semibold text-stone-700">{exp.expense_date}</td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#18181B]">{exp.vendor_name}</p>
                        <p className="text-[11px] text-stone-500">{getCategoryLabel(exp.category)}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-stone-600">
                        {exp.invoice_number || '—'}
                      </td>
                      <td className="px-4 py-3 uppercase text-[10px] font-bold text-stone-600">
                        {getPaymentMethodLabel(exp.payment_method)}
                      </td>
                      <td className="px-4 py-3 font-mono font-black text-[#18181B]">
                        {formatPrice(exp.amount, currency)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {exp.restock_quantity > 0 && (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <PackagePlus className="h-3 w-3" />+{exp.restock_quantity} {tr('stock', 'készlet')}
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
                              {tr('Invoice', 'Számla')}
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteExpense(exp.id)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          title={tr('Delete expense', 'Kiadás törlése')}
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
                  <th className="px-4 py-3 font-black">{tr('Date', 'Dátum')}</th>
                  <th className="px-4 py-3 font-black">{tr('Paid Orders', 'Fizetett rendelések')}</th>
                  <th className="px-4 py-3 font-black">{tr('Gross Sales', 'Bruttó forgalom')}</th>
                  <th className="px-4 py-3 font-black">{tr('Expenses', 'Kiadások')}</th>
                  <th className="px-4 py-3 font-black">{tr('Payroll Paid', 'Kifizetett bér')}</th>
                  <th className="px-4 py-3 font-black text-right">{tr('Net Day Profit', 'Napi nettó profit')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {dailyBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                      {tr(
                        `No POS orders, expenses, or payroll entries yet in ${selectedMonth}.`,
                        `Még nincs kasszarendelés, kiadás vagy bérbejegyzés ebben a hónapban: ${selectedMonth}.`
                      )}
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
                  <th className="px-4 py-3 font-black">{tr('Report Date', 'Jelentés dátuma')}</th>
                  <th className="px-4 py-3 font-black">{tr('Closed By', 'Lezárta')}</th>
                  <th className="px-4 py-3 font-black">{tr('Gross Sales', 'Bruttó forgalom')}</th>
                  <th className="px-4 py-3 font-black">{tr('Expected Cash', 'Várt készpénz')}</th>
                  <th className="px-4 py-3 font-black">{tr('Counted Cash', 'Számolt készpénz')}</th>
                  <th className="px-4 py-3 font-black text-right">{tr('Cash Variance', 'Kasszaeltérés')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {zReports.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                      {tr(`No End-of-Day Z-Reports saved in ${selectedMonth}. Click`, `Nincs mentett napi Z-jelentés ebben a hónapban: ${selectedMonth}. Kattints a`)}{' '}
                      <strong>{tr('End-of-Day Z-Report', 'Napi Z-jelentés')}</strong>{' '}
                      {tr("above to close today's drawer.", 'gombra a mai kasszafiók lezárásához.')}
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
