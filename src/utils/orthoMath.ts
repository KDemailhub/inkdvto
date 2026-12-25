/**
 * Pure geometric, biomechanical, and cephalometric functions for OrthoSketch Chairside Studio.
 * Designed for deterministic unit testing and real-time stylus/tablet performance.
 */

export interface Point2D {
  x: number;
  y: number;
  pressure?: number;
}

export interface Transform2D {
  tx: number;
  ty: number;
  scale: number;
  rot: number; // radians
}

export interface VtoParams {
  crowdingMm: number;
  expansionMm: number;
  iprMm: number;
  extractionMode: 'none' | 'u4' | 'all4' | 'l1';
  u1ApMm: number;
  u1TorqueDeg: number;
  l1ApMm: number;
  l1TorqueDeg: number;
  autorotateDeg: number;
  bssoMm: number;
  lefortMm: number;
  genioMm: number;
}

export interface CephMetrics {
  sna: number | null;
  snb: number | null;
  anb: number | null;
  fma: number | null;
  u1sn: number | null;
  impa: number | null;
  interincisal: number | null;
  nasolabial: number | null;
  upperLipELineMm: number | null;
  lowerLipELineMm: number | null;
  lowerFaceHeightPct: number | null;
}

export interface ToothStickerState {
  id: string;
  fdi: string;
  label: string;
  ox: number;
  oy: number;
  x: number;
  y: number;
  rot: number; // radians
  scaleX: number;
  scaleY: number;
  w: number;
  h: number;
  ghost: boolean;
  iprMm: number;
  opacity?: number;
  isDuplicate?: boolean;
  /** Native Mesial -> Distal crown axis angle (rad) in T0 cutout local coordinates */
  mdAxisRad?: number;
  /** True when clinician explicitly set the M -> D axis */
  mdAxisManual?: boolean;
  polyLocal: Point2D[];
}

export const PX_PER_MM = 3.4;

/**
 * Smooths and resamples a stylus freehand stroke using Catmull-Rom / Chaikin corner cutting
 * so rapid tablet strokes look crisp and biological.
 */
export function smoothStylusStroke(pts: Point2D[], iterations = 2): Point2D[] {
  if (pts.length < 3) return pts.map((p) => ({ ...p }));
  const filtered: Point2D[] = [{ ...pts[0] }];
  let lastKept = pts[0];
  for (let idx = 1; idx < pts.length - 1; idx++) {
    const p = pts[idx];
    if (Math.hypot(p.x - lastKept.x, p.y - lastKept.y) >= 2.2) {
      filtered.push({ ...p });
      lastKept = p;
    }
  }
  const lastRaw = pts[pts.length - 1];
  if (Math.hypot(lastRaw.x - lastKept.x, lastRaw.y - lastKept.y) >= 0.5) {
    filtered.push({ ...lastRaw });
  }

  let current = filtered;
  if (current.length < 3) return pts.map((p) => ({ ...p }));

  for (let it = 0; it < iterations; it++) {
    const next: Point2D[] = [current[0]];
    for (let i = 0; i < current.length - 1; i++) {
      const p0 = current[i];
      const p1 = current[i + 1];
      const q: Point2D = {
        x: 0.75 * p0.x + 0.25 * p1.x,
        y: 0.75 * p0.y + 0.25 * p1.y,
        pressure: ((p0.pressure ?? 0.5) + (p1.pressure ?? 0.5)) * 0.5,
      };
      const r: Point2D = {
        x: 0.25 * p0.x + 0.75 * p1.x,
        y: 0.25 * p0.y + 0.75 * p1.y,
        pressure: ((p0.pressure ?? 0.5) + (p1.pressure ?? 0.5)) * 0.5,
      };
      next.push(q, r);
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return current;
}

/**
 * Prepares a closed clinician-drawn tooth outline polygon with high shape fidelity.
 * Filters points relative to the last kept vertex (so slow careful tracing never drops the outline),
 * strips redundant closing overlap near the start point, and applies a single light closed-loop
 * denoising pass (0.15 / 0.70 / 0.15) that preserves corners and exact contours without distorting shape.
 */
export function prepareClosedToothPolygon(
  rawPts: Point2D[],
  minStep = 1.5
): Point2D[] {
  if (rawPts.length < 3) return rawPts.map((p) => ({ ...p }));

  const kept: Point2D[] = [{ ...rawPts[0] }];
  let lastKept = rawPts[0];
  for (let i = 1; i < rawPts.length; i++) {
    const p = rawPts[i];
    if (Math.hypot(p.x - lastKept.x, p.y - lastKept.y) >= minStep) {
      kept.push({ ...p });
      lastKept = p;
    }
  }

  // Drop final point if it landed right on top of the start point (avoids a sharp closing pinch)
  if (
    kept.length > 3 &&
    Math.hypot(kept[kept.length - 1].x - kept[0].x, kept[kept.length - 1].y - kept[0].y) <
      minStep
  ) {
    kept.pop();
  }

  if (kept.length < 4) return kept;

  // One light closed-loop smoothing pass to remove sub-pixel pointer jitter while faithfully matching the traced shape
  const n = kept.length;
  const smoothed: Point2D[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = kept[(i - 1 + n) % n];
    const curr = kept[i];
    const next = kept[(i + 1) % n];
    smoothed[i] = {
      x: 0.15 * prev.x + 0.7 * curr.x + 0.15 * next.x,
      y: 0.15 * prev.y + 0.7 * curr.y + 0.15 * next.y,
      pressure: curr.pressure,
    };
  }
  return smoothed;
}

/**
 * Evaluates a smooth cubic Catmull-Rom spline through ordered anchor pins
 * so the profile silhouette is continuous with zero sharp breaks.
 */
export function evaluateCatmullRomSpline(
  anchors: Point2D[],
  samplesPerSegment = 14
): Point2D[] {
  if (anchors.length < 2) return anchors.map((p) => ({ ...p }));
  const result: Point2D[] = [];
  for (let i = 0; i < anchors.length - 1; i++) {
    const p0 = anchors[Math.max(0, i - 1)];
    const p1 = anchors[i];
    const p2 = anchors[i + 1];
    const p3 = anchors[Math.min(anchors.length - 1, i + 2)];

    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;

      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);

      result.push({ x, y });
    }
  }
  result.push({ ...anchors[anchors.length - 1] });
  return result;
}

/**
 * Automatically extracts all 8 anatomical profile pins (G, Pn, Sn, Ls, St, Li, Pg, C)
 * along a user's stylus-traced baseline facial profile outline!
 * Uses anatomical curvature peaks (Pronasale nose tip, Subnasale concavity, Lip peaks,
 * Stomion embrasure, Chin prominence) with vertical proportion safeguards so pins lie
 * 100% along the continuous silhouette with zero breaks.
 */
