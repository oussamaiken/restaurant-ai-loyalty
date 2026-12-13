'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Banknote,
  CreditCard,
  Download,
  FileCheck2,
  Loader2,
  Lock,
  Printer,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { OurTabloLogo } from '@/components/Logo';
import { formatPrice, getCurrencySymbol } from '@/lib/currency';
import { useLanguage } from '@/lib/i18n';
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

interface NtakFiscalSummary {
  businessDate: string;
  snapshot: {
    businessDate: string;
    ntakRegNumber: string;
    restaurantName: string;
    currency: string;
    vatMode: 'standard_hu' | 'aam';
    totalGrossSales: number;
    totalOrdersCount: number;
    byCategory: {
      ETEL: { gross: number; quantity: number };
      ALKOHOLMENTES: { gross: number; quantity: number };
      ALKOHOLOS: { gross: number; quantity: number };
      EGYEB: { gross: number; quantity: number };
    };
    byServiceType: {
      dine_in: { gross: number; orders: number };
      takeaway: { gross: number; orders: number };
    };
    byPaymentMethod: {
      cash: { gross: number; orders: number };
      card: { gross: number; orders: number };
      split: { gross: number; orders: number };
    };
  };
  openOrdersCount: number;
  openTablesCount: number;
  paidOrdersCount: number;
  navVerifiedCount: number;
  missingNavCount: number;
  hasSzamlazzKey: boolean;
  existingClosure: {
    business_date: string;
    expected_cash: number;
    counted_cash: number;
    cash_difference: number;
    card_total: number;
    orders_total: number;
    nav_verified_count: number;
    closed_by: string;
    closed_at: string;
    is_locked: boolean;
  } | null;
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
  const { tr, lang } = useLanguage();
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

