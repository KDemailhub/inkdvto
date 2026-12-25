import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  DEFAULT_TOOLTIP_TIMING,
  TooltipPlacement,
  TooltipPositionResult,
  computeTooltipPosition,
  parseClinicalTooltipCopy,
  resolveTooltipWarmupDelay,
  shouldSuppressTooltip,
} from '../utils/tooltipEngine';

interface TooltipGroupContextValue {
  patientMode: boolean;
  activeId: string | null;
  getOpenDelayMs: (id: string) => number;
  notifyOpen: (id: string) => boolean;
  notifyClose: (id: string) => void;
  closeAllVersion: number;
}

const TooltipGroupContext = createContext<TooltipGroupContextValue | null>(null);

export interface ClinicalTooltipProviderProps {
  patientMode?: boolean;
  children: React.ReactNode;
}

/**
 * Coordinates smooth group glide warm-up across all clinical icon buttons
 * and automatically suppresses technical tooltips during Patient Consultation Mode.
 */
export const ClinicalTooltipProvider: React.FC<ClinicalTooltipProviderProps> = ({
  patientMode = false,
  children,
}) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [closeAllVersion, setCloseAllVersion] = useState(0);
  const activeIdRef = useRef<string | null>(null);
  const lastClosedAtRef = useRef<number>(0);

  useEffect(() => {
    if (patientMode) {
      activeIdRef.current = null;
      lastClosedAtRef.current = 0;
      setActiveId(null);
      setCloseAllVersion((v) => v + 1);
    }
  }, [patientMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeIdRef.current !== null) {
        activeIdRef.current = null;
        setActiveId(null);
        setCloseAllVersion((v) => v + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const getOpenDelayMs = useCallback((id: string) => {
    if (activeIdRef.current === id) return 0;
    return resolveTooltipWarmupDelay(
      { activeId: activeIdRef.current, lastClosedAt: lastClosedAtRef.current },
      Date.now(),
      DEFAULT_TOOLTIP_TIMING
    );
  }, []);

  const notifyOpen = useCallback((id: string): boolean => {
    const now = Date.now();
    const wasWarm =
      (activeIdRef.current !== null && activeIdRef.current !== id) ||
      (lastClosedAtRef.current > 0 &&
        now - lastClosedAtRef.current <= DEFAULT_TOOLTIP_TIMING.warmupWindowMs);
    activeIdRef.current = id;
    setActiveId(id);
    return wasWarm;
  }, []);

  const notifyClose = useCallback((id: string) => {
    if (activeIdRef.current === id) {
      activeIdRef.current = null;
      lastClosedAtRef.current = Date.now();
      setActiveId(null);
    }
  }, []);

  const value = useMemo<TooltipGroupContextValue>(
    () => ({
      patientMode,
      activeId,
      getOpenDelayMs,
      notifyOpen,
      notifyClose,
      closeAllVersion,
    }),
    [patientMode, activeId, getOpenDelayMs, notifyOpen, notifyClose, closeAllVersion]
  );

  return (
    <TooltipGroupContext.Provider value={value}>
      {children}
    </TooltipGroupContext.Provider>
  );
};

export interface ClinicalTooltipProps {
  /** Primary action label (e.g. "Move & Rotate"). If omitted, parsed from `rawTitle`. */
  label?: string;
  /** Optional keyboard shortcut keycap (e.g. "Ctrl+Z", "B", "P"). */
  shortcut?: string;
  /** Concise chairside clinical hint shown below the title. */
  hint?: string;
  /** Optional legacy title string auto-parsed into Title + Shortcut + Hint. */
  rawTitle?: string;
  /** Preferred side relative to anchor; auto-flips near viewport bezels. */
  placement?: TooltipPlacement;
  /** Accent tint for the subtle top/badge highlight. */
  accent?: 'sky' | 'emerald' | 'amber' | 'violet' | 'rose';
  /** Disables tooltip completely. */
  disabled?: boolean;
  /** Opt-in to remain visible even during Patient Consultation Mode. */
  allowInPatientMode?: boolean;
  /** Adds subtle clinical icon hover/press micro-interaction styling to child button. */
  enhanceIconMotion?: boolean;
  children: React.ReactElement<any>;
}

function assignRef<T>(ref: React.Ref<T> | undefined, value: T | null) {
  if (!ref) return;
  if (typeof ref === 'function') {
    ref(value);
  } else {
    try {
      (ref as React.MutableRefObject<T | null>).current = value;
    } catch {
      // ignore readonly refs
    }
  }
}

export const ClinicalTooltip: React.FC<ClinicalTooltipProps> = ({
  label,
  shortcut,
  hint,
  rawTitle,
  placement = 'top',
  accent = 'sky',
  disabled = false,
  allowInPatientMode = false,
  enhanceIconMotion = true,
  children,
}) => {
  const ctx = useContext(TooltipGroupContext);
  const tooltipId = useId();
  const anchorRef = useRef<HTMLElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);

  const openTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchAutoHideRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef(false);

  const [open, setOpen] = useState(false);
  const [wasWarm, setWasWarm] = useState(false);
  const [pos, setPos] = useState<TooltipPositionResult | null>(null);

  const suppressed = shouldSuppressTooltip({
    disabled,
    patientMode: ctx?.patientMode ?? false,
    allowInPatientMode,
  });

  const resolvedCopy = useMemo(() => {
    if (label) {
      return {
        title: label,
        shortcut,
        hint,
      };
    }
    const parsed = parseClinicalTooltipCopy(rawTitle || '', label);
    return {
      title: parsed.title,
      shortcut: shortcut ?? parsed.shortcut,
      hint: hint ?? parsed.hint,
    };
  }, [label, shortcut, hint, rawTitle]);

  const clearAllTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (touchAutoHideRef.current !== null) {
      window.clearTimeout(touchAutoHideRef.current);
      touchAutoHideRef.current = null;
    }
  }, []);

  const openRef = useRef(false);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  const hideNow = useCallback(() => {
    clearAllTimers();
    if (openRef.current) {
      openRef.current = false;
      ctxRef.current?.notifyClose(tooltipId);
    }
    setOpen(false);
  }, [clearAllTimers, tooltipId]);

  const showNow = useCallback(() => {
    if (suppressed || !resolvedCopy.title) return;
    const warm = ctxRef.current ? ctxRef.current.notifyOpen(tooltipId) : false;
    openRef.current = true;
    setWasWarm(warm);
    setOpen(true);
  }, [suppressed, resolvedCopy.title, tooltipId]);

  const scheduleHoverOpen = useCallback(() => {
    if (suppressed || !resolvedCopy.title) return;
    clearAllTimers();
    const delay = ctxRef.current
      ? ctxRef.current.getOpenDelayMs(tooltipId)
      : DEFAULT_TOOLTIP_TIMING.openDelayMs;
    if (delay <= 0) {
      showNow();
    } else {
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        showNow();
      }, delay);
    }
  }, [suppressed, resolvedCopy.title, clearAllTimers, tooltipId, showNow]);

  // Dismiss immediately if another tooltip takes focus in the group or Escape/PatientMode fires
  useEffect(() => {
    if (open && ctx && ctx.activeId !== tooltipId) {
      openRef.current = false;
      setOpen(false);
    }
  }, [open, ctx, tooltipId]);

  useEffect(() => {
    if (suppressed && open) {
      hideNow();
    }
  }, [suppressed, open, hideNow]);

  const closeAllVersion = ctx?.closeAllVersion ?? 0;
  useEffect(() => {
    if (closeAllVersion > 0) {
      hideNow();
    }
  }, [closeAllVersion, hideNow]);

  useEffect(() => {
    return () => {
      clearAllTimers();
      ctxRef.current?.notifyClose(tooltipId);
    };
  }, [clearAllTimers, tooltipId]);

  const recomputePosition = useCallback(() => {
    const anchor = anchorRef.current;
    const bubble = bubbleRef.current;
    if (!anchor || !bubble) return;

    const rect = anchor.getBoundingClientRect();
    const bRect = bubble.getBoundingClientRect();
    const next = computeTooltipPosition(
      {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      },
      {
        width: Math.max(80, bRect.width || bubble.offsetWidth || 180),
        height: Math.max(30, bRect.height || bubble.offsetHeight || 44),
      },
      {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      placement,
      10,
      10
    );
    setPos(next);
  }, [placement]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    recomputePosition();
    const onReflow = () => recomputePosition();
    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onReflow, true);
    return () => {
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow, true);
    };
  }, [open, recomputePosition, resolvedCopy.title, resolvedCopy.hint, resolvedCopy.shortcut]);

  const childProps = children.props || {};
  const existingClassName: string = childProps.className || '';
  const mergedClassName = enhanceIconMotion
    ? `${existingClassName} clinical-icon-btn`.trim()
    : existingClassName;

  const existingRef =
    childProps.ref ?? (children as unknown as { ref?: React.Ref<HTMLElement> }).ref;

  const cloned = React.cloneElement(children, {
    ref: (node: HTMLElement | null) => {
      anchorRef.current = node;
      assignRef(existingRef, node);
    },
    title: undefined,
    className: mergedClassName,
    'aria-describedby': open && !suppressed ? tooltipId : childProps['aria-describedby'],
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
      childProps.onPointerEnter?.(e);
      if (e.pointerType !== 'touch') {
        scheduleHoverOpen();
      }
    },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
      childProps.onPointerLeave?.(e);
      if (e.pointerType !== 'touch') {
        hideNow();
      }
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      childProps.onPointerDown?.(e);
      if (e.pointerType === 'touch' && !suppressed && resolvedCopy.title) {
        suppressNextClickRef.current = false;
        touchStartRef.current = { x: e.clientX, y: e.clientY };
        clearAllTimers();
        longPressTimerRef.current = window.setTimeout(() => {
          longPressTimerRef.current = null;
          suppressNextClickRef.current = true;
          showNow();
        }, DEFAULT_TOOLTIP_TIMING.longPressMs);
      } else if (e.pointerType !== 'touch') {
        // Hide cleanly on mouse click so tooltip never lingers over opened drawer/menu
        hideNow();
      }
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      childProps.onPointerMove?.(e);
      if (e.pointerType === 'touch' && touchStartRef.current && longPressTimerRef.current !== null) {
        const dist = Math.hypot(
          e.clientX - touchStartRef.current.x,
          e.clientY - touchStartRef.current.y
        );
        if (dist > 8) {
          window.clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
          touchStartRef.current = null;
        }
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      childProps.onPointerUp?.(e);
      if (e.pointerType === 'touch') {
        touchStartRef.current = null;
        if (longPressTimerRef.current !== null) {
          window.clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
        if (suppressNextClickRef.current) {
          // Keep visible briefly after releasing touch long-press so clinician can read comfortably
          touchAutoHideRef.current = window.setTimeout(() => {
            touchAutoHideRef.current = null;
            hideNow();
          }, 1800);
        }
      }
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
      childProps.onPointerCancel?.(e);
      touchStartRef.current = null;
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    },
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      if (suppressNextClickRef.current) {
        e.preventDefault();
        e.stopPropagation();
        suppressNextClickRef.current = false;
        return;
      }
      hideNow();
      childProps.onClick?.(e);
    },
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      childProps.onFocus?.(e);
      if (e.currentTarget.matches(':focus-visible')) {
        showNow();
      }
    },
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      childProps.onBlur?.(e);
      hideNow();
    },
  });

  const activePlacement = pos?.placement ?? placement;
  const animClass =
    activePlacement === 'top'
      ? 'animate-tooltip-top'
      : activePlacement === 'bottom'
      ? 'animate-tooltip-bottom'
      : activePlacement === 'left'
      ? 'animate-tooltip-left'
      : 'animate-tooltip-right';

  const keycapAccent =
    accent === 'emerald'
      ? 'text-emerald-300 border-emerald-400/35 bg-emerald-950/60'
      : accent === 'amber'
      ? 'text-amber-300 border-amber-400/35 bg-amber-950/60'
      : accent === 'violet'
      ? 'text-violet-300 border-violet-400/35 bg-violet-950/60'
      : accent === 'rose'
      ? 'text-rose-300 border-rose-400/35 bg-rose-950/60'
      : 'text-sky-300 border-sky-400/35 bg-sky-950/60';

  const caretPositionStyle: React.CSSProperties =
    activePlacement === 'top'
      ? {
          bottom: -5,
          left: `calc(50% + ${pos?.arrowOffsetPx ?? 0}px)`,
          transform: 'translateX(-50%) rotate(45deg)',
          borderRight: '1px solid rgba(125, 211, 252, 0.22)',
          borderBottom: '1px solid rgba(125, 211, 252, 0.22)',
        }
      : activePlacement === 'bottom'
      ? {
          top: -5,
          left: `calc(50% + ${pos?.arrowOffsetPx ?? 0}px)`,
          transform: 'translateX(-50%) rotate(45deg)',
          borderLeft: '1px solid rgba(125, 211, 252, 0.22)',
          borderTop: '1px solid rgba(125, 211, 252, 0.22)',
        }
      : activePlacement === 'left'
      ? {
          right: -5,
          top: `calc(50% + ${pos?.arrowOffsetPx ?? 0}px)`,
          transform: 'translateY(-50%) rotate(45deg)',
          borderRight: '1px solid rgba(125, 211, 252, 0.22)',
          borderTop: '1px solid rgba(125, 211, 252, 0.22)',
        }
      : {
          left: -5,
          top: `calc(50% + ${pos?.arrowOffsetPx ?? 0}px)`,
          transform: 'translateY(-50%) rotate(45deg)',
          borderLeft: '1px solid rgba(125, 211, 252, 0.22)',
          borderBottom: '1px solid rgba(125, 211, 252, 0.22)',
        };

  return (
    <>
      {cloned}
      {open &&
        !suppressed &&
        resolvedCopy.title &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={bubbleRef}
            id={tooltipId}
            role="tooltip"
            data-testid="clinical-tooltip"
            data-placement={activePlacement}
            data-warm={wasWarm ? '1' : '0'}
            style={{
              position: 'fixed',
              left: pos ? `${pos.x}px` : '-9999px',
              top: pos ? `${pos.y}px` : '-9999px',
              visibility: pos ? 'visible' : 'hidden',
              zIndex: 120,
              pointerEvents: 'none',
            }}
            className={`max-w-[252px] px-2.5 py-2 rounded-xl clinical-tooltip-surface select-none ${
              pos ? animClass : ''
            } ${wasWarm ? 'animate-tooltip-warm' : ''}`}
          >
            <div className="flex items-center justify-between gap-2.5">
              <span className="text-[12.5px] font-semibold leading-tight text-slate-50 tracking-[-0.01em]">
                {resolvedCopy.title}
              </span>
              {resolvedCopy.shortcut && (
                <kbd
                  className={`shrink-0 px-1.5 py-0.5 rounded-md border font-mono text-[10.5px] font-semibold leading-none tracking-tight ${keycapAccent}`}
                >
                  {resolvedCopy.shortcut}
                </kbd>
              )}
            </div>
            {resolvedCopy.hint && (
              <p className="mt-1 text-[11.5px] leading-snug text-slate-200/95 font-normal">
                {resolvedCopy.hint}
              </p>
            )}
            <span
              aria-hidden="true"
              style={caretPositionStyle}
              className="absolute w-2.5 h-2.5 bg-slate-900"
            />
          </div>,
          document.body
        )}
    </>
  );
};