export function autoPlotBasePinsFromProfileTrace(
  rawStroke: Point2D[]
): Record<string, Point2D> | null {
  if (rawStroke.length < 3) return null;
  const smoothed = smoothStylusStroke(rawStroke, 2);
  // Ensure top-to-bottom ordering (forehead -> throat)
  const ordered =
    smoothed[0].y <= smoothed[smoothed.length - 1].y
      ? smoothed
      : [...smoothed].reverse();

  const minY = ordered[0].y;
  const maxY = ordered[ordered.length - 1].y;
  const spanY = maxY - minY;
  if (spanY < 35) return null;

  const sampleAtY = (targetY: number): Point2D => {
    let best = ordered[0];
    let bestDiff = Infinity;
    for (const p of ordered) {
      const diff = Math.abs(p.y - targetY);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = p;
      }
    }
    return { x: best.x, y: best.y };
  };

  // Detect facing direction (right-facing if nose projects to +X relative to forehead/throat)
  const topPt = ordered[0];
  const botPt = ordered[ordered.length - 1];
  const midPt = sampleAtY(minY + spanY * 0.32);
  const facingRight = midPt.x >= (topPt.x + botPt.x) * 0.5;
  const dir = facingRight ? 1 : -1;

  const findExtremaInYBand = (
    yFracMin: number,
    yFracMax: number,
    maximizeProjection: boolean
  ): Point2D => {
    const y0 = minY + spanY * yFracMin;
    const y1 = minY + spanY * yFracMax;
    const candidates = ordered.filter((p) => p.y >= y0 && p.y <= y1);
    if (candidates.length === 0) {
      return sampleAtY(minY + spanY * ((yFracMin + yFracMax) * 0.5));
    }
    let best = candidates[0];
    let bestScore =
      dir * best.x * (maximizeProjection ? 1 : -1);
    for (const c of candidates) {
      const score = dir * c.x * (maximizeProjection ? 1 : -1);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return { x: best.x, y: best.y };
  };

  const G = { x: ordered[0].x, y: ordered[0].y };
  const Pn = findExtremaInYBand(0.18, 0.38, true);
  const pnFrac = (Pn.y - minY) / spanY;
  const Sn = findExtremaInYBand(
    Math.min(0.45, pnFrac + 0.04),
    Math.min(0.54, pnFrac + 0.14),
    false
  );
  const snFrac = (Sn.y - minY) / spanY;
  const Ls = findExtremaInYBand(
    Math.min(0.62, snFrac + 0.04),
    Math.min(0.68, snFrac + 0.15),
    true
  );
  const lsFrac = (Ls.y - minY) / spanY;
  const St = findExtremaInYBand(
    Math.min(0.72, lsFrac + 0.02),
    Math.min(0.76, lsFrac + 0.09),
    false
  );
  const stFrac = (St.y - minY) / spanY;
  const Li = findExtremaInYBand(
    Math.min(0.82, stFrac + 0.02),
    Math.min(0.86, stFrac + 0.11),
    true
  );
  const liFrac = (Li.y - minY) / spanY;
  const C = {
    x: ordered[ordered.length - 1].x,
    y: ordered[ordered.length - 1].y,
  };

  // For Pg' (Soft Chin), maximize anterior convex prominence relative to the Li -> C chord
  // so even Class II retrusive chins (where Pg.x < Li.x) accurately plot Pg' at the chin apex!
  const pgY0 = minY + spanY * Math.min(0.88, liFrac + 0.08);
  const pgY1 = minY + spanY * Math.min(0.95, Math.max(liFrac + 0.24, 0.88));
  const pgCandidates = ordered.filter((p) => p.y >= pgY0 && p.y <= pgY1);
  let Pg: Point2D;
  if (pgCandidates.length > 0 && C.y > Li.y + 10) {
    let bestPg = pgCandidates[0];
    let bestProminence = -Infinity;
    for (const c of pgCandidates) {
      const t = (c.y - Li.y) / (C.y - Li.y);
      const chordX = Li.x + t * (C.x - Li.x);
      const prominence = dir * (c.x - chordX);
      if (prominence > bestProminence) {
        bestProminence = prominence;
        bestPg = c;
      }
    }
    Pg = { x: bestPg.x, y: bestPg.y };
  } else {
    Pg = sampleAtY(minY + spanY * 0.83);
  }

  // Soft-tissue Menton (Me'): lowest contour point between Pg' and Throat (C)
  const meY0 = Pg.y + (C.y - Pg.y) * 0.28;
  const meY1 = Pg.y + (C.y - Pg.y) * 0.82;
  const meCandidates = ordered.filter((p) => p.y >= meY0 && p.y <= meY1);
  let Me: Point2D;
  if (meCandidates.length > 0) {
    let bestMe = meCandidates[0];
    for (const c of meCandidates) {
      if (c.y > bestMe.y) bestMe = c;
    }
    Me = { x: bestMe.x, y: bestMe.y };
  } else {
    Me = {
      x: Pg.x - dir * Math.abs(Pg.x - C.x) * 0.35,
      y: Pg.y + (C.y - Pg.y) * 0.58,
    };
  }

  // Proportion-based initial estimates for anatomical lock/limit anchors:
  // Or' (Soft-Tissue Orbit - 0% lock), Al (Nose Alar Base - 18% limit),
  // Ch (Corner of Mouth / Chelion - 40% limit), Tr (Tragus / Hinge - 0% lock), Go' (Soft Gonion - 0% lock).
  const midFaceH = Math.max(40, Math.abs(Sn.y - G.y));
  const Or: Point2D = {
    x: G.x - dir * midFaceH * 0.28,
    y: G.y + midFaceH * 0.42,
  };
  const Al: Point2D = {
    x: Sn.x - dir * midFaceH * 0.24,
    y: Sn.y - midFaceH * 0.14,
  };
  const Ch: Point2D = {
    x: St.x - dir * midFaceH * 0.34,
    y: St.y + midFaceH * 0.04,
  };
  const Tr: Point2D = {
    x: G.x - dir * midFaceH * 1.28,
    y: G.y + midFaceH * 0.72,
  };
  const Go: Point2D = {
    x: Tr.x + dir * midFaceH * 0.12,
    y: Li.y + Math.abs(Me.y - Li.y) * 0.38,
  };

  return { G, Pn, Sn, Ls, St, Li, Pg, Me, C, Or, Al, Ch, Tr, Go };
}

/**
 * Snaps a tapped point onto the closest sample on a traced silhouette curve
 * if within maxSnapDistPx, so plotted silhouette points sit precisely on the traced outline.
 */