  const [closedBy, setClosedBy] = useState(() => tr('Cashier', 'Pénztáros'));
  const [openingFloat, setOpeningFloat] = useState('0');
  const [countedCash, setCountedCash] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedReport, setSavedReport] = useState<DailyZReport | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ntakSummary, setNtakSummary] = useState<NtakFiscalSummary | null>(null);
  const [lockedClosure, setLockedClosure] = useState<NtakFiscalSummary['existingClosure']>(null);
  const [autoIssuedNavCount, setAutoIssuedNavCount] = useState<number>(0);
  const [forceCloseOpen, setForceCloseOpen] = useState(false);

  const loadDrawer = useCallback(
    async (dateStr: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const [res, ntakRes] = await Promise.all([
          fetch(
            `/api/staff/z-report?restaurantSlug=${encodeURIComponent(restaurant.slug)}&date=${encodeURIComponent(dateStr)}`,
            { cache: 'no-store' }
          ),
          fetch(
            `/api/fiscal/ntak?restaurantSlug=${encodeURIComponent(restaurant.slug)}&date=${encodeURIComponent(dateStr)}`,
            { cache: 'no-store' }
          ),
        ]);
        const json = (await res.json().catch(() => ({}))) as {
          zReportTablesAvailable?: boolean;
          liveSummary?: LiveDrawerSummary;
          recentReports?: DailyZReport[];
          error?: string;
        };
        if (ntakRes.ok) {
          const ntakJson = (await ntakRes.json().catch(() => null)) as NtakFiscalSummary | null;
          if (ntakJson) {
            setNtakSummary(ntakJson);
            setLockedClosure(ntakJson.existingClosure ?? null);
          }
        }
        if (!res.ok) {
          setErrorMsg(
            json.error ||
              tr('Could not load cash drawer summary', 'Nem sikerült betölteni a kasszaösszesítőt')
          );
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
        setErrorMsg(
          tr(
            'Network error loading Z-Report drawer totals',
            'Hálózati hiba a Z-jelentés kasszaadatainak betöltésekor'
          )
        );
      } finally {
        setLoading(false);
      }
    },
    [restaurant.slug, tr]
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
      const res = await fetch('/api/fiscal/close-day', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          businessDate: reportDate,
          closedBy: closedBy.trim() || tr('Cashier', 'Pénztáros'),
          openingFloat: numericOpening,
          countedCash: numericCounted,
          notes,
          forceCloseWithOpenOrders: forceCloseOpen,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        closure?: NtakFiscalSummary['existingClosure'];
        report?: DailyZReport | null;
        reconciliation?: { autoIssuedCount?: number };
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(json.error || tr('Could not close & lock business day', 'Nem sikerült lezárni a napot'));
        return;
      }
      if (json.closure) {
        setLockedClosure(json.closure);
      }
      setAutoIssuedNavCount(json.reconciliation?.autoIssuedCount ?? 0);
      if (json.report) {
        setSavedReport(json.report);
        onSaved?.(json.report);
      }
      await loadDrawer(reportDate);
    } catch {
      setErrorMsg(
        tr('Network error closing day Z-Report', 'Hálózati hiba a napi Z-jelentés lezárásakor')
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleDownloadNtakJson() {
    if (!ntakSummary) return;
    const blob = new Blob([JSON.stringify(ntakSummary.snapshot, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ntak-daily-report-${reportDate}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleDownloadNtakCsv() {
    const url = `/api/fiscal/ntak?restaurantSlug=${encodeURIComponent(restaurant.slug)}&date=${encodeURIComponent(reportDate)}&format=csv`;
    window.open(url, '_blank', 'noopener,noreferrer');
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
              {tr('End-of-Day Cash Drawer Closing', 'Napi pénztárzárás')}
            </p>
            <h3 className="text-lg font-black text-[#18181B]">
              {tr('Daily Z-Report', 'Napi Z-jelentés')} • {restaurant.name}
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
            <p className="font-bold">
              {tr('*** END-OF-DAY Z-REPORT ***', '*** NAPI ZÁRÁS (Z-JELENTÉS) ***')}
            </p>
            <p>
              {tr('Date:', 'Dátum:')} {savedReport?.report_date ?? reportDate}
            </p>
            <p>
              {tr('Closed By:', 'Lezárta:')} {savedReport?.closed_by ?? closedBy}
            </p>
          </div>
          <div className="space-y-1 border-b border-dashed border-black py-2">
            <div className="flex justify-between">
              <span>{tr('Orders Paid:', 'Fizetett rendelések:')}</span>
              <span>{savedReport?.total_orders_count ?? liveSummary.totalOrdersCount}</span>
            </div>
            <div className="flex justify-between">
              <span>{tr('Gross Sales:', 'Bruttó forgalom:')}</span>
              <span>
                {formatPrice(savedReport?.total_gross_sales ?? liveSummary.totalGrossSales, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{tr('Card Sales:', 'Bankkártyás forgalom:')}</span>
              <span>
                {formatPrice(savedReport?.card_sales_total ?? liveSummary.cardSalesTotal, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{tr('Split Sales:', 'Megosztott fizetés:')}</span>
              <span>
                {formatPrice(savedReport?.split_sales_total ?? liveSummary.splitSalesTotal, currency)}
              </span>
            </div>
          </div>
          <div className="space-y-1 border-b border-dashed border-black py-2">
            <div className="flex justify-between">
              <span>{tr('Opening Float:', 'Nyitó váltópénz:')}</span>
              <span>{formatPrice(savedReport?.opening_float ?? numericOpening, currency)}</span>
            </div>
            <div className="flex justify-between">
              <span>{tr('Expected Cash:', 'Elvárt készpénz:')}</span>
              <span>
                {formatPrice(
                  savedReport?.expected_cash_sales ?? liveSummary.expectedCashSales,
                  currency
                )}
              </span>
            </div>
            <div className="flex justify-between font-bold">
              <span>{tr('Counted Cash:', 'Számolt készpénz:')}</span>
              <span>{formatPrice(savedReport?.counted_cash ?? numericCounted, currency)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>{tr('Cash Variance:', 'Kasszaeltérés:')}</span>
              <span>{formatPrice(savedReport?.cash_difference ?? cashDifference, currency)}</span>
            </div>
          </div>
          {(savedReport?.notes || notes) && (
            <p className="pt-2 text-[11px]">
              {tr('Notes:', 'Megjegyzések:')} {savedReport?.notes || notes}
            </p>
          )}
          <p className="pt-3 text-center text-[10px]">
            {tr('Printed', 'Nyomtatva:')}{' '}
            {new Date().toLocaleString(lang === 'hu' ? 'hu-HU' : 'en-US')}
          </p>
        </div>

        {/* Interactive Screen Content */}
        <div className="mt-4 space-y-4 print:hidden">
          {!tablesAvailable && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
              {lang === 'hu' ? (
                <>
                  A <code>daily_z_reports</code> tábla még nincs migrálva. Futtasd a{' '}
                  <code>supabase/migrations/add_inventory_finance_zreport.sql</code> fájlt a
                  Supabase-ben.
                </>
              ) : (
                <>
                  <code>daily_z_reports</code> table is not migrated yet. Run{' '}
                  <code>supabase/migrations/add_inventory_finance_zreport.sql</code> in Supabase.
                </>
              )}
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
              {tr('Calculating cash drawer totals...', 'Kasszaösszegek számítása...')}
            </div>
          ) : (
            <>
              {/* Live Sales Breakdown */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
                  <span className="text-[10px] font-bold uppercase text-stone-500">
                    {tr('Expected Cash', 'Elvárt készpénz')}
                  </span>
                  <p className="mt-1 font-mono text-base font-black text-[#18181B]">
                    {formatPrice(liveSummary.expectedCashSales, currency)}
                  </p>
                  <p className="text-[10px] text-stone-500">
                    {formatPrice(liveSummary.cashSalesTotal, currency)} {tr('cash', 'kp')} -{' '}
                    {formatPrice(liveSummary.cashExpensesToday, currency)} {tr('exp', 'kiadás')}
                  </p>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
                  <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-stone-500">
                    <CreditCard className="h-3 w-3 text-[#EA580C]" />
                    {tr('Card Sales', 'Kártyás forgalom')}
                  </span>
                  <p className="mt-1 font-mono text-base font-black text-[#18181B]">
                    {formatPrice(liveSummary.cardSalesTotal, currency)}
                  </p>
                  <p className="text-[10px] text-stone-500">
                    +{formatPrice(liveSummary.splitSalesTotal, currency)}{' '}
                    {tr('split', 'megosztott')}
                  </p>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
                  <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-stone-500">
                    <Receipt className="h-3 w-3 text-[#EA580C]" />
                    {tr('Paid Orders', 'Fizetett rendelések')}
                  </span>
                  <p className="mt-1 font-mono text-base font-black text-[#18181B]">
                    {liveSummary.totalOrdersCount}
                  </p>
                  <p className="text-[10px] text-stone-500">
                    {tr('Settled on', 'Lezárva:')} {reportDate}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EA580C]/30 bg-orange-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-[#EA580C]">
                    {tr('Total Gross Sales', 'Összes bruttó forgalom')}
                  </span>
                  <p className="mt-1 font-mono text-base font-black text-[#EA580C]">
                    {formatPrice(liveSummary.totalGrossSales, currency)}
                  </p>
                  <p className="text-[10px] text-stone-600">
                    {tr('Cash + Card + Split', 'Készpénz + Kártya + Megosztott')}
                  </p>
                </div>
              </div>

              {/* NTAK Hospitality Daily Summary */}
              {ntakSummary && (
                <div className="rounded-3xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
                        {tr('Hungarian Hospitality Compliance', 'Magyar vendéglátó megfelelés')}
                      </p>
                      <h4 className="text-sm font-black text-[#18181B]">
                        {tr('NTAK Daily Revenue Summary', 'NTAK napi forgalmi összesítő')}
                        {ntakSummary.snapshot.ntakRegNumber
                          ? ` • ${ntakSummary.snapshot.ntakRegNumber}`
                          : ''}
                      </h4>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleDownloadNtakJson}
                        className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#18181B] hover:border-[#EA580C]"
                      >
                        <Download className="h-3.5 w-3.5 text-[#EA580C]" />
                        NTAK JSON
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadNtakCsv}
                        className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#18181B] hover:border-[#EA580C]"
                      >
                        <Download className="h-3.5 w-3.5 text-[#EA580C]" />
                        NTAK CSV
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                    {(
                      [
                        ['ETEL', tr('Food (Étel)', 'Étel')],
                        ['ALKOHOLMENTES', tr('Non-Alc Drink', 'Alkoholmentes')],
                        ['ALKOHOLOS', tr('Alcoholic', 'Alkoholos')],
                        ['EGYEB', tr('Other', 'Egyéb')],
                      ] as const
                    ).map(([code, label]) => (
                      <div key={code} className="rounded-2xl border border-stone-200 bg-white p-2.5">
                        <p className="text-[10px] font-bold uppercase text-stone-500">{label}</p>
                        <p className="mt-0.5 font-mono text-sm font-black text-[#18181B]">
                          {formatPrice(ntakSummary.snapshot.byCategory[code].gross, currency)}
                        </p>
                        <p className="text-[10px] text-stone-400">
                          {ntakSummary.snapshot.byCategory[code].quantity} db
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div className="rounded-xl bg-white px-3 py-2 border border-stone-100">
                      <span className="text-[10px] font-bold text-stone-500">
                        {tr('Dine-In (Helyben)', 'Helyben fogyasztás')}
                      </span>
                      <p className="font-mono font-black text-[#18181B]">
                        {formatPrice(ntakSummary.snapshot.byServiceType.dine_in.gross, currency)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white px-3 py-2 border border-stone-100">
                      <span className="text-[10px] font-bold text-stone-500">
                        {tr('Takeaway (Elvitel)', 'Elvitel')}
                      </span>
                      <p className="font-mono font-black text-[#18181B]">
                        {formatPrice(ntakSummary.snapshot.byServiceType.takeaway.gross, currency)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white px-3 py-2 border border-stone-100">
                      <span className="text-[10px] font-bold text-stone-500">
                        {tr('Cash (Készpénz)', 'Készpénz')}
                      </span>
                      <p className="font-mono font-black text-[#18181B]">
                        {formatPrice(ntakSummary.snapshot.byPaymentMethod.cash.gross, currency)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white px-3 py-2 border border-stone-100">
                      <span className="text-[10px] font-bold text-stone-500">
                        {tr('Card (Bankkártya)', 'Bankkártya')}
                      </span>
                      <p className="font-mono font-black text-[#18181B]">
                        {formatPrice(ntakSummary.snapshot.byPaymentMethod.card.gross, currency)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {lockedClosure?.is_locked || savedReport ? (
                <div className="rounded-3xl border border-emerald-300 bg-emerald-50 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-800">
                    <div className="flex items-center gap-2">
                      <Lock className="h-5 w-5" />
                      <h4 className="text-sm font-black uppercase">
                        {tr('CLOSED & LOCKED — End-of-Day Reconciled', 'LEZÁRVA ÉS ZÁROLVA — Napi zárás kész')} (
                        {lockedClosure?.business_date ?? savedReport?.report_date ?? reportDate})
                      </h4>
                    </div>
                    <span className="rounded-full bg-emerald-700 px-3 py-0.5 text-[10px] font-black uppercase text-white">
                      CLOSED &amp; LOCKED
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                    <div>
                      <span className="text-stone-600">
                        {tr('Expected in Drawer', 'Elvárt kasszaösszeg')}
                      </span>
                      <p className="font-mono font-bold text-[#18181B]">
                        {formatPrice(
                          lockedClosure?.expected_cash ??
                            (savedReport
                              ? savedReport.opening_float + savedReport.expected_cash_sales
                              : expectedTotalInDrawer),
                          currency
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-stone-600">
                        {tr('Counted Cash', 'Számolt készpénz')}
                      </span>
                      <p className="font-mono font-bold text-[#18181B]">
                        {formatPrice(
                          lockedClosure?.counted_cash ?? savedReport?.counted_cash ?? numericCounted,
                          currency
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-stone-600">{tr('Difference', 'Eltérés')}</span>
                      <p
                        className={`font-mono font-black ${
                          (lockedClosure?.cash_difference ?? savedReport?.cash_difference ?? 0) < 0
                            ? 'text-red-700'
                            : Math.abs(
                                  lockedClosure?.cash_difference ?? savedReport?.cash_difference ?? 0
                                ) < 0.01
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {formatPrice(
                          lockedClosure?.cash_difference ?? savedReport?.cash_difference ?? 0,
                          currency
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-stone-600">
                        {tr('NAV Verified', 'NAV jelentve')}
                      </span>
                      <p className="font-mono font-black text-emerald-800">
                        {lockedClosure?.nav_verified_count ?? ntakSummary?.navVerifiedCount ?? 0}{' '}
                        {tr('orders', 'rendelés')}
                        {autoIssuedNavCount > 0 ? ` (+${autoIssuedNavCount} auto)` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleDownloadNtakCsv}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100/60"
                    >
                      <Download className="h-4 w-4 text-[#EA580C]" />
                      {tr('Export NTAK CSV', 'NTAK CSV letöltés')}
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintThermal}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-4 py-2 text-xs font-black text-[#F59E0B]"
                    >
                      <Printer className="h-4 w-4" />
                      {tr('Print 80mm Z-Report', '80mm Z-jelentés nyomtatása')}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCloseDay} className="space-y-4">
                  {/* 3-Point Auto-Reconcile Pre-Close Checklist */}
                  {ntakSummary && (
                    <div className="rounded-2xl border border-stone-200 bg-white p-3.5 space-y-2 text-xs">
                      <p className="text-[10px] font-black uppercase tracking-wider text-stone-500">
                        {tr(
                          '1-Click End-of-Day Auto-Reconcile Checks',
                          '1-kattintásos napi zárás előellenőrzés'
                        )}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
                          <ShieldCheck className="h-4 w-4 text-[#EA580C]" />
                          {tr('1. Cash + Card vs. Paid Orders', '1. Készpénz + Kártya vs. Rendelések')}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                            Math.abs(cashDifference) < 0.01
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {Math.abs(cashDifference) < 0.01
                            ? `ALL MATCHED (${formatPrice(0, currency)} difference)`
                            : `${cashDifference > 0 ? '+' : ''}${formatPrice(cashDifference, currency)} diff`}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
                          <AlertTriangle
                            className={`h-4 w-4 ${
                              ntakSummary.openOrdersCount + ntakSummary.openTablesCount > 0
                                ? 'text-red-600'
                                : 'text-emerald-600'
                            }`}
                          />
                          {tr('2. Open Tables & Unpaid Checks Guard', '2. Nyitott asztalok és fizetetlen számlák')}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                            ntakSummary.openOrdersCount + ntakSummary.openTablesCount === 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {ntakSummary.openOrdersCount + ntakSummary.openTablesCount === 0
                            ? tr('0 Open Checks & Tables', '0 nyitott számla/asztal')
                            : `${ntakSummary.openOrdersCount} open checks • ${ntakSummary.openTablesCount} occupied`}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
                          <FileCheck2 className="h-4 w-4 text-[#EA580C]" />
                          {tr('3. NAV / Számlázz.hu Verification', '3. NAV / Számlázz.hu ellenőrzés')}
                        </span>
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-black text-stone-700">
                          {ntakSummary.navVerifiedCount}/{ntakSummary.paidOrdersCount}{' '}
                          {ntakSummary.missingNavCount > 0
                            ? tr(
                                `(${ntakSummary.missingNavCount} will auto-issue on close)`,
                                `(${ntakSummary.missingNavCount} automatikusan kiállítva záráskor)`
                              )
                            : tr('All NAV Verified', 'Mind NAV-jelentett')}
                        </span>
                      </div>

                      {ntakSummary.openOrdersCount + ntakSummary.openTablesCount > 0 && (
                        <label className="mt-1 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={forceCloseOpen}
                            onChange={(e) => setForceCloseOpen(e.target.checked)}
                            className="h-3.5 w-3.5 accent-red-600"
                          />
                          {tr(
                            'Override guard and close business day with open checks/tables remaining',
                            'Figyelmeztetés felülírása és napzárás nyitott asztalokkal/számlákkal'
                          )}
                        </label>
                      )}
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-stone-600">
                        {tr('Opening Float in Drawer', 'Nyitó váltópénz a kasszában')} ({currencySymbol})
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
                        {tr('Closed By (Cashier / Manager)', 'Lezárta (Pénztáros / Vezető)')}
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
                        {tr(
                          'Expected Total Cash in Drawer (Float + Cash Sales - Cash Exp):',
                          'Elvárt teljes készpénz a kasszában (Váltó + Készpénzes eladás - Kiadás):'
                        )}
                      </span>
                      <span className="font-mono text-sm font-black text-[#18181B]">
                        {formatPrice(expectedTotalInDrawer, currency)}
                      </span>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-black uppercase tracking-wider text-[#EA580C]">
                        {tr('Physical Counted Cash', 'Ténylegesen számolt készpénz')} ({currencySymbol}) *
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
                          ? tr('Drawer Balanced (Exact Match)', 'A kassza egyezik (Pontos egyezés)')
                          : cashDifference < 0
                            ? tr('Cash Shortage', 'Kasszahiány')
                            : tr('Cash Surplus', 'Kasszatöbblet')}
                      </span>
                      <span className="font-mono text-sm">
                        {cashDifference > 0 ? '+' : ''}
                        {formatPrice(cashDifference, currency)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-stone-600">
                      {tr('Closing Notes', 'Zárási megjegyzések')}
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={tr(
                        'Shift handover notes, safe drop amount...',
                        'Műszakátadási megjegyzések, széfbetét összege...'
                      )}
                      className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <ActionTooltip
                      text={tr(
                        'Prints an 80mm thermal summary of cash sales, expected drawer balance, and variance.',
                        '80 mm-es hőnyomtatós összesítőt nyomtat a készpénzes forgalomról, az elvárt egyenlegről és az eltérésről.'
                      )}
                    >
                      <button
                        type="button"
                        onClick={handlePrintThermal}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
                      >
                        <Printer className="h-4 w-4 text-[#EA580C]" />
                        {tr('Print Preview (80mm)', 'Nyomtatási előnézet (80mm)')}
                      </button>
                    </ActionTooltip>
                    <ActionTooltip
                      text={tr(
                        "Locks in today's counted cash drawer total and saves the closing Z-Report.",
                        'Rögzíti a mai számolt kasszaösszeget és elmenti a záró Z-jelentést.'
                      )}
                    >
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-5 py-2.5 text-xs font-black uppercase tracking-wide text-white shadow-sm hover:bg-[#C2410C] disabled:opacity-50"
                      >
                        {submitting
                          ? tr('Reconciling & Locking Day...', 'Egyeztetés és napzárás...')
                          : tr('Close Day & Auto-Reconcile (Zárás)', 'Nap zárása és egyeztetés (Zárás)')}
                      </button>
                    </ActionTooltip>
                  </div>
                </form>
              )}

              {recentReports.length > 0 && (
                <div className="border-t border-stone-100 pt-3">
                  <p className="mb-2 text-[11px] font-black uppercase tracking-wider text-stone-500">
                    {tr('Recent Cash Closings', 'Korábbi napi zárások')}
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
                            {formatPrice(r.total_gross_sales, currency)} {tr('sales', 'forgalom')}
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
          <div className="mt-4 flex items-center justify-center border-t border-stone-100 pt-3">
            <OurTabloLogo tone="on-light" subtitle="Cash & Invoice Audit" />
          </div>
        </div>
      </div>
    </div>
  );
}
