export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface Rect2D {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Size2D {
  width: number;
  height: number;
}

export interface TooltipPositionResult {
  x: number;
  y: number;
  placement: TooltipPlacement;
  /** Signed pixel offset from tooltip center so caret stays locked to anchor center even when clamped near bezel */
  arrowOffsetPx: number;
}

export interface TooltipGroupTimingState {
  activeId: string | null;
  lastClosedAt: number;
}

export interface TooltipTimingConfig {
  openDelayMs: number;
  warmupWindowMs: number;
  longPressMs: number;
}

export const DEFAULT_TOOLTIP_TIMING: TooltipTimingConfig = {
  openDelayMs: 240,
  warmupWindowMs: 480,
  longPressMs: 420,
};

export interface ClinicalTooltipCopy {
  title: string;
  shortcut?: string;
  hint?: string;
}

/**
 * Computes viewport-clamped floating tooltip coordinates with automatic opposite-side flip
 * near screen bezels and accurate caret arrow tracking.
 */
export function computeTooltipPosition(
  anchor: Rect2D,
  tooltip: Size2D,
  viewport: Size2D,
  preferred: TooltipPlacement = 'top',
  gapPx = 10,
  marginPx = 10
): TooltipPositionResult {
  const anchorCx = anchor.left + anchor.width / 2;
  const anchorCy = anchor.top + anchor.height / 2;
  const anchorRight = anchor.left + anchor.width;
  const anchorBottom = anchor.top + anchor.height;

  const spaceTop = anchor.top - marginPx;
  const spaceBottom = viewport.height - anchorBottom - marginPx;
  const spaceLeft = anchor.left - marginPx;
  const spaceRight = viewport.width - anchorRight - marginPx;

  let placement: TooltipPlacement = preferred;
  const neededH = tooltip.height + gapPx;
  const neededW = tooltip.width + gapPx;

  if (preferred === 'top' && spaceTop < neededH && spaceBottom > spaceTop) {
    placement = 'bottom';
  } else if (preferred === 'bottom' && spaceBottom < neededH && spaceTop > spaceBottom) {
    placement = 'top';
  } else if (preferred === 'left' && spaceLeft < neededW && spaceRight > spaceLeft) {
    placement = 'right';
  } else if (preferred === 'right' && spaceRight < neededW && spaceLeft > spaceRight) {
    placement = 'left';
  }

  let x = 0;
  let y = 0;
  let arrowOffsetPx = 0;

  const maxX = Math.max(marginPx, viewport.width - tooltip.width - marginPx);
  const maxY = Math.max(marginPx, viewport.height - tooltip.height - marginPx);

  if (placement === 'top' || placement === 'bottom') {
    const idealX = anchorCx - tooltip.width / 2;
    x = Math.max(marginPx, Math.min(maxX, idealX));
    y =
      placement === 'top'
        ? Math.max(marginPx, anchor.top - tooltip.height - gapPx)
        : Math.min(maxY, anchorBottom + gapPx);

    const tooltipCx = x + tooltip.width / 2;
    const maxArrow = Math.max(0, tooltip.width / 2 - 14);
    arrowOffsetPx = Math.max(-maxArrow, Math.min(maxArrow, anchorCx - tooltipCx));
  } else {
    const idealY = anchorCy - tooltip.height / 2;
    y = Math.max(marginPx, Math.min(maxY, idealY));
    x =
      placement === 'left'
        ? Math.max(marginPx, anchor.left - tooltip.width - gapPx)
        : Math.min(maxX, anchorRight + gapPx);

    const tooltipCy = y + tooltip.height / 2;
    const maxArrow = Math.max(0, tooltip.height / 2 - 12);
    arrowOffsetPx = Math.max(-maxArrow, Math.min(maxArrow, anchorCy - tooltipCy));
  }

  return {
    x: Math.round(x),
    y: Math.round(y),
    placement,
    arrowOffsetPx: Math.round(arrowOffsetPx),
  };
}

/**
 * Group glide warm-up timing:
 * - Cold start waits `openDelayMs` so passing cursor sweeps never flash visual noise.
 * - While another tooltip is open OR within `warmupWindowMs` of closing, returns `0ms`
 *   so gliding across clinical HUD icons transitions immediately.
 */
export function resolveTooltipWarmupDelay(
  state: TooltipGroupTimingState,
  nowMs: number,
  config: TooltipTimingConfig = DEFAULT_TOOLTIP_TIMING
): number {
  if (state.activeId !== null) return 0;
  if (state.lastClosedAt > 0 && nowMs - state.lastClosedAt <= config.warmupWindowMs) {
    return 0;
  }
  return config.openDelayMs;
}

/**
 * Determines whether technical tooltips should be suppressed.
 * Auto-hides technical tooltips during Patient Consultation Mode unless explicitly opted in.
 */
export function shouldSuppressTooltip(opts: {
  disabled?: boolean;
  patientMode?: boolean;
  allowInPatientMode?: boolean;
}): boolean {
  if (opts.disabled) return true;
  if (opts.patientMode && !opts.allowInPatientMode) return true;
  return false;
}

/**
 * Parses legacy clinical button titles (e.g. "Move & Rotate (V) — Drag teeth")
 * into structured Title + Shortcut Keycap + Clinical Hint for crisp chairside readability.
 */
export function parseClinicalTooltipCopy(
  rawTitle: string,
  fallbackLabel?: string
): ClinicalTooltipCopy {
  let working = (rawTitle || fallbackLabel || '').trim();
  if (!working) return { title: '' };

  let shortcut: string | undefined;

  // Match "(Shortcut: X)" or "(Shortcuts: X)"
  const explicitShortcut = working.match(/\((?:Shortcut|Shortcuts):\s*([^)]+)\)/i);
  if (explicitShortcut) {
    shortcut = explicitShortcut[1].trim();
    working = working.replace(explicitShortcut[0], '').trim();
  } else {
    // Match trailing or inline compact keycap like "(Ctrl+Z)", "(Ctrl+Shift+Z)", "(V)", "(B)", "(Space)", "(0)", "(I)"
    const parenShortcut = working.match(
      /\(((?:Ctrl|Cmd|Alt|Shift|Space|Esc|Enter|Tab|[A-Z0-9])(?:\s*[+\-/]\s*(?:Ctrl|Cmd|Alt|Shift|Space|Esc|Enter|Tab|[A-Z0-9]))*)\)/
    );
    if (parenShortcut && parenShortcut[1].length <= 16) {
      shortcut = parenShortcut[1].trim();
      working = working.replace(parenShortcut[0], '').trim();
    }
  }

  // Split title and clinical hint on em-dash (" — "), middle-dot (" · "), or " - "
  const splitMatch = working.match(/^(.+?)\s*(?:—|·|\s-\s)\s*(.+)$/);
  if (splitMatch) {
    return {
      title: splitMatch[1].trim(),
      shortcut,
      hint: splitMatch[2].trim(),
    };
  }

  // If fallbackLabel is shorter and distinct from working, treat fallbackLabel as title and working as hint
  if (
    fallbackLabel &&
    fallbackLabel.trim().length > 0 &&
    fallbackLabel.trim().toLowerCase() !== working.toLowerCase() &&
    working.length > fallbackLabel.trim().length + 8
  ) {
    return {
      title: fallbackLabel.trim(),
      shortcut,
      hint: working,
    };
  }

  return {
    title: working,
    shortcut,
  };
}