export function snapPointToCurve(
  pt: Point2D,
  curve: Point2D[],
  maxSnapDistPx = 18
): Point2D {
  if (curve.length < 2) return { x: pt.x, y: pt.y };
  let bestPt = pt;
  let bestDist = Infinity;
  for (let i = 0; i < curve.length - 1; i++) {
    const a = curve[i];
    const b = curve[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const len2 = abx * abx + aby * aby;
    const t =
      len2 > 1e-6
        ? Math.max(0, Math.min(1, ((pt.x - a.x) * abx + (pt.y - a.y) * aby) / len2))
        : 0;
    const cx = a.x + t * abx;
    const cy = a.y + t * aby;
    const dist = Math.hypot(pt.x - cx, pt.y - cy);
    if (dist < bestDist) {
      bestDist = dist;
      bestPt = { x: cx, y: cy };
    }
  }
  return bestDist <= maxSnapDistPx ? bestPt : { x: pt.x, y: pt.y };
}

/**
 * Sanitizes a freehand profile silhouette trace so rapid stylus/trackpad strokes never have
 * accidental lift-off hooks or micro-loops, while preserving 100% of real anatomical contours
 * (nasofrontal angle, nasal tip, subnasale, lip vermilion, labiomental fold, pogonion, throat).
 */
export function sanitizeProfileTrace(rawPts: Point2D[]): Point2D[] {
  if (rawPts.length < 3) return rawPts.map((p) => ({ ...p }));

  // 1. Remove micro-jitter points closer than 2.5px
  const filtered: Point2D[] = [rawPts[0]];
  for (let i = 1; i < rawPts.length; i++) {
    const prev = filtered[filtered.length - 1];
    if (Math.hypot(rawPts[i].x - prev.x, rawPts[i].y - prev.y) >= 2.5) {
      filtered.push(rawPts[i]);
    }
  }
  if (filtered.length < 3) return rawPts.map((p) => ({ ...p }));

  // 2. Ensure top-to-bottom ordering (Forehead -> Throat)
  const ordered =
    filtered[0].y <= filtered[filtered.length - 1].y
      ? filtered
      : [...filtered].reverse();

  // 3. Trim tiny accidental lift-off hooks at the tail that reverse upward at the end
  let endIdx = ordered.length - 1;
  let trimCount = 0;
  while (
    endIdx > 4 &&
    trimCount < 8 &&
    ordered[endIdx].y < ordered[endIdx - 1].y - 1.5
  ) {
    endIdx--;
    trimCount++;
  }

  let startIdx = 0;
  let startTrim = 0;
  while (
    startIdx < endIdx - 4 &&
    startTrim < 6 &&
    ordered[startIdx].y > ordered[startIdx + 1].y + 1.5
  ) {
    startIdx++;
    startTrim++;
  }

  const trimmed = ordered.slice(startIdx, endIdx + 1);
  return smoothStylusStroke(trimmed, 2);
}

/**
 * Seamlessly merges a newly drawn outline stroke into an existing traced profile silhouette
 * so clinicians can lift their stylus/finger mid-trace, zoom/pan, and continue or refine
 * any segment without losing prior work or prematurely triggering point plotting.
 */
export function mergeProfileOutlineStrokes(
  existing: Point2D[],
  newStroke: Point2D[]
): Point2D[] {
  const cleanNew = sanitizeProfileTrace(newStroke);
  if (cleanNew.length < 2) return existing.map((p) => ({ ...p }));
  if (existing.length < 3) return cleanNew;

  const newMinY = cleanNew[0].y;
  const newMaxY = cleanNew[cleanNew.length - 1].y;

  // Preserve existing segments strictly above and below the newly traced vertical band
  const above = existing.filter((p) => p.y < newMinY - 4);
  const below = existing.filter((p) => p.y > newMaxY + 4);

  const combined = [...above, ...cleanNew, ...below];
  return sanitizeProfileTrace(combined);
}

export type MorphClinicalMode = 'orthodontic' | 'surgical';

export interface SurgicalPlanParams {
  lefortMm: number; // Maxillary Le Fort I AP: - setback / + advance (-8 to +10 mm)
  lefortVertMm: number; // Maxillary Vertical: + superior impaction / - inferior downgraft (-6 to +6 mm)
  bssoMm: number; // Mandibular BSSO AP: - setback / + advance (-10 to +12 mm)
  genioMm: number; // Genioplasty AP: - setback / + advance (-8 to +10 mm)
  genioVertMm: number; // Genioplasty Vertical: + vertical reduction (up) / - elongation (down) (-6 to +6 mm)
}

export const ZERO_SURGICAL_PARAMS: SurgicalPlanParams = {
  lefortMm: 0,
  lefortVertMm: 0,
  bssoMm: 0,
  genioMm: 0,
  genioVertMm: 0,
};

/**
 * Scientifically calibrated orthognathic soft-tissue-to-hard-tissue ratios
 * (Proffit, Sarver, Legan & Burstone):
 * - Unified sign convention across all studios:
 *   AP: + = Anterior (Advance), - = Posterior (Setback)
 *   Vertical: + = Superior/Up (Impaction / Reduction -> negative canvas dy),
 *             - = Inferior/Down (Downgraft / Elongation -> positive canvas dy)
 * - Le Fort I: Sn ~55%, Ls ~65%, St ~42%, Pn subtle ~22% AP + slight tip elevation.
 * - BSSO: Pg' ~95%, Me' ~90%, Li ~75%, St ~32%.
 * - Genioplasty: Pg' ~85%, Me' ~82-92%, Li minor ~12% fold adaptation.
 * Forehead (G'), Orbit (Or'), Ear (Tr), Gonion (Go'), and Throat (C) remain strictly locked at 0%.
 */
export function computeSurgicalSoftTissueDeltas(
  surgical: SurgicalPlanParams,
  facingRight = true
): Record<string, { dx: number; dy: number }> {
  const dir = facingRight ? 1 : -1;
  const { lefortMm, lefortVertMm, bssoMm, genioMm, genioVertMm } = surgical;

  const toPx = (mm: number) => mm * PX_PER_MM;

  return {
    G: { dx: 0, dy: 0 },
    Pn: {
      dx: dir * toPx(lefortMm * 0.22),
      dy: toPx(-lefortVertMm * 0.25 - Math.max(0, lefortMm) * 0.12),
    },
    Sn: {
      dx: dir * toPx(lefortMm * 0.55),
      dy: toPx(-lefortVertMm * 0.45),
    },
    Ls: {
      dx: dir * toPx(lefortMm * 0.65 + Math.max(0, bssoMm) * 0.08),
      dy: toPx(-lefortVertMm * 0.55),
    },
    St: {
      dx: dir * toPx(lefortMm * 0.42 + bssoMm * 0.32),
      dy: toPx(-lefortVertMm * 0.4),
    },
    Li: {
      dx: dir * toPx(bssoMm * 0.75 + genioMm * 0.12),
      dy: toPx(-genioVertMm * 0.18),
    },
    Pg: {
      dx: dir * toPx(bssoMm * 0.95 + genioMm * 0.85),
      dy: toPx(-genioVertMm * 0.85),
    },
    Me: {
      dx: dir * toPx(bssoMm * 0.9 + genioMm * 0.82),
      dy: toPx(-genioVertMm * 0.92),
    },
    C: { dx: 0, dy: 0 },
  };
}

export interface AnatomicalWarpEnvelope {
  facingRight: boolean;
  /** Upper Y ceiling above which 0% morph is permitted (e.g. Sn-Or plane in ortho, Pn-Or in LeFort/growth) */
  topLockY: number;
  /** Y where full mobile envelope begins (below topLockY) */
  topFullY: number;
  /** Lower Y floor below which 0% morph is permitted (chin in lip-only ortho; throat C in mandible/surgical) */
  bottomLockY: number;
  /** Y where full mobile envelope ends (above bottomLockY) */
  bottomFullY: number;
  /** Posterior anatomical boundary X (facing-signed coordinate) behind which 0% morph is permitted (protects eye, cheek, ear, ramus) */
  backLockSignedX: number;
  /** Anterior coordinate where full mobile envelope begins */
  backFullSignedX: number;
}

/**
 * Builds a strict anatomical bounding envelope from plotted landmarks and active clinical mode
 * so regions that cannot biologically morph (forehead, eyes, nasal bridge/tip in dental ortho,
 * cheeks, ears, posterior jaw, lower neck) receive an exact 0.0 displacement mask.
 */
export function buildAnatomicalWarpEnvelope(
  pins: Record<string, Point2D>,
  facingRight: boolean,
  options: { allowNoseTip: boolean; allowMandible: boolean }
): AnatomicalWarpEnvelope | null {
  const sn = pins.Sn;
  const ls = pins.Ls;
  const li = pins.Li;
  const pg = pins.Pg;
  const pn = pins.Pn;
  if (!sn || !ls || !li) return null;

  const dir = facingRight ? 1 : -1;
  const faceScale = Math.max(45, Math.abs((pg?.y ?? li.y + 60) - sn.y));

  // Upper boundary:
  // - Non-surgical dental ortho: strictly locked at or above nose tip / alar plane (Pn/Or),
  //   ramping smoothly from Sn downward so nasal bridge, tip, and eyes NEVER morph.
  // - Le Fort I / Growth: allows subtle nose tip (Pn) adaptation while still strictly locking Glabella & Orbit (Or').
  const orY = pins.Or?.y ?? (pn ? pn.y - faceScale * 0.12 : sn.y - faceScale * 0.45);
  const topLockY = options.allowNoseTip
    ? Math.max(orY + faceScale * 0.05, (pn?.y ?? sn.y - 30) - faceScale * 0.22)
    : Math.max(orY + faceScale * 0.1, (pn?.y ?? sn.y - 25) + 4);
  const topFullY = options.allowNoseTip
    ? (pn?.y ?? sn.y) + 6
    : sn.y + Math.max(8, (ls.y - sn.y) * 0.35);

  // Lower boundary:
  // - Dental-only ortho (no autorotation/growth/surgery): lock below labiomental fold / chin apex (Pg')
  //   so bony chin, menton, and neck remain 100% rigid.
  // - Mandibular autorotation, growth, BSSO, or Genioplasty: allow chin & submental drape down to throat (C),
  //   then strictly lock at Cervical point (C) so lower neck & collar never stretch.
  const pgY = pg?.y ?? li.y + faceScale * 0.45;
  const meY = pins.Me?.y ?? pgY + faceScale * 0.22;
  const cY = pins.C?.y ?? meY + faceScale * 0.16;

  const bottomFullY = options.allowMandible ? meY + 4 : li.y + (pgY - li.y) * 0.42;
  const bottomLockY = options.allowMandible ? cY + 6 : pgY + 4;

  // Posterior boundary (in facing-signed X coordinates where larger = more anterior):
  // Protects Orbit (Or'), Malar Cheek, Ear (Tr), and Posterior Ramus (Go').
  const chSigned = pins.Ch
    ? dir * pins.Ch.x
    : dir * Math.min(dir * ls.x, dir * li.x) - faceScale * 0.32;
  const alSigned = pins.Al
    ? dir * pins.Al.x
    : dir * sn.x - faceScale * 0.22;
  const goSigned = pins.Go
    ? dir * pins.Go.x
    : chSigned - faceScale * 0.65;

  const backLockSignedX = options.allowMandible
    ? Math.max(goSigned + faceScale * 0.08, chSigned - faceScale * 0.38)
    : Math.min(alSigned, chSigned) - faceScale * 0.16;
  const backFullSignedX = options.allowMandible
    ? chSigned + faceScale * 0.05
    : chSigned + faceScale * 0.12;

  return {
    facingRight,
    topLockY,
    topFullY: Math.max(topLockY + 6, topFullY),
    bottomFullY,
    bottomLockY: Math.max(bottomFullY + 6, bottomLockY),
    backLockSignedX,
    backFullSignedX: Math.max(backLockSignedX + 10, backFullSignedX),
  };
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Evaluates the anatomical active-morph weight [0..1] for any canvas pixel (x, y).
 * Guaranteed 0.0 outside the biologically valid mobile zone.
 */
export function evaluateAnatomicalEnvelopeWeight(
  x: number,
  y: number,
  env: AnatomicalWarpEnvelope
): number {
  if (y <= env.topLockY || y >= env.bottomLockY) return 0;

  const dir = env.facingRight ? 1 : -1;
  const signedX = dir * x;
  if (signedX <= env.backLockSignedX) return 0;

  const wTop =
    y >= env.topFullY
      ? 1
      : smoothstep01((y - env.topLockY) / (env.topFullY - env.topLockY));
  const wBot =
    y <= env.bottomFullY
      ? 1
      : smoothstep01((env.bottomLockY - y) / (env.bottomLockY - env.bottomFullY));
  const wBack =
    signedX >= env.backFullSignedX
      ? 1
      : smoothstep01(
          (signedX - env.backLockSignedX) /
            (env.backFullSignedX - env.backLockSignedX)
        );

  return wTop * wBot * wBack;
}

/**
 * Preserves the exact user-traced silhouette curve at rest (0% distortion, zero dot-to-dot chords)
 * and deforms it smoothly by cubic-smoothstep interpolating the displacements of adjacent landmarks
 * along the curve's arc length. Projects landmarks independently and sorts by arc-length so
 * plotting landmarks in any order never corrupts the curve.
 */
export function deformTracedSilhouette(
  tracedCurve: Point2D[],
  pins: Record<string, Point2D>,
  orderedIds: string[],
  getDelta: (id: string) => { dx: number; dy: number }
): {
  baseCurve: Point2D[];
  morphedCurve: Point2D[];
  warpPairs: Array<{ sx: number; sy: number; tx: number; ty: number }>;
} {
  if (tracedCurve.length < 2) {
    return { baseCurve: [], morphedCurve: [], warpPairs: [] };
  }

  // Compute cumulative arc length along the exact traced curve
  const cumLen: number[] = [0];
  for (let i = 1; i < tracedCurve.length; i++) {
    const seg = Math.hypot(
      tracedCurve[i].x - tracedCurve[i - 1].x,
      tracedCurve[i].y - tracedCurve[i - 1].y
    );
    cumLen.push(cumLen[i - 1] + seg);
  }
  const totalLen = Math.max(1, cumLen[cumLen.length - 1]);

  // Project each landmark independently to its true closest sample on the curve, then sort by arc length
  const rawAnchors: Array<{ s: number; dx: number; dy: number }> = [];
  for (const id of orderedIds) {
    const p = pins[id];
    if (!p) continue;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < tracedCurve.length; i++) {
      const dist = Math.hypot(tracedCurve[i].x - p.x, tracedCurve[i].y - p.y);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    const d = getDelta(id);
    rawAnchors.push({ s: cumLen[bestIdx], dx: d.dx, dy: d.dy });
  }

  rawAnchors.sort((a, b) => a.s - b.s);
  // Deduplicate anchors that landed on nearly identical arc positions
  const anchors: Array<{ s: number; dx: number; dy: number }> = [];
  for (const a of rawAnchors) {
    if (anchors.length > 0 && Math.abs(a.s - anchors[anchors.length - 1].s) < 2) {
      anchors[anchors.length - 1] = a;
    } else {
      anchors.push(a);
    }
  }

  if (anchors.length === 0) {
    const base = tracedCurve.map((p) => ({ x: p.x, y: p.y }));
    return {
      baseCurve: base,
      morphedCurve: base,
      warpPairs: base.map((p) => ({ sx: p.x, sy: p.y, tx: p.x, ty: p.y })),
    };
  }

  const morphedCurve: Point2D[] = [];
  const warpPairs: Array<{ sx: number; sy: number; tx: number; ty: number }> = [];

  for (let i = 0; i < tracedCurve.length; i++) {
    const pt = tracedCurve[i];
    const s = cumLen[i];
    let dx = 0;
    let dy = 0;

    if (s <= anchors[0].s) {
      // Smoothly taper above first landmark (e.g. upper forehead)
      const ratio = anchors[0].s > 1 ? s / anchors[0].s : 1;
      const smooth = ratio * ratio * (3 - 2 * ratio);
      dx = anchors[0].dx * smooth;
      dy = anchors[0].dy * smooth;
    } else if (s >= anchors[anchors.length - 1].s) {
      const rem = totalLen - anchors[anchors.length - 1].s;
      const ratio = rem > 1 ? 1 - (s - anchors[anchors.length - 1].s) / rem : 1;
      const smooth = ratio * ratio * (3 - 2 * ratio);
      dx = anchors[anchors.length - 1].dx * smooth;
      dy = anchors[anchors.length - 1].dy * smooth;
    } else {
      for (let k = 0; k < anchors.length - 1; k++) {
        const a0 = anchors[k];
        const a1 = anchors[k + 1];
        if (s >= a0.s && s <= a1.s) {
          const span = Math.max(1e-5, a1.s - a0.s);
          const u = Math.max(0, Math.min(1, (s - a0.s) / span));
          const smooth = u * u * (3 - 2 * u);
          dx = a0.dx + (a1.dx - a0.dx) * smooth;
          dy = a0.dy + (a1.dy - a0.dy) * smooth;
          break;
        }
      }
    }

    const mx = pt.x + dx;
    const my = pt.y + dy;
    morphedCurve.push({ x: mx, y: my });
    warpPairs.push({ sx: pt.x, sy: pt.y, tx: mx, ty: my });
  }

  return {
    baseCurve: tracedCurve,
    morphedCurve,
    warpPairs,
  };
}

/**
 * Computes anatomically bounded displacements for interior facial reference anchors:
 * - Or' (Soft-Tissue Orbit): 0% LOCK (protects eye, lower lid, malar eminence)
 * - Tr (Tragus / Hinge): 0% LOCK (protects ear & TMJ)
 * - Go' (Soft Gonion): 0% LOCK (anchors posterior mandibular angle)
 * - Al (Nose Alar Base): 0% LOCK in non-surgical orthodontics; ~22% coupling ONLY when Le Fort I is active
 * - Ch (Corner of Mouth / Chelion): modest modiolus coupling (~14-20%) tapering cleanly into cheek
 */
export function computeAnatomicalAnchorDeltas(
  getSilhouetteDelta: (id: string) => { dx: number; dy: number },
  options: { surgicalMaxilla?: boolean; allowMandible?: boolean } = {}
): Record<string, { dx: number; dy: number }> {
  const dSn = getSilhouetteDelta('Sn');
  const dLs = getSilhouetteDelta('Ls');
  const dSt = getSilhouetteDelta('St');
  const dLi = getSilhouetteDelta('Li');

  const chScaleX = options.allowMandible ? 0.2 : 0.14;
  const chScaleY = options.allowMandible ? 0.26 : 0.2;

  return {
    Or: { dx: 0, dy: 0 },
    Tr: { dx: 0, dy: 0 },
    Go: { dx: 0, dy: 0 },
    Al: options.surgicalMaxilla
      ? {
          dx: dSn.dx * 0.24,
          dy: dSn.dy * 0.2,
        }
      : { dx: 0, dy: 0 },
    Ch: {
      dx: (dLs.dx + dLi.dx) * chScaleX + dSt.dx * 0.05,
      dy: dSt.dy * chScaleY + (options.allowMandible ? dLi.dy * 0.1 : 0),
    },
  };
}

/**
 * Ray-casting point-in-polygon check for 2D occlusal tooth lasso hit-testing & inpainting.
 */
export function pointInPolygon(x: number, y: number, poly: Point2D[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-7) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Solves exact 2D similarity transform (tx, ty, scale, rotation) mapping Photo landmarks (p1, p2)
 * onto Ceph landmarks (c1, c2).
 */
export function solveTwoPointTransform(
  c1: Point2D,
  c2: Point2D,
  p1: Point2D,
  p2: Point2D
): Transform2D {
  const vcx = c2.x - c1.x;
  const vcy = c2.y - c1.y;
  const vpx = p2.x - p1.x;
  const vpy = p2.y - p1.y;
  const lc = Math.hypot(vcx, vcy);
  const lp = Math.hypot(vpx, vpy);
  if (lc < 1e-3 || lp < 1e-3) {
    return { tx: 0, ty: 0, scale: 1, rot: 0 };
  }
  const scale = lc / lp;
  const rot = Math.atan2(vcy, vcx) - Math.atan2(vpy, vpx);
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const tx = c1.x - scale * (cos * p1.x - sin * p1.y);
  const ty = c1.y - scale * (sin * p1.x + cos * p1.y);
  return { tx, ty, scale, rot };
}

/**
 * Transforms a point from Ceph canvas space into Photo local coordinate space.
 */
export function cephToPhotoCoords(pt: Point2D, t: Transform2D): Point2D {
  const safeScale = Math.abs(t.scale) < 1e-5 ? 1 : t.scale;
  const dx = (pt.x - t.tx) / safeScale;
  const dy = (pt.y - t.ty) / safeScale;
  const cos = Math.cos(-t.rot);
  const sin = Math.sin(-t.rot);
  return {
    x: dx * cos - dy * sin,
    y: dx * sin + dy * cos,
  };
}

/**
 * Snaps mobile profile pins onto a user's stylus-sketched bio-curve while respecting
 * scientific orthodontic vs surgical boundaries:
 * - In 'orthodontic' mode (non-surgical camouflage): ONLY dental lip complex (Ls, St, Li)
 *   responds freely; Sn is biologically capped at <= 18% of Ls (max ±1.8mm); Chin (Pg') stays
 *   strictly locked at 0 (use Autorotation, Growth, or Surgical mode to move Pg').
 * - In 'surgical' mode: Sn, Ls, St, Li, and Pg' all follow the sketched VTO curve.
 */
export function snapProfilePinsToSketch(
  basePins: Record<string, Point2D>,
  sketchPts: Point2D[],
  mode: MorphClinicalMode = 'orthodontic'
): Record<string, { dx: number; dy: number }> {
  const deltas: Record<string, { dx: number; dy: number }> = {
    Sn: { dx: 0, dy: 0 },
    Ls: { dx: 0, dy: 0 },
    St: { dx: 0, dy: 0 },
    Li: { dx: 0, dy: 0 },
    Pg: { dx: 0, dy: 0 },
  };
  if (sketchPts.length < 3) return deltas;

  const smoothed = smoothStylusStroke(sketchPts, 2);
  const mobileIds: Array<{ id: string; dampX: number; dampY: number }> =
    mode === 'surgical'
      ? [
          { id: 'Sn', dampX: 0.5, dampY: 0.25 },
          { id: 'Ls', dampX: 1.0, dampY: 0.3 },
          { id: 'St', dampX: 0.85, dampY: 0.35 },
          { id: 'Li', dampX: 1.0, dampY: 0.3 },
          { id: 'Pg', dampX: 0.95, dampY: 0.35 },
        ]
      : [
          { id: 'Ls', dampX: 0.95, dampY: 0.22 },
          { id: 'St', dampX: 0.85, dampY: 0.28 },
          { id: 'Li', dampX: 0.95, dampY: 0.22 },
        ];

  for (const item of mobileIds) {
    const base = basePins[item.id];
    if (!base) continue;
    let best: Point2D | null = null;
    let bestScore = Infinity;
    for (const sp of smoothed) {
      const score = Math.abs(sp.y - base.y) * 2.2 + Math.abs(sp.x - base.x) * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = sp;
      }
    }
    if (best && bestScore < 140) {
      const rawDx = Math.max(-55, Math.min(55, best.x - base.x));
      const rawDy = Math.max(-35, Math.min(35, best.y - base.y));
      deltas[item.id] = {
        dx: rawDx * item.dampX,
        dy: rawDy * item.dampY,
      };
    }
  }

  // In non-surgical orthodontic mode, Subnasale (Sn) only follows upper lip minimally (~16%, capped at ±1.8mm)
  if (mode === 'orthodontic') {
    const maxSnPx = 1.8 * PX_PER_MM;
    deltas.Sn = {
      dx: Math.max(-maxSnPx, Math.min(maxSnPx, deltas.Ls.dx * 0.16)),
      dy: 0,
    };
    deltas.Pg = { dx: 0, dy: 0 };
  }

  return deltas;
}

export function calculateArchSpaceMechanics(params: {
  crowdingMm: number;
  expansionMm: number;
  iprMm: number;
  extractionMode: 'none' | 'u4' | 'all4' | 'l1';
}): {
  netSpaceMm: number;
  u1ApMm: number;
  u1TorqueDeg: number;
  l1ApMm: number;
  l1TorqueDeg: number;
} {
  const { crowdingMm, expansionMm, iprMm, extractionMode } = params;
  const extSpaceGain =
    extractionMode === 'all4'
      ? 14.0
      : extractionMode === 'u4'
      ? 7.0
      : extractionMode === 'l1'
      ? 5.5
      : 0;

  const netSpaceMm = Number(
    (expansionMm * 0.7 + iprMm + extSpaceGain - crowdingMm).toFixed(2)
  );

  let u1ApMm = 0;
  let l1ApMm = 0;
  let u1TorqueDeg = 0;
  let l1TorqueDeg = 0;

  if (extractionMode === 'all4') {
    u1ApMm = Math.max(-8, Math.min(1, -netSpaceMm * 0.38));
    l1ApMm = Math.max(-6.5, Math.min(1.5, -netSpaceMm * 0.32));
    u1TorqueDeg = Math.round(u1ApMm * 1.5);
    l1TorqueDeg = Math.round(l1ApMm * 1.5);
  } else if (extractionMode === 'u4') {
    u1ApMm = Math.max(-8, Math.min(1, -netSpaceMm * 0.52));
    const lowerNet = expansionMm * 0.7 + iprMm - crowdingMm;
    l1ApMm = Math.max(-3, Math.min(4, -lowerNet * 0.42));
    u1TorqueDeg = Math.round(u1ApMm * 1.6);
    l1TorqueDeg = Math.round(l1ApMm * 1.8);
  } else if (extractionMode === 'l1') {
    const upperNet = expansionMm * 0.7 + iprMm - crowdingMm;
    u1ApMm = Math.max(-3, Math.min(4, -upperNet * 0.42));
    l1ApMm = Math.max(-5, Math.min(1, -netSpaceMm * 0.45));
    u1TorqueDeg = Math.round(u1ApMm * 1.8);
    l1TorqueDeg = Math.round(l1ApMm * 1.6);
  } else {
    const flareShift = -netSpaceMm * 0.46;
    u1ApMm = Math.max(-4, Math.min(7, flareShift * 0.9));
    l1ApMm = Math.max(-4, Math.min(7, flareShift));
    u1TorqueDeg = Math.round(u1ApMm * 2.2);
    l1TorqueDeg = Math.round(l1ApMm * 2.3);
  }

  return {
    netSpaceMm,
    u1ApMm: Number(u1ApMm.toFixed(1)),
    u1TorqueDeg,
    l1ApMm: Number(l1ApMm.toFixed(1)),
    l1TorqueDeg,
  };
}

export function computeSimulatedCephLandmarks(
  basePins: Record<string, Point2D>,
  vto: Pick<
    VtoParams,
    | 'u1ApMm'
    | 'u1TorqueDeg'
    | 'l1ApMm'
    | 'l1TorqueDeg'
    | 'autorotateDeg'
    | 'bssoMm'
    | 'lefortMm'
    | 'genioMm'
  >
): Record<string, Point2D> {
  const sim: Record<string, Point2D> = {};
  for (const k of Object.keys(basePins)) {
    sim[k] = { ...basePins[k] };
  }

  const dir =
    basePins.A && basePins.S ? (basePins.A.x >= basePins.S.x ? 1 : -1) : 1;

  const hinge: Point2D = basePins.Po
    ? { x: basePins.Po.x + dir * 16, y: basePins.Po.y + 10 }
    : { x: 320, y: 250 };

  const rotRad = (-dir * vto.autorotateDeg * Math.PI) / 180;

  const rotateAroundHinge = (pt: Point2D, rad: number): Point2D => {
    const dx = pt.x - hinge.x;
    const dy = pt.y - hinge.y;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return {
      x: hinge.x + dx * c - dy * s,
      y: hinge.y + dx * s + dy * c,
    };
  };

  if (vto.lefortMm !== 0) {
    for (const k of ['A', 'Sn', 'Pn']) {
      if (sim[k]) {
        sim[k].x += dir * vto.lefortMm * PX_PER_MM * (k === 'Pn' ? 0.35 : 0.85);
      }
    }
  }

  for (const k of ['B', 'Pog', 'Me', 'Go', 'L1t', 'L1a', 'Li', 'Pg_p']) {
    if (!sim[k]) continue;
    if (vto.autorotateDeg !== 0) {
      sim[k] = rotateAroundHinge(sim[k], rotRad);
    }
    if (k !== 'Go') {
      sim[k].x += dir * vto.bssoMm * PX_PER_MM;
    }
  }

  if (vto.genioMm !== 0) {
    for (const k of ['Pog', 'Me', 'Pg_p']) {
      if (sim[k]) {
        sim[k].x += dir * vto.genioMm * PX_PER_MM;
      }
    }
  }

  if (sim.U1t && sim.U1a) {
    const cx = sim.U1a.x + (sim.U1t.x - sim.U1a.x) * 0.4;
    const cy = sim.U1a.y + (sim.U1t.y - sim.U1a.y) * 0.4;
    const tr = (dir * vto.u1TorqueDeg * Math.PI) / 180;
    const c = Math.cos(tr);
    const s = Math.sin(tr);
    for (const k of ['U1t', 'U1a']) {
      const dx = sim[k].x - cx;
      const dy = sim[k].y - cy;
      sim[k] = {
        x:
          cx +
          dx * c -
          dy * s +
          dir * (vto.u1ApMm + vto.lefortMm) * PX_PER_MM,
        y: cy + dx * s + dy * c,
      };
    }
  }

  if (sim.L1t && sim.L1a) {
    const cx = sim.L1a.x + (sim.L1t.x - sim.L1a.x) * 0.4;
    const cy = sim.L1a.y + (sim.L1t.y - sim.L1a.y) * 0.4;
    const tr = (-dir * vto.l1TorqueDeg * Math.PI) / 180;
    const c = Math.cos(tr);
    const s = Math.sin(tr);
    for (const k of ['L1t', 'L1a']) {
      const dx = sim[k].x - cx;
      const dy = sim[k].y - cy;
      sim[k] = {
        x: cx + dx * c - dy * s + dir * vto.l1ApMm * PX_PER_MM,
        y: cy + dx * s + dy * c,
      };
    }
  }

  const u1EffectiveMm =
    vto.u1ApMm + Math.sin((vto.u1TorqueDeg * Math.PI) / 180) * 4.5;
  const l1EffectiveMm =
    vto.l1ApMm + Math.sin((vto.l1TorqueDeg * Math.PI) / 180) * 4.0;

  if (sim.Ls) {
    sim.Ls.x +=
      dir *
      (0.62 * u1EffectiveMm + 0.14 * l1EffectiveMm + 0.65 * vto.lefortMm) *
      PX_PER_MM;
  }
  if (sim.St) {
    sim.St.x +=
      dir *
      (0.45 * u1EffectiveMm + 0.45 * l1EffectiveMm + 0.4 * vto.bssoMm) *
      PX_PER_MM;
  }
  if (sim.Li) {
    sim.Li.x += dir * (0.76 * l1EffectiveMm + 0.18 * u1EffectiveMm) * PX_PER_MM;
  }
  if (sim.Sn) {
    sim.Sn.x += dir * (0.24 * u1EffectiveMm) * PX_PER_MM;
  }

  return sim;
}

export function angle3Points(
  a?: Point2D,
  b?: Point2D,
  c?: Point2D
): number | null {
  if (!a || !b || !c) return null;
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (m < 1e-5) return null;
  const dot = v1x * v2x + v1y * v2y;
  return (Math.acos(Math.max(-1, Math.min(1, dot / m))) * 180) / Math.PI;
}

export function angleBetweenLines(
  p1?: Point2D,
  p2?: Point2D,
  p3?: Point2D,
  p4?: Point2D
): number | null {
  if (!p1 || !p2 || !p3 || !p4) return null;
  const v1x = p2.x - p1.x;
  const v1y = p2.y - p1.y;
  const v2x = p4.x - p3.x;
  const v2y = p4.y - p3.y;
  const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (m < 1e-5) return null;
  const dot = v1x * v2x + v1y * v2y;
  return (Math.acos(Math.max(-1, Math.min(1, dot / m))) * 180) / Math.PI;
}

export function signedDistanceToLineMm(
  pt?: Point2D,
  l1?: Point2D,
  l2?: Point2D,
  facingSign = 1
): number | null {
  if (!pt || !l1 || !l2) return null;
  const dx = l2.x - l1.x;
  const dy = l2.y - l1.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-5) return null;
  const cross = (pt.x - l1.x) * dy - (pt.y - l1.y) * dx;
  const signedPx = cross / len;
  return (signedPx / PX_PER_MM) * (facingSign >= 0 ? -1 : 1);
}

export function computeCephMetrics(
  pts: Record<string, Point2D>
): CephMetrics {
  const dir = pts.A && pts.S ? (pts.A.x >= pts.S.x ? 1 : -1) : 1;
  const sna = angle3Points(pts.S, pts.N, pts.A);
  const snb = angle3Points(pts.S, pts.N, pts.B);
  const anb = sna !== null && snb !== null ? sna - snb : null;
  const fma = angleBetweenLines(pts.Po, pts.Or, pts.Go, pts.Me);
  const u1sn = angleBetweenLines(pts.S, pts.N, pts.U1a, pts.U1t);
  const impa = angleBetweenLines(pts.Go, pts.Me, pts.L1a, pts.L1t);
  const interincisal = angleBetweenLines(pts.U1t, pts.U1a, pts.L1t, pts.L1a);
  const nasolabial = angle3Points(pts.Pn, pts.Sn, pts.Ls);
  const upperLipELineMm = signedDistanceToLineMm(pts.Ls, pts.Pn, pts.Pg_p, dir);
  const lowerLipELineMm = signedDistanceToLineMm(pts.Li, pts.Pn, pts.Pg_p, dir);

  let lowerFaceHeightPct: number | null = null;
  const bot = pts.Pg_p || pts.Me;
  if (pts.G_p && pts.Sn && bot) {
    const total = Math.abs(bot.y - pts.G_p.y);
    if (total > 10) {
      lowerFaceHeightPct = (Math.abs(bot.y - pts.Sn.y) / total) * 100;
    }
  }

  return {
    sna,
    snb,
    anb,
    fma,
    u1sn,
    impa,
    interincisal,
    nasolabial,
    upperLipELineMm,
    lowerLipELineMm,
    lowerFaceHeightPct,
  };
}

export type IntraoralArchView = 'upper' | 'lower' | 'frontal';

export const FDI_UPPER_ORDER = [
  '17', '16', '15', '14', '13', '12', '11',
  '21', '22', '23', '24', '25', '26', '27',
] as const;

export const FDI_LOWER_ORDER = [
  '47', '46', '45', '44', '43', '42', '41',
  '31', '32', '33', '34', '35', '36', '37',
] as const;

const TOOTH_TYPE_NAMES: Record<string, string> = {
  '1': 'Central Incisor',
  '2': 'Lateral Incisor',
  '3': 'Canine',
  '4': '1st Premolar',
  '5': '2nd Premolar',
  '6': '1st Molar',
  '7': '2nd Molar',
  '8': '3rd Molar',
};

const QUADRANT_PREFIX: Record<string, string> = {
  '1': 'UR',
  '2': 'UL',
  '3': 'LL',
  '4': 'LR',
};

export function getFdiToothLabel(fdi: string): string {
  const clean = fdi.replace(/[^0-9]/g, '');
  if (clean.length === 2) {
    const q = clean[0];
    const t = clean[1];
    const quad = QUADRANT_PREFIX[q];
    const name = TOOTH_TYPE_NAMES[t];
    if (quad && name) {
      return `${quad}${t} ${name}`;
    }
  }
  return `Tooth #${fdi}`;
}

export function isUpperFdi(fdi: string): boolean {
  return fdi.startsWith('1') || fdi.startsWith('2');
}

export function isLowerFdi(fdi: string): boolean {
  return fdi.startsWith('3') || fdi.startsWith('4');
}

export function getFdiListForView(
  view: IntraoralArchView,
  frontalArch: 'upper' | 'lower' = 'upper'
): string[] {
  if (view === 'upper') return [...FDI_UPPER_ORDER];
  if (view === 'lower') return [...FDI_LOWER_ORDER];
  return frontalArch === 'lower' ? [...FDI_LOWER_ORDER] : [...FDI_UPPER_ORDER];
}

export function getNextUnmarkedFdi(
  markedFdis: string[],
  view: IntraoralArchView,
  frontalArch: 'upper' | 'lower' = 'upper',
  afterFdi?: string
): string {
  const list = getFdiListForView(view, frontalArch);
  const markedSet = new Set(markedFdis);
  const startIdx = afterFdi ? Math.max(0, list.indexOf(afterFdi) + 1) : 0;
  for (let i = startIdx; i < list.length; i++) {
    if (!markedSet.has(list[i])) return list[i];
  }
  for (let i = 0; i < startIdx; i++) {
    if (!markedSet.has(list[i])) return list[i];
  }
  return afterFdi && list.includes(afterFdi)
    ? list[Math.min(list.length - 1, list.indexOf(afterFdi))]
    : list[0];
}

export function rotatePointAroundCenter(
  pt: Point2D,
  cx: number,
  cy: number,
  angleDeg: number
): Point2D {
  if (Math.abs(angleDeg) < 0.0001) return { ...pt };
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = pt.x - cx;
  const dy = pt.y - cy;
  return {
    x: cx + dx * c - dy * s,
    y: cy + dx * s + dy * c,
  };
}

export function rotateArchCurve(
  curve: Point2D[],
  angleDeg: number,
  cx: number,
  cy: number
): Point2D[] {
  if (Math.abs(angleDeg) < 0.0001) return curve.map((p) => ({ ...p }));
  return curve.map((p) => rotatePointAroundCenter(p, cx, cy, angleDeg));
}

/**
 * Generates an anatomical horseshoe arch curve:
 * - isUpper = true:  open horseshoe facing BOTTOM (incisor apex at top, molars down)
 * - isUpper = false: open horseshoe facing TOP (incisor apex at bottom, molars up)
 * Supports optional rotationDeg around the arch centroid.
 */
export function generateIdealArchCurve(
  midlineX: number,
  anteriorY: number,
  archWidthPx: number,
  archDepthPx: number,
  isUpper = true,
  numSamples = 60,
  rotationDeg = 0
): Point2D[] {
  const pts: Point2D[] = [];
  const halfW = archWidthPx / 2;
  const sign = isUpper ? 1 : -1;
  for (let i = 0; i <= numSamples; i++) {
    const u = (i / numSamples) * 2 - 1;
    const x = midlineX + u * halfW;
    const yOffset = (0.72 * (u * u) + 0.28 * (u * u * u * u)) * archDepthPx;
    const y = anteriorY + sign * yOffset;
    pts.push({ x, y });
  }
  if (Math.abs(rotationDeg) > 0.001) {
    const centerY = anteriorY + sign * archDepthPx * 0.5;
    return rotateArchCurve(pts, rotationDeg, midlineX, centerY);
  }
  return pts;
}

function snapGroupToCurve(
  group: ToothStickerState[],
  curve: Point2D[],
  orderList?: readonly string[]
): Array<{ id: string; x: number; y: number; rot: number }> {
  if (curve.length < 3 || group.length === 0) {
    return group.map((s) => ({ id: s.id, x: s.x, y: s.y, rot: s.rot }));
  }

  // Compute cumulative arc length along the target curve
  const cumLen: number[] = [0];
  for (let i = 1; i < curve.length; i++) {
    cumLen.push(
      cumLen[i - 1] +
        Math.hypot(curve[i].x - curve[i - 1].x, curve[i].y - curve[i - 1].y)
    );
  }
  const totalLen = Math.max(1, cumLen[cumLen.length - 1]);

  const sampleAtDist = (dist: number): { x: number; y: number; rot: number } => {
    const clamped = Math.max(0, Math.min(totalLen, dist));
    let idx = 0;
    while (idx < cumLen.length - 2 && cumLen[idx + 1] < clamped) idx++;
    const segLen = Math.max(0.0001, cumLen[idx + 1] - cumLen[idx]);
    const t = (clamped - cumLen[idx]) / segLen;
    const x = curve[idx].x + (curve[idx + 1].x - curve[idx].x) * t;
    const y = curve[idx].y + (curve[idx + 1].y - curve[idx].y) * t;
    const pPrev = curve[Math.max(0, idx - 2)];
    const pNext = curve[Math.min(curve.length - 1, idx + 2)];
    const tangent = Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x);
    return {
      x,
      y,
      rot: Math.max(-0.75, Math.min(0.75, tangent * 0.22)),
    };
  };

  // Check if most teeth in this group have valid FDI numbers in orderList
  const activeTeeth = group.filter((s) => !s.ghost);
  const fdiOrdered =
    orderList &&
    activeTeeth.length >= 2 &&
    activeTeeth.every((s) => orderList.includes(s.fdi));

  if (fdiOrdered && orderList) {
    // Place teeth cleanly in anatomical FDI sequence along the horseshoe arch
    const sorted = [...activeTeeth].sort(
      (a, b) => orderList.indexOf(a.fdi) - orderList.indexOf(b.fdi)
    );
    const minSlot = orderList.indexOf(sorted[0].fdi);
    const maxSlot = orderList.indexOf(sorted[sorted.length - 1].fdi);
    const span = Math.max(1, maxSlot - minSlot);
    const padStart = totalLen * 0.06;
    const usableLen = totalLen * 0.88;

    const placedMap = new Map<string, { x: number; y: number; rot: number }>();
    for (const s of sorted) {
      const slot = orderList.indexOf(s.fdi);
      const frac = (slot - minSlot) / span;
      placedMap.set(s.id, sampleAtDist(padStart + frac * usableLen));
    }

    return group.map((s) => {
      if (s.ghost) return { id: s.id, x: s.x, y: s.y, rot: s.rot };
      const hit = placedMap.get(s.id);
      return hit
        ? { id: s.id, x: hit.x, y: hit.y, rot: hit.rot }
        : { id: s.id, x: s.x, y: s.y, rot: s.rot };
    });
  }

  // Fallback: nearest-point projection onto the curve (for custom/unlabeled teeth)
  return group.map((s) => {
    if (s.ghost) {
      return { id: s.id, x: s.x, y: s.y, rot: s.rot };
    }
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < curve.length; i++) {
      const d = Math.hypot(curve[i].x - s.x, curve[i].y - s.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const targetPt = curve[bestIdx];
    const pPrev = curve[Math.max(0, bestIdx - 2)];
    const pNext = curve[Math.min(curve.length - 1, bestIdx + 2)];
    let newRot = 0;
    if (pPrev && pNext) {
      const tangentAngle = Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x);
      newRot = Math.max(-0.6, Math.min(0.6, tangentAngle * 0.15));
    }
    return {
      id: s.id,
      x: targetPt.x,
      y: targetPt.y,
      rot: newRot,
    };
  });
}

