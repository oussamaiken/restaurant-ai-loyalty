import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { authorizeRole } from '@/lib/authGuard';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
import type {
  MenuItem,
  NtakCategory,
  OrderType,
  Restaurant,
  TableOrder,
  TableOrderItem,
  TableOrderWithItems,
  VatMode,
} from '@/types/database';

export const NTAK_CATEGORY_LABELS: Record<NtakCategory, { hu: string; en: string }> = {
  ETEL: { hu: 'Étel', en: 'Food (Étel)' },
  ALKOHOLMENTES: { hu: 'Alkoholmentes ital', en: 'Non-Alcoholic Drink' },
  ALKOHOLOS: { hu: 'Alkoholos ital', en: 'Alcoholic Drink' },
  EGYEB: { hu: 'Egyéb', en: 'Other' },
};

export interface NtakSummarySnapshot {
  businessDate: string;
  ntakRegNumber: string;
  restaurantName: string;
  currency: string;
  vatMode: VatMode;
  totalGrossSales: number;
  totalOrdersCount: number;
  byCategory: Record<NtakCategory, { gross: number; quantity: number }>;
  byServiceType: {
    dine_in: { gross: number; orders: number };
    takeaway: { gross: number; orders: number };
  };
  byPaymentMethod: {
    cash: { gross: number; orders: number };
    card: { gross: number; orders: number };
    split: { gross: number; orders: number };
  };
}

export interface SzamlazzIssueInput {
  invoiceType: 'receipt' | 'company';
  buyerName?: string;
  buyerTaxNumber?: string;
  buyerZip?: string;
  buyerCity?: string;
  buyerAddress?: string;
}

export interface SzamlazzIssueResult {
  ok: boolean;
  demoMode: boolean;
  invoiceProvider: string;
  invoiceNumber: string;
  invoicePdfUrl: string | null;
  navStatus: string;
  buyerName: string;
  buyerTaxNumber: string;
  buyerAddress: string;
  error?: string;
}

export async function authorizeFiscalStaffOrOwner(
  request: NextRequest,
  restaurantSlug?: string | null
) {
  const admin = createAdminClient();
  const cleanSlug = restaurantSlug?.trim() || '';

  if (cleanSlug) {
    const { data: restaurant } = await admin
      .from('restaurants')
      .select('*')
      .eq('slug', cleanSlug)
      .maybeSingle<Restaurant>();

    if (!restaurant) {
      return { error: NextResponse.json({ error: 'Restaurant not found' }, { status: 404 }) };
    }

    const cookieToken = request.cookies.get(getStaffCookieName(restaurant.slug))?.value;
    if (verifyStaffSession(cookieToken, restaurant.id)) {
      return { admin, restaurant };
    }

    const guard = await authorizeRole(request, restaurant.id, ['owner', 'manager']);
    if (!('error' in guard)) {
      return { admin, restaurant: guard.restaurant };
    }
    return guard;
  }

  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard;
  return { admin, restaurant: guard.restaurant };
}

export function inferNtakCategory(
  explicit?: string | null,
  category?: string | null,
  itemName?: string | null
): NtakCategory {
  if (
    explicit === 'ETEL' ||
    explicit === 'ALKOHOLMENTES' ||
    explicit === 'ALKOHOLOS' ||
    explicit === 'EGYEB'
  ) {
    return explicit;
  }
  const haystack = `${category ?? ''} ${itemName ?? ''}`.toLowerCase();
  if (
    /(wine|beer|cocktail|spritz|gin|vodka|whisky|whiskey|rum|palinka|pálinka|sör|bor|pezsgő|prosecco|aperol|alcohol|alkohol)/i.test(
      haystack
    )
  ) {
    return 'ALKOHOLOS';
  }
  if (
    /(drink|beverage|coffee|tea|espresso|latte|cappuccino|juice|lemonade|water|cola|soda|ital|kávé|üdítő|limonádé|víz)/i.test(
      haystack
    )
  ) {
    return 'ALKOHOLMENTES';
  }
  if (/(box|packaging|delivery|fee|merch|csomagolás|egyéb|other)/i.test(haystack)) {
    return 'EGYEB';
  }
  return 'ETEL';
}

