'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import { formatPrice } from '@/lib/currency';
import { useLanguage } from '@/lib/i18n';
import type { Restaurant, VatMode } from '@/types/database';

interface IssuedInvoiceRow {
  id: string;
  tracking_code: string;
  order_type: string;
  total: number;
  payment_method: string | null;
  invoice_provider: string | null;
  invoice_number: string | null;
  invoice_pdf_url: string | null;
  nav_status: string | null;
  buyer_name: string | null;
  buyer_tax_number: string | null;
  closed_at: string | null;
  opened_at: string;
}

interface SzamlaTaxManagerProps {
  restaurant: Restaurant;
  onSaved: (updated: Restaurant) => void;
}

type KeyVerificationState = 'not_configured' | 'unverified' | 'invalid' | 'verified';

export function SzamlaTaxManager({ restaurant, onSaved }: SzamlaTaxManagerProps) {
  const { tr } = useLanguage();
  const currency = restaurant.currency || 'HUF';

  const [agentKey, setAgentKey] = useState(restaurant.szamlazz_agent_key || '');
  const [prefix, setPrefix] = useState(restaurant.szamlazz_prefix || 'OT');
  const [vatMode, setVatMode] = useState<VatMode>(
    restaurant.vat_mode === 'aam' ? 'aam' : 'standard_hu'
  );
  const [ntakRegNumber, setNtakRegNumber] = useState(restaurant.ntak_reg_number || '');

  const [keyStatus, setKeyStatus] = useState<KeyVerificationState>(() =>
    (restaurant.szamlazz_agent_key || '').trim() ? 'unverified' : 'not_configured'
  );
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [invoices, setInvoices] = useState<IssuedInvoiceRow[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(true);

  async function loadInvoices() {
    setLoadingInvoices(true);
    try {
      const res = await fetch('/api/admin/verify-szamlazz', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json().catch(() => ({}))) as { invoices?: IssuedInvoiceRow[] };
        setInvoices(json.invoices ?? []);
      }
    } finally {
      setLoadingInvoices(false);
    }
  }

  useEffect(() => {
    void loadInvoices();
  }, [restaurant.id]);

  async function handleTestConnection() {
    const trimmed = agentKey.trim();
    setVerifyMessage(null);
    setErrorMsg(null);
    if (!trimmed) {
      setKeyStatus('not_configured');
      setVerifyMessage(
        tr('Enter a Számlázz.hu Agent Key first.', 'Először adj meg egy Számlázz.hu Agent kulcsot.')
      );
      return;
    }

    setTesting(true);
    try {
      const res = await fetch('/api/admin/verify-szamlazz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentKey: trimmed }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        valid?: boolean;
        message?: string;
      };
      if (res.ok && json.valid) {
        setKeyStatus('verified');
        setVerifyMessage(json.message || 'Verified with Számlázz.hu');
      } else {
        setKeyStatus('invalid');
        setVerifyMessage(json.message || 'Invalid Számlázz.hu Agent Key');
      }
    } catch {
      setKeyStatus('invalid');
      setVerifyMessage(
        tr('Network error testing Számlázz.hu connection.', 'Hálózati hiba a tesztelés során.')
      );
    } finally {
      setTesting(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveNotice(null);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/admin/restaurant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          szamlazz_agent_key: agentKey.trim() || null,
          szamlazz_prefix: (prefix.trim() || 'OT').toUpperCase(),
          vat_mode: vatMode,
          ntak_reg_number: ntakRegNumber.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        restaurant?: Restaurant;
        error?: string;
      };
      if (!res.ok || !data.restaurant) {
        setErrorMsg(data.error || tr('Failed to save fiscal settings', 'Nem sikerült menteni a beállításokat'));
        return;
      }
      onSaved(data.restaurant);
      if (!agentKey.trim()) {
        setKeyStatus('not_configured');
      }
      setSaveNotice(
        tr('Hungarian Tax & NTAK settings saved!', 'Magyar ÁFA és NTAK beállítások elmentve!')
      );
    } catch {
      setErrorMsg(tr('Network error while saving settings', 'Hálózati hiba mentés közben'));
    } finally {
      setSaving(false);
    }
  }

  const badgeConfig =
    keyStatus === 'verified'
      ? {
          cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
          icon: <ShieldCheck className="h-3.5 w-3.5" />,
          label: tr('Verified & Active', 'Ellenőrizve és aktív'),
        }
      : keyStatus === 'invalid'
        ? {
            cls: 'bg-red-100 text-red-800 border-red-200',
            icon: <ShieldX className="h-3.5 w-3.5" />,
            label: tr('Invalid / Unverified Key', 'Érvénytelen / nem ellenőrzött kulcs'),
          }
        : keyStatus === 'unverified'
          ? {
              cls: 'bg-amber-100 text-amber-900 border-amber-300',
              icon: <AlertTriangle className="h-3.5 w-3.5" />,
              label: tr('Invalid / Unverified Key', 'Nem ellenőrzött kulcs'),
            }
          : {
              cls: 'bg-stone-100 text-stone-600 border-stone-200',
              icon: <FileText className="h-3.5 w-3.5" />,
              label: tr('Not Configured', 'Nincs beállítva'),
            };

  return (
    <div className="space-y-6 pb-12">
      {/* Configuration Card */}
      <form
        onSubmit={handleSave}
        className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-[#EA580C]">
              {tr('Hungarian Fiscal Compliance', 'Magyar adóügyi megfelelés')}
            </p>
            <h2 className="text-xl font-black text-[#18181B]">
              {tr('Számla & Tax (Számlázz.hu + NTAK)', 'Számla és Adó (Számlázz.hu + NTAK)')}
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              {tr(
                'Connect and verify your Számlázz.hu Agent Key for 1-click NAV Online e-invoicing and NTAK daily closing reports.',
                'Kapcsold össze és ellenőrizd a Számlázz.hu Agent kulcsod az 1-kattintásos NAV e-számlázáshoz és NTAK napi záráshoz.'
              )}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black ${badgeConfig.cls}`}
          >
            {badgeConfig.icon}
            {badgeConfig.label}
          </span>
        </div>

        {errorMsg && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700">
            {errorMsg}
          </div>
        )}
        {saveNotice && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {saveNotice}
          </div>
        )}
        {verifyMessage && (
          <div
            className={`flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold ${
              keyStatus === 'verified'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {keyStatus === 'verified' ? (
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            ) : (
              <ShieldX className="h-4 w-4 text-red-600" />
            )}
            {verifyMessage}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-stone-700">
              {tr('Számlázz.hu Agent Key (Számla Agent kulcs)', 'Számlázz.hu Számla Agent kulcs')}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="password"
                value={agentKey}
                onChange={(e) => {
                  const val = e.target.value;
                  setAgentKey(val);
                  setVerifyMessage(null);
                  setKeyStatus(val.trim() ? 'unverified' : 'not_configured');
                }}
                placeholder="e.g. a1b2c3d4e5f6g7h8i9j0..."
                autoComplete="off"
                className="flex-1 rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-[#EA580C] focus:bg-white"
              />
              <button
                type="button"
                disabled={testing || !agentKey.trim()}
                onClick={() => void handleTestConnection()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#18181B] px-4 py-2.5 text-xs font-black uppercase tracking-wide text-[#F59E0B] hover:bg-stone-800 disabled:opacity-50 transition whitespace-nowrap"
              >
                {testing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {testing
                  ? tr('Testing...', 'Tesztelés...')
                  : tr('Test Connection', 'Kapcsolat tesztelése')}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-700">
              {tr('Invoice Prefix (Számlaszám előtag)', 'Számlaszám előtag')}
            </label>
            <input
              type="text"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value.toUpperCase().slice(0, 12))}
              placeholder="OT"
              maxLength={12}
              className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 font-mono text-sm uppercase outline-none focus:border-[#EA580C] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-stone-700">
              {tr('Hungarian VAT Mode (ÁFA mód)', 'ÁFA mód')}
            </label>
            <select
              value={vatMode}
              onChange={(e) => setVatMode(e.target.value === 'aam' ? 'aam' : 'standard_hu')}
              className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#EA580C] focus:bg-white"
            >
              <option value="standard_hu">
                {tr(
                  'Standard HU (5% Dine-In Food/Non-Alc, 27% Takeaway/Alcohol)',
                  'Normál HU (5% helyben étel/alkoholmentes, 27% elvitel/alkohol)'
                )}
              </option>
              <option value="aam">
                {tr('AAM — 0% Tax-Exempt (Alanyi adómentes)', 'AAM — 0% Alanyi adómentes')}
              </option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-stone-700">
              {tr('NTAK Registration Number', 'NTAK regisztrációs szám')}
            </label>
            <input
              type="text"
              value={ntakRegNumber}
              onChange={(e) => setNtakRegNumber(e.target.value)}
              placeholder="e.g. ET26001234"
              className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-[#EA580C] focus:bg-white"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#EA580C] px-6 py-3 text-xs font-black uppercase tracking-wide text-white shadow-sm hover:bg-[#DC4A05] disabled:opacity-50 transition"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {tr('Save Fiscal Settings', 'Adóügyi beállítások mentése')}
          </button>
        </div>
      </form>

      {/* Recent Issued NAV E-Invoices / Számlák */}
      <div className="rounded-3xl border border-stone-200 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-100 px-6 py-4">
          <div>
            <h3 className="text-base font-black text-[#18181B]">
              {tr('Recent Issued NAV E-Invoices (Számlák)', 'Legutóbbi kiállított NAV e-számlák')}
            </h3>
            <p className="text-xs text-stone-500">
              {tr(
                'Receipts and company tax invoices issued from the OurTablo POS.',
                'Az OurTablo POS-ból kiállított nyugták és Áfás számlák.'
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={loadingInvoices}
            onClick={() => void loadInvoices()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs font-bold text-stone-700 hover:border-[#EA580C]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingInvoices ? 'animate-spin' : ''}`} />
            {tr('Refresh', 'Frissítés')}
          </button>
        </div>

        {loadingInvoices ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#EA580C]" />
            {tr('Loading issued invoices...', 'Kiállított számlák betöltése...')}
          </div>
        ) : invoices.length === 0 ? (
          <div className="py-10 text-center text-xs font-semibold text-stone-500">
            {tr(
              'No NAV e-invoices issued yet. Complete an order in POS and click "Issue NAV E-Invoice".',
              'Még nincs kiállított NAV e-számla. Zárj le egy rendelést a POS-ban és kattints a "NAV E-Számla kiállítása" gombra.'
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-100 bg-[#FAF8F5] text-[10px] font-black uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-5 py-3">{tr('Invoice #', 'Számlaszám')}</th>
                  <th className="px-4 py-3">{tr('Order', 'Rendelés')}</th>
                  <th className="px-4 py-3">{tr('Buyer / Adószám', 'Vevő / Adószám')}</th>
                  <th className="px-4 py-3">{tr('Total', 'Összeg')}</th>
                  <th className="px-4 py-3">{tr('NAV Status', 'NAV státusz')}</th>
                  <th className="px-5 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#FAF8F5]/70">
                    <td className="px-5 py-3 font-mono font-black text-[#18181B]">
                      {inv.invoice_number}
                    </td>
                    <td className="px-4 py-3 font-mono text-stone-600">{inv.tracking_code}</td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#18181B]">{inv.buyer_name || 'Vendég / Nyugta'}</p>
                      {inv.buyer_tax_number && (
                        <p className="font-mono text-[10px] text-stone-500">
                          {inv.buyer_tax_number}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono font-black text-[#18181B]">
                      {formatPrice(Number(inv.total || 0), currency)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                          inv.nav_status === 'nav_reported'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {inv.nav_status === 'nav_reported' ? 'NAV Reported' : inv.nav_status || 'Demo'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {inv.invoice_pdf_url ? (
                        <a
                          href={inv.invoice_pdf_url}
                          download={`${inv.invoice_number || inv.tracking_code}.pdf`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#18181B] px-2.5 py-1 text-[11px] font-bold text-[#F59E0B] hover:bg-stone-800"
                        >
                          <Download className="h-3 w-3" />
                          PDF
                        </a>
                      ) : (
                        <span className="text-[10px] text-stone-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