export function snapStickersToArchCurve(
  stickers: ToothStickerState[],
  archCurve: Point2D[],
  viewMode: IntraoralArchView = 'upper'
): Array<{ id: string; x: number; y: number; rot: number }> {
  if (archCurve.length < 3 || stickers.length === 0) {
    return stickers.map((s) => ({ id: s.id, x: s.x, y: s.y, rot: s.rot }));
  }

  if (viewMode === 'frontal') {
    const upperGroup = stickers.filter((s) => isUpperFdi(s.fdi));
    const lowerGroup = stickers.filter((s) => isLowerFdi(s.fdi));
    const otherGroup = stickers.filter(
      (s) => !isUpperFdi(s.fdi) && !isLowerFdi(s.fdi)
    );
    const lowerCurve = archCurve.map((p) => ({ x: p.x, y: p.y + 66 }));
    const results = new Map<string, { id: string; x: number; y: number; rot: number }>();
    for (const r of snapGroupToCurve(upperGroup, archCurve, FDI_UPPER_ORDER)) {
      results.set(r.id, r);
    }
    for (const r of snapGroupToCurve(lowerGroup, lowerCurve, FDI_LOWER_ORDER)) {
      results.set(r.id, r);
    }
    for (const r of snapGroupToCurve(otherGroup, archCurve)) {
      results.set(r.id, r);
    }
    return stickers.map(
      (s) => results.get(s.id) || { id: s.id, x: s.x, y: s.y, rot: s.rot }
    );
  }

  const order = viewMode === 'lower' ? FDI_LOWER_ORDER : FDI_UPPER_ORDER;
  return snapGroupToCurve(stickers, archCurve, order);
}


