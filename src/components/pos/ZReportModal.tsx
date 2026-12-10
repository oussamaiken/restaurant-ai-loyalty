'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  Printer,
  Receipt,
  X,
} from 'lucide-react';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { formatPrice, getCurrencySymbol } from '@/lib/currency';
import type { DailyZReport } from '@/types/database';

interface LiveDrawerSummary {
  cashSalesTotal: number;
  cardSalesTotal: number;
  splitSalesTotal: number;
  cashExpensesToday: number;
  expectedCashSales: number;
  totalOrdersCount: number;
  totalGrossSales: number;
}

interface ZReportModalProps {
  restaurant: {
    id: string;
    name: string;
    slug: string;
    currency?: string | null;
  };
  initialDate?: string;
  onClose: () => void;
  onSaved?: (report: DailyZReport) => void;
}

export function ZReportModal({
  restaurant,
  initialDate,
  onClose,
  onSaved,
}: ZReportModalProps) {
  const currency = restaurant.currency || 'USD';
  const currencySymbol = getCurrencySymbol(currency);

  const [reportDate, setReportDate] = useState(
    initialDate ?? new Date().toISOString().slice(0, 10)
  );
  const [loading, setLoading] = useState(true);
  const [tablesAvailable, setTablesAvailable] = useState(true);
  const [liveSummary, setLiveSummary] = useState<LiveDrawerSummary>({
    cashSalesTotal: 0,
    cardSalesTotal: 0,
    splitSalesTotal: 0,
    cashExpensesToday: 0,
    expectedCashSales: 0,
    totalOrdersCount: 0,
    totalGrossSales: 0,
  });
  const [recentReports, setRecentReports] = useState<DailyZReport[]>([]);

  const [closedBy, setClosedBy] = useState('Cashier');
  const [openingFloat, setOpeningFloat] = useState('0');
  const [countedCash, setCountedCash] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedReport, setSavedReport] = useState<DailyZReport | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDrawer = useCallback(
    async (dateStr: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/staff/z-report?restaurantSlug=${encodeURIComponent(restaurant.slug)}&date=${encodeURIComponent(dateStr)}`,
          { cache: 'no-store' }
        );
        const json = (await res.json().catch(() => ({}))) as {
          zReportTablesAvailable?: boolean;
          liveSummary?: LiveDrawerSummary;
          recentReports?: DailyZReport[];
          error?: string;
        };
        if (!res.ok) {
          setErrorMsg(json.error || 'Could not load cash drawer summary');
          return;
        }
        setTablesAvailable(json.zReportTablesAvailable ?? true);
        if (json.liveSummary) {
          setLiveSummary(json.liveSummary);
          setCountedCash((prev) =>
            prev === '' ? String(Math.max(0, json.liveSummary!.expectedCashSales)) : prev
          );
        }
        setRecentReports(json.recentReports ?? []);
      } catch {
        setErrorMsg('Network error loading Z-Report drawer totals');
      } finally {
        setLoading(false);
      }
    },
    [restaurant.slug]
  );

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadDrawer(reportDate);
    });
    return () => {
      active = false;
    };
  }, [reportDate, loadDrawer]);

  const numericOpening = Number(openingFloat || 0);
  const expectedTotalInDrawer =
    Math.round((numericOpening + liveSummary.expectedCashSales) * 100) / 100;
  const numericCounted = Number(countedCash === '' ? expectedTotalInDrawer : countedCash);
  const cashDifference = Math.round((numericCounted - expectedTotalInDrawer) * 100) / 100;

  async function handleCloseDay(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/staff/z-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          report_date: reportDate,
          closed_by: closedBy.trim() || 'Cashier',
          opening_float: numericOpening,
          counted_cash: numericCounted,
          notes,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        report?: DailyZReport;
        error?: string;
      };
      if (!res.ok || !json.report) {
        setErrorMsg(json.error || 'Could not save Z-Report');
        return;
      }
      setSavedReport(json.report);
      onSaved?.(json.report);
      await loadDrawer(reportDate);
    } catch {
      setErrorMsg('Network error closing day Z-Report');
    } finally {
      setSubmitting(false);
    }
  }

  function handlePrintThermal() {
    window.print();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 p-4 backdrop-blur-sm">
      <div className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl print:max-w-[80mm] print:border-0 print:p-2 print:shadow-none">
        {/* Screen Header */}
        <div className="flex items-center justify-between border-b border-stone-100 pb-3 print:hidden">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
              End-of-Day Cash Drawer Closing
            </p>
            <h3 className="text-lg font-black text-[#18181B]">
              Daily Z-Report • {restaurant.name}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={reportDate}
              onChange={(e) => {
                setSavedReport(null);
                setCountedCash('');
                setReportDate(e.target.value);
              }}
              className="rounded-xl border border-stone-200 bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-bold text-[#18181B]"
            />
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Thermal 80mm Print-Only Block */}
        <div className="hidden font-mono text-xs text-black print:block">
          <div className="border-b border-dashed border-black pb-2 text-center">
            <p className="text-sm font-bold uppercase">{restaurant.name}</p>
            <p className="font-bold">*** END-OF-DAY Z-REPORT ***</p>
            <p>Date: {savedReport?.report_date ?? reportDate}</p>
            <p>Closed By: {savedReport?.closed_by ?? closedBy}</p>
          </div>
          <div className="space-y-1 border-b border-dashed border-black py-2">
            <div className="flex justify-between">
              <span>Orders Paid:</span>
              <span>{savedReport?.total_orders_count ?? liveSummary.totalOrdersCount}</span>
            </div>
            <div className="flex justify-between">
              <span>Gross Sales:</span>
              <span>
                {formatPrice(savedReport?.total_gross_sales ?? liveSummary.totalGrossSales, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Card Sales:</span>
              <span>
                {formatPrice(savedReport?.card_sales_total ?? liveSummary.cardSalesTotal, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Split Sales:</span>
              <span>
                {formatPrice(savedReport?.split_sales_total ?? liveSummary.splitSalesTotal, currency)}
              </span>
            </div>
          </div>
          <div className="space-y-1 border-b border-dashed border-black py-2">
            <div className="flex justify-between">
              <span>Opening Float:</span>
              <span>{formatPrice(savedReport?.opening_float ?? numericOpening, currency)}</span>
            </div>
            <div className="flex justify-between">
              <span>Expected Cash:</span>
              <span>
                {formatPrice(
                  savedReport?.expected_cash_sales ?? liveSummary.expectedCashSales,
                  currency
                )}
              </span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Counted Cash:</span>
              <span>{formatPrice(savedReport?.counted_cash ?? numericCounted, currency)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Cash Variance:</span>
              <span>{formatPrice(savedReport?.cash_difference ?? cashDifference, currency)}</span>
            </div>
          </div>
          {(savedReport?.notes || notes) && (
            <p className="pt-2 text-[11px]">Notes: {savedReport?.notes || notes}</p>
          )}
          <p className="pt-3 text-center text-[10px]">
            Printed {new Date().toLocaleString()}
          </p>
        </div>

        {/* Interactive Screen Content */}
        <div className="mt-4 space-y-4 print:hidden">
          {!tablesAvailable && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
              <code>daily_z_reports</code> table is not migrated yet. Run{' '}
              <code>supabase/migrations/add_inventory_finance_zreport.sql</code> in Supabase.
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-stone-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#EA580C]" />
              Calculating cash drawer totals...
            </div>
          ) : (
            <>
              {/* Live Sales Breakdown */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
                  <span className="text-[10px] font-bold uppercase text-stone-500">
                    Expected Cash
                  </span>
                  <p className="mt-1 font-mono text-base font-black text-[#18181B]">
                    {formatPrice(liveSummary.expectedCashSales, currency)}
                  </p>
                  <p className="text-[10px] text-stone-500">
                    {formatPrice(liveSummary.cashSalesTotal, currency)} cash -{' '}
                    {formatPrice(liveSummary.cashExpensesToday, currency)} exp
                  </p>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
                  <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-stone-500">
                    <CreditCard className="h-3 w-3 text-[#EA580C]" />
                    Card Sales
                  </span>
                  <p className="mt-1 font-mono text-base font-black text-[#18181B]">
                    {formatPrice(liveSummary.cardSalesTotal, currency)}
                  </p>
                  <p className="text-[10px] text-stone-500">
                    +{formatPrice(liveSummary.splitSalesTotal, currency)} split
                  </p>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
                  <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-stone-500">
                    <Receipt className="h-3 w-3 text-[#EA580C]" />
                    Paid Orders
                  </span>
                  <p className="mt-1 font-mono text-base font-black text-[#18181B]">
                    {liveSummary.totalOrdersCount}
                  </p>
                  <p className="text-[10px] text-stone-500">Settled on {reportDate}</p>
                </div>

                <div className="rounded-2xl border border-[#EA580C]/30 bg-orange-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-[#EA580C]">
                    Total Gross Sales
                  </span>
                  <p className="mt-1 font-mono text-base font-black text-[#EA580C]">
                    {formatPrice(liveSummary.totalGrossSales, currency)}
                  </p>
                  <p className="text-[10px] text-stone-600">Cash + Card + Split</p>
                </div>
              </div>

              {savedReport ? (
                <div className="rounded-3xl border border-emerald-300 bg-emerald-50 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-800">
                    <CheckCircle2 className="h-5 w-5" />
                    <h4 className="text-sm font-black uppercase">
                      Z-Report Saved &amp; Drawer Closed ({savedReport.report_date})
                    </h4>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-stone-600">Expected in Drawer</span>
                      <p className="font-mono font-bold text-[#18181B]">
                        {formatPrice(
                          savedReport.opening_float + savedReport.expected_cash_sales,
                          currency
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-stone-600">Counted Cash</span>
                      <p className="font-mono font-bold text-[#18181B]">
                        {formatPrice(savedReport.counted_cash, currency)}
                      </p>
                    </div>
                    <div>
                      <span className="text-stone-600">Difference</span>
                      <p
                        className={`font-mono font-black ${
                          savedReport.cash_difference < 0
                            ? 'text-red-700'
                            : savedReport.cash_difference === 0
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {formatPrice(savedReport.cash_difference, currency)}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handlePrintThermal}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-4 py-2 text-xs font-black text-[#F59E0B]"
                    >
                      <Printer className="h-4 w-4" />
                      Print 80mm Z-Report
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCloseDay} className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-stone-600">
                        Opening Float in Drawer ({currencySymbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={openingFloat}
                        onChange={(e) => setOpeningFloat(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm font-bold outline-none focus:border-[#EA580C]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-stone-600">
                        Closed By (Cashier / Manager)
                      </label>
                      <input
                        type="text"
                        required
                        value={closedBy}
                        onChange={(e) => setClosedBy(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-[#EA580C]"
                      />
                    </div>
                  </div>

                  {/* Large Touch-Friendly Counted Cash Input + Live Difference */}
                  <div className="rounded-3xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-stone-600">
                        Expected Total Cash in Drawer (Float + Cash Sales - Cash Exp):
                      </span>
                      <span className="font-mono text-sm font-black text-[#18181B]">
                        {formatPrice(expectedTotalInDrawer, currency)}
                      </span>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-black uppercase tracking-wider text-[#EA580C]">
                        Physical Counted Cash ({currencySymbol}) *
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={countedCash}
                        onChange={(e) => setCountedCash(e.target.value)}
                        className="w-full rounded-2xl border-2 border-[#EA580C]/40 bg-white px-4 py-3 font-mono text-2xl font-black text-[#18181B] outline-none focus:border-[#EA580C]"
                      />
                    </div>

                    <div
                      className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 text-xs font-black ${
                        Math.abs(cashDifference) < 0.01
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : cashDifference < 0
                            ? 'border-red-200 bg-red-50 text-red-700'
                            : 'border-amber-300 bg-amber-50 text-amber-900'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {cashDifference < -0.01 ? (
                          <AlertTriangle className="h-4 w-4" />
                        ) : (
                          <Banknote className="h-4 w-4" />
                        )}
                        {Math.abs(cashDifference) < 0.01
                          ? 'Drawer Balanced (Exact Match)'
                          : cashDifference < 0
                            ? 'Cash Shortage'
                            : 'Cash Surplus'}
                      </span>
                      <span className="font-mono text-sm">
                        {cashDifference > 0 ? '+' : ''}
                        {formatPrice(cashDifference, currency)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-stone-600">
                      Closing Notes
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Shift handover notes, safe drop amount..."
                      className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <ActionTooltip text="Prints an 80mm thermal summary of cash sales, expected drawer balance, and variance.">
                      <button
                        type="button"
                        onClick={handlePrintThermal}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
                      >
                        <Printer className="h-4 w-4 text-[#EA580C]" />
                        Print Preview (80mm)
                      </button>
                    </ActionTooltip>
                    <ActionTooltip text="Locks in today's counted cash drawer total and saves the closing Z-Report.">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-5 py-2.5 text-xs font-black uppercase tracking-wide text-white shadow-sm hover:bg-[#C2410C] disabled:opacity-50"
                      >
                        {submitting ? 'Closing...' : 'Close Day & Save Z-Report'}
                      </button>
                    </ActionTooltip>
                  </div>
                </form>
              )}

              {recentReports.length > 0 && (
                <div className="border-t border-stone-100 pt-3">
                  <p className="mb-2 text-[11px] font-black uppercase tracking-wider text-stone-500">
                    Recent Cash Closings
                  </p>
                  <div className="max-h-36 space-y-1.5 overflow-y-auto text-xs">
                    {recentReports.slice(0, 5).map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between rounded-xl border border-stone-100 bg-[#FAF8F5] px-3 py-2"
                      >
                        <div>
                          <span className="font-bold text-[#18181B]">{r.report_date}</span>{' '}
                          <span className="text-stone-500">• {r.closed_by}</span>
                        </div>
                        <div className="flex items-center gap-3 font-mono">
                          <span className="font-bold text-[#18181B]">
                            {formatPrice(r.total_gross_sales, currency)} sales
                          </span>
                          <span
                            className={`font-black ${
                              r.cash_difference < 0
                                ? 'text-red-600'
                                : r.cash_difference === 0
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {r.cash_difference > 0 ? '+' : ''}
                            {formatPrice(r.cash_difference, currency)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
