/**
 * Precision cephalometric landmark plotting & hit-testing policy.
 *
 * Prevents accidental selection/dragging of nearby already-plotted landmarks
 * when plotting crowded anatomical zones (e.g., Sn/Cm/UL, A/ANS, Pog/Gn/Me),
 * scales marker dots cleanly as zoom increases, and enforces a small screen-space
 * drag deadzone when selecting an existing landmark so micro-taps never nudge it.
 */

export interface LandmarkHitRadiusParams {
  zoom: number;
  pointerType: string;
  activeLandmarkIsUnplaced: boolean;
}

/**
 * Returns the maximum world-space hit radius (in canvas units) for grabbing an
 * already-placed landmark during Place mode.
 *
 * - When the clinician is plotting an UNPLACED landmark, the grab radius is
 *   intentionally tight so tapping close to an existing neighbor plots the new
 *   point instead of hijacking the previous point.
 * - When the active landmark is already placed (refinement mode), a slightly
 *   wider radius makes fine-tuning effortless without hunting pixel-by-pixel.
 */
export function computeLandmarkHitRadiusWorld({
  zoom,
  pointerType,
  activeLandmarkIsUnplaced,
}: LandmarkHitRadiusParams): number {
  const isTouch = pointerType === 'touch';
  const baseScreenPx = activeLandmarkIsUnplaced
    ? isTouch
      ? 9.0
      : 6.5
    : isTouch
    ? 13.5
    : 10.5;
  return baseScreenPx / Math.max(0.85, zoom);
}

export interface LandmarkMarkerMetrics {
  outerRadius: number;
  innerRadius: number;
  strokeWidth: number;
  labelOffset: number;
}

/**
 * Computes compact, zoom-adaptive marker dimensions so landmarks never obscure
 * adjacent anatomy (e.g., incisal edges, subnasale, menton) and become even
 * finer when zooming in for pinpoint refinement.
 */
export function computeLandmarkMarkerMetrics(
  zoom: number,
  isSelected: boolean
): LandmarkMarkerMetrics {
  const zoomScale = Math.max(0.55, Math.min(1, 1 / Math.sqrt(Math.max(1, zoom))));
  return {
    outerRadius: (isSelected ? 5.8 : 3.3) * zoomScale,
    innerRadius: (isSelected ? 2.0 : 1.45) * zoomScale,
    strokeWidth: (isSelected ? 1.6 : 1.25) * zoomScale,
    labelOffset: (isSelected ? 7.2 : 5.5) * zoomScale,
  };
}

/**
 * Returns true once pointer movement exceeds the screen-space deadzone required
 * to begin dragging an already-placed landmark (prevents micro-nudges on tap).
 */
export function hasExceededLandmarkDragDeadzone(
  startClientX: number,
  startClientY: number,
  currentClientX: number,
  currentClientY: number,
  pointerType: string
): boolean {
  const deadzonePx = pointerType === 'touch' ? 5.0 : 3.5;
  return Math.hypot(currentClientX - startClientX, currentClientY - startClientY) >= deadzonePx;
}