export type BjorkRotationPattern = 'anterior' | 'neutral' | 'posterior';

export interface GrowthProjectionParams {
  enabled: boolean;
  years: number;
  age: number;
  sex: 'female' | 'male';
  bjorkPattern: BjorkRotationPattern;
}

export interface SoftTissueGrowthResult {
  deltas: Record<string, { dx: number; dy: number }>;
  estimatedLafhPct: number | null;
  estimatedGonialDeg: number | null;
  suggestedPattern: BjorkRotationPattern;
  projectedChinForwardMm: number;
  projectedChinVerticalMm: number;
  projectedNoseGrowthMm: number;
  pxPerMmEstimate: number;
}

/**
 * Computes anatomically accurate circular Mandibular Autorotation around the Condylar Hinge Axis
 * (approximated slightly anterior to the Tragus landmark `Tr`).
 *
 * Sign convention:
 * - angleDeg < 0 (Counter-Clockwise / Closing): chin (Pg', Me') swings UP and FORWARD.
 * - angleDeg > 0 (Clockwise / Opening): chin (Pg', Me') swings DOWN and BACKWARD.
 */
export function computeMandibularAutorotationDeltas(
  pins: Record<string, Point2D>,
  angleDeg: number,
  facingRight = true
): Record<string, { dx: number; dy: number }> {
  const zero: Record<string, { dx: number; dy: number }> = {
    Sn: { dx: 0, dy: 0 },
    Ls: { dx: 0, dy: 0 },
    St: { dx: 0, dy: 0 },
    Li: { dx: 0, dy: 0 },
    Pg: { dx: 0, dy: 0 },
    Me: { dx: 0, dy: 0 },
  };
  if (Math.abs(angleDeg) < 0.01) return zero;

  const dir = facingRight ? 1 : -1;
  const hinge: Point2D = pins.Tr
    ? { x: pins.Tr.x + dir * 12, y: pins.Tr.y + 4 }
    : pins.G && pins.C
    ? {
        x: pins.G.x - dir * Math.abs(pins.C.y - pins.G.y) * 0.44,
        y: pins.G.y + Math.abs(pins.C.y - pins.G.y) * 0.27,
      }
    : { x: 365, y: 290 };

  const rad = ((angleDeg * Math.PI) / 180) * dir;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotatePoint = (p: Point2D | undefined, coupling: number) => {
    if (!p) return { dx: 0, dy: 0 };
    const vx = p.x - hinge.x;
    const vy = p.y - hinge.y;
    const rx = hinge.x + vx * cos - vy * sin;
    const ry = hinge.y + vx * sin + vy * cos;
    return {
      dx: (rx - p.x) * coupling,
      dy: (ry - p.y) * coupling,
    };
  };

  return {
    Sn: { dx: 0, dy: 0 },
    Ls: { dx: 0, dy: 0 },
    St: rotatePoint(pins.St, 0.35),
    Li: rotatePoint(pins.Li, 0.72),
    Pg: rotatePoint(pins.Pg, 1.0),
    Me: rotatePoint(pins.Me, 1.0),
  };
}

