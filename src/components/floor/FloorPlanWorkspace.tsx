'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CalendarCheck,
  CalendarRange,
  Check,
  ChefHat,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Grid,
  LayoutTemplate,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Pencil,
  Plus,
  QrCode,
  Receipt,
  RotateCw,
  Save,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { OurTabloMark } from '@/components/Logo';
import { FLOOR_TEMPLATES, FLOOR_ZONES, type FloorTemplateDefinition } from '@/components/floor/floorTemplates';
import {
  TABLE_SHAPE_META,
  TABLE_STATUS_META,
  TableShapeSvg,
} from '@/components/floor/TableShapes';
import { TablePosModal } from '@/components/pos/TablePosModal';
import { ReservationTimelineGrid } from '@/components/ReservationTimelineGrid';
import { ZReportModal } from '@/components/pos/ZReportModal';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { UpgradeModal } from '@/components/ui/UpgradeModal';
import { useLanguage } from '@/lib/i18n';
import { hasFeature, normalizePlan, type PlanFeature } from '@/lib/plans';
import { getTodayIsoDate } from '@/lib/bookings';
import { formatPrice } from '@/lib/currency';
import { computeElapsedMinutes, formatElapsedBadge, KITCHEN_STAGE_META } from '@/lib/pos';
import type {
  Booking,
  MenuItem,
  OrderType,
  PaymentTiming,
  Restaurant,
  TableOrderWithItems,
  TableShape,
  TableStatus,
  VenueTable,
} from '@/types/database';

interface FloorPlanWorkspaceProps {
  restaurant: Pick<
    Restaurant,
    'id' | 'name' | 'slug' | 'business_category' | 'brand_primary_color' | 'brand_accent_color' | 'logo_url'
  > & { currency?: string; payment_timing?: PaymentTiming; subscription_plan?: Restaurant['subscription_plan'] };
  initialTables: VenueTable[];
  floorTableAvailable?: boolean;
  bookings: Booking[];
  appUrl?: string;
  mode: 'admin' | 'staff';
  openTakeawaySignal?: number;
  fullViewport?: boolean;
  onBackToAdmin?: () => void;
  onBookingSynced?: (bookingId: string, tableLabel: string) => void;
}

const SHAPE_LIST: TableShape[] = ['2-seat', '4-seat', '6-seat', 'round-vip', 'station'];

function createClientUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-' + Math.random().toString(16).slice(2, 14).padEnd(12, '0');
}

