import { Point2D, PX_PER_MM, ToothStickerState } from './orthoMath';

export type DeviceFormFactor = 'mobile' | 'tablet' | 'desktop';
export type InputMode = 'auto' | 'stylus_only';
export type PointerAction = 'draw' | 'pan' | 'ignore';

/**
 * Classifies viewport width into ergonomic form factors so mobile, tablet,
 * and laptop each get native-feeling chrome without canvas collisions.
 */
export function getFormFactor(viewportWidth: number): DeviceFormFactor {
  if (viewportWidth < 768) return 'mobile';
  if (viewportWidth < 1024) return 'tablet';
  return 'desktop';
}

/**
 * Computes the next pan offset so zooming (wheel or pinch) stays anchored
 * under the clinician's cursor or pinch midpoint rather than drifting off-target.
 */
export function computeZoomTowardPoint(
  currentZoom: number,
  nextZoom: number,
  currentPan: { x: number; y: number },
  anchorScreenPt: { x: number; y: number },
  canvasW: number,
  canvasH: number
): { x: number; y: number } {
  const safeCurrent = Math.max(0.01, currentZoom);
  const safeNext = Math.max(0.01, nextZoom);
  const halfW = canvasW / 2;
  const halfH = canvasH / 2;

  // World coordinate currently under anchorScreenPt
  const worldX = (anchorScreenPt.x - halfW - currentPan.x) / safeCurrent + halfW;
  const worldY = (anchorScreenPt.y - halfH - currentPan.y) / safeCurrent + halfH;

  // Solve for pan such that the same world coordinate stays at anchorScreenPt at nextZoom
  const panX = anchorScreenPt.x - halfW - (worldX - halfW) * safeNext;
  const panY = anchorScreenPt.y - halfH - (worldY - halfH) * safeNext;

  return {
    x: Number(panX.toFixed(2)),
    y: Number(panY.toFixed(2)),
  };
}

/**
 * Clamps canvas pan offset to safe viewport bounds for a given zoom level.
 * At or below 100% zoom, smoothly centers the clinical photo at (0, 0) so zooming out
 * never leaves the image stranded off-center or glitchy.
 */
export function clampPanForZoom(
  zoom: number,
  pan: { x: number; y: number },
  canvasW: number,
  canvasH: number
): { x: number; y: number } {
  const maxPanX = Math.max(
    canvasW * 0.22,
    (canvasW * Math.max(0, zoom - 1)) / 2 + canvasW * 0.15
  );
  const maxPanY = Math.max(
    canvasH * 0.22,
    (canvasH * Math.max(0, zoom - 1)) / 2 + canvasH * 0.15
  );
  return {
    x: Number(Math.max(-maxPanX, Math.min(maxPanX, pan.x)).toFixed(2)),
    y: Number(Math.max(-maxPanY, Math.min(maxPanY, pan.y)).toFixed(2)),
  };
}

/**
 * Reconciles pan offset whenever zoom changes (via slider, +/- buttons, wheel, or pinch)
 * so zooming in/out scales pan smoothly around the anchor point and cleanly recenters at <= 100%.
 */
export function reconcilePanForZoom(
  currentZoom: number,
  nextZoom: number,
  currentPan: { x: number; y: number },
  canvasW: number,
  canvasH: number,
  anchorScreenPt?: { x: number; y: number }
): { x: number; y: number } {
  if (nextZoom <= 1.01) {
    return { x: 0, y: 0 };
  }
  const anchor = anchorScreenPt ?? { x: canvasW / 2, y: canvasH / 2 };
  const rawPan = computeZoomTowardPoint(
    currentZoom,
    nextZoom,
    currentPan,
    anchor,
    canvasW,
    canvasH
  );
  return clampPanForZoom(nextZoom, rawPan, canvasW, canvasH);
}

/**
 * Determines how a single-pointer canvas touch should behave across mouse,
 * finger touch, and active stylus (Apple Pencil / S-Pen).
 *
 * - 'mouse' and 'pen' always execute the active clinical tool ('draw').
 * - When strict stylus lock ('stylus_only') is enabled, finger touches are ignored
 *   for single-finger strokes (multi-touch pinch/undo still works).
 * - When 'auto' mode is active AND a stylus has been detected in this session,
 *   finger touch smoothly switches to 'pan' when a precision drawing tool is active,
 *   giving Procreate/GoodNotes-style fluid chairside navigation.
 */
export function resolveStylusPolicy(
  pointerType: string,
  inputMode: InputMode,
  stylusDetected: boolean,
  isDrawingTool: boolean
): PointerAction {
  if (pointerType === 'pen' || pointerType === 'mouse') {
    return 'draw';
  }
  if (pointerType === 'touch') {
    if (inputMode === 'stylus_only') {
      return 'ignore';
    }
    if (stylusDetected && isDrawingTool) {
      return 'pan';
    }
    return 'draw';
  }
  return 'draw';
}

/**
 * Computes a clean corner position for the 2.6x precision magnification loupe
 * so it stays out from under the clinician's hand or finger on mobile & tablet.
 */
export function computeLoupeCorner(
  targetPt: Point2D,
  canvasW: number,
  canvasH: number,
  loupeSize: number,
  handedness: 'left' | 'right'
): { x: number; y: number } {
  const marginX = 22;
  const marginY = 22;
  const defaultLeft = handedness === 'right';
  const targetOnLeft = targetPt.x < canvasW * 0.42;
  const targetOnRight = targetPt.x > canvasW * 0.58;

  let placeLeft = defaultLeft;
  if (defaultLeft && targetOnLeft) placeLeft = false;
  if (!defaultLeft && targetOnRight) placeLeft = true;

  const x = placeLeft ? marginX : canvasW - marginX - loupeSize;
  const y = targetPt.y < canvasH * 0.3 ? canvasH - marginY - loupeSize : marginY;
  return { x, y };
}

export interface ArchClinicalSummary {
  totalTeeth: number;
  movedCount: number;
  extractedFdis: string[];
  totalIprMm: number;
  maxMoveMm: number;
}

/**
 * Summarizes live occlusal/frontal tooth movements for chairside clinical readouts.
 */
export function computeClinicalArchSummary(
  stickers: ReadonlyArray<ToothStickerState>
): ArchClinicalSummary {
  let movedCount = 0;
  let totalIprMm = 0;
  let maxMoveMm = 0;
  const extractedFdis: string[] = [];

  for (const s of stickers) {
    if (s.ghost) {
      extractedFdis.push(s.fdi);
      continue;
    }
    const moveMm = Math.hypot(s.x - s.ox, s.y - s.oy) / PX_PER_MM;
    const rotDeg = Math.abs((s.rot * 180) / Math.PI);
    if (moveMm >= 0.3 || rotDeg >= 2) {
      movedCount += 1;
    }
    if (moveMm > maxMoveMm) {
      maxMoveMm = moveMm;
    }
    if (s.iprMm > 0) {
      totalIprMm += s.iprMm;
    }
  }

  return {
    totalTeeth: stickers.length,
    movedCount,
    extractedFdis,
    totalIprMm: Number(totalIprMm.toFixed(1)),
    maxMoveMm: Number(maxMoveMm.toFixed(1)),
  };
}