export const MAX_MENTALIS_RELAX_MM = 1.5;

/**
 * Computes subtle Soft-Tissue Mentalis Relaxation deltas for Class II extraction / lip-incompetence
 * cases where retracting flared incisors relieves mentalis strain and allows the chin pad (Pg')
 * to uncurl slightly without simulating bony chin surgery. Strictly capped at 1.5 mm.
 */
export function computeMentalisRelaxationDeltas(
  relaxMm: number,
  facingRight = true
): Record<string, { dx: number; dy: number }> {
  const clamped = Math.max(0, Math.min(MAX_MENTALIS_RELAX_MM, relaxMm));
  const zero = {
    Sn: { dx: 0, dy: 0 },
    Ls: { dx: 0, dy: 0 },
    St: { dx: 0, dy: 0 },
    Li: { dx: 0, dy: 0 },
    Pg: { dx: 0, dy: 0 },
    Me: { dx: 0, dy: 0 },
  };
  if (clamped <= 0.01) return zero;

  const dir = facingRight ? 1 : -1;
  const px = clamped * PX_PER_MM;

  return {
    Sn: { dx: 0, dy: 0 },
    Ls: { dx: 0, dy: 0 },
    St: { dx: 0, dy: 0 },
    // Subtle lower-lip tension release downward
    Li: { dx: 0, dy: px * 0.2 },
    // Soft-tissue pogonion pad uncurls subtly forward and minimally upward
    Pg: { dx: dir * px, dy: -px * 0.22 },
    // Menton pad softens gently forward/downward
    Me: { dx: dir * px * 0.45, dy: px * 0.25 },
  };
}

