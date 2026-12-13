'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Banknote,
  Check,
  ChefHat,
  ClipboardList,
  CreditCard,
  Delete,
  Download,
  ExternalLink,
  FileText,
  Minus,
  Phone,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
  Split,
  Trash2,
  UserCheck,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { DishThumbnail } from '@/components/DishThumbnail';
import { OurTabloMark } from '@/components/Logo';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import { formatPrice, getCurrencySymbol } from '@/lib/currency';
import { formatElapsedBadge, KITCHEN_STAGE_META } from '@/lib/pos';
import type {
  MenuItem,
  OrderType,
  PaymentMethod,
  PaymentTiming,
  Restaurant,
  TableOrderItem,
  TableOrderWithItems,
  TableStatus,
  VenueTable,
} from '@/types/database';

interface VipCustomerSummary {
  id: string;
  name: string;
  phone: string;
  visit_count: number;
  points_balance: number;
  tier: string;
  visit_stamps?: number;
  free_dishes_available?: number;
  wallet_pass_serial?: string | null;
}

interface TablePosModalProps {
  restaurant: Pick<Restaurant, 'id' | 'name' | 'slug'> & {
    currency?: string | null;
    payment_timing?: PaymentTiming;
    stamp_card_target?: number;
    stamp_card_enabled?: boolean;
  };
  paymentTiming?: PaymentTiming;
  table: VenueTable | null;
  orderType: OrderType;
  initialOrder: TableOrderWithItems | null;
  menuItems: MenuItem[];
  appUrl?: string;
  onOrderChanged: (order: TableOrderWithItems | null) => void;
  onTableStatusChanged?: (tableId: string, status: TableStatus) => void;
  onClose: () => void;
}

const MENU_CATEGORIES = ['All', 'Starters', 'Mains', 'Drinks', 'Desserts'] as const;
const QUICK_ALLERGIES = ['Nut-Free', 'Gluten-Free', 'Dairy-Free', 'Shellfish-Free', 'Vegan'];

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatOrderNumber(value: number): string {
  return value.toFixed(2);
}

