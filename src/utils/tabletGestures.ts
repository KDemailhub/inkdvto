export type Handedness = 'right' | 'left';
export type DrawerSide = 'left' | 'right';

export interface TapRecord {
  x: number;
  y: number;
  time: number;
}

/**
 * Clamps the center of the Radial Quick-Tool Menu inside the viewport
 * so all 6 circular radial buttons remain fully reachable inside tablet bezels.
 */
export function clampRadialMenuPosition(
  x: number,
  y: number,
  viewportW: number,
  viewportH: number,
  margin = 128
): { x: number; y: number } {
  const safeMarginX = Math.min(margin, viewportW * 0.45);
  const safeMarginY = Math.min(margin, viewportH * 0.45);
  return {
    x: Math.max(safeMarginX, Math.min(viewportW - safeMarginX, x)),
    y: Math.max(safeMarginY, Math.min(viewportH - safeMarginY, y)),
  };
}

/**
 * Classifies a completed multi-finger touch gesture into Undo (2-finger tap),
 * Redo (3-finger tap), or none (if held too long or moved like a pinch-zoom).
 */
export function classifyMultiTouchTap(
  maxPointers: number,
  durationMs: number,
  maxTravelPx: number
): 'undo' | 'redo' | 'none' {
  if (maxPointers === 2 && durationMs <= 260 && maxTravelPx <= 16) {
    return 'undo';
  }
  if (maxPointers >= 3 && durationMs <= 300 && maxTravelPx <= 20) {
    return 'redo';
  }
  return 'none';
}

/**
 * Detects whether two consecutive single-pointer stationary taps qualify as a
 * Double-Tap (used to reset zoom and fit the clinical photo to screen).
 */
export function isDoubleTap(
  prevTap: TapRecord | null,
  currentTap: TapRecord,
  maxDelayMs = 290,
  maxDistPx = 28
): boolean {
  if (!prevTap) return false;
  const dt = currentTap.time - prevTap.time;
  if (dt <= 0 || dt > maxDelayMs) return false;
  const dist = Math.hypot(currentTap.x - prevTap.x, currentTap.y - prevTap.y);
  return dist <= maxDistPx;
}

/**
 * Detects an inward bezel swipe to open the slide-over glass inspector drawer.
 */
export function detectEdgeSwipeOpen(
  startX: number,
  currentX: number,
  viewportW: number,
  drawerSide: DrawerSide,
  edgeZonePx = 36,
  thresholdPx = 38
): boolean {
  if (drawerSide === 'right') {
    const startedAtEdge = startX >= viewportW - edgeZonePx;
    return startedAtEdge && startX - currentX >= thresholdPx;
  }
  const startedAtEdge = startX <= edgeZonePx;
  return startedAtEdge && currentX - startX >= thresholdPx;
}

/**
 * Detects an outward swipe on the open drawer to dismiss it cleanly.
 */
export function detectEdgeSwipeClose(
  startX: number,
  currentX: number,
  drawerSide: DrawerSide,
  thresholdPx = 48
): boolean {
  if (drawerSide === 'right') {
    return currentX - startX >= thresholdPx;
  }
  return startX - currentX >= thresholdPx;
}