/**
 * Proportion-Based Soft-Tissue Growth Estimator (Ricketts Facial Axis & Björk Rotation Archetypes).
 *
 * Educational chairside estimation based on soft-tissue facial proportions and longitudinal
 * adolescent soft-tissue norms (Subtelny 1959, Nanda 1990, Bishara 1998). Not a substitute for
 * radiographic cephalometric VTO.
 */
export function computeSoftTissueGrowthProjection(
  pins: Record<string, Point2D>,
  params: GrowthProjectionParams
): SoftTissueGrowthResult {
  const dir = pins.Pn && pins.G ? (pins.Pn.x >= pins.G.x ? 1 : -1) : 1;

  let estimatedLafhPct: number | null = null;
  const bottomChin = pins.Me || pins.Pg;
  if (pins.G && pins.Sn && bottomChin) {
    const totalH = Math.abs(bottomChin.y - pins.G.y);
    if (totalH > 20) {
      estimatedLafhPct = (Math.abs(bottomChin.y - pins.Sn.y) / totalH) * 100;
    }
  }

  let estimatedGonialDeg: number | null = null;
  if (pins.Tr && pins.Go && bottomChin) {
    estimatedGonialDeg = angle3Points(pins.Tr, pins.Go, bottomChin);
  }

  let suggestedPattern: BjorkRotationPattern = 'neutral';
  if (
    (estimatedLafhPct !== null && estimatedLafhPct < 51) ||
    (estimatedGonialDeg !== null && estimatedGonialDeg < 120)
  ) {
    suggestedPattern = 'anterior';
  } else if (
    (estimatedLafhPct !== null && estimatedLafhPct > 57.5) ||
    (estimatedGonialDeg !== null && estimatedGonialDeg > 134)
  ) {
    suggestedPattern = 'posterior';
  }

  const midFacePx =
    pins.G && pins.Sn ? Math.abs(pins.Sn.y - pins.G.y) : 125;
  const pxPerMmEstimate = Math.max(1.8, Math.min(5.5, midFacePx / 60));

  const zeroDeltas: Record<string, { dx: number; dy: number }> = {
    Pn: { dx: 0, dy: 0 },
    Sn: { dx: 0, dy: 0 },
    Ls: { dx: 0, dy: 0 },
    St: { dx: 0, dy: 0 },
    Li: { dx: 0, dy: 0 },
    Pg: { dx: 0, dy: 0 },
    Me: { dx: 0, dy: 0 },
  };

  if (!params.enabled || params.years <= 0) {
    return {
      deltas: zeroDeltas,
      estimatedLafhPct,
      estimatedGonialDeg,
      suggestedPattern,
      projectedChinForwardMm: 0,
      projectedChinVerticalMm: 0,
      projectedNoseGrowthMm: 0,
      pxPerMmEstimate,
    };
  }

  const peakAge = params.sex === 'female' ? 11.8 : 13.8;
  const stopAge = params.sex === 'female' ? 16.2 : 18.5;
  const steps = Math.max(4, Math.round(params.years * 4));
  const dt = params.years / steps;
  let effectiveGrowthUnits = 0;

  for (let i = 0; i < steps; i++) {
    const a = params.age + (i + 0.5) * dt;
    if (a >= stopAge) continue;
    const distFromPeak = Math.abs(a - peakAge);
    const pubertalBoost =
      0.65 + 0.75 * Math.exp(-(distFromPeak * distFromPeak) / 4.5);
    const taper = Math.max(0, Math.min(1, (stopAge - a) / 2.0));
    const sexScale = params.sex === 'male' ? 1.12 : 0.92;
    effectiveGrowthUnits += dt * pubertalBoost * taper * sexScale;
  }

  const noseFwdMm = 1.15 * effectiveGrowthUnits;
  const noseDownMm = 0.75 * effectiveGrowthUnits;

  let chinFwdRate = 1.25;
  let chinDownRate = 1.15;
  if (params.bjorkPattern === 'anterior') {
    chinFwdRate = 1.75;
    chinDownRate = 0.65;
  } else if (params.bjorkPattern === 'posterior') {
    chinFwdRate = 0.35;
    chinDownRate = 1.9;
  }

  const chinFwdMm = chinFwdRate * effectiveGrowthUnits;
  const chinDownMm = chinDownRate * effectiveGrowthUnits;
  const toPx = (mm: number) => mm * pxPerMmEstimate;

  return {
    deltas: {
      Pn: { dx: dir * toPx(noseFwdMm), dy: toPx(noseDownMm) },
      Sn: { dx: dir * toPx(noseFwdMm * 0.55), dy: toPx(noseDownMm * 0.65) },
      Ls: {
        dx: dir * toPx(noseFwdMm * 0.35 + chinFwdMm * 0.15),
        dy: toPx(chinDownMm * 0.42),
      },
      St: {
        dx: dir * toPx(chinFwdMm * 0.32),
        dy: toPx(chinDownMm * 0.52),
      },
      Li: {
        dx: dir * toPx(chinFwdMm * 0.58),
        dy: toPx(chinDownMm * 0.68),
      },
      Pg: {
        dx: dir * toPx(chinFwdMm),
        dy: toPx(chinDownMm),
      },
      Me: {
        dx: dir * toPx(chinFwdMm * 0.88),
        dy: toPx(chinDownMm * 1.12),
      },
    },
    estimatedLafhPct,
    estimatedGonialDeg,
    suggestedPattern,
    projectedChinForwardMm: chinFwdMm,
    projectedChinVerticalMm: chinDownMm,
    projectedNoseGrowthMm: Math.hypot(noseFwdMm, noseDownMm),
    pxPerMmEstimate,
  };
}

/**
 * Clamped linear landmark stepping. Never wraps modulo from the last landmark
 * back to the first landmark (preventing accidental overwrites of Glabella G').
 */
export function stepLandmarkIndex(
  currentIndex: number,
  delta: number,
  total: number
): number {
  if (total <= 0) return 0;
  const safeCurrent =
    currentIndex < 0 ? 0 : currentIndex >= total ? total - 1 : currentIndex;
  return Math.max(0, Math.min(total - 1, safeCurrent + delta));
}