export function TablePosModal({
  restaurant,
  paymentTiming,
  table,
  orderType,
  initialOrder,
  menuItems,
  appUrl,
  onOrderChanged,
  onTableStatusChanged,
  onClose,
}: TablePosModalProps) {
  const { t, lang } = useLanguage();
  const effectivePaymentTiming: PaymentTiming =
    paymentTiming ?? restaurant.payment_timing ?? 'pay_after';
  const isPayBefore = effectivePaymentTiming === 'pay_before';
  const [resolvedCurrency, setResolvedCurrency] = useState<string>(
    (restaurant.currency || 'HUF').trim().toUpperCase()
  );
  const currency = resolvedCurrency || 'HUF';
  const currencySymbol = getCurrencySymbol(currency);
  const isZeroDecimalCurrency = currency === 'HUF' || currency === 'JPY';
  const quickCashBills = currency === 'HUF' ? [2000, 5000, 10000] : [20, 50, 100];

  useEffect(() => {
    if (restaurant.currency && restaurant.currency.trim()) {
      setResolvedCurrency(restaurant.currency.trim().toUpperCase());
    }
  }, [restaurant.currency]);

  const [order, setOrder] = useState<TableOrderWithItems | null>(initialOrder);
  const [guestName, setGuestName] = useState(initialOrder?.guest_name ?? '');
  const [guestPhone, setGuestPhone] = useState(initialOrder?.guest_phone ?? '');
  const [allergyNotes, setAllergyNotes] = useState(initialOrder?.allergy_notes ?? '');
  const [vipCustomer, setVipCustomer] = useState<VipCustomerSummary | null>(null);
  const [includeServiceCharge, setIncludeServiceCharge] = useState(
    initialOrder ? Number(initialOrder.service_charge) > 0 : orderType === 'dine_in'
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [lastAddedMenuItem, setLastAddedMenuItem] = useState<MenuItem | null>(null);

  const [editingNoteItemId, setEditingNoteItemId] = useState<string | null>(null);
  const [itemNoteDraft, setItemNoteDraft] = useState('');

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  // Optimistic UI & serialized mutation queue refs so rapid taps never drop counts
  const serverOrderRef = useRef<TableOrderWithItems | null>(initialOrder);
  const mutationQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const pendingMutationsRef = useRef<number>(0);
  const tempToRealItemIdRef = useRef<Map<string, string>>(new Map());

  // QR overlay & Checkout drawer states
  const [showQrSheet, setShowQrSheet] = useState(false);
  const [copiedTrackingLink, setCopiedTrackingLink] = useState(false);
  const [showCheckoutDrawer, setShowCheckoutDrawer] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');
  const [cashTenderedStr, setCashTenderedStr] = useState('');
  const [splitWays, setSplitWays] = useState(2);
  const [settledLoyaltyAwarded, setSettledLoyaltyAwarded] = useState<{
    pointsAdded: number;
    visitCount: number;
    tier: string;
    visitStamps?: number;
    stampTarget?: number;
    freeDishesAvailable?: number;
    freeDishUnlocked?: boolean;
  } | null>(null);
  const [isCompletedPaid, setIsCompletedPaid] = useState(initialOrder?.status === 'paid');

  // NAV / Számlázz.hu E-Invoice states
  const [invoiceType, setInvoiceType] = useState<'receipt' | 'company'>('receipt');
  const [buyerTaxNumber, setBuyerTaxNumber] = useState(initialOrder?.buyer_tax_number ?? '');
  const [buyerName, setBuyerName] = useState(initialOrder?.buyer_name ?? '');
  const [buyerZip, setBuyerZip] = useState('');
  const [buyerCity, setBuyerCity] = useState('Budapest');
  const [buyerAddress, setBuyerAddress] = useState(initialOrder?.buyer_address ?? '');
  const [issuingInvoice, setIssuingInvoice] = useState(false);

  async function handleIssueSzamlazzInvoice() {
    if (!order || order.id.startsWith('optimistic-')) return;
    setIssuingInvoice(true);
    setErrorMessage('');
    try {
      const res = await fetch('/api/fiscal/szamlazz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          orderId: order.id,
          invoiceType,
          buyerName: invoiceType === 'company' ? buyerName.trim() : undefined,
          buyerTaxNumber: invoiceType === 'company' ? buyerTaxNumber.trim() : undefined,
          buyerZip: invoiceType === 'company' ? buyerZip.trim() : undefined,
          buyerCity: invoiceType === 'company' ? buyerCity.trim() : undefined,
          buyerAddress: invoiceType === 'company' ? buyerAddress.trim() : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        demoMode?: boolean;
        invoiceNumber?: string;
        order?: TableOrderWithItems;
      };
      if (!res.ok || !json.order) {
        throw new Error(json.error || 'Could not issue Számlázz.hu e-invoice.');
      }
      serverOrderRef.current = json.order;
      setOrder(json.order);
      onOrderChanged(json.order);
      setToastMessage(
        json.demoMode
          ? `Demo NAV E-Invoice issued (${json.invoiceNumber})`
          : `NAV E-Invoice reported (${json.invoiceNumber})`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'E-invoice issuance failed');
    } finally {
      setIssuingInvoice(false);
    }
  }

  function handleDownloadInvoicePdf() {
    if (order?.invoice_pdf_url) {
      const link = document.createElement('a');
      link.href = order.invoice_pdf_url;
      link.download = `${order.invoice_number || order.tracking_code}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }
    window.print();
  }

  // Today's Orders slide-over drawer states
  const [showOrdersDrawer, setShowOrdersDrawer] = useState(false);
  const [ordersDrawerTab, setOrdersDrawerTab] = useState<'active' | 'completed'>('active');
  const [todayOrders, setTodayOrders] = useState<TableOrderWithItems[]>(
    initialOrder ? [initialOrder] : []
  );
  const [loadingOrders, setLoadingOrders] = useState(false);

  async function fetchTodayOrders() {
    setLoadingOrders(true);
    try {
      const res = await fetch(
        `/api/staff/orders?restaurantSlug=${encodeURIComponent(restaurant.slug)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return;
      const json = (await res.json().catch(() => ({}))) as {
        orders?: TableOrderWithItems[];
        currency?: string;
      };
      if (Array.isArray(json.orders)) {
        setTodayOrders(json.orders);
      }
      if (json.currency && json.currency.trim()) {
        setResolvedCurrency(json.currency.trim().toUpperCase());
      }
    } catch {
      // Ignore background refresh error
    } finally {
      setLoadingOrders(false);
    }
  }

  useEffect(() => {
    void fetchTodayOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.slug]);

  useEffect(() => {
    if (showOrdersDrawer) {
      void fetchTodayOrders();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showOrdersDrawer]);

  const activeOrdersList = useMemo(
    () => todayOrders.filter((o) => o.status === 'open'),
    [todayOrders]
  );
  const completedOrdersList = useMemo(
    () => todayOrders.filter((o) => o.status === 'paid'),
    [todayOrders]
  );

  useEffect(() => {
    if (!order || order.id.startsWith('optimistic-')) return;
    setTodayOrders((prev) => {
      const exists = prev.some((o) => o.id === order.id);
      if (exists) {
        return prev.map((o) => (o.id === order.id ? order : o));
      }
      return [order, ...prev];
    });
  }, [order]);

  function handleSelectOrderFromDrawer(target: TableOrderWithItems, reprintAfter = false) {
    serverOrderRef.current = target;
    tempToRealItemIdRef.current.clear();
    setOrder(target);
    setGuestName(target.guest_name ?? '');
    setGuestPhone(target.guest_phone ?? '');
    setAllergyNotes(target.allergy_notes ?? '');
    setIncludeServiceCharge(Number(target.service_charge) > 0);
    setIsCompletedPaid(target.status === 'paid');
    setSettledLoyaltyAwarded(null);
    setShowCheckoutDrawer(false);
    setShowQrSheet(false);
    setShowOrdersDrawer(false);
    setErrorMessage('');
    onOrderChanged(target);
    if (reprintAfter) {
      window.setTimeout(() => {
        try {
          window.print();
        } catch {
          // Print cancelled
        }
      }, 150);
    }
  }

  const resolvedOrigin = useMemo(() => {
    if (appUrl && appUrl.trim()) return appUrl.replace(/\/$/, '');
    if (typeof window !== 'undefined') return window.location.origin;
    return process.env.NEXT_PUBLIC_APP_URL || 'https://ourtablo.com';
  }, [appUrl]);

  useEffect(() => {
    if (!toastMessage) return;
    const id = window.setTimeout(() => setToastMessage(''), 2800);
    return () => window.clearTimeout(id);
  }, [toastMessage]);

  const itemQuantityByMenuId = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of order?.items ?? []) {
      if (item.menu_item_id) {
        map.set(item.menu_item_id, (map.get(item.menu_item_id) ?? 0) + item.quantity);
      }
    }
    return map;
  }, [order?.items]);

  const filteredMenuItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (activeCategory !== 'All') {
        const cat = (item.category || '').toLowerCase();
        if (activeCategory === 'Mains') {
          if (cat !== 'mains' && cat !== 'main' && cat !== 'main courses' && cat !== 'entrees') {
            return false;
          }
        } else if (activeCategory === 'Starters') {
          if (cat !== 'starters' && cat !== 'starter' && cat !== 'appetizers' && cat !== 'small plates') {
            return false;
          }
        } else if (activeCategory === 'Drinks') {
          if (cat !== 'drinks' && cat !== 'drink' && cat !== 'beverages' && cat !== 'coffee & tea') {
            return false;
          }
        } else if (activeCategory === 'Desserts') {
          if (cat !== 'desserts' && cat !== 'dessert' && cat !== 'sweets' && cat !== 'pastries') {
            return false;
          }
        } else if (cat !== activeCategory.toLowerCase()) {
          return false;
        }
      }

      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q) ||
        (item.dietary_tags || []).some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [menuItems, activeCategory, searchQuery]);

  // Smart upsell suggestion based on last added menu item or cart gap
  const upsellSuggestion = useMemo(() => {
    if (lastAddedMenuItem?.upsell_hint?.trim()) {
      const hint = lastAddedMenuItem.upsell_hint.trim();
      const matchedDish = menuItems.find(
        (m) =>
          m.is_available &&
          m.id !== lastAddedMenuItem.id &&
          (hint.toLowerCase().includes(m.name.toLowerCase()) ||
            m.name.toLowerCase().includes(hint.toLowerCase()))
      );
      return { hint, matchedDish: matchedDish ?? null };
    }

    if (order?.items && order.items.length > 0) {
      const hasDrink = order.items.some((it) => {
        const menuMatch = menuItems.find((m) => m.id === it.menu_item_id);
        return (menuMatch?.category || '').toLowerCase().includes('drink');
      });
      if (!hasDrink) {
        const popularDrink = menuItems.find(
          (m) => m.is_available && (m.category || '').toLowerCase().includes('drink')
        );
        if (popularDrink) {
          return {
            hint: `Add a drink pairing: ${popularDrink.name}`,
            matchedDish: popularDrink,
          };
        }
      }
    }
    return null;
  }, [lastAddedMenuItem, menuItems, order]);

  function buildOptimisticOrder(
    base: TableOrderWithItems | null,
    nextItems: TableOrderItem[],
    serviceEnabled: boolean
  ): TableOrderWithItems {
    const effectiveOrderType: OrderType = base ? base.order_type : orderType;
    const subtotal = roundMoney(
      nextItems.reduce((sum, it) => sum + Number(it.unit_price) * it.quantity, 0)
    );
    const serviceCharge =
      effectiveOrderType !== 'takeaway' && serviceEnabled ? roundMoney(subtotal * 0.1) : 0;
    const total = roundMoney(subtotal + serviceCharge);

    if (base) {
      return {
        ...base,
        subtotal,
        service_charge: serviceCharge,
        total,
        items: nextItems,
      };
    }

    const nowIso = new Date().toISOString();
    return {
      id: `optimistic-${Date.now()}`,
      restaurant_id: restaurant.id,
      table_id: table?.id ?? null,
      table_label: table?.label ?? (orderType === 'takeaway' ? 'Takeaway' : 'Table'),
      tracking_code: '...',
      order_type: effectiveOrderType,
      guest_name: guestName.trim(),
      guest_phone: guestPhone.trim(),
      customer_id: null,
      allergy_notes: allergyNotes.trim(),
      status: 'open',
      kitchen_stage: 'received',
      subtotal,
      service_charge: serviceCharge,
      total,
      payment_method: null,
      amount_tendered: null,
      change_due: null,
      deposit_credited: 0,
      opened_at: nowIso,
      ready_at: null,
      closed_at: null,
      items: nextItems,
    };
  }

  async function executeOrderPost(
    payload: Record<string, unknown>,
    explicitOrderId?: string | null
  ): Promise<TableOrderWithItems> {
    const activeServerOrder = serverOrderRef.current;
    const resolvedOrderId =
      explicitOrderId !== undefined ? explicitOrderId : activeServerOrder?.id;

    const res = await fetch('/api/staff/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        restaurantSlug: restaurant.slug,
        orderId: resolvedOrderId || undefined,
        tableId: (activeServerOrder ? activeServerOrder.table_id : table?.id) || undefined,
        bookingId:
          (activeServerOrder ? activeServerOrder.booking_id : table?.booking_id) || undefined,
        tableLabel: (activeServerOrder ? activeServerOrder.table_label : table?.label) || undefined,
        orderType: activeServerOrder ? activeServerOrder.order_type : orderType,
        guestName: guestName.trim() || undefined,
        guestPhone: guestPhone.trim() || undefined,
        allergyNotes: allergyNotes.trim() || '',
        includeServiceCharge,
        ...payload,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      order?: TableOrderWithItems;
      vipCustomer?: VipCustomerSummary | null;
    };
    if (!res.ok || !json.order) {
      throw new Error(json.error || 'Could not update order.');
    }

    serverOrderRef.current = json.order;

    if (json.vipCustomer) {
      setVipCustomer(json.vipCustomer);
      if (!guestName.trim() && json.vipCustomer.name) {
        setGuestName(json.vipCustomer.name);
      }
    }

    if (table && table.status === 'available' && onTableStatusChanged) {
      onTableStatusChanged(table.id, 'occupied');
    }

    return json.order;
  }

  function enqueueSerializedMutation(
    task: () => Promise<TableOrderWithItems | null>
  ): Promise<TableOrderWithItems | null> {
    pendingMutationsRef.current += 1;

    const nextStep = mutationQueueRef.current.then(async () => {
      try {
        const resultOrder = await task();
        return resultOrder;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unexpected POS error';
        setErrorMessage(msg);
        setOrder(serverOrderRef.current);
        onOrderChanged(serverOrderRef.current);
        return null;
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
        if (pendingMutationsRef.current === 0 && serverOrderRef.current) {
          setOrder(serverOrderRef.current);
          onOrderChanged(serverOrderRef.current);
        }
      }
    });

    mutationQueueRef.current = nextStep.then(() => undefined);
    return nextStep;
  }

  async function postOrderMutation(payload: Record<string, unknown>, actionKey: string) {
    setBusyAction(actionKey);
    setErrorMessage('');
    try {
      return await enqueueSerializedMutation(async () => executeOrderPost(payload));
    } finally {
      setBusyAction(null);
    }
  }

  function handleAddMenuItem(item: MenuItem) {
    if (!item.is_available || isCompletedPaid) return;
    setErrorMessage('');
    setLastAddedMenuItem(item);

    let createdTempId: string | null = null;
    setOrder((prev) => {
      const base = prev ?? null;
      const prevItems = base?.items ?? [];
      const existingIdx = prevItems.findIndex(
        (it) =>
          it.menu_item_id === item.id &&
          !(it.notes || '').trim() &&
          it.kitchen_status === 'new'
      );

      let nextItems: TableOrderItem[];
      if (existingIdx >= 0) {
        nextItems = prevItems.map((it, idx) =>
          idx === existingIdx ? { ...it, quantity: it.quantity + 1 } : it
        );
      } else {
        createdTempId = `temp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
        const newLine: TableOrderItem = {
          id: createdTempId,
          order_id: base?.id ?? 'optimistic-order',
          menu_item_id: item.id,
          name: item.name,
          unit_price: Number(item.price),
          quantity: 1,
          notes: '',
          kitchen_status: 'new',
          created_at: new Date().toISOString(),
        };
        nextItems = [...prevItems, newLine];
      }

      return buildOptimisticOrder(base, nextItems, includeServiceCharge);
    });

    if (table && table.status === 'available' && onTableStatusChanged) {
      onTableStatusChanged(table.id, 'occupied');
    }

    void enqueueSerializedMutation(async () => {
      const updated = await executeOrderPost({
        addItem: {
          menuItemId: item.id,
          name: item.name,
          unitPrice: Number(item.price),
          quantity: 1,
        },
      });
      if (createdTempId) {
        const matchedReal = updated.items.find(
          (it) =>
            it.menu_item_id === item.id &&
            !(it.notes || '').trim() &&
            it.kitchen_status === 'new'
        );
        if (matchedReal) {
          tempToRealItemIdRef.current.set(createdTempId, matchedReal.id);
        }
      }
      return updated;
    });
  }

  function handleUpdateItemQuantity(item: TableOrderItem, deltaOrRemove: number | 'remove') {
    if (!order || isCompletedPaid) return;
    setErrorMessage('');

    setOrder((prev) => {
      if (!prev) return prev;
      const nextItems = prev.items
        .map((it) => {
          if (it.id !== item.id) return it;
          if (deltaOrRemove === 'remove') return { ...it, quantity: 0 };
          return { ...it, quantity: Math.max(0, it.quantity + deltaOrRemove) };
        })
        .filter((it) => it.quantity > 0);

      return buildOptimisticOrder(prev, nextItems, includeServiceCharge);
    });

    void enqueueSerializedMutation(async () => {
      const activeServerOrder = serverOrderRef.current;
      if (!activeServerOrder) return null;

      const resolvedId = tempToRealItemIdRef.current.get(item.id) ?? item.id;
      const serverLine =
        activeServerOrder.items.find((it) => it.id === resolvedId) ??
        (item.menu_item_id
          ? activeServerOrder.items.find(
              (it) =>
                it.menu_item_id === item.menu_item_id &&
                (it.notes || '') === (item.notes || '') &&
                it.kitchen_status === item.kitchen_status
            )
          : undefined);

      if (!serverLine) return activeServerOrder;

      const targetQty =
        deltaOrRemove === 'remove' ? 0 : Math.max(0, serverLine.quantity + deltaOrRemove);

      return executeOrderPost(
        {
          updateItem: {
            itemId: serverLine.id,
            quantity: targetQty,
          },
        },
        activeServerOrder.id
      );
    });
  }

  async function handleSaveItemNote(item: TableOrderItem) {
    if (!order || isCompletedPaid) return;
    setBusyAction(`note-${item.id}`);
    setErrorMessage('');
    try {
      const saved = await enqueueSerializedMutation(async () => {
        const activeServerOrder = serverOrderRef.current;
        if (!activeServerOrder) return null;
        const resolvedId = tempToRealItemIdRef.current.get(item.id) ?? item.id;
        return executeOrderPost(
          {
            updateItem: {
              itemId: resolvedId,
              notes: itemNoteDraft.trim(),
            },
          },
          activeServerOrder.id
        );
      });
      if (saved) {
        setEditingNoteItemId(null);
        setItemNoteDraft('');
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSyncGuestDetails() {
    const updated = await postOrderMutation({}, 'sync-guest');
    if (updated) {
      setToastMessage('Guest profile & allergy notes saved');
    }
  }

  function handleAppendAllergyChip(chip: string) {
    const existing = allergyNotes.trim();
    if (existing.toLowerCase().includes(chip.toLowerCase())) return;
    const next = existing ? `${existing}, ${chip}` : chip;
    setAllergyNotes(next);
  }

  async function handleSendToKitchen() {
    if (!order || order.items.length === 0) {
      setErrorMessage('Add at least one dish before sending to the kitchen.');
      return;
    }
    setBusyAction('send-kitchen');
    setErrorMessage('');
    try {
      await mutationQueueRef.current;
      const syncedOrder = serverOrderRef.current ?? order;
      if (!syncedOrder || syncedOrder.id.startsWith('optimistic-')) {
        throw new Error('Could not sync check before sending to kitchen.');
      }
      const res = await fetch('/api/staff/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          orderId: syncedOrder.id,
          action: 'send_to_kitchen',
          kitchenStage:
            syncedOrder.kitchen_stage === 'received' ? 'preparing' : syncedOrder.kitchen_stage,
          guestName: guestName.trim() || '',
          guestPhone: guestPhone.trim() || '',
          allergyNotes: allergyNotes.trim() || '',
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        order?: TableOrderWithItems;
      };
      if (!res.ok || !json.order) {
        throw new Error(json.error || 'Could not send ticket to kitchen.');
      }
      serverOrderRef.current = json.order;
      setOrder(json.order);
      onOrderChanged(json.order);
      setToastMessage(`Ticket ${json.order.tracking_code} sent to kitchen!`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Kitchen dispatch failed');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRedeemFreeDish() {
    if (!order || !vipCustomer || (vipCustomer.free_dishes_available ?? 0) <= 0) return;
    setBusyAction('redeem-free-dish');
    setErrorMessage('');
    try {
      await mutationQueueRef.current;
      const syncedOrder = serverOrderRef.current ?? order;
      const res = await fetch('/api/staff/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          orderId: syncedOrder.id,
          action: 'redeem_free_dish',
          guestPhone: guestPhone.trim() || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        order?: TableOrderWithItems;
        vipCustomer?: VipCustomerSummary | null;
        redeemedDishName?: string;
      };
      if (!res.ok || !json.order) {
        throw new Error(json.error || 'Could not redeem Free Dish reward.');
      }
      serverOrderRef.current = json.order;
      setOrder(json.order);
      onOrderChanged(json.order);
      if (json.vipCustomer) {
        setVipCustomer(json.vipCustomer);
      }
      setToastMessage(
        `Free Dish Reward applied to ${json.redeemedDishName || 'selected dish'}!`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Redemption failed');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCompletePayment() {
    if (!order || order.items.length === 0) return;
    setBusyAction('settle-payment');
    setErrorMessage('');

    try {
      await mutationQueueRef.current;
      const syncedOrder = serverOrderRef.current ?? order;
      if (!syncedOrder || syncedOrder.id.startsWith('optimistic-')) {
        throw new Error('Could not sync check before checkout.');
      }

      const total = Number(syncedOrder.total || 0);
      const depositCreditedAmt = Number(syncedOrder.deposit_credited ?? 0);
      const remainingDue = Math.max(0, Number((total - depositCreditedAmt).toFixed(2)));
      const parsedCash = Number.parseFloat(cashTenderedStr);
      const tendered =
        paymentMethod === 'cash' && Number.isFinite(parsedCash) && parsedCash > 0
          ? parsedCash
          : remainingDue;

      const res = await fetch('/api/staff/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          orderId: syncedOrder.id,
          action: 'settle_payment',
          paymentMethod,
          amountTendered: tendered,
          guestName: guestName.trim() || undefined,
          guestPhone: guestPhone.trim() || undefined,
          allergyNotes: allergyNotes.trim() || '',
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        order?: TableOrderWithItems;
        loyaltyAwarded?: {
          pointsAdded: number;
          visitCount: number;
          tier: string;
          visitStamps?: number;
          stampTarget?: number;
          freeDishesAvailable?: number;
          freeDishUnlocked?: boolean;
        } | null;
        paymentTiming?: PaymentTiming;
      };
      if (!res.ok || !json.order) {
        throw new Error(json.error || 'Could not settle payment.');
      }
      const settledAsPayBefore = (json.paymentTiming ?? effectivePaymentTiming) === 'pay_before';
      serverOrderRef.current = json.order;
      setOrder(json.order);
      setIsCompletedPaid(true);
      setSettledLoyaltyAwarded(json.loyaltyAwarded ?? null);
      if (table && onTableStatusChanged) {
        onTableStatusChanged(table.id, settledAsPayBefore ? 'occupied' : 'cleaning');
      }
      onOrderChanged(settledAsPayBefore ? json.order : null);
      setToastMessage(
        settledAsPayBefore
          ? `Paid & sent ${json.order.tracking_code} to kitchen!`
          : `Payment completed for ${json.order.tracking_code}!`
      );
      if (settledAsPayBefore) {
        window.setTimeout(() => {
          try {
            window.print();
          } catch {
            // Print dialog blocked or cancelled
          }
        }, 180);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Payment settlement failed');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleVoidOrder() {
    if (!order || isCompletedPaid) return;
    setBusyAction('void');
    setErrorMessage('');
    try {
      await mutationQueueRef.current;
      const syncedOrder = serverOrderRef.current ?? order;
      if (!syncedOrder || syncedOrder.id.startsWith('optimistic-')) {
        onOrderChanged(null);
        onClose();
        return;
      }
      const res = await fetch('/api/staff/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          orderId: syncedOrder.id,
          action: 'void',
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Could not void order.');
      }
      onOrderChanged(null);
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not void ticket');
    } finally {
      setBusyAction(null);
    }
  }

  function handleNumpadKey(key: string) {
    if (key === 'C') {
      setCashTenderedStr('');
      return;
    }
    if (key === 'BACK') {
      setCashTenderedStr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === '.' && cashTenderedStr.includes('.')) return;
    if (cashTenderedStr.length >= 9) return;
    setCashTenderedStr((prev) => (prev === '0' && key !== '.' ? key : `${prev}${key}`));
  }

  const orderTotal = Number(order?.total ?? 0);
  const depositCredited = Number(order?.deposit_credited ?? 0);
  const remainingBalanceDue = Math.max(0, Number((orderTotal - depositCredited).toFixed(2)));
  const orderVatRate = Number(order?.vat_rate_percent ?? 0);
  const orderNetAmount = Number(order?.net_amount ?? orderTotal);
  const orderVatAmount = Number(order?.vat_amount ?? 0);
  const cashTendered = Number.parseFloat(cashTenderedStr) || 0;
  const changeDue = Math.max(0, Number((cashTendered - remainingBalanceDue).toFixed(2)));
  const cashShort =
    paymentMethod === 'cash' && cashTenderedStr !== '' && cashTendered < remainingBalanceDue;
  const trackingUrl = order ? `${resolvedOrigin}/order/${order.tracking_code}` : '';
  const loyaltyUrl = `${resolvedOrigin}/r/${restaurant.slug}`;
  const stageMeta = order ? KITCHEN_STAGE_META[order.kitchen_stage] : null;
  const hasAllergy = allergyNotes.trim().length > 0;

  return (
    <>
      <style>{`
        @media print {
          @page { size: 80mm auto; margin: 2mm; }
          body * {
            visibility: hidden !important;
          }
          .pos-thermal-receipt,
          .pos-thermal-receipt * {
            visibility: visible !important;
          }
          .pos-thermal-receipt {
            display: block !important;
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            width: 76mm !important;
            max-width: 76mm !important;
            background: #ffffff !important;
            color: #18181b !important;
            padding: 3mm !important;
            z-index: 99999 !important;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
          }
        }
      `}</style>

      {/* Thermal 80mm Receipt (Hidden on screen, visible on print) */}
      {order && (
        <div className="pos-thermal-receipt hidden text-[11px] leading-snug text-stone-900">
          <div className="border-b border-dashed border-stone-400 pb-2 text-center">
            <p className="text-sm font-black uppercase tracking-wider">{restaurant.name}</p>
            <p className="text-[10px] text-stone-600">Table-Side Check & Receipt</p>
            <p className="mt-1 font-bold">
              Order {order.tracking_code} •{' '}
              {order.order_type === 'dine_in'
                ? `Table ${order.table_label || 'Dine-In'}`
                : 'Takeaway'}
            </p>
            <p className="text-[10px]">
              {new Date(order.opened_at).toLocaleString()}
              {order.guest_name ? ` • ${order.guest_name}` : ''}
            </p>
          </div>

          {order.allergy_notes && (
            <div className="my-1.5 border border-stone-900 px-1.5 py-1 text-[10px] font-bold uppercase">
              ALLERGY ALERT: {order.allergy_notes}
            </div>
          )}

          <div className="my-2 space-y-1 border-b border-dashed border-stone-400 pb-2">
            {order.items.map((item) => (
              <div key={item.id}>
                <div className="flex justify-between gap-2 font-semibold">
                  <span>
                    {item.quantity}x {item.name}
                  </span>
                  <span>{formatPrice(Number(item.unit_price) * item.quantity, currency)}</span>
                </div>
                {item.notes && <p className="pl-3 text-[10px] italic">Note: {item.notes}</p>}
              </div>
            ))}
          </div>

          <div className="space-y-0.5 border-b border-dashed border-stone-400 pb-2 text-[11px]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatPrice(Number(order.subtotal), currency)}</span>
            </div>
            {Number(order.service_charge) > 0 && (
              <div className="flex justify-between">
                <span>Service (10%)</span>
                <span>{formatPrice(Number(order.service_charge), currency)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1 text-sm font-black">
              <span>TOTAL</span>
              <span>{formatPrice(Number(order.total), currency)}</span>
            </div>
            {orderVatRate > 0 && (
              <div className="flex justify-between text-[10px] text-stone-600">
                <span>
                  Incl. VAT ({orderVatRate}%): Net {formatPrice(orderNetAmount, currency)}
                </span>
                <span>VAT {formatPrice(orderVatAmount, currency)}</span>
              </div>
            )}
            {depositCredited > 0 && (
              <>
                <div className="flex justify-between text-[10px] font-bold">
                  <span>- Deposit Paid</span>
                  <span>-{formatPrice(depositCredited, currency)}</span>
                </div>
                <div className="flex justify-between pt-0.5 text-xs font-black">
                  <span>BALANCE DUE</span>
                  <span>{formatPrice(remainingBalanceDue, currency)}</span>
                </div>
              </>
            )}
            {order.status === 'paid' && order.payment_method && (
              <>
                <div className="flex justify-between pt-1 text-[10px] uppercase">
                  <span>Paid ({order.payment_method})</span>
                  <span>
                    {formatPrice(Number(order.amount_tendered ?? order.total), currency)}
                  </span>
                </div>
                {Number(order.change_due) > 0 && (
                  <div className="flex justify-between text-[10px]">
                    <span>Change</span>
                    <span>{formatPrice(Number(order.change_due), currency)}</span>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 text-center">
            <div className="flex flex-col items-center">
              <QRCodeSVG value={trackingUrl} size={66} level="M" />
              <p className="mt-1 text-[9px] font-bold uppercase">Track Order</p>
              <p className="text-[8px] text-stone-600">{order.tracking_code}</p>
            </div>
            <div className="flex flex-col items-center">
              <QRCodeSVG value={loyaltyUrl} size={66} level="M" />
              <p className="mt-1 text-[9px] font-bold uppercase">Spin & Earn VIP</p>
              <p className="text-[8px] text-stone-600">/{restaurant.slug}</p>
            </div>
          </div>
          <p className="mt-2 text-center text-[9px] text-stone-500">
            Thank you for dining with {restaurant.name}!
          </p>
          <div className="mt-1.5 flex flex-col items-center justify-center gap-0.5 border-t border-dashed border-stone-300 pt-1.5 text-[9px] font-bold uppercase tracking-widest text-stone-500">
            <div className="flex items-center gap-1">
              <OurTabloMark className="h-3.5 w-3.5" />
              <span>Powered by OURTABLO</span>
            </div>
            <span className="text-[8px] font-medium lowercase tracking-normal text-stone-400">
              ourtablo.com • hello@ourtablo.com
            </span>
          </div>
        </div>
      )}

      {/* Main Touchscreen POS Modal (Full-Screen Edge-to-Edge Cashier Terminal) */}
      <div className="fixed inset-0 z-[90] flex h-screen w-screen overflow-hidden bg-[#FAF8F5]">
        <div className="flex h-full w-full flex-col overflow-hidden bg-[#FAF8F5]">
          {/* Top Bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white shadow-xs ring-1 ring-stone-200">
                <OurTabloMark className="h-8 w-8" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-black tracking-tight text-[#18181B]">
                    {order
                      ? order.order_type === 'dine_in'
                        ? `Table ${order.table_label || table?.label || 'Dine-In'}${table && order.table_id === table.id ? ` • ${table.zone}` : ''}`
                        : order.table_label && order.table_label !== 'Takeaway'
                          ? `${t('pos.counterTakeaway')} • ${order.table_label}`
                          : t('pos.counterTakeaway')
                      : orderType === 'dine_in' && table
                        ? `Table ${table.label} • ${table.zone}`
                        : t('pos.counterTakeaway')}
                  </h2>
                  {order ? (
                    <span className="rounded-lg bg-[#18181B] px-2.5 py-0.5 font-mono text-xs font-bold text-[#F59E0B]">
                      {order.tracking_code}
                    </span>
                  ) : (
                    <BrushBadge
                      variant="tag"
                      brushClassName="text-[#F59E0B]/25"
                      className="px-3 py-0.5"
                      contentClassName="text-[10px] font-black uppercase tracking-wider text-[#B45309]"
                    >
                      NEW TICKET
                    </BrushBadge>
                  )}
                  {stageMeta && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${stageMeta.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${stageMeta.dotClass}`} />
                      {stageMeta.label}
                    </span>
                  )}
                  {order && (
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-600">
                      {formatElapsedBadge(order.opened_at)}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                      isPayBefore
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-stone-100 text-stone-600 border border-stone-200'
                    }`}
                  >
                    {isPayBefore ? 'Pay Before Eating' : 'Pay After Eating'}
                  </span>
                </div>
                <p className="text-xs text-stone-500">
                  {restaurant.name} • Tap dishes on the right to build the check
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <LanguageToggle />
              {toastMessage && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 border border-emerald-200">
                  <Check className="h-3.5 w-3.5" />
                  {toastMessage}
                </span>
              )}
              {order && (
                <ActionTooltip
                  text="Prints a thermal receipt with the order list and live tracking QR code."
                  placement="bottom"
                >
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50"
                  >
                    <Printer className="h-4 w-4 text-[#EA580C]" />
                    {t('pos.print80mm')}
                  </button>
                </ActionTooltip>
              )}
              <ActionTooltip
                text="View active and completed orders for today, open any ticket, or reprint a receipt."
                placement="bottom"
              >
                <button
                  type="button"
                  onClick={() => setShowOrdersDrawer(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-black text-[#18181B] transition hover:border-[#EA580C]/60 hover:bg-orange-50/60"
                >
                  <ClipboardList className="h-4 w-4 text-[#EA580C]" />
                  <span>{lang === 'hu' ? 'Rendelések' : 'Orders'}</span>
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#EA580C] px-1.5 text-[10px] font-black text-white">
                    {activeOrdersList.length}
                  </span>
                </button>
              </ActionTooltip>
              <ActionTooltip
                text="Opens the live kitchen screen where chefs mark orders as Preparing or Ready."
                placement="bottom"
              >
                <a
                  href={`/staff/kitchen?slug=${encodeURIComponent(restaurant.slug)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-3.5 py-2.5 text-xs font-black text-[#F59E0B] transition hover:bg-stone-800"
                >
                  <ChefHat className="h-4 w-4" />
                  KDS
                </a>
              </ActionTooltip>
              <ActionTooltip
                text="Closes the POS terminal and returns to the Floor Plan."
                placement="bottom"
              >
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 text-xs font-black text-stone-700 transition hover:bg-stone-100"
                  aria-label="Close POS"
                >
                  <X className="h-4 w-4" />
                  {t('pos.backToFloor')}
                </button>
              </ActionTooltip>
            </div>
          </div>

          {errorMessage && (
            <div className="flex items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-5 py-2.5 text-xs font-semibold text-red-700">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage('')}
                className="font-bold text-red-900 underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Dual Pane Body */}
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
            {/* LEFT PANE: Live Check / Receipt */}
            <div className="flex min-h-0 flex-col border-b border-stone-200 bg-white lg:col-span-5 lg:border-b-0 lg:border-r">
              {/* Red Allergy / Dietary Guardrail Banner */}
              {hasAllergy && (
                <div className="flex shrink-0 items-center gap-2.5 border-b border-red-300 bg-red-600 px-4 py-2.5 text-white">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-amber-200" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-red-100">
                      Kitchen Allergy / Dietary Guardrail
                    </p>
                    <p className="truncate text-xs font-bold">{allergyNotes}</p>
                  </div>
                </div>
              )}

              {/* Guest & VIP Phone Lookup */}
              <div className="shrink-0 space-y-2.5 border-b border-stone-200 bg-[#FAF8F5]/80 p-3.5">
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    disabled={isCompletedPaid}
                    placeholder={t('pos.guestNamePlaceholder')}
                    className="col-span-5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-[#18181B] outline-none focus:border-[#EA580C]"
                  />
                  <ActionTooltip
                    text="Links this order to a customer's phone number to earn loyalty stamps and free dish rewards."
                    className="col-span-5"
                  >
                    <div className="relative w-full">
                      <Phone className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                      <input
                        type="tel"
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        disabled={isCompletedPaid}
                        placeholder={t('pos.phoneLookupPlaceholder')}
                        className="w-full rounded-xl border border-stone-200 bg-white py-2 pl-8 pr-2.5 text-xs font-medium text-[#18181B] outline-none focus:border-[#EA580C]"
                      />
                    </div>
                  </ActionTooltip>
                  <ActionTooltip
                    text="Links this order to a customer's phone number to earn loyalty stamps and free dish rewards."
                    className="col-span-2"
                  >
                    <button
                      type="button"
                      disabled={isCompletedPaid || busyAction === 'sync-guest'}
                      onClick={handleSyncGuestDetails}
                      className="w-full rounded-xl bg-[#18181B] px-2 py-2 text-[11px] font-bold text-white transition hover:bg-stone-800 disabled:opacity-50"
                    >
                      {busyAction === 'sync-guest' ? '...' : t('pos.save')}
                    </button>
                  </ActionTooltip>
                </div>

                {vipCustomer && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs">
                      <div className="flex items-center gap-2 font-bold text-amber-900">
                        <UserCheck className="h-4 w-4 text-[#EA580C]" />
                        <span>VIP {vipCustomer.name}</span>
                      </div>
                      <span className="font-semibold text-amber-800">
                        {vipCustomer.visit_stamps ?? 0}/{restaurant.stamp_card_target ?? 4} {t('guest.stamps')}
                        {' · '}
                        {vipCustomer.points_balance} pts
                      </span>
                    </div>
                    {(vipCustomer.free_dishes_available ?? 0) > 0 && !isCompletedPaid && (
                      <ActionTooltip
                        text="Applies the customer's earned free-dish reward to this bill."
                        className="w-full"
                      >
                        <button
                          type="button"
                          disabled={busyAction !== null || !order || order.items.length === 0}
                          onClick={() => void handleRedeemFreeDish()}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#F59E0B] bg-[#F59E0B] px-3 py-2 text-xs font-black uppercase tracking-wide text-[#18181B] shadow-xs hover:bg-amber-400 disabled:opacity-50 transition"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {busyAction === 'redeem-free-dish'
                            ? 'Applying Free Dish...'
                            : `${t('pos.redeemFreeDish')} (${vipCustomer.free_dishes_available})`}
                        </button>
                      </ActionTooltip>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={allergyNotes}
                    onChange={(e) => setAllergyNotes(e.target.value)}
                    disabled={isCompletedPaid}
                    placeholder={t('pos.allergyPlaceholder')}
                    className={`w-full rounded-xl border px-3 py-1.5 text-xs font-medium outline-none transition ${
                      hasAllergy
                        ? 'border-red-300 bg-red-50 text-red-900 focus:border-red-500'
                        : 'border-stone-200 bg-white text-stone-700 focus:border-[#EA580C]'
                    }`}
                  />
                  {!isCompletedPaid && (
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_ALLERGIES.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => handleAppendAllergyChip(chip)}
                          className="rounded-lg border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-bold text-stone-600 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Scrollable Ticket Items */}
              <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
                {!order || order.items.length === 0 ? (
                  <div className="flex h-full min-h-[200px] flex-col items-center justify-center rounded-2xl border border-dashed border-stone-200 bg-[#FAF8F5] p-6 text-center">
                    <UtensilsCrossed className="mb-2 h-8 w-8 text-[#EA580C]/70" />
                    <p className="text-sm font-bold text-[#18181B]">{t('pos.emptyCheck')}</p>
                    <p className="mt-1 max-w-xs text-xs text-stone-500">
                      Tap dishes on the menu panel to start building{' '}
                      {orderType === 'dine_in' && table ? `Table ${table.label}'s` : 'this'} order.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {order.items.map((item) => {
                      const lineTotal = Number(item.unit_price) * item.quantity;
                      const isEditingNote = editingNoteItemId === item.id;
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-stone-200 bg-[#FAF8F5]/70 p-3 transition hover:border-stone-300"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-bold text-[#18181B]">{item.name}</p>
                                <span
                                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                    item.kitchen_status === 'served'
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : item.kitchen_status === 'preparing'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-stone-200 text-stone-700'
                                  }`}
                                >
                                  {item.kitchen_status}
                                </span>
                              </div>
                              <p className="text-xs text-stone-500">
                                {formatPrice(Number(item.unit_price), currency)} each
                              </p>
                            </div>
                            <p className="text-sm font-black text-[#18181B]">
                              {formatPrice(lineTotal, currency)}
                            </p>
                          </div>

                          {item.notes && !isEditingNote && (
                            <p className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
                              Chef Note: {item.notes}
                            </p>
                          )}

                          {isEditingNote && (
                            <div className="mt-2 flex gap-1.5">
                              <input
                                type="text"
                                value={itemNoteDraft}
                                onChange={(e) => setItemNoteDraft(e.target.value)}
                                placeholder="e.g. No onions, extra spicy..."
                                className="flex-1 rounded-lg border border-[#EA580C] bg-white px-2.5 py-1 text-xs outline-none"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveItemNote(item);
                                }}
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveItemNote(item)}
                                className="rounded-lg bg-[#EA580C] px-2.5 py-1 text-xs font-bold text-white"
                              >
                                {t('pos.save')}
                              </button>
                            </div>
                          )}

                          {!isCompletedPaid && (
                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isCompletedPaid}
                                  onClick={() => handleUpdateItemQuantity(item, -1)}
                                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-white text-[#18181B] shadow-xs transition active:scale-95 hover:bg-stone-100"
                                  aria-label={`Decrease ${item.name}`}
                                >
                                  <Minus className="h-4 w-4" />
                                </button>
                                <span className="min-w-[30px] text-center text-base font-black text-[#18181B]">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={isCompletedPaid}
                                  onClick={() => handleUpdateItemQuantity(item, 1)}
                                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-white text-[#18181B] shadow-xs transition active:scale-95 hover:bg-stone-100"
                                  aria-label={`Increase ${item.name}`}
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                              </div>

                              <div className="flex items-center gap-2">
                                <ActionTooltip text="Adds special instructions for the chef (e.g., no onions, well done).">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingNoteItemId(isEditingNote ? null : item.id);
                                      setItemNoteDraft(item.notes ?? '');
                                    }}
                                    className="h-10 rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold text-stone-700 hover:bg-stone-100"
                                  >
                                    {item.notes ? t('pos.editNote') : t('pos.addNote')}
                                  </button>
                                </ActionTooltip>
                                <ActionTooltip text="Removes this dish from the order check.">
                                  <button
                                    type="button"
                                    disabled={isCompletedPaid}
                                    onClick={() => handleUpdateItemQuantity(item, 'remove')}
                                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-200 bg-white text-red-600 transition hover:bg-red-50"
                                    aria-label={`Remove ${item.name}`}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </ActionTooltip>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Check Totals & Action Buttons (Locked Permanently at Bottom) */}
              <div className="shrink-0 border-t border-stone-200 bg-[#FAF8F5] p-4 shadow-[0_-6px_18px_rgba(24,24,27,0.05)]">
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-stone-600">
                    <span>{t('pos.subtotal')}</span>
                    <span className="font-bold text-[#18181B]">
                      {formatPrice(Number(order?.subtotal ?? 0), currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-stone-600">
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={includeServiceCharge}
                        disabled={isCompletedPaid}
                        onChange={(e) => {
                          const nextVal = e.target.checked;
                          setIncludeServiceCharge(nextVal);
                          if (order) {
                            void postOrderMutation(
                              { includeServiceCharge: nextVal },
                              'toggle-service'
                            );
                          }
                        }}
                        className="h-3.5 w-3.5 rounded accent-[#EA580C]"
                      />
                      <span>{t('pos.serviceCharge')} (10%)</span>
                    </label>
                    <span className="font-bold text-[#18181B]">
                      {formatPrice(Number(order?.service_charge ?? 0), currency)}
                    </span>
                  </div>
                  {orderVatRate > 0 && orderTotal > 0 && (
                    <div className="flex items-center justify-between text-[11px] text-stone-500">
                      <span>
                        Net {formatPrice(orderNetAmount, currency)} · VAT ({orderVatRate}%)
                      </span>
                      <span className="font-semibold text-stone-700">
                        {formatPrice(orderVatAmount, currency)}
                      </span>
                    </div>
                  )}
                  {depositCredited > 0 && (
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
                      <span>- {t('pos.depositPaid')}</span>
                      <span>-{formatPrice(depositCredited, currency)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-stone-200 pt-2 text-base font-black text-[#18181B]">
                    <span>{depositCredited > 0 ? t('pos.balanceDue') : t('pos.totalDue')}</span>
                    <span className="text-xl text-[#EA580C]">
                      {formatPrice(remainingBalanceDue, currency)}
                    </span>
                  </div>
                </div>

                {isCompletedPaid ? (
                  <div className="mt-3 space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-black text-emerald-900">
                        <Check className="h-4 w-4 text-emerald-600" />
                        {isPayBefore
                          ? `Paid & Sent to Kitchen (${order?.payment_method?.toUpperCase()})`
                          : `Ticket Paid (${order?.payment_method?.toUpperCase()})`}
                      </div>
                      {order && (
                        <span className="rounded-lg bg-emerald-700 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                          {order.tracking_code}
                        </span>
                      )}
                    </div>
                    {settledLoyaltyAwarded && (
                      <p className="text-xs font-semibold text-emerald-800">
                        Awarded +{settledLoyaltyAwarded.pointsAdded} VIP points •{' '}
                        {settledLoyaltyAwarded.visitCount} total visits ({settledLoyaltyAwarded.tier})
                        {settledLoyaltyAwarded.freeDishUnlocked
                          ? ' • Free Dish Reward Unlocked!'
                          : settledLoyaltyAwarded.stampTarget
                            ? ` • Stamp ${settledLoyaltyAwarded.visitStamps ?? 0}/${settledLoyaltyAwarded.stampTarget}`
                            : ''}
                      </p>
                    )}
                    {isPayBefore && order && (
                      <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-white p-2.5">
                        <QRCodeSVG value={trackingUrl} size={54} level="M" />
                        <div className="min-w-0 flex-1 text-left">
                          <p className="text-[11px] font-black text-[#18181B]">
                            Live Order Buzzer Ready ({order.tracking_code})
                          </p>
                          <p className="text-[10px] text-stone-500">
                            Ticket is firing in KDS. Table stays occupied until guests leave.
                          </p>
                        </div>
                      </div>
                    )}
                    {/* NAV / Számlázz.hu E-Invoice Panel */}
                    {order && (
                      <div className="rounded-xl border border-emerald-200 bg-white p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#18181B]">
                            <FileText className="h-3.5 w-3.5 text-[#EA580C]" />
                            {lang === 'hu'
                              ? 'NAV / Számlázz.hu E-Számla'
                              : 'NAV / Számlázz.hu E-Invoice'}
                          </span>
                          {order.invoice_number && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800 border border-emerald-200">
                              <Check className="h-3 w-3" />
                              {order.nav_status === 'demo_reported'
                                ? `NAV Demo • ${order.invoice_number}`
                                : `NAV Reported • ${order.invoice_number}`}
                            </span>
                          )}
                        </div>

                        {order.invoice_number ? (
                          <button
                            type="button"
                            onClick={handleDownloadInvoicePdf}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#18181B] px-3 py-2 text-xs font-black text-[#F59E0B] transition hover:bg-stone-800"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {lang === 'hu'
                              ? 'Számla PDF letöltése / nyomtatása'
                              : 'Download / Print Invoice PDF'}
                          </button>
                        ) : (
                          <div className="space-y-2">
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInvoiceType('receipt')}
                                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                                  invoiceType === 'receipt'
                                    ? 'bg-[#18181B] text-white'
                                    : 'border border-stone-200 bg-[#FAF8F5] text-stone-700 hover:bg-stone-100'
                                }`}
                              >
                                {lang === 'hu' ? 'Nyugta (Magánszemély)' : 'Receipt (Nyugta)'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setInvoiceType('company')}
                                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                                  invoiceType === 'company'
                                    ? 'bg-[#18181B] text-white'
                                    : 'border border-stone-200 bg-[#FAF8F5] text-stone-700 hover:bg-stone-100'
                                }`}
                              >
                                {lang === 'hu'
                                  ? 'Áfás Számla (Céges)'
                                  : 'Company Invoice (Áfás Számla)'}
                              </button>
                            </div>

                            {invoiceType === 'company' && (
                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  type="text"
                                  value={buyerTaxNumber}
                                  onChange={(e) => setBuyerTaxNumber(e.target.value)}
                                  placeholder="Adószám (12345678-2-42)"
                                  className="col-span-2 rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-[#EA580C]"
                                />
                                <input
                                  type="text"
                                  value={buyerName}
                                  onChange={(e) => setBuyerName(e.target.value)}
                                  placeholder={lang === 'hu' ? 'Cégnév' : 'Company Name'}
                                  className="col-span-2 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#EA580C]"
                                />
                                <input
                                  type="text"
                                  value={buyerZip}
                                  onChange={(e) => setBuyerZip(e.target.value)}
                                  placeholder={lang === 'hu' ? 'Irányítószám' : 'ZIP'}
                                  className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#EA580C]"
                                />
                                <input
                                  type="text"
                                  value={buyerCity}
                                  onChange={(e) => setBuyerCity(e.target.value)}
                                  placeholder={lang === 'hu' ? 'Város' : 'City'}
                                  className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#EA580C]"
                                />
                                <input
                                  type="text"
                                  value={buyerAddress}
                                  onChange={(e) => setBuyerAddress(e.target.value)}
                                  placeholder={lang === 'hu' ? 'Utca, házszám' : 'Street Address'}
                                  className="col-span-2 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#EA580C]"
                                />
                              </div>
                            )}

                            <button
                              type="button"
                              disabled={issuingInvoice}
                              onClick={() => void handleIssueSzamlazzInvoice()}
                              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#EA580C] px-3 py-2 text-xs font-black text-white shadow-xs transition hover:bg-[#DC4A05] disabled:opacity-50"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              {issuingInvoice
                                ? lang === 'hu'
                                  ? 'NAV számla kiállítása...'
                                  : 'Issuing NAV E-Invoice...'
                                : lang === 'hu'
                                  ? 'NAV E-Számla kiállítása (Számlázz.hu)'
                                  : 'Issue NAV E-Invoice (Számlázz.hu)'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex gap-2 pt-1">
                      <ActionTooltip
                        text="Prints a thermal receipt with the order list and live tracking QR code."
                        className="flex-1 flex"
                      >
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#18181B] border border-emerald-200 hover:bg-emerald-100/50"
                        >
                          <Printer className="h-4 w-4 text-[#EA580C]" />
                          {t('pos.printReceipt')}
                        </button>
                      </ActionTooltip>
                      <ActionTooltip text="Displays a QR code the guest can scan on their phone to get an alert when food is ready.">
                        <button
                          type="button"
                          onClick={() => setShowQrSheet(true)}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#18181B] border border-emerald-200 hover:bg-emerald-100/50"
                        >
                          <QrCode className="h-4 w-4 text-[#EA580C]" />
                          QR
                        </button>
                      </ActionTooltip>
                      <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 rounded-xl bg-[#18181B] px-3 py-2 text-xs font-bold text-white hover:bg-stone-800"
                      >
                        {t('pos.done')}
                      </button>
                    </div>
                  </div>
                ) : isPayBefore ? (
                  <div className="mt-3 space-y-2">
                    <ActionTooltip
                      text="Opens payment options (Cash, Card, or Split Bill) and closes the check."
                      className="w-full"
                    >
                      <button
                        type="button"
                        disabled={!order || order.items.length === 0 || busyAction !== null}
                        onClick={() => {
                          setCashTenderedStr('');
                          setShowCheckoutDrawer(true);
                        }}
                        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-4 py-3.5 text-sm font-black text-white shadow-sm transition hover:bg-[#DC4A05] disabled:opacity-45"
                      >
                        <CreditCard className="h-4 w-4 text-[#FDE68A]" />
                        {t('pos.payAndSendKitchen')} ({formatPrice(remainingBalanceDue, currency)})
                      </button>
                    </ActionTooltip>

                    <div className="flex gap-2">
                      <ActionTooltip
                        text="Sends new dishes to the Kitchen Display screen so chefs can start cooking."
                        className="flex-1 flex"
                      >
                        <button
                          type="button"
                          disabled={!order || order.items.length === 0 || busyAction !== null}
                          onClick={handleSendToKitchen}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-bold text-[#18181B] transition hover:bg-stone-100 disabled:opacity-45"
                        >
                          <ChefHat className="h-3.5 w-3.5 text-[#EA580C]" />
                          {busyAction === 'send-kitchen' ? t('pos.sending') : t('pos.sendUnpaid')}
                        </button>
                      </ActionTooltip>

                      <ActionTooltip text="Displays a QR code the guest can scan on their phone to get an alert when food is ready.">
                        <button
                          type="button"
                          disabled={!order}
                          onClick={() => setShowQrSheet(true)}
                          className="flex items-center justify-center gap-1.5 rounded-2xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-bold text-[#18181B] transition hover:bg-stone-100 disabled:opacity-45"
                        >
                          <QrCode className="h-3.5 w-3.5 text-[#EA580C]" />
                          {t('pos.orderQr')}
                        </button>
                      </ActionTooltip>

                      {order && (
                        <ActionTooltip text="Cancels this unpaid order and removes all items without charging the guest.">
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={handleVoidOrder}
                            className="rounded-2xl border border-red-200 bg-white px-3 py-2.5 text-xs font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-45"
                          >
                            {t('pos.void')}
                          </button>
                        </ActionTooltip>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <ActionTooltip
                        text="Sends new dishes to the Kitchen Display screen so chefs can start cooking."
                        className="w-full"
                      >
                        <button
                          type="button"
                          disabled={!order || order.items.length === 0 || busyAction !== null}
                          onClick={handleSendToKitchen}
                          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-4 py-4 text-sm font-black text-white shadow-sm transition hover:bg-[#DC4A05] disabled:opacity-45"
                        >
                          <ChefHat className="h-4 w-4" />
                          {busyAction === 'send-kitchen' ? t('pos.sending') : t('pos.sendToKitchen')}
                        </button>
                      </ActionTooltip>

                      <ActionTooltip
                        text="Displays a QR code the guest can scan on their phone to get an alert when food is ready."
                        className="w-full"
                      >
                        <button
                          type="button"
                          disabled={!order}
                          onClick={() => setShowQrSheet(true)}
                          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-stone-300 bg-white px-4 py-4 text-sm font-black text-[#18181B] transition hover:bg-stone-100 disabled:opacity-45"
                        >
                          <QrCode className="h-4 w-4 text-[#EA580C]" />
                          {t('pos.showOrderQr')}
                        </button>
                      </ActionTooltip>
                    </div>

                    <div className="flex gap-2">
                      <ActionTooltip
                        text="Opens payment options (Cash, Card, or Split Bill) and closes the check."
                        className="flex-1 flex"
                      >
                        <button
                          type="button"
                          disabled={!order || order.items.length === 0 || busyAction !== null}
                          onClick={() => {
                            setCashTenderedStr('');
                            setShowCheckoutDrawer(true);
                          }}
                          className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#18181B] px-4 py-4 text-base font-black text-white shadow-sm transition hover:bg-stone-800 disabled:opacity-45"
                        >
                          <CreditCard className="h-5 w-5 text-[#F59E0B]" />
                          {t('pos.payAndCheckout')} ({formatPrice(remainingBalanceDue, currency)})
                        </button>
                      </ActionTooltip>
                      {order && (
                        <ActionTooltip text="Cancels this unpaid order and removes all items without charging the guest.">
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={handleVoidOrder}
                            className="h-full rounded-2xl border border-red-200 bg-white px-3 py-3 text-xs font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-45"
                          >
                            {t('pos.void')}
                          </button>
                        </ActionTooltip>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT PANE: Visual Menu Grid & Smart Upsell */}
            <div className="flex min-h-0 flex-col bg-[#FAF8F5] lg:col-span-7">
              {/* Filter Bar */}
              <div className="space-y-3 border-b border-stone-200 bg-white/80 p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[210px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t('pos.searchDishPlaceholder')}
                      className="w-full rounded-xl border border-stone-200 bg-white py-2 pl-9 pr-3 text-xs font-medium text-[#18181B] outline-none focus:border-[#EA580C]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {MENU_CATEGORIES.map((category) => (
                      <button
                        key={category}
                        type="button"
                        onClick={() => setActiveCategory(category)}
                        className={`rounded-xl px-4 py-2.5 text-sm font-black transition ${
                          activeCategory === category
                            ? 'bg-[#18181B] text-white shadow-sm'
                            : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                        }`}
                      >
                        {category === 'All' ? t('pos.allCategories') : category}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Smart Upsell Prompt */}
                {upsellSuggestion && !isCompletedPaid && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 px-3.5 py-2.5">
                    <div className="flex items-center gap-2 text-xs">
                      <Sparkles className="h-4 w-4 shrink-0 text-[#EA580C]" />
                      <span className="font-black text-[#18181B]">Smart Server Upsell:</span>
                      <span className="font-semibold text-stone-700">{upsellSuggestion.hint}</span>
                    </div>
                    {upsellSuggestion.matchedDish && (
                      <button
                        type="button"
                        disabled={isCompletedPaid}
                        onClick={() => handleAddMenuItem(upsellSuggestion.matchedDish!)}
                        className="rounded-xl bg-[#EA580C] px-3 py-1.5 text-[11px] font-black text-white transition hover:bg-[#DC4A05]"
                      >
                        + Add {upsellSuggestion.matchedDish.name} (
                        {formatPrice(Number(upsellSuggestion.matchedDish.price), currency)})
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Visual Dish Cards */}
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {menuItems.length === 0 ? (
                  <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center">
                    <UtensilsCrossed className="mb-3 h-9 w-9 text-[#EA580C]" />
                    <h3 className="text-base font-black text-[#18181B]">
                      No Menu Items Found Yet
                    </h3>
                    <p className="mt-1 max-w-md text-xs text-stone-500">
                      Open the Owner Dashboard -&gt; Menu &amp; POS tab and click &ldquo;Seed Starter
                      Menu&rdquo; to populate starters, mains, drinks, and desserts in 1 click.
                    </p>
                  </div>
                ) : filteredMenuItems.length === 0 ? (
                  <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-stone-200 bg-white text-xs font-semibold text-stone-500">
                    No dishes match that category or search term.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-4">
                    {filteredMenuItems.map((item) => {
                      const onCheckQty = itemQuantityByMenuId.get(item.id) ?? 0;
                      const unavailable = !item.is_available;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={unavailable || isCompletedPaid}
                          onClick={() => handleAddMenuItem(item)}
                          className={`group relative flex min-h-[214px] flex-col overflow-hidden rounded-2xl border text-left transition active:scale-[0.98] ${
                            unavailable
                              ? 'cursor-not-allowed border-stone-200 bg-stone-100/70 opacity-60'
                              : onCheckQty > 0
                                ? 'border-[#EA580C] bg-white shadow-md ring-2 ring-[#EA580C]/25'
                                : 'border-stone-200 bg-white hover:border-[#EA580C]/60 hover:shadow-md'
                          }`}
                        >
                          {/* Top Photo Area */}
                          <div className="relative h-28 w-full shrink-0 overflow-hidden bg-stone-100 sm:h-32">
                            <DishThumbnail
                              name={item.name}
                              imageUrl={item.image_url}
                              sizeClass="h-full w-full transition duration-300 group-hover:scale-105"
                              roundedClass="rounded-none border-0"
                            />
                            <span className="absolute left-2 top-2 max-w-[70%] truncate rounded-lg bg-white/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#18181B] shadow-xs backdrop-blur-xs">
                              {item.category || 'Dish'}
                            </span>
                            {onCheckQty > 0 && (
                              <span className="absolute right-2 top-2 flex h-7 min-w-[28px] items-center justify-center rounded-full bg-[#EA580C] px-2 text-xs font-black text-white shadow-md">
                                ×{onCheckQty}
                              </span>
                            )}
                            {unavailable && (
                              <span className="absolute inset-0 flex items-center justify-center bg-stone-950/45 text-xs font-black uppercase tracking-wider text-white">
                                86&apos;d / Out
                              </span>
                            )}
                          </div>

                          {/* Card Body */}
                          <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                            <p className="line-clamp-2 text-sm font-black leading-snug text-[#18181B]">
                              {item.name}
                            </p>

                            <div className="flex items-center justify-between gap-1.5 pt-1">
                              <span className="rounded-lg border border-orange-200/80 bg-[#FAF8F5] px-2.5 py-1 text-sm font-black text-[#EA580C]">
                                {formatPrice(Number(item.price), currency)}
                              </span>
                              {item.dietary_tags && item.dietary_tags.length > 0 ? (
                                <span className="truncate rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                  {item.dietary_tags[0]}
                                </span>
                              ) : !unavailable ? (
                                <span className="text-[11px] font-bold text-stone-400 transition group-hover:text-[#EA580C]">
                                  + {lang === 'hu' ? 'Hozzáad' : 'Add'}
                                </span>
                              ) : null}
                            </div>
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

        {/* TODAY'S ORDERS SLIDE-OVER DRAWER */}
        {showOrdersDrawer && (
          <div
            className="fixed inset-0 z-[70] flex justify-end bg-stone-950/60 backdrop-blur-xs"
            onClick={() => setShowOrdersDrawer(false)}
          >
            <div
              className="flex h-full w-full max-w-md flex-col border-l border-stone-200 bg-[#FAF8F5] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-stone-200 bg-white px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C]">
                    <ClipboardList className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-[#18181B]">
                      {lang === 'hu' ? 'Mai rendelések' : "Today's Orders"}
                    </h3>
                    <p className="text-[11px] font-medium text-stone-500">
                      {activeOrdersList.length} {lang === 'hu' ? 'aktív' : 'active'} •{' '}
                      {completedOrdersList.length} {lang === 'hu' ? 'lezárt' : 'completed'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void fetchTodayOrders()}
                    disabled={loadingOrders}
                    className="rounded-xl border border-stone-200 bg-white p-2 text-stone-600 transition hover:bg-stone-100 disabled:opacity-50"
                    aria-label="Refresh orders"
                  >
                    <RefreshCw className={`h-4 w-4 ${loadingOrders ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOrdersDrawer(false)}
                    className="rounded-xl border border-stone-200 bg-white p-2 text-stone-600 transition hover:bg-stone-100"
                    aria-label="Close orders drawer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Active / Completed Tabs */}
              <div className="grid grid-cols-2 gap-2 border-b border-stone-200 bg-white px-5 py-3">
                <button
                  type="button"
                  onClick={() => setOrdersDrawerTab('active')}
                  className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-black transition ${
                    ordersDrawerTab === 'active'
                      ? 'bg-[#EA580C] text-white shadow-xs'
                      : 'border border-stone-200 bg-[#FAF8F5] text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <span>{lang === 'hu' ? 'Aktív' : 'Active'}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                      ordersDrawerTab === 'active'
                        ? 'bg-white/20 text-white'
                        : 'bg-stone-200 text-stone-700'
                    }`}
                  >
                    {activeOrdersList.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrdersDrawerTab('completed')}
                  className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-black transition ${
                    ordersDrawerTab === 'completed'
                      ? 'bg-[#18181B] text-white shadow-xs'
                      : 'border border-stone-200 bg-[#FAF8F5] text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <span>{lang === 'hu' ? 'Lezárt / Fizetett' : 'Completed / Paid'}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                      ordersDrawerTab === 'completed'
                        ? 'bg-white/20 text-white'
                        : 'bg-stone-200 text-stone-700'
                    }`}
                  >
                    {completedOrdersList.length}
                  </span>
                </button>
              </div>

              {/* Orders List */}
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
                {(() => {
                  const list =
                    ordersDrawerTab === 'active' ? activeOrdersList : completedOrdersList;
                  if (loadingOrders && list.length === 0) {
                    return (
                      <div className="flex h-40 items-center justify-center text-xs font-semibold text-stone-500">
                        {lang === 'hu' ? 'Rendelések betöltése...' : 'Loading orders...'}
                      </div>
                    );
                  }
                  if (list.length === 0) {
                    return (
                      <div className="flex h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center">
                        <ClipboardList className="mb-2 h-7 w-7 text-stone-300" />
                        <p className="text-sm font-bold text-[#18181B]">
                          {ordersDrawerTab === 'active'
                            ? lang === 'hu'
                              ? 'Nincs aktív rendelés'
                              : 'No active orders right now'
                            : lang === 'hu'
                              ? 'Nincs lezárt rendelés ma'
                              : 'No completed orders yet today'}
                        </p>
                      </div>
                    );
                  }

                  return list.map((ord) => {
                    const isCurrent = order?.id === ord.id;
                    const itemCount = ord.items.reduce((sum, it) => sum + it.quantity, 0);
                    const ordStage = KITCHEN_STAGE_META[ord.kitchen_stage];
                    const typeBadge =
                      ord.order_type === 'dine_in'
                        ? `Table ${ord.table_label || 'Dine-In'}`
                        : ord.table_label && ord.table_label.toLowerCase().includes('delivery')
                          ? ord.table_label
                          : t('pos.counterTakeaway');

                    return (
                      <div
                        key={ord.id}
                        className={`rounded-2xl border bg-white p-3.5 transition ${
                          isCurrent
                            ? 'border-[#EA580C] ring-2 ring-[#EA580C]/20'
                            : 'border-stone-200 hover:border-[#EA580C]/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md bg-[#18181B] px-2 py-0.5 font-mono text-[11px] font-bold text-[#F59E0B]">
                                {ord.tracking_code}
                              </span>
                              <span className="rounded-md bg-orange-50 px-2 py-0.5 text-[11px] font-extrabold text-[#EA580C]">
                                {typeBadge}
                              </span>
                              {ordStage && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${ordStage.badgeClass}`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${ordStage.dotClass}`}
                                  />
                                  {ordStage.label}
                                </span>
                              )}
                            </div>
                            <p className="mt-1.5 text-xs font-semibold text-stone-600">
                              {ord.guest_name ? `${ord.guest_name} • ` : ''}
                              {itemCount} {itemCount === 1 ? 'item' : 'items'} •{' '}
                              {formatElapsedBadge(ord.opened_at)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-black text-[#18181B]">
                              {formatPrice(Number(ord.total || 0), currency)}
                            </p>
                            {ord.status === 'paid' && ord.payment_method && (
                              <span className="text-[10px] font-bold uppercase text-emerald-700">
                                {ord.payment_method}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectOrderFromDrawer(ord, false)}
                            className={`flex-1 rounded-xl px-3 py-2 text-xs font-black transition ${
                              isCurrent
                                ? 'bg-stone-100 text-stone-700'
                                : 'bg-[#EA580C] text-white hover:bg-[#DC4A05]'
                            }`}
                          >
                            {isCurrent
                              ? lang === 'hu'
                                ? 'Aktuális nyugta'
                                : 'Currently Open'
                              : ord.status === 'paid'
                                ? lang === 'hu'
                                  ? 'Megnyitás'
                                  : 'Open Order'
                                : lang === 'hu'
                                  ? 'Szerkesztés'
                                  : 'Open / Edit'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectOrderFromDrawer(ord, true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-100"
                          >
                            <Printer className="h-3.5 w-3.5 text-[#EA580C]" />
                            {lang === 'hu' ? 'Újranyomtatás' : 'Reprint'}
                          </button>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        )}

        {/* ORDER QR BUZZER MODAL */}
        {showQrSheet && order && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-stone-950/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 text-center shadow-2xl">
              <div className="mb-3 flex items-center justify-between">
                <BrushBadge
                  variant="tag"
                  brushClassName="text-[#EA580C]/15"
                  className="px-3 py-0.5"
                  contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
                >
                  LIVE ORDER BUZZER QR
                </BrushBadge>
                <button
                  type="button"
                  onClick={() => setShowQrSheet(false)}
                  className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <h3 className="text-xl font-black text-[#18181B]">
                Order {order.tracking_code}
              </h3>
              <p className="mt-1 text-xs text-stone-500">
                Let your guest scan this code to get live kitchen updates and a sound &amp; vibration
                buzzer when ready.
              </p>

              <div className="my-5 inline-flex rounded-3xl border border-stone-200 bg-[#FAF8F5] p-5 shadow-inner">
                <QRCodeSVG value={trackingUrl} size={200} level="M" />
              </div>

              <div className="space-y-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(trackingUrl);
                      setCopiedTrackingLink(true);
                      setTimeout(() => setCopiedTrackingLink(false), 1800);
                    }}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-xs font-bold text-[#18181B] hover:bg-stone-100"
                  >
                    {copiedTrackingLink ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600" />
                        Copied URL
                      </>
                    ) : (
                      'Copy Tracker Link'
                    )}
                  </button>
                  <a
                    href={trackingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EA580C] px-3 py-2.5 text-xs font-bold text-white hover:bg-[#DC4A05]"
                  >
                    Open Tracker
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* CHECKOUT / SPLIT BILL / CASH NUMPAD DRAWER */}
        {showCheckoutDrawer && order && !isCompletedPaid && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-stone-950/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#EA580C]">
                    Settle Ticket {order.tracking_code}
                  </p>
                  <h3 className="text-2xl font-black text-[#18181B]">
                    {depositCredited > 0 ? `${t('pos.balanceDue')}: ` : `${t('pos.totalDue')}: `}
                    {formatPrice(remainingBalanceDue, currency)}
                  </h3>
                  {depositCredited > 0 && (
                    <p className="text-[11px] font-bold text-emerald-700">
                      Includes -{formatPrice(depositCredited, currency)} booking deposit credit
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowCheckoutDrawer(false)}
                  className="rounded-xl p-2 text-stone-500 hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Payment Method Selector */}
              <div className="mt-4 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'card', label: t('pos.cardTap'), icon: CreditCard },
                    { id: 'cash', label: t('pos.cashNumpad'), icon: Banknote },
                    { id: 'split', label: t('pos.splitBill'), icon: Split },
                  ] as const
                ).map((method) => {
                  const Icon = method.icon;
                  const active = paymentMethod === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setPaymentMethod(method.id)}
                      className={`flex flex-col items-center gap-1 rounded-2xl border p-3 text-xs font-bold transition ${
                        active
                          ? 'border-[#EA580C] bg-orange-50 text-[#EA580C]'
                          : 'border-stone-200 bg-[#FAF8F5] text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      {method.label}
                    </button>
                  );
                })}
              </div>

              {/* Method-Specific Controls */}
              {paymentMethod === 'cash' && (
                <div className="mt-4 space-y-3">
                  <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase text-stone-500">
                        Cash Tendered ({currencySymbol})
                      </p>
                      <p className="font-mono text-2xl font-black text-[#18181B]">
                        {cashTenderedStr
                          ? formatPrice(cashTendered, currency)
                          : formatPrice(remainingBalanceDue, currency)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-bold uppercase text-stone-500">Change Due</p>
                      <p
                        className={`font-mono text-xl font-black ${
                          cashShort ? 'text-red-600' : 'text-emerald-600'
                        }`}
                      >
                        {cashShort ? 'Short' : formatPrice(changeDue, currency)}
                      </p>
                    </div>
                  </div>

                  {/* Quick Cash Bills */}
                  <div className="grid grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setCashTenderedStr(
                          isZeroDecimalCurrency
                            ? String(Math.round(remainingBalanceDue))
                            : formatOrderNumber(remainingBalanceDue)
                        )
                      }
                      className="rounded-xl border border-stone-200 bg-stone-50 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100"
                    >
                      Exact
                    </button>
                    {quickCashBills.map((bill) => (
                      <button
                        key={bill}
                        type="button"
                        onClick={() => setCashTenderedStr(String(bill))}
                        className="rounded-xl border border-stone-200 bg-stone-50 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100"
                      >
                        {formatPrice(bill, currency)}
                      </button>
                    ))}
                  </div>

                  {/* Touch Numpad */}
                  <div className="grid grid-cols-3 gap-2">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '00'].map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleNumpadKey(key)}
                        className="h-11 rounded-xl border border-stone-200 bg-white text-base font-black text-[#18181B] shadow-xs transition active:scale-95 hover:bg-stone-50"
                      >
                        {key}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => handleNumpadKey('C')}
                      className="col-span-2 h-10 rounded-xl border border-stone-200 bg-stone-100 text-xs font-bold text-stone-700 hover:bg-stone-200"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNumpadKey('BACK')}
                      className="flex h-10 items-center justify-center rounded-xl border border-stone-200 bg-stone-100 text-stone-700 hover:bg-stone-200"
                      aria-label="Backspace"
                    >
                      <Delete className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {paymentMethod === 'split' && (
                <div className="mt-4 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-stone-700">Split Evenly Between</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSplitWays((prev) => Math.max(2, prev - 1))}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white font-bold"
                      >
                        -
                      </button>
                      <span className="min-w-[60px] text-center text-sm font-black text-[#18181B]">
                        {splitWays} Guests
                      </span>
                      <button
                        type="button"
                        onClick={() => setSplitWays((prev) => Math.min(12, prev + 1))}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-stone-200 pt-3">
                    <span className="text-xs font-semibold text-stone-600">Each Guest Pays</span>
                    <span className="text-xl font-black text-[#EA580C]">
                      {formatPrice(remainingBalanceDue / splitWays, currency)}
                    </span>
                  </div>
                </div>
              )}

              {paymentMethod === 'card' && (
                <div className="mt-4 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 text-xs text-stone-600">
                  Collect <strong className="text-[#18181B]">{formatPrice(remainingBalanceDue, currency)}</strong>{' '}
                  on your card terminal, then confirm below{' '}
                  {isPayBefore
                    ? 'to send the order to the kitchen, print the tracker QR receipt, and keep the table occupied (PAID).'
                    : 'to close the ticket, free the table for cleaning, and award VIP loyalty points.'}
                </div>
              )}

              {guestPhone.trim() && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                  <UserCheck className="h-4 w-4 text-[#EA580C]" />
                  <span>
                    VIP loyalty points will be credited automatically to{' '}
                    <strong>{guestPhone.trim()}</strong>.
                  </span>
                </div>
              )}

              <div className="mt-5 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCheckoutDrawer(false)}
                  className="rounded-2xl border border-stone-200 px-4 py-3 text-xs font-bold text-stone-600 hover:bg-stone-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null || cashShort}
                  onClick={async () => {
                    await handleCompletePayment();
                    setShowCheckoutDrawer(false);
                  }}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-4 py-3 text-sm font-black text-white shadow-sm transition hover:bg-[#DC4A05] disabled:opacity-45"
                >
                  <Printer className="h-4 w-4" />
                  {busyAction === 'settle-payment'
                    ? 'Settling Payment...'
                    : isPayBefore
                      ? 'Complete Payment & Send to Kitchen'
                      : 'Complete Payment & Close Check'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
