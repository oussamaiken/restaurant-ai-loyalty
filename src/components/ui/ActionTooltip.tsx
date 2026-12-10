'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '@/lib/i18n';

const subscribeNoop = () => () => {};
const getIsClient = () => true;
const getIsServer = () => false;

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

interface ActionTooltipProps {
  text: string;
  shortcut?: string;
  children: ReactNode;
  placement?: TooltipPlacement;
  className?: string;
  delayMs?: number;
  disabled?: boolean;
}

interface ComputedCoords {
  top: number;
  left: number;
  resolvedPlacement: TooltipPlacement;
  arrowLeftPx?: number;
  arrowTopPx?: number;
}

const GAP_PX = 8;
const EDGE_MARGIN_PX = 10;

export function ActionTooltip({
  text,
  shortcut,
  children,
  placement = 'top',
  className = '',
  delayMs = 3000,
  disabled = false,
}: ActionTooltipProps) {
  const { translateTooltip } = useLanguage();
  const displayText = translateTooltip(text);
  const tooltipId = useId();
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const pointerDownRef = useRef(false);

  const mounted = useSyncExternalStore(subscribeNoop, getIsClient, getIsServer);
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<ComputedCoords | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const showWithDelay = useCallback(() => {
    if (disabled || !text.trim()) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      setVisible(true);
    }, delayMs);
  }, [clearTimer, delayMs, disabled, text]);

  const showImmediate = useCallback(() => {
    if (disabled || !text.trim()) return;
    if (pointerDownRef.current) {
      pointerDownRef.current = false;
      return;
    }
    clearTimer();
    setVisible(true);
  }, [clearTimer, disabled, text]);

  const hideNow = useCallback(() => {
    clearTimer();
    setVisible(false);
    setCoords(null);
  }, [clearTimer]);

  const handlePointerDown = useCallback(() => {
    pointerDownRef.current = true;
    hideNow();
  }, [hideNow]);

  const handleClick = useCallback(() => {
    pointerDownRef.current = false;
    hideNow();
  }, [hideNow]);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const tipEl = tooltipRef.current;
    if (!triggerEl || !tipEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let resolved: TooltipPlacement = placement;

    if (placement === 'top' && triggerRect.top < tipRect.height + GAP_PX + EDGE_MARGIN_PX) {
      if (vh - triggerRect.bottom >= tipRect.height + GAP_PX + EDGE_MARGIN_PX) {
        resolved = 'bottom';
      }
    } else if (
      placement === 'bottom' &&
      vh - triggerRect.bottom < tipRect.height + GAP_PX + EDGE_MARGIN_PX
    ) {
      if (triggerRect.top >= tipRect.height + GAP_PX + EDGE_MARGIN_PX) {
        resolved = 'top';
      }
    } else if (placement === 'left' && triggerRect.left < tipRect.width + GAP_PX + EDGE_MARGIN_PX) {
      resolved = 'right';
    } else if (
      placement === 'right' &&
      vw - triggerRect.right < tipRect.width + GAP_PX + EDGE_MARGIN_PX
    ) {
      resolved = 'left';
    }

    const triggerCenterX = triggerRect.left + triggerRect.width / 2;
    const triggerCenterY = triggerRect.top + triggerRect.height / 2;

    if (resolved === 'top' || resolved === 'bottom') {
      const rawLeft = triggerCenterX - tipRect.width / 2;
      const clampedLeft = Math.min(
        Math.max(rawLeft, EDGE_MARGIN_PX),
        Math.max(EDGE_MARGIN_PX, vw - tipRect.width - EDGE_MARGIN_PX)
      );
      const top =
        resolved === 'top'
          ? Math.max(EDGE_MARGIN_PX, triggerRect.top - tipRect.height - GAP_PX)
          : Math.min(vh - tipRect.height - EDGE_MARGIN_PX, triggerRect.bottom + GAP_PX);

      const arrowLeftPx = Math.min(
        Math.max(triggerCenterX - clampedLeft, 12),
        Math.max(12, tipRect.width - 12)
      );

      setCoords({
        top,
        left: clampedLeft,
        resolvedPlacement: resolved,
        arrowLeftPx,
      });
      return;
    }

    const rawTop = triggerCenterY - tipRect.height / 2;
    const clampedTop = Math.min(
      Math.max(rawTop, EDGE_MARGIN_PX),
      Math.max(EDGE_MARGIN_PX, vh - tipRect.height - EDGE_MARGIN_PX)
    );
    const left =
      resolved === 'left'
        ? Math.max(EDGE_MARGIN_PX, triggerRect.left - tipRect.width - GAP_PX)
        : Math.min(vw - tipRect.width - EDGE_MARGIN_PX, triggerRect.right + GAP_PX);

    const arrowTopPx = Math.min(
      Math.max(triggerCenterY - clampedTop, 10),
      Math.max(10, tipRect.height - 10)
    );

    setCoords({
      top: clampedTop,
      left,
      resolvedPlacement: resolved,
      arrowTopPx,
    });
  }, [placement]);

  useLayoutEffect(() => {
    if (!visible) return;
    const raf = window.requestAnimationFrame(() => updatePosition());
    return () => window.cancelAnimationFrame(raf);
  }, [visible, text, shortcut, updatePosition]);

  useEffect(() => {
    if (!visible) return;
    const handleDismiss = () => hideNow();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hideNow();
    };
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('keydown', handleKey);
    };
  }, [visible, hideNow, updatePosition]);

  const activePlacement = coords?.resolvedPlacement ?? placement;

  return (
    <>
      <span
        ref={triggerRef}
        aria-describedby={visible ? tooltipId : undefined}
        onMouseEnter={showWithDelay}
        onMouseLeave={hideNow}
        onFocus={showImmediate}
        onBlur={hideNow}
        onPointerDown={handlePointerDown}
        onClick={handleClick}
        className={className ? `inline-flex ${className}` : 'inline-flex'}
      >
        {children}
      </span>

      {mounted &&
        visible &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              visibility: coords ? 'visible' : 'hidden',
            }}
            className="pointer-events-none z-[9999] max-w-[260px] rounded-xl border border-[#EA580C]/70 bg-[#18181B] px-3 py-2 text-[11px] font-medium leading-snug text-white shadow-xl"
          >
            <div className="flex items-start gap-2">
              <span>{displayText}</span>
              {shortcut && (
                <kbd className="shrink-0 rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F59E0B]">
                  {shortcut}
                </kbd>
              )}
            </div>

            {coords && activePlacement === 'top' && (
              <span
                style={{ left: `${coords.arrowLeftPx ?? 16}px` }}
                className="absolute -bottom-[5px] h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b border-r border-[#EA580C]/70 bg-[#18181B]"
              />
            )}
            {coords && activePlacement === 'bottom' && (
              <span
                style={{ left: `${coords.arrowLeftPx ?? 16}px` }}
                className="absolute -top-[5px] h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-l border-t border-[#EA580C]/70 bg-[#18181B]"
              />
            )}
            {coords && activePlacement === 'left' && (
              <span
                style={{ top: `${coords.arrowTopPx ?? 14}px` }}
                className="absolute -right-[5px] h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-r border-t border-[#EA580C]/70 bg-[#18181B]"
              />
            )}
            {coords && activePlacement === 'right' && (
              <span
                style={{ top: `${coords.arrowTopPx ?? 14}px` }}
                className="absolute -left-[5px] h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-b border-l border-[#EA580C]/70 bg-[#18181B]"
              />
            )}
          </div>,
          document.body
        )}
    </>
  );
}