export function resolveHungarianVatRate(
  vatMode: VatMode,
  orderType: OrderType,
  ntakCategory: NtakCategory
): { code: 'AAM' | '5' | '27'; rate: number } {
  if (vatMode === 'aam') {
    return { code: 'AAM', rate: 0 };
  }
  if (orderType === 'dine_in' && (ntakCategory === 'ETEL' || ntakCategory === 'ALKOHOLMENTES')) {
    return { code: '5', rate: 5 };
  }
  return { code: '27', rate: 27 };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function roundMoney(value: number, zeroDecimal: boolean): number {
  return zeroDecimal ? Math.round(value) : Math.round(value * 100) / 100;
}

export function buildSzamlazzAgentXml(params: {
  agentKey: string;
  prefix: string;
  currency: string;
  vatMode: VatMode;
  order: TableOrderWithItems;
  menuById: Map<string, MenuItem>;
  buyer: SzamlazzIssueInput;
}): string {
  const { agentKey, prefix, currency, vatMode, order, menuById, buyer } = params;
  const issueDate = new Date().toISOString().slice(0, 10);
  const normalizedCurrency = (currency || 'HUF').trim().toUpperCase();
  const isZeroDec = normalizedCurrency === 'HUF' || normalizedCurrency === 'JPY';
  const paymentMethodHu =
    order.payment_method === 'cash'
      ? 'Készpénz'
      : order.payment_method === 'card'
        ? 'Bankkártya'
        : 'Bankkártya';

  const isCompany = buyer.invoiceType === 'company';
  const buyerName = isCompany
    ? (buyer.buyerName || order.guest_name || 'Céges Vevő').trim()
    : (order.guest_name || 'Magánszemély / Vendég').trim();
  const buyerZip = isCompany ? (buyer.buyerZip || '1051').trim() : '1051';
  const buyerCity = isCompany ? (buyer.buyerCity || 'Budapest').trim() : 'Budapest';
  const buyerAddress = isCompany ? (buyer.buyerAddress || 'Központi cím').trim() : 'Helyszíni fogyasztás';
  const buyerTaxNumber = isCompany ? (buyer.buyerTaxNumber || '').trim() : '';

  const lineItemsXml = order.items
    .map((item) => {
      const menuItem = item.menu_item_id ? menuById.get(item.menu_item_id) : undefined;
      const ntakCat = inferNtakCategory(menuItem?.ntak_category, menuItem?.category, item.name);
      const vat = resolveHungarianVatRate(vatMode, order.order_type, ntakCat);
      const grossUnit = Number(item.unit_price || 0);
      const grossTotal = roundMoney(grossUnit * item.quantity, isZeroDec);
      const netTotal = roundMoney(grossTotal / (1 + vat.rate / 100), isZeroDec);
      const vatAmount = roundMoney(grossTotal - netTotal, isZeroDec);
      const netUnit = roundMoney(grossUnit / (1 + vat.rate / 100), isZeroDec);

      return `
    <tetel>
      <megnevezes>${escapeXml(item.name)}</megnevezes>
      <mennyiseg>${item.quantity}</mennyiseg>
      <mennyisegiEgyseg>db</mennyisegiEgyseg>
      <nettoEgysegar>${netUnit}</nettoEgysegar>
      <afakulcs>${vat.code}</afakulcs>
      <nettoErtek>${netTotal}</nettoErtek>
      <afaErtek>${vatAmount}</afaErtek>
      <bruttoErtek>${grossTotal}</bruttoErtek>
      <megjegyzes>${escapeXml(item.notes || `NTAK:${ntakCat}`)}</megjegyzes>
    </tetel>`;
    })
    .join('');

  const serviceCharge = Number(order.service_charge || 0);
  let serviceLineXml = '';
  if (serviceCharge > 0) {
    const vat = resolveHungarianVatRate(vatMode, order.order_type, 'ETEL');
    const grossTotal = roundMoney(serviceCharge, isZeroDec);
    const netTotal = roundMoney(grossTotal / (1 + vat.rate / 100), isZeroDec);
    const vatAmount = roundMoney(grossTotal - netTotal, isZeroDec);
    serviceLineXml = `
    <tetel>
      <megnevezes>Szervizdíj (10%)</megnevezes>
      <mennyiseg>1</mennyiseg>
      <mennyisegiEgyseg>db</mennyisegiEgyseg>
      <nettoEgysegar>${netTotal}</nettoEgysegar>
      <afakulcs>${vat.code}</afakulcs>
      <nettoErtek>${netTotal}</nettoErtek>
      <afaErtek>${vatAmount}</afaErtek>
      <bruttoErtek>${grossTotal}</bruttoErtek>
    </tetel>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<xmlszamla xmlns="http://www.szamlazz.hu/xmlszamla" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.szamlazz.hu/xmlszamla https://www.szamlazz.hu/szamla/docs/xsds/agent/xmlszamla.xsd">
  <beallitasok>
    <szamlaagentkulcs>${escapeXml(agentKey)}</szamlaagentkulcs>
    <eszamla>true</eszamla>
    <szamlaLetoltes>true</szamlaLetoltes>
    <valaszVerzio>1</valaszVerzio>
  </beallitasok>
  <fejlec>
    <keltDatum>${issueDate}</keltDatum>
    <teljesitesDatum>${issueDate}</teljesitesDatum>
    <fizetesiHataridoDatum>${issueDate}</fizetesiHataridoDatum>
    <fizmod>${escapeXml(paymentMethodHu)}</fizmod>
    <penznem>${escapeXml(normalizedCurrency)}</penznem>
    <szamlaNyelve>hu</szamlaNyelve>
    <megjegyzes>${escapeXml(`OurTablo POS • ${order.tracking_code}`)}</megjegyzes>
    <szamlaszamElotag>${escapeXml(prefix || 'OT')}</szamlaszamElotag>
    <fizetve>true</fizetve>
  </fejlec>
  <elado />
  <vevo>
    <nev>${escapeXml(buyerName)}</nev>
    <irsz>${escapeXml(buyerZip)}</irsz>
    <telepules>${escapeXml(buyerCity)}</telepules>
    <cim>${escapeXml(buyerAddress)}</cim>
    ${buyerTaxNumber ? `<adoszam>${escapeXml(buyerTaxNumber)}</adoszam>` : ''}
    <adoalany>${buyerTaxNumber ? '1' : '-1'}</adoalany>
  </vevo>
  <tetelek>${lineItemsXml}${serviceLineXml}
  </tetelek>
</xmlszamla>`;
}

export async function issueSzamlazzInvoiceForOrder(params: {
  admin: ReturnType<typeof createAdminClient>;
  restaurant: Restaurant;
  order: TableOrderWithItems;
  menuById: Map<string, MenuItem>;
  input: SzamlazzIssueInput;
}): Promise<SzamlazzIssueResult> {
  const { admin, restaurant, order, menuById, input } = params;
  const agentKey = (restaurant.szamlazz_agent_key || '').trim();
  const prefix = (restaurant.szamlazz_prefix || 'OT').trim().toUpperCase();
  const vatMode: VatMode = restaurant.vat_mode === 'aam' ? 'aam' : 'standard_hu';
  const currency = (restaurant.currency || 'HUF').trim().toUpperCase();

  const buyerName =
    input.invoiceType === 'company'
      ? (input.buyerName || order.guest_name || 'Céges Vevő').trim()
      : (order.guest_name || 'Vendég / Nyugta').trim();
  const buyerTaxNumber = input.invoiceType === 'company' ? (input.buyerTaxNumber || '').trim() : '';
  const buyerAddress =
    input.invoiceType === 'company'
      ? [input.buyerZip, input.buyerCity, input.buyerAddress].filter(Boolean).join(' ').trim()
      : '';

  let invoiceNumber = '';
  let invoicePdfUrl: string | null = null;
  let navStatus = 'reported';
  let demoMode = false;

  if (!agentKey) {
    // Safe Demo/Sandbox preview fallback when no Agent Key is configured yet
    demoMode = true;
    const year = new Date().getFullYear();
    const shortCode = order.tracking_code.replace(/[^A-Z0-9]/gi, '').slice(-4) || '0001';
    invoiceNumber = `${prefix}-${year}-DEMO-${shortCode}`;
    navStatus = 'demo_reported';
  } else {
    const xml = buildSzamlazzAgentXml({
      agentKey,
      prefix,
      currency,
      vatMode,
      order,
      menuById,
      buyer: input,
    });

    const formData = new FormData();
    const xmlBlob = new Blob([xml], { type: 'application/xml; charset=utf-8' });
    formData.append('action-xmlagentxmlfile', xmlBlob, 'szamla.xml');

    const response = await fetch('https://www.szamlazz.hu/szamla/', {
      method: 'POST',
      body: formData,
    });

    const szlahuErrorCode = response.headers.get('szlahu_error_code');
    const szlahuError = response.headers.get('szlahu_error');
    const szlahuInvoiceNumber = response.headers.get('szlahu_szamlaszam');

    if (!response.ok || szlahuErrorCode || !szlahuInvoiceNumber) {
      const decodedErr = szlahuError ? decodeURIComponent(szlahuError) : 'Számlázz.hu Agent API error';
      return {
        ok: false,
        demoMode: false,
        invoiceProvider: 'szamlazz.hu',
        invoiceNumber: '',
        invoicePdfUrl: null,
        navStatus: 'error',
        buyerName,
        buyerTaxNumber,
        buyerAddress,
        error: `${decodedErr}${szlahuErrorCode ? ` (code ${szlahuErrorCode})` : ''}`,
      };
    }

    invoiceNumber = szlahuInvoiceNumber.trim();
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/pdf')) {
      const arrayBuf = await response.arrayBuffer();
      const base64Pdf = Buffer.from(arrayBuf).toString('base64');
      invoicePdfUrl = `data:application/pdf;base64,${base64Pdf}`;
    }
    navStatus = 'nav_reported';
  }

  // Persist invoice fields gracefully (ignore missing columns if migration hasn't run yet)
  const { error: updateErr } = await admin
    .from('table_orders')
    .update({
      invoice_provider: 'szamlazz.hu',
      invoice_number: invoiceNumber,
      invoice_pdf_url: invoicePdfUrl,
      nav_status: navStatus,
      buyer_tax_number: buyerTaxNumber || null,
      buyer_name: buyerName || null,
      buyer_address: buyerAddress || null,
    })
    .eq('id', order.id)
    .eq('restaurant_id', restaurant.id);

  if (updateErr && updateErr.code !== '42703' && updateErr.code !== 'PGRST204') {
    console.error('[Fiscal] Failed updating table_orders invoice columns:', updateErr);
  }

  return {
    ok: true,
    demoMode,
    invoiceProvider: 'szamlazz.hu',
    invoiceNumber,
    invoicePdfUrl,
    navStatus,
    buyerName,
    buyerTaxNumber,
    buyerAddress,
  };
}

export async function loadDayFiscalData(params: {
  admin: ReturnType<typeof createAdminClient>;
  restaurant: Restaurant;
  businessDate: string;
}) {
  const { admin, restaurant, businessDate } = params;
  const startIso = `${businessDate}T00:00:00.000Z`;
  const endIso = `${businessDate}T23:59:59.999Z`;

  const [ordersRes, openOrdersRes, openTablesRes, menuRes, expensesRes] = await Promise.all([
    admin
      .from('table_orders')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .eq('status', 'paid')
      .gte('closed_at', startIso)
      .lte('closed_at', endIso)
      .order('closed_at', { ascending: false }),
    admin
      .from('table_orders')
      .select('id, table_label, tracking_code, total, opened_at')
      .eq('restaurant_id', restaurant.id)
      .eq('status', 'open'),
    admin
      .from('venue_tables')
      .select('id, label, status')
      .eq('restaurant_id', restaurant.id)
      .eq('status', 'occupied'),
    admin.from('menu_items').select('*').eq('restaurant_id', restaurant.id),
    admin
      .from('business_expenses')
      .select('amount, payment_method')
      .eq('restaurant_id', restaurant.id)
      .eq('expense_date', businessDate),
  ]);

  const paidOrdersRaw = ((ordersRes.data as TableOrder[] | null) ?? []).map((o) => ({
    ...o,
    subtotal: Number(o.subtotal || 0),
    service_charge: Number(o.service_charge || 0),
    total: Number(o.total || 0),
  }));

  const orderIds = paidOrdersRaw.map((o) => o.id);
  const itemsByOrder = new Map<string, TableOrderItem[]>();
  if (orderIds.length > 0) {
    const { data: itemsData } = await admin
      .from('table_order_items')
      .select('*')
      .in('order_id', orderIds);
    for (const item of (itemsData as TableOrderItem[] | null) ?? []) {
      const list = itemsByOrder.get(item.order_id) ?? [];
      list.push({ ...item, unit_price: Number(item.unit_price || 0) });
      itemsByOrder.set(item.order_id, list);
    }
  }

  const paidOrders: TableOrderWithItems[] = paidOrdersRaw.map((o) => ({
    ...o,
    items: itemsByOrder.get(o.id) ?? [],
  }));

  const menuItems = (menuRes.data as MenuItem[] | null) ?? [];
  const menuById = new Map<string, MenuItem>(menuItems.map((m) => [m.id, m]));

  const byCategory: Record<NtakCategory, { gross: number; quantity: number }> = {
    ETEL: { gross: 0, quantity: 0 },
    ALKOHOLMENTES: { gross: 0, quantity: 0 },
    ALKOHOLOS: { gross: 0, quantity: 0 },
    EGYEB: { gross: 0, quantity: 0 },
  };
  const byServiceType = {
    dine_in: { gross: 0, orders: 0 },
    takeaway: { gross: 0, orders: 0 },
  };
  const byPaymentMethod = {
    cash: { gross: 0, orders: 0 },
    card: { gross: 0, orders: 0 },
    split: { gross: 0, orders: 0 },
  };

  let totalGrossSales = 0;
  let navVerifiedCount = 0;

  for (const ord of paidOrders) {
    const gross = Number(ord.total || 0);
    totalGrossSales += gross;

    if (ord.invoice_number) {
      navVerifiedCount += 1;
    }

    if (ord.order_type === 'takeaway') {
      byServiceType.takeaway.gross += gross;
      byServiceType.takeaway.orders += 1;
    } else {
      byServiceType.dine_in.gross += gross;
      byServiceType.dine_in.orders += 1;
    }

    if (ord.payment_method === 'cash') {
      byPaymentMethod.cash.gross += gross;
      byPaymentMethod.cash.orders += 1;
    } else if (ord.payment_method === 'split') {
      byPaymentMethod.split.gross += gross;
      byPaymentMethod.split.orders += 1;
    } else {
      byPaymentMethod.card.gross += gross;
      byPaymentMethod.card.orders += 1;
    }

    for (const item of ord.items) {
      const m = item.menu_item_id ? menuById.get(item.menu_item_id) : undefined;
      const cat = inferNtakCategory(m?.ntak_category, m?.category, item.name);
      byCategory[cat].gross += Number(item.unit_price || 0) * item.quantity;
      byCategory[cat].quantity += item.quantity;
    }
    if (Number(ord.service_charge || 0) > 0) {
      byCategory.EGYEB.gross += Number(ord.service_charge || 0);
    }
  }

  const cashExpensesToday = ((expensesRes.data as { amount: number; payment_method: string }[] | null) ?? [])
    .filter((e) => e.payment_method === 'cash')
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const expectedCashSales = Math.round((byPaymentMethod.cash.gross - cashExpensesToday) * 100) / 100;

  const snapshot: NtakSummarySnapshot = {
    businessDate,
    ntakRegNumber: restaurant.ntak_reg_number || '',
    restaurantName: restaurant.name,
    currency: (restaurant.currency || 'HUF').trim().toUpperCase(),
    vatMode: restaurant.vat_mode === 'aam' ? 'aam' : 'standard_hu',
    totalGrossSales: Math.round(totalGrossSales * 100) / 100,
    totalOrdersCount: paidOrders.length,
    byCategory,
    byServiceType,
    byPaymentMethod,
  };

  // Check existing locked closure gracefully
  let existingClosure: Record<string, unknown> | null = null;
  let dailyClosuresTableAvailable = true;
  const { data: closureData, error: closureErr } = await admin
    .from('daily_closures')
    .select('*')
    .eq('restaurant_id', restaurant.id)
    .eq('business_date', businessDate)
    .maybeSingle();

  if (closureErr) {
    if (
      closureErr.code === '42P01' ||
      closureErr.code === 'PGRST205' ||
      closureErr.message?.includes('daily_closures')
    ) {
      dailyClosuresTableAvailable = false;
    }
  } else if (closureData) {
    existingClosure = closureData as Record<string, unknown>;
  }

  return {
    paidOrders,
    menuById,
    snapshot,
    cashExpensesToday: Math.round(cashExpensesToday * 100) / 100,
    expectedCashSales,
    openOrders: (openOrdersRes.data ?? []) as Array<{
      id: string;
      table_label: string;
      tracking_code: string;
      total: number;
    }>,
    openTables: (openTablesRes.data ?? []) as Array<{ id: string; label: string; status: string }>,
    navVerifiedCount,
    existingClosure,
    dailyClosuresTableAvailable,
  };
}