export function FloorPlanWorkspace({
  restaurant,
  initialTables,
  floorTableAvailable = true,
  bookings,
  appUrl,
  mode,
  openTakeawaySignal = 0,
  fullViewport = false,
  onBackToAdmin,
  onBookingSynced,
}: FloorPlanWorkspaceProps) {
  const { t } = useLanguage();
  const storageKey = `vl_floor_plan_${restaurant.id}`;
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [fullScreenPos, setFullScreenPos] = useState(fullViewport);
  const [viewMode, setViewMode] = useState<'2d' | 'timeline'>('2d');
  const [timelineDate, setTimelineDate] = useState<string>(() => getTodayIsoDate());
  const [timelineBookingOverrides, setTimelineBookingOverrides] = useState<
    Record<string, Booking>
  >({});
  const [timelineCreatedBookings, setTimelineCreatedBookings] = useState<Booking[]>([]);
  const isStaticViewport = Boolean(onBackToAdmin) || fullScreenPos;

  const mergedTimelineBookings = useMemo(() => {
    const map = new Map<string, Booking>();
    for (const b of bookings) {
      map.set(b.id, timelineBookingOverrides[b.id] ?? b);
    }
    for (const created of timelineCreatedBookings) {
      map.set(created.id, timelineBookingOverrides[created.id] ?? created);
    }
    return Array.from(map.values());
  }, [bookings, timelineBookingOverrides, timelineCreatedBookings]);

  function normalizeZoneName(z: string): string {
    if (z === 'Outdoor') return 'Outdoor Terrace';
    if (z === 'VIP / Bar') return 'Private Dining';
    return z;
  }

  const translateZone = (z: string) => {
    if (z === 'Main Dining Room') return t('floor.zone.mainDining');
    if (z === 'Outdoor Terrace') return t('floor.zone.terrace');
    if (z === 'Private Dining') return t('floor.zone.privateDining');
    return z;
  };

  const statusLabels: Record<TableStatus, string> = {
    available: t('floor.status.available'),
    occupied: t('floor.status.occupied'),
    reserved: t('floor.status.reserved'),
    cleaning: t('floor.status.cleaning'),
  };

  const normalizedInitialTables = useMemo(
    () => initialTables.map((t) => ({ ...t, zone: normalizeZoneName(t.zone) })),
    [initialTables]
  );

  const [tables, setTables] = useState<VenueTable[]>(normalizedInitialTables);
  const [dbAvailable, setDbAvailable] = useState(floorTableAvailable);
  const [activeZone, setActiveZone] = useState<string>(FLOOR_ZONES[0]);
  const [designMode, setDesignMode] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(
    normalizedInitialTables[0]?.id ?? null
  );
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!actionsMenuOpen) return;
    function handleOutside(event: MouseEvent) {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(event.target as Node)) {
        setActionsMenuOpen(false);
      }
    }
    function handleEsc(event: KeyboardEvent) {
      if (event.key === 'Escape') setActionsMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [actionsMenuOpen]);

  // Dragging state for pointer-based 10px snap-to-grid dragging
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  // Live host action drawer state
  const [walkInName, setWalkInName] = useState('');
  const [walkInSize, setWalkInSize] = useState(2);
  const [savingLayout, setSavingLayout] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [copiedQrId, setCopiedQrId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Live Table-Side POS & Order Tracking state
  const [openOrders, setOpenOrders] = useState<TableOrderWithItems[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [paymentTiming, setPaymentTiming] = useState<PaymentTiming>(
    restaurant.payment_timing ?? 'pay_after'
  );
  const [posModalTarget, setPosModalTarget] = useState<{
    table: VenueTable | null;
    orderType: OrderType;
    initialOrder: TableOrderWithItems | null;
  } | null>(null);
  const [showZReportModal, setShowZReportModal] = useState(false);
  const [upgradeFeature, setUpgradeFeature] = useState<PlanFeature | null>(null);
  const currentPlan = normalizePlan(restaurant.subscription_plan);
  const canUsePos = hasFeature(currentPlan, 'pos');
  const canUseKds = hasFeature(currentPlan, 'kds');
  const canUseZReport = hasFeature(currentPlan, 'z_report_close');
  const [, setTimerTick] = useState(0);

  useEffect(() => {
    if (openTakeawaySignal <= 0) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        setPosModalTarget({
          table: null,
          orderType: 'takeaway',
          initialOrder: null,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [openTakeawaySignal]);

  useEffect(() => {
    let active = true;
    async function loadPosData() {
      try {
        const res = await fetch(
          `/api/staff/orders?restaurantSlug=${encodeURIComponent(restaurant.slug)}&includeMenu=true`,
          { cache: 'no-store' }
        );
        if (!res.ok || !active) return;
        const json = (await res.json().catch(() => ({}))) as {
          orders?: TableOrderWithItems[];
          menuItems?: MenuItem[];
          paymentTiming?: PaymentTiming;
        };
        if (!active) return;
        if (Array.isArray(json.orders)) setOpenOrders(json.orders);
        if (Array.isArray(json.menuItems)) setMenuItems(json.menuItems);
        if (json.paymentTiming === 'pay_before' || json.paymentTiming === 'pay_after') {
          setPaymentTiming(json.paymentTiming);
        }
      } catch {
        // Ignore transient offline POS fetch errors
      }
    }

    void loadPosData();
    const pollId = window.setInterval(() => {
      void loadPosData();
    }, 10000);
    const tickId = window.setInterval(() => setTimerTick((t) => t + 1), 15000);
    return () => {
      active = false;
      window.clearInterval(pollId);
      window.clearInterval(tickId);
    };
  }, [restaurant.slug]);

  const openOrderByTableId = useMemo(() => {
    const map = new Map<string, TableOrderWithItems>();
    const occupiedIds = new Set(tables.filter((t) => t.status === 'occupied').map((t) => t.id));
    for (const o of openOrders) {
      if (!o.table_id) continue;
      if (o.status === 'open') {
        map.set(o.table_id, o);
      } else if (
        o.status === 'paid' &&
        o.kitchen_stage !== 'picked_up' &&
        occupiedIds.has(o.table_id) &&
        !map.has(o.table_id)
      ) {
        map.set(o.table_id, o);
      }
    }
    return map;
  }, [openOrders, tables]);

  const takeawayOrders = useMemo(
    () => openOrders.filter((o) => o.order_type === 'takeaway' && o.status === 'open'),
    [openOrders]
  );

  // Hydrate from localStorage fallback if Supabase returned empty (e.g. before SQL migration)
  useEffect(() => {
    if (initialTables.length > 0) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const cached = window.localStorage.getItem(storageKey);
        if (!cached) return;
        const parsed = JSON.parse(cached) as VenueTable[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setTables(parsed);
          setSelectedTableId(parsed[0].id);
        }
      } catch {
        // Ignore invalid cached JSON
      }
    });
    return () => {
      active = false;
    };
  }, [initialTables.length, storageKey]);

  const zoneCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const z of FLOOR_ZONES) counts[z] = 0;
    for (const t of tables) {
      counts[t.zone] = (counts[t.zone] ?? 0) + 1;
    }
    return counts;
  }, [tables]);

  const zoneTables = useMemo(
    () => tables.filter((t) => t.zone === activeZone),
    [tables, activeZone]
  );

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedTableId) ?? null,
    [tables, selectedTableId]
  );

  const statusCounts = useMemo(() => {
    const summary: Record<TableStatus, number> = {
      available: 0,
      occupied: 0,
      reserved: 0,
      cleaning: 0,
    };
    for (const t of zoneTables) {
      summary[t.status] = (summary[t.status] ?? 0) + 1;
    }
    return summary;
  }, [zoneTables]);

  const assignableBookings = useMemo(() => {
    const today = getTodayIsoDate();
    return bookings
      .filter(
        (b) =>
          b.booking_date >= today &&
          (b.status === 'confirmed' || b.status === 'checked_in')
      )
      .slice(0, 12);
  }, [bookings]);

  const shareOrigin = (
    appUrl && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(appUrl)
      ? appUrl
      : (process.env.NEXT_PUBLIC_APP_URL || 'https://ourtablo.com')
  ).replace(/\/+$/, '');

  function persistLocalBackup(nextTables: VenueTable[]) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextTables));
    } catch {
      // Storage quota unavailable
    }
  }

  function nextLabelForShape(shape: TableShape, existing: VenueTable[]): string {
    const prefix =
      shape === 'round-vip' ? 'VIP-' : shape === 'station' ? 'Counter ' : 'T';
    let index = 1;
    const used = new Set(existing.map((t) => t.label.toLowerCase()));
    while (used.has(`${prefix}${index}`.toLowerCase())) {
      index++;
    }
    return `${prefix}${index}`;
  }

  function handleAddShape(shape: TableShape, dropXPct?: number, dropYPct?: number) {
    const meta = TABLE_SHAPE_META[shape];
    const sameZoneCount = tables.filter((t) => t.zone === activeZone).length;
    const fallbackX = 18 + ((sameZoneCount * 16) % 66);
    const fallbackY = 24 + (Math.floor(sameZoneCount / 4) * 24) % 58;

    const newTable: VenueTable = {
      id: createClientUuid(),
      restaurant_id: restaurant.id,
      label: nextLabelForShape(shape, tables),
      shape,
      zone: activeZone,
      capacity: meta.defaultCapacity,
      x_pct: dropXPct ?? fallbackX,
      y_pct: dropYPct ?? fallbackY,
      rotation: 0,
      status: 'available',
      active_guest_name: null,
      booking_id: null,
      reserved_time: null,
      updated_at: new Date().toISOString(),
    };

    setTables((prev) => [...prev, newTable]);
    setSelectedTableId(newTable.id);
    if (!designMode && mode === 'admin') {
      setDesignMode(true);
    }
  }

  function handlePointerDownTable(
    e: React.PointerEvent<HTMLDivElement>,
    table: VenueTable
  ) {
    setSelectedTableId(table.id);
    if (table.status !== 'occupied' && walkInSize !== table.capacity) {
      setWalkInSize(table.capacity);
    }

    if (!designMode || mode !== 'admin') return;
    e.preventDefault();
    e.stopPropagation();

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const currentPxX = (table.x_pct / 100) * rect.width;
    const currentPxY = (table.y_pct / 100) * rect.height;
    dragOffsetRef.current = {
      dx: e.clientX - rect.left - currentPxX,
      dy: e.clientY - rect.top - currentPxY,
    };
    setDraggingId(table.id);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMoveTable(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingId || !designMode || mode !== 'admin') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const rawPxX = e.clientX - rect.left - dragOffsetRef.current.dx;
    const rawPxY = e.clientY - rect.top - dragOffsetRef.current.dy;

    // 10px snap-to-grid before converting to responsive percentages
    const snappedPxX = Math.round(rawPxX / 10) * 10;
    const snappedPxY = Math.round(rawPxY / 10) * 10;

    const nextXPct = Math.max(6, Math.min(94, Math.round((snappedPxX / rect.width) * 1000) / 10));
    const nextYPct = Math.max(8, Math.min(92, Math.round((snappedPxY / rect.height) * 1000) / 10));

    setTables((prev) =>
      prev.map((t) => (t.id === draggingId ? { ...t, x_pct: nextXPct, y_pct: nextYPct } : t))
    );
  }

  function handlePointerUpTable(e: React.PointerEvent<HTMLDivElement>) {
    if (draggingId) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setDraggingId(null);
    }
  }

  function handleCanvasDrop(e: React.DragEvent<HTMLDivElement>) {
    if (!designMode || mode !== 'admin') return;
    e.preventDefault();
    const shape = e.dataTransfer.getData('application/x-ourtablo-shape') as TableShape;
    if (!shape || !TABLE_SHAPE_META[shape]) return;

    const canvas = canvasRef.current;
    if (!canvas) {
      handleAddShape(shape);
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const snappedX = Math.round((e.clientX - rect.left) / 10) * 10;
    const snappedY = Math.round((e.clientY - rect.top) / 10) * 10;
    const xPct = Math.max(8, Math.min(92, Math.round((snappedX / rect.width) * 1000) / 10));
    const yPct = Math.max(10, Math.min(90, Math.round((snappedY / rect.height) * 1000) / 10));
    handleAddShape(shape, xPct, yPct);
  }

  function updateSelectedTable(patch: Partial<VenueTable>) {
    if (!selectedTableId) return;
    setTables((prev) =>
      prev.map((t) =>
        t.id === selectedTableId ? { ...t, ...patch, updated_at: new Date().toISOString() } : t
      )
    );
  }

  function deleteSelectedTable() {
    if (!selectedTableId) return;
    setTables((prev) => {
      const remaining = prev.filter((t) => t.id !== selectedTableId);
      setSelectedTableId(remaining[0]?.id ?? null);
      return remaining;
    });
  }

  async function saveFloorLayout(overrideTables?: VenueTable[]) {
    const payloadTables = overrideTables ?? tables;
    setSavingLayout(true);
    setToast(null);
    persistLocalBackup(payloadTables);

    try {
      const res = await fetch('/api/admin/floor-plan', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tables: payloadTables }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        tables?: VenueTable[];
        floorTableAvailable?: boolean;
        tableMissing?: boolean;
        error?: string;
      };

      if (!res.ok) {
        if (data.tableMissing) {
          setDbAvailable(false);
          setToast({
            type: 'success',
            text: 'Layout saved locally in browser. Run add_venue_tables.sql in Supabase to sync across devices.',
          });
          return;
        }
        setToast({ type: 'error', text: data.error || 'Could not save floor layout.' });
        return;
      }

      if (data.tables) {
        setTables(data.tables);
        persistLocalBackup(data.tables);
        if (data.tables.length > 0 && !data.tables.some((t) => t.id === selectedTableId)) {
          setSelectedTableId(data.tables[0].id);
        }
      }
      setDbAvailable(true);
      setToast({
        type: 'success',
        text: `Saved ${payloadTables.length} floor tables to Supabase.`,
      });
    } catch {
      setToast({
        type: 'success',
        text: 'Network offline — layout backed up locally.',
      });
    } finally {
      setSavingLayout(false);
    }
  }

  async function handleApplyTemplate(template: FloorTemplateDefinition) {
    const nowIso = new Date().toISOString();
    const generated: VenueTable[] = template.tables.map((item) => ({
      id: createClientUuid(),
      restaurant_id: restaurant.id,
      label: item.label,
      shape: item.shape,
      zone: item.zone,
      capacity: item.capacity,
      x_pct: item.x_pct,
      y_pct: item.y_pct,
      rotation: item.rotation,
      status: 'available',
      active_guest_name: null,
      booking_id: null,
      reserved_time: null,
      updated_at: nowIso,
    }));

    setTables(generated);
    setActiveZone(generated[0]?.zone ?? FLOOR_ZONES[0]);
    setSelectedTableId(generated[0]?.id ?? null);
    setShowTemplatePicker(false);

    if (mode === 'admin') {
      await saveFloorLayout(generated);
    } else {
      persistLocalBackup(generated);
    }
  }

  async function handleLiveStatusUpdate(
    table: VenueTable,
    nextStatus: TableStatus,
    options?: {
      guestName?: string | null;
      bookingId?: string | null;
      reservedTime?: string | null;
      seatedCount?: number;
    }
  ) {
    setToast(null);
    const nextSeatedCount =
      nextStatus === 'available' || nextStatus === 'cleaning'
        ? 0
        : options?.seatedCount !== undefined
          ? options.seatedCount
          : nextStatus === 'occupied'
            ? table.seated_count && table.seated_count > 0
              ? table.seated_count
              : 1
            : table.seated_count ?? 0;

    const optimistic: VenueTable = {
      ...table,
      status: nextStatus,
      seated_count: nextSeatedCount,
      active_guest_name:
        nextStatus === 'available' || nextStatus === 'cleaning'
          ? null
          : options?.guestName !== undefined
            ? options.guestName
            : table.active_guest_name ?? null,
      booking_id:
        nextStatus === 'available' || nextStatus === 'cleaning'
          ? null
          : options?.bookingId !== undefined
            ? options.bookingId
            : table.booking_id ?? null,
      reserved_time:
        nextStatus === 'available' || nextStatus === 'cleaning'
          ? null
          : options?.reservedTime !== undefined
            ? options.reservedTime
            : table.reserved_time ?? null,
      updated_at: new Date().toISOString(),
    };

    const nextAll = tables.map((t) => (t.id === table.id ? optimistic : t));
    setTables(nextAll);
    persistLocalBackup(nextAll);

    if (!dbAvailable) {
      if (nextStatus === 'occupied' && options?.bookingId) {
        onBookingSynced?.(options.bookingId, table.label);
      }
      setToast({
        type: 'success',
        text: `${table.label} marked as ${TABLE_STATUS_META[nextStatus].label} (saved locally).`,
      });
      return;
    }

    setBusyAction(true);
    try {
      const endpoint =
        mode === 'admin'
          ? '/api/admin/floor-plan'
          : '/api/staff/floor-plan';

      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          id: table.id,
          status: nextStatus,
          seated_count: nextSeatedCount,
          active_guest_name: optimistic.active_guest_name,
          booking_id: optimistic.booking_id,
          reserved_time: optimistic.reserved_time,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        table?: VenueTable;
        error?: string;
      };

      if (res.ok && data.table) {
        const synced = tables.map((t) => (t.id === table.id ? data.table! : t));
        setTables(synced);
        persistLocalBackup(synced);
        if (nextStatus === 'available' || nextStatus === 'cleaning') {
          const activePaidOrder = openOrders.find(
            (o) => o.table_id === table.id && o.status === 'paid' && o.kitchen_stage !== 'picked_up'
          );
          if (activePaidOrder) {
            setOpenOrders((prev) => prev.filter((o) => o.id !== activePaidOrder.id));
            void fetch('/api/staff/orders', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                restaurantSlug: restaurant.slug,
                orderId: activePaidOrder.id,
                action: 'update_stage',
                kitchenStage: 'picked_up',
              }),
            }).catch(() => undefined);
          }
        }
        if (nextStatus === 'occupied' && options?.bookingId) {
          onBookingSynced?.(options.bookingId, table.label);
        }
        setToast({
          type: 'success',
          text: `${table.label} updated to ${TABLE_STATUS_META[nextStatus].label}.`,
        });
      } else {
        setToast({
          type: 'error',
          text: data.error || 'Could not sync table status to server.',
        });
      }
    } catch {
      setToast({ type: 'error', text: 'Network error updating table.' });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCopyQrUrl(table: VenueTable) {
    const qrUrl = `${shareOrigin}/r/${restaurant.slug}?table=${encodeURIComponent(table.label)}`;
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopiedQrId(table.id);
      setTimeout(() => setCopiedQrId(null), 2000);
    } catch {
      // Clipboard blocked
    }
  }

  function handleDoubleClickTable(table: VenueTable) {
    if (designMode) return;
    setSelectedTableId(table.id);

    const existingOrder = openOrderByTableId.get(table.id) ?? null;

    if (table.status === 'available' || table.status === 'cleaning') {
      const seededTable: VenueTable = {
        ...table,
        status: 'occupied',
        seated_count: 1,
        active_guest_name: 'Walk-In (1)',
      };
      void handleLiveStatusUpdate(table, 'occupied', {
        guestName: 'Walk-In (1)',
        seatedCount: 1,
      });
      setPosModalTarget({
        table: seededTable,
        orderType: 'dine_in',
        initialOrder: existingOrder,
      });
      return;
    }

    if (table.status === 'reserved') {
      const nextCount =
        table.seated_count && table.seated_count > 0 ? table.seated_count : 1;
      const seatedReserved: VenueTable = {
        ...table,
        status: 'occupied',
        seated_count: nextCount,
      };
      void handleLiveStatusUpdate(table, 'occupied', {
        guestName: table.active_guest_name ?? 'Reserved Guest',
        bookingId: table.booking_id,
        reservedTime: table.reserved_time,
        seatedCount: nextCount,
      });
      setPosModalTarget({
        table: seatedReserved,
        orderType: 'dine_in',
        initialOrder: existingOrder,
      });
      return;
    }

    setPosModalTarget({
      table,
      orderType: 'dine_in',
      initialOrder: existingOrder,
    });
  }

  function handleSeatAndOpenPos(table: VenueTable, preferredSize?: number) {
    if (!canUsePos) {
      setUpgradeFeature('pos');
      return;
    }
    const existingOrder = openOrderByTableId.get(table.id) ?? null;
    if (table.status === 'available' || table.status === 'cleaning') {
      const nextCount = Math.max(1, preferredSize ?? 1);
      const guestLabel = walkInName.trim() || `Walk-In (${nextCount})`;
      const seatedTable: VenueTable = {
        ...table,
        status: 'occupied',
        seated_count: nextCount,
        active_guest_name: guestLabel,
      };
      void handleLiveStatusUpdate(table, 'occupied', {
        guestName: guestLabel,
        seatedCount: nextCount,
      });
      setWalkInName('');
      setPosModalTarget({
        table: seatedTable,
        orderType: 'dine_in',
        initialOrder: existingOrder,
      });
      return;
    }

    setPosModalTarget({
      table,
      orderType: 'dine_in',
      initialOrder: existingOrder,
    });
  }

  return (
    <div
      className={
        onBackToAdmin
          ? 'flex h-full min-h-0 w-full flex-col gap-3 overflow-hidden'
          : fullScreenPos
            ? 'fixed inset-0 z-[70] flex h-screen w-screen flex-col gap-3 overflow-hidden bg-[#FAF8F5] p-3 sm:p-4'
            : 'w-full max-w-full overflow-x-hidden space-y-4'
      }
    >
      {/* Clean 2-Row Top Toolbar */}
      <div className="shrink-0 rounded-2xl border border-stone-200/80 bg-white px-4 py-2.5 shadow-xs space-y-2.5">
        {/* Row 1: Brand/Back + Dining Room Selector + Status Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Back Arrow + Clickable OurTablo Logo + Dining Room Selector */}
          <div className="flex flex-wrap items-center gap-2">
            {onBackToAdmin && (
              <button
                type="button"
                onClick={onBackToAdmin}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-1.5 text-xs font-black text-[#18181B] hover:border-[#EA580C] hover:text-[#EA580C] transition whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#EA580C]" />
                {t('floor.backToAdmin')}
              </button>
            )}

            <Link
              href="/admin"
              title="OurTablo Home (/admin)"
              aria-label="OurTablo home"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white ring-1 ring-stone-200 shadow-2xs transition hover:ring-[#EA580C]"
            >
              <OurTabloMark className="h-6 w-6" />
            </Link>

            <span className="hidden h-5 w-px bg-stone-200 sm:block" aria-hidden="true" />

            <div className="flex flex-wrap items-center gap-1.5">
              {FLOOR_ZONES.map((zone) => {
                const active = activeZone === zone;
                const count = zoneCounts[zone] ?? 0;
                return (
                  <button
                    key={zone}
                    type="button"
                    onClick={() => setActiveZone(zone)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition whitespace-nowrap ${
                      active
                        ? 'bg-[#18181B] text-white shadow-xs'
                        : 'border border-stone-200 bg-[#FAF8F5] text-stone-600 hover:border-[#EA580C]/40 hover:text-[#18181B]'
                    }`}
                  >
                    <span>{translateZone(zone)}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                        active ? 'bg-[#EA580C] text-white' : 'bg-stone-200 text-stone-700'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Compact Status Pills */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {(['available', 'occupied', 'reserved', 'cleaning'] as TableStatus[]).map((st) => {
              const meta = TABLE_STATUS_META[st];
              return (
                <span
                  key={st}
                  className="inline-flex items-center gap-1.5 rounded-full border border-stone-200/80 bg-[#FAF8F5] px-2.5 py-1 font-semibold text-stone-600 whitespace-nowrap"
                >
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass} border border-black/15`} />
                  <span>{statusLabels[st]}:</span>
                  <strong className="text-[#18181B]">{statusCounts[st]}</strong>
                </span>
              );
            })}
          </div>
        </div>

        {/* Row 2: View Switcher + Primary & Secondary Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2">
          <div
            role="group"
            aria-label="Floor and Reservations View Mode"
            className="inline-flex items-center rounded-xl border border-stone-200 bg-[#FAF8F5] p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition whitespace-nowrap ${
                viewMode === '2d'
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'text-stone-600 hover:text-[#18181B]'
              }`}
            >
              <Grid className="h-3.5 w-3.5 text-[#EA580C]" />
              2D Floor
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition whitespace-nowrap ${
                viewMode === 'timeline'
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-stone-600 hover:text-[#18181B]'
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5" />
              Timeline
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {designMode && mode === 'admin' && (
              <ActionTooltip
                text="Saves your updated table positions, names, and room assignments to the floor map."
                placement="bottom"
              >
                <button
                  type="button"
                  disabled={savingLayout}
                  onClick={() => void saveFloorLayout()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-black uppercase tracking-wide text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingLayout ? t('floor.saving') : t('floor.saveLayout')}
                </button>
              </ActionTooltip>
            )}

            {!designMode && (
              <>
                <ActionTooltip
                  text="Starts a quick counter/takeaway order without assigning a dining table."
                  placement="bottom"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!canUsePos) {
                        setUpgradeFeature('pos');
                        return;
                      }
                      setPosModalTarget({
                        table: null,
                        orderType: 'takeaway',
                        initialOrder: null,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-3.5 py-1.5 text-xs font-black text-white shadow-xs hover:bg-[#C2410C] transition whitespace-nowrap"
                  >
                    {canUsePos ? <Plus className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    {t('floor.newTakeawayOrder')}
                    {!canUsePos && (
                      <span className="rounded bg-black/25 px-1.5 py-0.5 text-[9px] font-black">
                        PRO
                      </span>
                    )}
                  </button>
                </ActionTooltip>

                <ActionTooltip
                  text="Opens the live kitchen screen where chefs mark orders as Preparing or Ready."
                  placement="bottom"
                >
                  {canUseKds ? (
                    <Link
                      href={`/staff/kitchen?slug=${encodeURIComponent(restaurant.slug)}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-3.5 py-1.5 text-xs font-black text-[#F59E0B] shadow-xs hover:bg-stone-800 transition whitespace-nowrap"
                    >
                      <ChefHat className="h-3.5 w-3.5" />
                      {t('floor.kitchenDisplay')}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setUpgradeFeature('kds')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-3.5 py-1.5 text-xs font-black text-[#F59E0B] shadow-xs hover:bg-stone-800 transition whitespace-nowrap"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      {t('floor.kitchenDisplay')}
                      <span className="rounded bg-cyan-500/30 px-1.5 py-0.5 text-[9px] font-black text-cyan-200">
                        PRO
                      </span>
                    </button>
                  )}
                </ActionTooltip>

                <ActionTooltip
                  text="Opens End-of-Day Z-Report, NTAK summary, and 1-click Auto-Reconcile."
                  placement="bottom"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!canUseZReport) {
                        setUpgradeFeature('z_report_close');
                        return;
                      }
                      setShowZReportModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-1.5 text-xs font-black text-[#18181B] hover:border-[#EA580C]/60 hover:text-[#EA580C] transition whitespace-nowrap"
                  >
                    {canUseZReport ? (
                      <Receipt className="h-3.5 w-3.5 text-[#EA580C]" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-cyan-600" />
                    )}
                    Z-Report
                    {!canUseZReport && (
                      <span className="rounded bg-cyan-100 px-1.5 py-0.5 text-[9px] font-black text-cyan-800">
                        PRO
                      </span>
                    )}
                  </button>
                </ActionTooltip>
              </>
            )}

            {mode === 'admin' && (
              <button
                type="button"
                onClick={() => setDesignMode((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-black transition whitespace-nowrap ${
                  designMode
                    ? 'border-[#EA580C] bg-[#EA580C]/10 text-[#EA580C]'
                    : 'border-stone-200 bg-[#FAF8F5] text-[#18181B] hover:border-[#EA580C]/60'
                }`}
              >
                <Pencil className="h-3.5 w-3.5 text-[#EA580C]" />
                {designMode ? t('floor.exitDesignMode') : t('floor.editDesignFloor')}
              </button>
            )}

            {/* More Tools Dropdown (Templates, Fullscreen, Settings) */}
            <div ref={actionsMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setActionsMenuOpen((prev) => !prev)}
                aria-expanded={actionsMenuOpen}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-black transition whitespace-nowrap ${
                  actionsMenuOpen
                    ? 'border-[#EA580C] bg-[#EA580C]/10 text-[#EA580C]'
                    : 'border-stone-200 bg-[#FAF8F5] text-[#18181B] hover:border-[#EA580C]/50'
                }`}
              >
                <span>More</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${actionsMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {actionsMenuOpen && (
                <div className="absolute right-0 z-[80] mt-1.5 w-60 rounded-2xl border border-stone-200 bg-white p-1.5 shadow-xl">
                  {mode === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        setShowTemplatePicker(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#18181B] hover:bg-[#FAF8F5] hover:text-[#EA580C] transition"
                    >
                      <LayoutTemplate className="h-4 w-4 text-[#EA580C]" />
                      <span>{t('floor.loadDefaultTemplate')}</span>
                    </button>
                  )}

                  {!onBackToAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        setFullScreenPos((prev) => !prev);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#18181B] hover:bg-[#FAF8F5] hover:text-[#EA580C] transition"
                    >
                      {fullScreenPos ? (
                        <>
                          <Minimize2 className="h-4 w-4 text-[#EA580C]" />
                          <span>{t('floor.exitFullScreen')}</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-4 w-4 text-[#EA580C]" />
                          <span>{t('floor.fullScreenPos')}</span>
                        </>
                      )}
                    </button>
                  )}

                  <Link
                    href="/admin?tab=settings"
                    onClick={() => setActionsMenuOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#18181B] hover:bg-[#FAF8F5] hover:text-[#EA580C] transition"
                  >
                    <Sparkles className="h-4 w-4 text-[#EA580C]" />
                    <span>{t('nav.settings')}</span>
                  </Link>
                </div>
              )}
            </div>

            {onBackToAdmin && <LanguageToggle />}
          </div>
        </div>
      </div>

      {!dbAvailable && (
        <div className="shrink-0 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900">
          Using local floor plan storage until <code className="font-mono font-bold">supabase/migrations/add_venue_tables.sql</code> is executed in Supabase.
        </div>
      )}

      {toast && (
        <div
          className={`shrink-0 flex items-center justify-between rounded-2xl border px-4 py-2 text-xs font-semibold ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="p-1 hover:bg-black/5 rounded">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Workspace: 2D Floor Plan (Primary Default) OR Reservation Timeline Grid */}
      {viewMode === 'timeline' ? (
        <div className={isStaticViewport ? 'flex-1 min-h-0 overflow-hidden' : 'min-h-[540px]'}>
          <ReservationTimelineGrid
            restaurant={restaurant}
            tables={tables}
            bookings={mergedTimelineBookings}
            selectedDate={timelineDate}
            onDateChange={setTimelineDate}
            mode={mode}
            onBookingCreated={(created) => {
              setTimelineCreatedBookings((prev) => [created, ...prev]);
              onBookingSynced?.(created.id, created.service_or_table || '');
            }}
            onBookingUpdated={(updated) => {
              setTimelineBookingOverrides((prev) => ({ ...prev, [updated.id]: updated }));
            }}
            onSeatGuestOnFloor={(table, bk) => {
              void handleLiveStatusUpdate(table, 'occupied', {
                guestName: bk.guest_name,
                bookingId: bk.id,
                reservedTime: bk.time_slot,
                seatedCount: bk.party_size,
              });
            }}
          />
        </div>
      ) : (
      <div
        className={`grid w-full min-w-0 gap-3 ${
          isStaticViewport ? 'flex-1 min-h-0 overflow-hidden' : ''
        } lg:grid-cols-12`}
      >
        {/* Left Palette in Design Mode */}
        {designMode && mode === 'admin' && (
          <div
            className={`min-w-0 lg:col-span-3 rounded-3xl border border-stone-200/80 bg-white p-4 shadow-xs space-y-3 ${
              isStaticViewport ? 'h-full min-h-0 overflow-y-auto' : ''
            }`}
          >
            <div className="flex items-center gap-2 border-b border-stone-100 pb-2.5">
              <Grid className="h-4 w-4 text-[#EA580C]" />
              <h3 className="text-xs font-black uppercase tracking-wider text-[#18181B]">
                Table Palette
              </h3>
            </div>
            <p className="text-[11px] text-stone-500">
              Click or drag any shape onto <strong>{activeZone}</strong>.
            </p>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              {SHAPE_LIST.map((shape) => {
                const meta = TABLE_SHAPE_META[shape];
                return (
                  <button
                    key={shape}
                    type="button"
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData('application/x-ourtablo-shape', shape)
                    }
                    onClick={() => handleAddShape(shape)}
                    className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-2.5 text-left hover:border-[#EA580C] hover:bg-white transition cursor-grab active:cursor-grabbing"
                  >
                    <div className="h-11 w-11 shrink-0 p-1">
                      <TableShapeSvg shape={shape} status="available" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black text-[#18181B]">{meta.name}</p>
                      <p className="text-[11px] text-stone-500">
                        {meta.defaultCapacity} {meta.defaultCapacity === 1 ? 'Seat' : 'Seats'}
                      </p>
                    </div>
                    <Plus className="h-4 w-4 shrink-0 text-[#EA580C]" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Center Architectural Canvas */}
        <div
          className={`min-w-0 ${isStaticViewport ? 'h-full min-h-0' : ''} ${
            designMode && mode === 'admin'
              ? 'lg:col-span-6'
              : 'lg:col-span-8'
          }`}
        >
          <div
            ref={canvasRef}
            onDragOver={(e) => {
              if (designMode && mode === 'admin') e.preventDefault();
            }}
            onDrop={handleCanvasDrop}
            style={
              designMode
                ? {
                    backgroundImage:
                      'radial-gradient(#D6D3D1 1.2px, transparent 1.2px)',
                    backgroundSize: '16px 16px',
                  }
                : undefined
            }
            className={`relative w-full overflow-hidden rounded-3xl border-2 bg-[#FAF8F5] shadow-inner select-none ${
              isStaticViewport
                ? 'h-full min-h-[340px]'
                : 'h-[500px] sm:h-[600px] lg:h-[640px]'
            } ${
              designMode ? 'border-[#EA580C]/50' : 'border-stone-200'
            }`}
          >
            {/* Subtle Zone Watermark */}
            <div className="pointer-events-none absolute left-4 top-3 z-0 flex items-center gap-2">
              <span className="rounded-lg bg-white/80 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-stone-500 border border-stone-200/70">
                {activeZone}
              </span>
              {designMode && (
                <span className="rounded-lg bg-[#EA580C] px-2 py-1 text-[10px] font-black uppercase tracking-wider text-white">
                  Design Snap Active
                </span>
              )}
            </div>

            {zoneTables.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                <LayoutTemplate className="h-10 w-10 text-stone-300" />
                <h4 className="mt-3 font-display text-lg font-black uppercase text-[#18181B]">
                  No Tables in {activeZone}
                </h4>
                <p className="mt-1 max-w-sm text-xs text-stone-500">
                  {mode === 'admin'
                    ? 'Load one of OurTablo’s 4 ready-to-use templates or enter Design Mode to drag tables here.'
                    : 'Ask the owner to set up the floor plan inside the Owner Dashboard.'}
                </p>
                {mode === 'admin' && (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleApplyTemplate(FLOOR_TEMPLATES[0])}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] transition"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Load Classic Restaurant (11 Tables)
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTemplatePicker(true)}
                      className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
                    >
                      Browse All 4 Templates
                    </button>
                  </div>
                )}
              </div>
            ) : (
              zoneTables.map((table) => {
                const shapeMeta = TABLE_SHAPE_META[table.shape] ?? TABLE_SHAPE_META['4-seat'];
                const statusMeta = TABLE_STATUS_META[table.status] ?? TABLE_STATUS_META.available;
                const isSelected = table.id === selectedTableId;
                const isDragging = table.id === draggingId;
                const tableOrder = openOrderByTableId.get(table.id) ?? null;
                const orderAgeMins = tableOrder ? computeElapsedMinutes(tableOrder.opened_at) : 0;
                const readyAgeMins =
                  tableOrder?.ready_at ? computeElapsedMinutes(tableOrder.ready_at) : 0;
                const needsAttentionRing =
                  Boolean(tableOrder) &&
                  ((tableOrder?.kitchen_stage === 'received' && orderAgeMins >= 20) ||
                    (tableOrder?.kitchen_stage === 'ready' && readyAgeMins >= 10));

                return (
                  <div
                    key={table.id}
                    role="button"
                    tabIndex={0}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      handleDoubleClickTable(table);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTableId(table.id);
                      }
                    }}
                    onPointerDown={(e) => handlePointerDownTable(e, table)}
                    onPointerMove={handlePointerMoveTable}
                    onPointerUp={handlePointerUpTable}
                    style={{
                      left: `${table.x_pct}%`,
                      top: `${table.y_pct}%`,
                      width: `${shapeMeta.widthPx}px`,
                      height: `${shapeMeta.heightPx}px`,
                      transform: 'translate(-50%, -50%)',
                      touchAction: designMode ? 'none' : 'auto',
                    }}
                    className={`absolute z-10 flex items-center justify-center rounded-2xl transition-shadow ${
                      designMode ? 'cursor-move' : 'cursor-pointer'
                    } ${
                      isSelected
                        ? 'ring-3 ring-[#EA580C] ring-offset-2 ring-offset-[#FAF8F5] z-20'
                        : needsAttentionRing
                          ? 'ring-3 ring-amber-400 ring-offset-2 ring-offset-[#FAF8F5] animate-pulse z-20'
                          : 'hover:z-20'
                    } ${isDragging ? 'scale-105 opacity-90' : ''}`}
                  >
                    <TableShapeSvg
                      shape={table.shape}
                      status={table.status}
                      rotation={table.rotation}
                      selected={isSelected}
                      seatedCount={table.seated_count}
                      capacity={table.capacity}
                    />

                    {/* Live Running POS Bill & Seated Timer Pill */}
                    {tableOrder && (
                      <span
                        className={`pointer-events-none absolute -top-3 flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[9px] font-black shadow ${
                          tableOrder.status === 'paid'
                            ? 'border-emerald-300 bg-emerald-600 text-white'
                            : 'border-[#F59E0B]/70 bg-[#18181B] text-[#F59E0B]'
                        }`}
                      >
                        {tableOrder.status === 'paid' && (
                          <span className="rounded bg-white/20 px-1 text-[8px] font-black uppercase">
                            PAID
                          </span>
                        )}
                        <span>
                          {formatPrice(Number(tableOrder.total || 0), restaurant.currency || 'HUF')}
                        </span>
                        <span className={tableOrder.status === 'paid' ? 'text-emerald-200' : 'text-stone-400'}>
                          •
                        </span>
                        <span
                          className={
                            tableOrder.status === 'paid'
                              ? 'text-white'
                              : needsAttentionRing
                                ? 'text-red-300'
                                : 'text-stone-200'
                          }
                        >
                          {formatElapsedBadge(tableOrder.opened_at)}
                        </span>
                      </span>
                    )}

                    {/* Upright Center Label & Occupancy Pill */}
                    <div className="pointer-events-none absolute flex flex-col items-center gap-0.5">
                      <span
                        style={{
                          backgroundColor: statusMeta.labelBg,
                          color: statusMeta.labelText,
                        }}
                        className="rounded-lg px-2.5 py-0.5 text-xs font-black tracking-tight shadow-xs border border-black/10"
                      >
                        {table.label}
                      </span>
                      {table.status === 'occupied' && (
                        <span className="rounded-full bg-white/95 px-1.5 py-0 text-[9px] font-black text-[#EA580C] border border-[#EA580C]/40 shadow-xs">
                          {table.seated_count && table.seated_count > 0
                            ? Math.min(table.seated_count, table.capacity)
                            : table.capacity}
                          /{table.capacity}
                        </span>
                      )}
                    </div>

                    {/* Active Guest or Reserved Time Badge */}
                    {table.status === 'occupied' && table.active_guest_name && (
                      <span className="pointer-events-none absolute -bottom-2.5 max-w-[116px] truncate rounded-full bg-[#18181B] px-2 py-0.5 text-[9px] font-bold text-white shadow-xs">
                        {table.active_guest_name}
                      </span>
                    )}
                    {table.status === 'reserved' && (table.reserved_time || table.active_guest_name) && (
                      <span className="pointer-events-none absolute -bottom-2.5 max-w-[120px] truncate rounded-full bg-[#F59E0B] px-2 py-0.5 text-[9px] font-black text-[#18181B] shadow-xs">
                        {table.reserved_time ? `${table.reserved_time} ` : ''}
                        {table.active_guest_name ?? ''}
                      </span>
                    )}
                    {table.status === 'cleaning' && (
                      <span className="pointer-events-none absolute -bottom-2.5 rounded-full bg-[#18181B] px-2 py-0.5 text-[9px] font-bold text-[#F59E0B] shadow-xs">
                        Cleaning
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Panel: Design Inspector (Design Mode) OR Live Host Action Drawer (Host Mode) */}
        <div
          className={`min-w-0 ${isStaticViewport ? 'h-full min-h-0' : ''} ${
            designMode && mode === 'admin'
              ? 'lg:col-span-3'
              : 'lg:col-span-4'
          }`}
        >
          <div
            className={`w-full min-w-0 rounded-3xl border border-stone-200/80 bg-white p-4 sm:p-5 shadow-xs space-y-4 ${
              isStaticViewport ? 'h-full min-h-0 overflow-y-auto' : ''
            }`}
          >
            {!selectedTable ? (
              <div className="py-10 text-center space-y-2">
                <Users className="mx-auto h-8 w-8 text-stone-300" />
                <p className="text-sm font-black text-[#18181B]">Select Any Table</p>
                <p className="text-xs text-stone-500">
                  {designMode
                    ? 'Click a table on the canvas to rename, rotate, change zone, or delete.'
                    : 'Click a table on the floor to seat walk-ins, assign a reservation, or update cleaning status.'}
                </p>
              </div>
            ) : designMode && mode === 'admin' ? (
              /* DESIGN INSPECTOR */
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#EA580C]">
                      Table Inspector
                    </p>
                    <h3 className="text-base font-black text-[#18181B]">{selectedTable.label}</h3>
                  </div>
                  <ActionTooltip text="Permanently removes this table from your floor plan.">
                    <button
                      type="button"
                      onClick={deleteSelectedTable}
                      className="rounded-xl border border-red-200 bg-red-50 p-2 text-red-600 hover:bg-red-100 transition"
                      aria-label={`Delete ${selectedTable.label}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </ActionTooltip>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-600">
                    Table / Booth Label
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={selectedTable.label}
                    onChange={(e) => updateSelectedTable({ label: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3 py-2 text-sm font-bold text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-600">
                      Seat Capacity
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={selectedTable.capacity}
                      onChange={(e) =>
                        updateSelectedTable({
                          capacity: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3 py-2 text-sm font-bold text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-600">
                      Zone
                    </label>
                    <select
                      value={selectedTable.zone}
                      onChange={(e) => {
                        const nextZone = e.target.value;
                        updateSelectedTable({ zone: nextZone });
                        setActiveZone(nextZone);
                      }}
                      className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-2.5 py-2 text-xs font-bold text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                    >
                      {FLOOR_ZONES.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-stone-600">
                    Rotation ({selectedTable.rotation}°)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedTable({ rotation: (selectedTable.rotation + 45) % 360 })
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] py-2 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
                    >
                      <RotateCw className="h-3.5 w-3.5 text-[#EA580C]" />
                      +45°
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedTable({ rotation: (selectedTable.rotation + 90) % 360 })
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] py-2 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
                    >
                      <RotateCw className="h-3.5 w-3.5 text-[#EA580C]" />
                      +90°
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-[#FAF8F5] px-3 py-2 text-[11px] text-stone-500">
                  Position: <strong>{selectedTable.x_pct}%</strong> ×{' '}
                  <strong>{selectedTable.y_pct}%</strong> · Click <strong>Save Layout</strong> above when done.
                </div>
              </div>
            ) : (
              /* LIVE HOST ACTION DRAWER */
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-stone-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-xl font-black text-[#18181B]">
                        {selectedTable.label}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          TABLE_STATUS_META[selectedTable.status].pillClass
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            TABLE_STATUS_META[selectedTable.status].dotClass
                          }`}
                        />
                        {statusLabels[selectedTable.status]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {TABLE_SHAPE_META[selectedTable.shape].name} · {selectedTable.capacity} ·{' '}
                      {translateZone(selectedTable.zone)}
                    </p>
                  </div>
                </div>

                {/* Current Occupant / Reservation Box */}
                {selectedTable.active_guest_name && (
                  <div className="rounded-2xl border border-[#EA580C]/30 bg-[#EA580C]/5 p-3 text-xs">
                    <p className="font-bold uppercase tracking-wider text-[#EA580C]">
                      {selectedTable.status === 'reserved' ? 'Upcoming Reservation' : 'Seated Guest'}
                    </p>
                    <p className="mt-1 text-sm font-black text-[#18181B]">
                      {selectedTable.active_guest_name}
                    </p>
                    {selectedTable.reserved_time && (
                      <p className="mt-0.5 inline-flex items-center gap-1 font-semibold text-stone-600">
                        <Clock className="h-3 w-3 text-[#EA580C]" />
                        {selectedTable.reserved_time}
                      </p>
                    )}
                  </div>
                )}

                {/* Primary Table-Side POS Trigger */}
                {(() => {
                  const activePosOrder = openOrderByTableId.get(selectedTable.id) ?? null;
                  const activeStage = activePosOrder
                    ? KITCHEN_STAGE_META[activePosOrder.kitchen_stage]
                    : null;
                  const isPaidTicket = activePosOrder?.status === 'paid';
                  const currentSeated =
                    selectedTable.status === 'occupied'
                      ? selectedTable.seated_count && selectedTable.seated_count > 0
                        ? selectedTable.seated_count
                        : 1
                      : selectedTable.seated_count ?? 0;

                  return (
                    <div
                      className={`space-y-3 rounded-2xl border p-3.5 ${
                        isPaidTicket
                          ? 'border-emerald-300 bg-emerald-50/80'
                          : 'border-[#EA580C]/25 bg-gradient-to-br from-orange-50/90 to-amber-50/70'
                      }`}
                    >
                      <ActionTooltip
                        text="Opens the POS order screen for this table (seats the table automatically if currently open)."
                        className="w-full"
                      >
                        <button
                          type="button"
                          onClick={() => handleSeatAndOpenPos(selectedTable, 1)}
                          className={`flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-black uppercase tracking-wide text-white shadow-sm transition ${
                            isPaidTicket
                              ? 'bg-emerald-600 hover:bg-emerald-700'
                              : 'bg-[#EA580C] hover:bg-[#C2410C]'
                          }`}
                        >
                          <Receipt className="h-4 w-4 shrink-0" />
                          <span className="truncate">
                            {selectedTable.status === 'available' || selectedTable.status === 'cleaning'
                              ? t('floor.seatAndOpenPos')
                              : activePosOrder
                                ? isPaidTicket
                                  ? `${t('floor.viewPaidCheckQr')} (${formatPrice(Number(activePosOrder.total || 0), restaurant.currency || 'HUF')})`
                                  : `${t('floor.openPosOrder')} (${formatPrice(Number(activePosOrder.total || 0), restaurant.currency || 'HUF')})`
                                : t('floor.openPosOrder')}
                          </span>
                        </button>
                      </ActionTooltip>

                      {/* Per-Chair Seated Guest +/- Stepper */}
                      {selectedTable.status === 'occupied' && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-[10px] font-black uppercase tracking-wider text-stone-500">
                              {t('floor.seatedChairs')}
                            </p>
                            <p className="text-xs font-black text-[#18181B]">
                              {currentSeated} / {selectedTable.capacity} {t('floor.occupiedShort')}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyAction || currentSeated <= 1}
                              onClick={() =>
                                void handleLiveStatusUpdate(selectedTable, 'occupied', {
                                  seatedCount: Math.max(1, currentSeated - 1),
                                })
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-[#FAF8F5] text-[#18181B] hover:border-[#EA580C] disabled:opacity-40"
                              aria-label="Decrease seated chairs"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyAction || currentSeated >= 40}
                              onClick={() =>
                                void handleLiveStatusUpdate(selectedTable, 'occupied', {
                                  seatedCount: Math.min(40, currentSeated + 1),
                                })
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-[#FAF8F5] text-[#18181B] hover:border-[#EA580C] disabled:opacity-40"
                              aria-label="Increase seated chairs"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      {activePosOrder && activeStage && (
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono font-bold text-[#18181B]">
                            {activePosOrder.tracking_code} • {formatElapsedBadge(activePosOrder.opened_at)}
                          </span>
                          <div className="flex items-center gap-1">
                            {isPaidTicket && (
                              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-black text-white">
                                PAID
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${activeStage.badgeClass}`}
                            >
                              {activeStage.label}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Quick Status Buttons */}
                <div className="grid grid-cols-1 gap-2">
                  {selectedTable.status !== 'available' && (
                    <ActionTooltip
                      text="Updates table status so hosts know whether a table is ready for new guests."
                      className="w-full"
                    >
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleLiveStatusUpdate(selectedTable, 'available')}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-black uppercase tracking-wide text-white hover:bg-emerald-700 disabled:opacity-50 transition"
                      >
                        <Check className="h-4 w-4 shrink-0" />
                        {selectedTable.status === 'occupied'
                          ? t('floor.guestLeftMarkClean')
                          : t('floor.markCleanAvailable')}
                      </button>
                    </ActionTooltip>
                  )}
                  {selectedTable.status !== 'cleaning' && (
                    <ActionTooltip
                      text="Updates table status so hosts know whether a table is ready for new guests."
                      className="w-full"
                    >
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleLiveStatusUpdate(selectedTable, 'cleaning')}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-stone-300 bg-[#18181B] px-4 py-3 text-xs font-bold text-white hover:bg-stone-800 disabled:opacity-50 transition"
                      >
                        {t('floor.markNeedsCleaning')}
                      </button>
                    </ActionTooltip>
                  )}
                </div>

                {/* Seat Walk-In Guest */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const label = walkInName.trim() || `Walk-In (${walkInSize})`;
                    void handleLiveStatusUpdate(selectedTable, 'occupied', {
                      guestName: label,
                      seatedCount: walkInSize,
                    });
                    setWalkInName('');
                  }}
                  className="space-y-2.5 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3"
                >
                  <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#18181B]">
                    <UserCheck className="h-3.5 w-3.5 text-[#EA580C]" />
                    {t('floor.seatWalkIn')}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={walkInName}
                      onChange={(e) => setWalkInName(e.target.value)}
                      placeholder="Guest name (e.g. Elena)"
                      className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-medium text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                    />
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={walkInSize}
                      onChange={(e) => setWalkInSize(Math.max(1, Number(e.target.value) || 1))}
                      aria-label="Walk-in party size"
                      className="w-16 rounded-xl border border-stone-300 bg-white px-2 py-2.5 text-center text-xs font-bold text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="w-full rounded-xl bg-[#EA580C] py-3 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] disabled:opacity-50 transition"
                  >
                    Seat {walkInSize} {walkInSize === 1 ? 'Guest' : 'Guests'} at {selectedTable.label}
                  </button>
                </form>

                {/* Assign Upcoming Reservation */}
                <div className="space-y-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#18181B]">
                    <CalendarCheck className="h-3.5 w-3.5 text-[#EA580C]" />
                    {t('floor.assignBooking')}
                  </p>
                  {assignableBookings.length === 0 ? (
                    <p className="text-[11px] text-stone-500">
                      No upcoming confirmed bookings in the queue right now.
                    </p>
                  ) : (
                    <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                      {assignableBookings.map((bk) => (
                        <div
                          key={bk.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1">
                              <p className="truncate font-bold text-[#18181B]">{bk.guest_name}</p>
                              {bk.deposit_status === 'paid' && Number(bk.deposit_amount ?? 0) > 0 && (
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-black uppercase text-emerald-800">
                                  {t('pos.depositPaid')}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-stone-500">
                              {bk.time_slot} · {bk.party_size}G · {bk.reference_code}
                              {bk.deposit_status === 'paid' && Number(bk.deposit_amount ?? 0) > 0
                                ? ` · ${formatPrice(Number(bk.deposit_amount), restaurant.currency || 'HUF')}`
                                : ''}
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-1">
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() =>
                                void handleLiveStatusUpdate(selectedTable, 'reserved', {
                                  guestName: bk.guest_name,
                                  bookingId: bk.id,
                                  reservedTime: bk.time_slot,
                                })
                              }
                              className="rounded-lg bg-[#F59E0B]/20 px-2 py-1 text-[10px] font-black text-[#92400E] hover:bg-[#F59E0B]/35"
                            >
                              Hold
                            </button>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() =>
                                void handleLiveStatusUpdate(selectedTable, 'occupied', {
                                  guestName: bk.guest_name,
                                  bookingId: bk.id,
                                  reservedTime: bk.time_slot,
                                  seatedCount: bk.party_size,
                                })
                              }
                              className="rounded-lg bg-[#EA580C] px-2 py-1 text-[10px] font-black text-white hover:bg-[#C2410C]"
                            >
                              Seat
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Table QR Code URL */}
                <div className="rounded-2xl border border-stone-200 bg-white p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-stone-700">
                      <QrCode className="h-3.5 w-3.5 text-[#EA580C]" />
                      Table QR Code Link
                    </span>
                    <Link
                      href={`/r/${restaurant.slug}?table=${encodeURIComponent(selectedTable.label)}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#EA580C] hover:underline"
                    >
                      Open <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F5] px-2.5 py-2">
                    <span className="truncate font-mono text-[10px] text-stone-600">
                      {shareOrigin}/r/{restaurant.slug}?table={encodeURIComponent(selectedTable.label)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyQrUrl(selectedTable)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#18181B] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-stone-800"
                    >
                      {copiedQrId === selectedTable.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Load Default Template Modal */}
      {showTemplatePicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="template-picker-title"
        >
          <div className="w-full max-w-2xl rounded-3xl border border-stone-200 bg-[#FAF8F5] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
              <div>
                <BrushBadge
                  variant="tag"
                  brushClassName="text-[#EA580C]/15"
                  className="px-3 py-0.5"
                  contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
                >
                  1-CLICK FLOOR TEMPLATES
                </BrushBadge>
                <h3
                  id="template-picker-title"
                  className="mt-2 font-display text-xl font-black uppercase text-[#18181B]"
                >
                  Choose a Default Floor Layout
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplatePicker(false)}
                className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-200/70"
                aria-label="Close templates"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {FLOOR_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => void handleApplyTemplate(tpl)}
                  className="group flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4 text-left hover:border-[#EA580C] hover:shadow-md transition"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-display text-base font-black text-[#18181B] group-hover:text-[#EA580C]">
                        {tpl.name}
                      </h4>
                      <span className="rounded-full bg-[#EA580C]/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-[#EA580C]">
                        {tpl.badge}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-stone-600">{tpl.description}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-2.5 text-[11px] font-black uppercase tracking-wider text-[#EA580C]">
                    <span>Apply Layout</span>
                    <span>→</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Takeaway Quick Strip (when open takeaway tickets exist) */}
      {takeawayOrders.length > 0 && (
        <div className="shrink-0 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-white px-4 py-2 shadow-xs">
          <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#EA580C]">
            <ShoppingBag className="h-3.5 w-3.5" />
            Active Takeaway Tickets ({takeawayOrders.length}):
          </span>
          {takeawayOrders.map((ticket) => (
            <button
              key={ticket.id}
              type="button"
              onClick={() =>
                setPosModalTarget({
                  table: null,
                  orderType: 'takeaway',
                  initialOrder: ticket,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-1 text-xs font-bold text-[#18181B] transition hover:border-[#EA580C]"
            >
              <span className="font-mono text-[#EA580C]">{ticket.tracking_code}</span>
              <span>{ticket.guest_name || 'Counter'}</span>
              <span className="font-black">
                {formatPrice(Number(ticket.total || 0), restaurant.currency || 'HUF')}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Interactive Table-Side / Takeaway POS Modal */}
      {posModalTarget && (
        <TablePosModal
          restaurant={restaurant}
          paymentTiming={paymentTiming}
          table={posModalTarget.table}
          orderType={posModalTarget.orderType}
          initialOrder={posModalTarget.initialOrder}
          menuItems={menuItems}
          appUrl={appUrl}
          onOrderChanged={(updatedOrder) => {
            setOpenOrders((prev) => {
              if (!updatedOrder) {
                const targetId = posModalTarget.initialOrder?.id;
                return targetId ? prev.filter((o) => o.id !== targetId) : prev;
              }
              const exists = prev.some((o) => o.id === updatedOrder.id);
              const next = exists
                ? prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
                : [...prev, updatedOrder];
              return next;
            });
            setPosModalTarget((prev) =>
              prev ? { ...prev, initialOrder: updatedOrder } : null
            );
            if (
              updatedOrder &&
              (updatedOrder.status === 'paid' || updatedOrder.kitchen_stage !== 'received')
            ) {
              void fetch(
                `/api/staff/orders?restaurantSlug=${encodeURIComponent(restaurant.slug)}&includeMenu=true`,
                { cache: 'no-store' }
              )
                .then((res) => (res.ok ? res.json() : null))
                .then((json: { menuItems?: MenuItem[] } | null) => {
                  if (Array.isArray(json?.menuItems)) {
                    setMenuItems(json.menuItems);
                  }
                })
                .catch(() => undefined);
            }
          }}
          onTableStatusChanged={(tableId, nextStatus) => {
            setTables((prev) =>
              prev.map((t) =>
                t.id === tableId
                  ? {
                      ...t,
                      status: nextStatus,
                      seated_count:
                        nextStatus === 'available' || nextStatus === 'cleaning'
                          ? 0
                          : t.seated_count && t.seated_count > 0
                            ? t.seated_count
                            : 1,
                    }
                  : t
              )
            );
          }}
          onClose={() => setPosModalTarget(null)}
        />
      )}

      {showZReportModal && (
        <ZReportModal
          restaurant={restaurant}
          onClose={() => setShowZReportModal(false)}
          onSaved={(rep) => {
            setToast({
              type: 'success',
              text: `Z-Report saved for ${rep.report_date} (Gross sales: ${formatPrice(rep.total_gross_sales, restaurant.currency || 'HUF')})`,
            });
          }}
        />
      )}
      {upgradeFeature && (
        <UpgradeModal
          feature={upgradeFeature}
          currentPlan={currentPlan}
          restaurantName={restaurant.name}
          onClose={() => setUpgradeFeature(null)}
        />
      )}
    </div>
  );
}
