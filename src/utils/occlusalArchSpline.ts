import {
  IntraoralArchView,
  Point2D,
  ToothStickerState,
  PX_PER_MM,
} from './orthoMath';

export type ArchFormPreset = 'ovoid' | 'tapered' | 'square';

export type OcclusalAnchorStrategy = 'balanced' | 'max_anchor' | 'min_anchor';

export type ArchControlHandleId =
  | 'molar1'
  | 'canine1'
  | 'midline'
  | 'canine2'
  | 'molar2';

export interface OcclusalThreePointRef {
  view: 'upper' | 'lower';
  /** Upper: Q1 Molar (16/17); Lower: Q3 Molar (36/37) */
  p1: Point2D;
  /** Upper: 11/21 midline; Lower: 31/41 midline */
  midline: Point2D;
  /** Upper: Q2 Molar (26/27); Lower: Q4 Molar (46/47) */
  p3: Point2D;
}

export interface OcclusalOrientationFrame {
  view: 'upper' | 'lower';
  cPost: Point2D;
  eAnt: Point2D;
  eTrans: Point2D;
  halfWidthPx: number;
  widthPx: number;
  depthPx: number;
  /** Exact canvas viewRotationDeg needed to orient Upper upright (incisors top) or Lower upright (incisors bottom) */
  straightenDeg: number;
  /** True when the photo is horizontally mirrored relative to standard mirror-corrected orthodontic view */
  isMirrored: boolean;
  q1Label: 'Q1' | 'Q3';
  q2Label: 'Q2' | 'Q4';
}

export interface OcclusalArchSplineState {
  view: 'upper' | 'lower';
  refPoints: OcclusalThreePointRef;
  preset: ArchFormPreset;
  handles: Record<ArchControlHandleId, Point2D>;
  mirrorSymmetry: boolean;
  /** Baseline curve arc length in px right after 3-point reference placement */
  baselineArchLengthPx: number;
  /** Reference baseline curve used to compute rotation-invariant delta angles for tooth stickers */
  baselineCurve: Point2D[];
}

export const ARCH_CONTROL_HANDLE_ORDER: readonly ArchControlHandleId[] = [
  'molar1',
  'canine1',
  'midline',
  'canine2',
  'molar2',
];

const PRESET_FACTORS: Record<
  ArchFormPreset,
  { wFactor: number; dFactor: number; anteriorTension: number }
> = {
  ovoid: { wFactor: 0.76, dFactor: 0.66, anteriorTension: 0.5 },
  tapered: { wFactor: 0.63, dFactor: 0.58, anteriorTension: 0.42 },
  square: { wFactor: 0.86, dFactor: 0.78, anteriorTension: 0.62 },
};

function normalizeDeg180(deg: number): number {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d === -180 && deg > 0) d = 180;
  return Number(d.toFixed(1));
}

function wrapAngleRad(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Computes an orthonormal clinical orientation frame from the 3 clinician-placed points:
 * - Upper: Q1 Molar (p1) -> Midline -> Q2 Molar (p3)
 * - Lower: Q3 Molar (p1) -> Midline -> Q4 Molar (p3)
 */
export function computeOrientationFrame(
  ref: OcclusalThreePointRef
): OcclusalOrientationFrame {
  const cPost: Point2D = {
    x: (ref.p1.x + ref.p3.x) / 2,
    y: (ref.p1.y + ref.p3.y) / 2,
  };

  const vx = ref.midline.x - cPost.x;
  const vy = ref.midline.y - cPost.y;
  const rawDepth = Math.hypot(vx, vy);
  const depthPx = Math.max(24, rawDepth);
  const eAnt: Point2D =
    rawDepth > 1e-3
      ? { x: vx / rawDepth, y: vy / rawDepth }
      : { x: 0, y: ref.view === 'upper' ? -1 : 1 };

  // Orthogonalize transverse axis (p1 -> p3) against anterior midline axis eAnt
  const txRaw = ref.p3.x - ref.p1.x;
  const tyRaw = ref.p3.y - ref.p1.y;
  const dotAnt = txRaw * eAnt.x + tyRaw * eAnt.y;
  const txOrtho = txRaw - dotAnt * eAnt.x;
  const tyOrtho = tyRaw - dotAnt * eAnt.y;
  const orthoLen = Math.hypot(txOrtho, tyOrtho);

  const eTrans: Point2D =
    orthoLen > 1e-3
      ? { x: txOrtho / orthoLen, y: tyOrtho / orthoLen }
      : { x: -eAnt.y, y: eAnt.x };

  const halfWidthPx = Math.max(24, orthoLen / 2);

  // Standard mirror-corrected orthodontic view:
  // - Upper (incisors UP, eAnt ≈ (0,-1)): Q1 is viewer-left, Q2 is viewer-right => eTrans ≈ (+1, 0) => cross(eTrans, eAnt) = -1 < 0
  // - Lower (incisors DOWN, eAnt ≈ (0,+1)): Q3 is viewer-right, Q4 is viewer-left => eTrans ≈ (-1, 0) => cross(eTrans, eAnt) = -1 < 0
  const cross = eTrans.x * eAnt.y - eTrans.y * eAnt.x;
  const isMirrored = cross > 0;

  const curAngle = Math.atan2(eAnt.y, eAnt.x);
  const targetAngle = ref.view === 'upper' ? -Math.PI / 2 : Math.PI / 2;
  const straightenDeg = normalizeDeg180(
    ((targetAngle - curAngle) * 180) / Math.PI
  );

  return {
    view: ref.view,
    cPost,
    eAnt,
    eTrans,
    halfWidthPx,
    widthPx: halfWidthPx * 2,
    depthPx,
    straightenDeg,
    isMirrored,
    q1Label: ref.view === 'upper' ? 'Q1' : 'Q3',
    q2Label: ref.view === 'upper' ? 'Q2' : 'Q4',
  };
}

export function localToWorld(
  frame: OcclusalOrientationFrame,
  u: number,
  v: number
): Point2D {
  return {
    x: frame.cPost.x + u * frame.eTrans.x + v * frame.eAnt.x,
    y: frame.cPost.y + u * frame.eTrans.y + v * frame.eAnt.y,
  };
}

export function worldToLocal(
  frame: OcclusalOrientationFrame,
  pt: Point2D
): { u: number; v: number } {
  const dx = pt.x - frame.cPost.x;
  const dy = pt.y - frame.cPost.y;
  return {
    u: dx * frame.eTrans.x + dy * frame.eTrans.y,
    v: dx * frame.eAnt.x + dy * frame.eAnt.y,
  };
}

export function computeCurveLengthPx(curve: Point2D[]): number {
  let total = 0;
  for (let i = 1; i < curve.length; i++) {
    total += Math.hypot(curve[i].x - curve[i - 1].x, curve[i].y - curve[i - 1].y);
  }
  return total;
}

/**
 * Evaluates a smooth Centripetal Catmull-Rom spline passing cleanly through all
 * 5 anatomical control handles: [molar1, canine1, midline, canine2, molar2].
 * Guarantees even number of samples so curve[samples/2] is exactly `midline`.
 */
export function evaluateArchSplineCurve(
  handles: Record<ArchControlHandleId, Point2D>,
  numSamplesPerSegment = 16
): Point2D[] {
  const pts: Point2D[] = [
    handles.molar1,
    handles.canine1,
    handles.midline,
    handles.canine2,
    handles.molar2,
  ];

  // Extrapolate phantom start/end tangents smoothly beyond the posterior molars
  const pStart: Point2D = {
    x: pts[0].x + (pts[0].x - pts[1].x),
    y: pts[0].y + (pts[0].y - pts[1].y),
  };
  const pEnd: Point2D = {
    x: pts[4].x + (pts[4].x - pts[3].x),
    y: pts[4].y + (pts[4].y - pts[3].y),
  };
  const ext = [pStart, ...pts, pEnd];

  const alpha = 0.5; // Centripetal parameterization — prevents loops & cusps
  const distAlpha = (a: Point2D, b: Point2D): number => {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    return Math.pow(Math.max(1e-3, d), alpha);
  };

  const evalSegment = (
    p0: Point2D,
    p1: Point2D,
    p2: Point2D,
    p3: Point2D,
    tNorm: number
  ): Point2D => {
    const t0 = 0;
    const t1 = t0 + distAlpha(p0, p1);
    const t2 = t1 + distAlpha(p1, p2);
    const t3 = t2 + distAlpha(p2, p3);
    const t = t1 + tNorm * (t2 - t1);

    const lerpPt = (a: Point2D, b: Point2D, ta: number, tb: number): Point2D => {
      const denom = Math.max(1e-6, tb - ta);
      const w1 = (tb - t) / denom;
      const w2 = (t - ta) / denom;
      return { x: a.x * w1 + b.x * w2, y: a.y * w1 + b.y * w2 };
    };

    const a1 = lerpPt(p0, p1, t0, t1);
    const a2 = lerpPt(p1, p2, t1, t2);
    const a3 = lerpPt(p2, p3, t2, t3);
    const b1 = lerpPt(a1, a2, t0, t2);
    const b2 = lerpPt(a2, a3, t1, t3);
    return lerpPt(b1, b2, t1, t2);
  };

  const out: Point2D[] = [];
  for (let seg = 0; seg < 4; seg++) {
    const p0 = ext[seg];
    const p1 = ext[seg + 1];
    const p2 = ext[seg + 2];
    const p3 = ext[seg + 3];
    const steps = Math.max(4, numSamplesPerSegment);
    for (let i = 0; i < steps; i++) {
      out.push(evalSegment(p0, p1, p2, p3, i / steps));
    }
  }
  out.push({ ...pts[4] });
  return out;
}

/**
 * Generates a full 5-handle symmetric arch spline fitted to the 3 reference points
 * for the selected clinical arch form (Ovoid, Tapered, or Square).
 */
export function buildArchSplineFromThreePoints(
  ref: OcclusalThreePointRef,
  preset: ArchFormPreset = 'ovoid',
  mirrorSymmetry = true,
  existingBaselineLengthPx?: number,
  existingBaselineCurve?: Point2D[]
): OcclusalArchSplineState {
  const frame = computeOrientationFrame(ref);
  const { wFactor, dFactor } = PRESET_FACTORS[preset];

  const handles: Record<ArchControlHandleId, Point2D> = {
    molar1: localToWorld(frame, -frame.halfWidthPx, 0),
    canine1: localToWorld(
      frame,
      -frame.halfWidthPx * wFactor,
      frame.depthPx * dFactor
    ),
    midline: localToWorld(frame, 0, frame.depthPx),
    canine2: localToWorld(
      frame,
      frame.halfWidthPx * wFactor,
      frame.depthPx * dFactor
    ),
    molar2: localToWorld(frame, frame.halfWidthPx, 0),
  };

  const curve = evaluateArchSplineCurve(handles);
  const lengthPx = computeCurveLengthPx(curve);

  return {
    view: ref.view,
    refPoints: {
      view: ref.view,
      p1: { ...ref.p1 },
      midline: { ...ref.midline },
      p3: { ...ref.p3 },
    },
    preset,
    handles,
    mirrorSymmetry,
    baselineArchLengthPx: existingBaselineLengthPx ?? lengthPx,
    baselineCurve: existingBaselineCurve ?? curve,
  };
}

/**
 * Updates one of the 5 spline control handles when dragged by the clinician.
 * - When `mirrorSymmetry` is ON:
 *   - Dragging a molar or canine-premolar handle symmetrically mirrors the contralateral handle across the midline axis.
 *   - Dragging the anterior midline handle glides cleanly along the midline axis (proclination / retraction).
 * - When `mirrorSymmetry` is OFF:
 *   - Any handle moves freely in 2D for asymmetric mechanics (unilateral mesialisation, midline shift, asymmetric expansion).
 */
export function updateSplineHandle(
  state: OcclusalArchSplineState,
  handleId: ArchControlHandleId,
  nextWorldPt: Point2D
): { nextState: OcclusalArchSplineState; curve: Point2D[] } {
  const frame = computeOrientationFrame(state.refPoints);
  const nextHandles: Record<ArchControlHandleId, Point2D> = {
    molar1: { ...state.handles.molar1 },
    canine1: { ...state.handles.canine1 },
    midline: { ...state.handles.midline },
    canine2: { ...state.handles.canine2 },
    molar2: { ...state.handles.molar2 },
  };

  if (!state.mirrorSymmetry) {
    nextHandles[handleId] = { x: nextWorldPt.x, y: nextWorldPt.y };
  } else {
    const local = worldToLocal(frame, nextWorldPt);
    if (handleId === 'midline') {
      // Constrain anterior midline handle along the symmetry axis for pure proclination / retraction
      nextHandles.midline = localToWorld(frame, 0, local.v);
    } else if (handleId === 'molar1') {
      const clampedU = Math.min(-18, local.u);
      nextHandles.molar1 = localToWorld(frame, clampedU, local.v);
      nextHandles.molar2 = localToWorld(frame, -clampedU, local.v);
    } else if (handleId === 'molar2') {
      const clampedU = Math.max(18, local.u);
      nextHandles.molar2 = localToWorld(frame, clampedU, local.v);
      nextHandles.molar1 = localToWorld(frame, -clampedU, local.v);
    } else if (handleId === 'canine1') {
      const clampedU = Math.min(-14, local.u);
      nextHandles.canine1 = localToWorld(frame, clampedU, local.v);
      nextHandles.canine2 = localToWorld(frame, -clampedU, local.v);
    } else if (handleId === 'canine2') {
      const clampedU = Math.max(14, local.u);
      nextHandles.canine2 = localToWorld(frame, clampedU, local.v);
      nextHandles.canine1 = localToWorld(frame, -clampedU, local.v);
    }
  }

  const nextState: OcclusalArchSplineState = {
    ...state,
    handles: nextHandles,
  };
  const curve = evaluateArchSplineCurve(nextHandles);
  return { nextState, curve };
}

export function computeArchPerimeterDeltaMm(
  currentCurve: Point2D[],
  baselineArchLengthPx: number,
  pxPerMm: number = PX_PER_MM
): number {
  const safeScale = Math.max(1, pxPerMm);
  const currentPx = computeCurveLengthPx(currentCurve);
  return Number(((currentPx - baselineArchLengthPx) / safeScale).toFixed(1));
}

/**
 * Infers a sensible default 3-point reference from an existing archCurve (for cases that
 * already have a curve before the clinician manually places the 3 points).
 */
export function inferThreePointRefFromCurve(
  view: 'upper' | 'lower',
  curve: Point2D[]
): OcclusalThreePointRef | null {
  if (curve.length < 5) return null;
  const first = curve[0];
  const mid = curve[Math.floor(curve.length / 2)];
  const last = curve[curve.length - 1];
  if (
    Math.hypot(last.x - first.x, last.y - first.y) < 30 ||
    Math.hypot(mid.x - (first.x + last.x) / 2, mid.y - (first.y + last.y) / 2) < 20
  ) {
    return null;
  }
  // For Lower, demo curve goes left (Q4) -> right (Q3); p1 should be Q3 and p3 should be Q4
  // Check handedness so Q1->Q2 (upper) and Q3->Q4 (lower) follow standard convention
  const refAsIs: OcclusalThreePointRef = {
    view,
    p1: { ...first },
    midline: { ...mid },
    p3: { ...last },
  };
  const frameAsIs = computeOrientationFrame(refAsIs);
  if (view === 'lower' && frameAsIs.isMirrored) {
    return {
      view,
      p1: { ...last },
      midline: { ...mid },
      p3: { ...first },
    };
  }
  return refAsIs;
}

interface SampledCurvePoint {
  x: number;
  y: number;
  tangentRad: number;
}

function buildArcLengthSampler(pts: Point2D[]): {
  totalLen: number;
  sample: (dist: number) => SampledCurvePoint;
  nearestTangent: (target: Point2D) => number;
} {
  const cumLen: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cumLen.push(
      cumLen[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    );
  }
  const totalLen = Math.max(1, cumLen[cumLen.length - 1]);

  const tangentAtIdx = (idx: number): number => {
    const pPrev = pts[Math.max(0, idx - 1)];
    const pNext = pts[Math.min(pts.length - 1, idx + 1)];
    return Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x);
  };

  const sample = (dist: number): SampledCurvePoint => {
    const clamped = Math.max(0, Math.min(totalLen, dist));
    let idx = 0;
    while (idx < cumLen.length - 2 && cumLen[idx + 1] < clamped) idx++;
    const segLen = Math.max(1e-4, cumLen[idx + 1] - cumLen[idx]);
    const t = (clamped - cumLen[idx]) / segLen;
    const x = pts[idx].x + (pts[idx + 1].x - pts[idx].x) * t;
    const y = pts[idx].y + (pts[idx + 1].y - pts[idx].y) * t;
    return { x, y, tangentRad: tangentAtIdx(idx) };
  };

  const nearestTangent = (target: Point2D): number => {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - target.x, pts[i].y - target.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return tangentAtIdx(bestIdx);
  };

  return { totalLen, sample, nearestTangent };
}

export interface ToothAnatomicalFrame {
  /** Native Mesial -> Distal axis angle (radians) in T0 cutout local coordinates */
  mdAxisRad: number;
  /** Outward Buccal / Labial axis angle (radians, perpendicular to mdAxisRad) in T0 cutout local coordinates */
  blAxisRad: number;
  /** +1 if blAxisRad = mdAxisRad + pi/2, -1 if blAxisRad = mdAxisRad - pi/2 */
  buccalSign: 1 | -1;
  /** True crown Mesio-Distal span in px along mdAxisRad */
  mdSpanPx: number;
  /** True crown Bucco-Lingual span in px along blAxisRad */
  blSpanPx: number;
  /** Offset of oriented box center along mdAxisRad from sticker origin */
  mdCenterOffset: number;
  /** Offset of oriented box center along blAxisRad from sticker origin */
  blCenterOffset: number;
  /** Whether axis came from clinician override, shape PCA, or local arch tangent */
  source: 'manual' | 'pca' | 'arch';
}

function alignAngleToReference(angleRad: number, refRad: number): number {
  const diff = wrapAngleRad(angleRad - refRad);
  if (Math.abs(diff) > Math.PI / 2) {
    return wrapAngleRad(angleRad + Math.PI);
  }
  return wrapAngleRad(angleRad);
}

/**
 * Uniformly resamples a closed tooth polygon perimeter and runs 2D PCA so stylus
 * point density never biases the estimated crown axes.
 */
export function computeResampledPolygonPCA(
  polyLocal: Point2D[],
  numSamples = 64
): {
  majorRad: number;
  minorRad: number;
  majorSpanPx: number;
  minorSpanPx: number;
  aspect: number;
} | null {
  if (!polyLocal || polyLocal.length < 4) return null;

  const n = polyLocal.length;
  const cumLen: number[] = [0];
  for (let i = 0; i < n; i++) {
    const a = polyLocal[i];
    const b = polyLocal[(i + 1) % n];
    cumLen.push(cumLen[i] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const perim = cumLen[n];
  if (perim < 8) return null;

  const samples: Point2D[] = [];
  let seg = 0;
  for (let k = 0; k < numSamples; k++) {
    const target = (k / numSamples) * perim;
    while (seg < n - 1 && cumLen[seg + 1] < target) seg++;
    const segLen = Math.max(1e-5, cumLen[seg + 1] - cumLen[seg]);
    const t = (target - cumLen[seg]) / segLen;
    const a = polyLocal[seg];
    const b = polyLocal[(seg + 1) % n];
    samples.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }

  let mx = 0;
  let my = 0;
  for (const p of samples) {
    mx += p.x;
    my += p.y;
  }
  mx /= samples.length;
  my /= samples.length;

  let cxx = 0;
  let cxy = 0;
  let cyy = 0;
  for (const p of samples) {
    const dx = p.x - mx;
    const dy = p.y - my;
    cxx += dx * dx;
    cxy += dx * dy;
    cyy += dy * dy;
  }
  cxx /= samples.length;
  cxy /= samples.length;
  cyy /= samples.length;

  const majorRad = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const minorRad = wrapAngleRad(majorRad + Math.PI / 2);

  const cosMaj = Math.cos(majorRad);
  const sinMaj = Math.sin(majorRad);
  const cosMin = Math.cos(minorRad);
  const sinMin = Math.sin(minorRad);

  let minMaj = Infinity;
  let maxMaj = -Infinity;
  let minMin = Infinity;
  let maxMin = -Infinity;
  for (const p of polyLocal) {
    const pmaj = p.x * cosMaj + p.y * sinMaj;
    const pmin = p.x * cosMin + p.y * sinMin;
    if (pmaj < minMaj) minMaj = pmaj;
    if (pmaj > maxMaj) maxMaj = pmaj;
    if (pmin < minMin) minMin = pmin;
    if (pmin > maxMin) maxMin = pmin;
  }

  const majorSpanPx = Math.max(4, maxMaj - minMaj);
  const minorSpanPx = Math.max(4, maxMin - minMin);
  return {
    majorRad: wrapAngleRad(majorRad),
    minorRad,
    majorSpanPx,
    minorSpanPx,
    aspect: majorSpanPx / Math.max(1e-3, minorSpanPx),
  };
}

function getQuadrantSideAndSlot(
  fdi: string,
  view: 'upper' | 'lower'
): { side: 1 | 2; slot: number } | null {
  const num = parseInt(fdi, 10);
  if (Number.isNaN(num)) return null;
  const quad = Math.floor(num / 10);
  const tooth = num % 10;
  if (tooth < 1 || tooth > 8) return null;

  if (view === 'upper') {
    if (quad === 1) return { side: 1, slot: tooth }; // Q1 -> side 1 (midline -> molar1)
    if (quad === 2) return { side: 2, slot: tooth }; // Q2 -> side 2 (midline -> molar2)
  } else {
    if (quad === 3) return { side: 1, slot: tooth }; // Q3 -> side 1 (midline -> molar1)
    if (quad === 4) return { side: 2, slot: tooth }; // Q4 -> side 2 (midline -> molar2)
  }
  return null;
}

/**
 * Checks whether existing FDI-tagged teeth on the photo physically sit on the opposite
 * sides of the midline compared to `p1` and `p3`. If so, swaps `p1` <-> `p3` so `Q1/Q2`
 * (or `Q3/Q4`) badges and arch halves match the clinician's actual teeth on the photo!
 */
export function alignThreePointRefToStickers(
  ref: OcclusalThreePointRef,
  stickers: ReadonlyArray<ToothStickerState>
): { ref: OcclusalThreePointRef; swapped: boolean } {
  if (stickers.length === 0) return { ref, swapped: false };
  const frame = computeOrientationFrame(ref);
  let votesMatch = 0;
  let votesSwapped = 0;

  for (const s of stickers) {
    if (s.ghost || s.isDuplicate) continue;
    const info = getQuadrantSideAndSlot(s.fdi, ref.view);
    if (!info) continue;
    const { u } = worldToLocal(frame, { x: s.ox, y: s.oy });
    if (Math.abs(u) < 6) continue; // ignore teeth sitting right on the midline
    const physicalSide: 1 | 2 = u < 0 ? 1 : 2;
    if (physicalSide === info.side) votesMatch++;
    else votesSwapped++;
  }

  if (votesSwapped > votesMatch) {
    return {
      ref: {
        view: ref.view,
        p1: { ...ref.p3 },
        midline: { ...ref.midline },
        p3: { ...ref.p1 },
      },
      swapped: true,
    };
  }
  return { ref, swapped: false };
}

/**
 * Resolves a tooth sticker's true anatomical Mesio-Distal (MD) and Bucco-Lingual (BL)
 * coordinate frame in T0 image coordinates:
 * - Honors clinician manual M -> D override (`mdAxisManual`)
 * - Uses morphology-aware PCA (Incisors: MD = long axis; Upper Premolars: MD = short axis;
 *   Molars/Canines: arch-guided to prevent 90-degree flips on square crowns)
 * - Always orients `blAxisRad` OUTWARD toward the Buccal/Labial side away from the palate/tongue
 */
export function resolveToothAnatomicalFrame(
  sticker: ToothStickerState,
  view: IntraoralArchView,
  splineState?: OcclusalArchSplineState | null,
  curve?: Point2D[]
): ToothAnatomicalFrame {
  // 1. Compute a reliable Mesial -> Distal reference tangent and palate/tongue center
  let refTangentRad = 0;
  let palateCenter: Point2D = { x: sticker.ox, y: sticker.oy + (view === 'lower' ? -80 : 80) };

  const activeCurve =
    curve && curve.length >= 5
      ? curve
      : splineState && splineState.baselineCurve.length >= 5
      ? splineState.baselineCurve
      : null;

  if (splineState && (view === 'upper' || view === 'lower')) {
    const frame = computeOrientationFrame(splineState.refPoints);
    palateCenter = localToWorld(frame, 0, frame.depthPx * 0.22);

    const baseCurve =
      splineState.baselineCurve.length >= 5
        ? splineState.baselineCurve
        : activeCurve || evaluateArchSplineCurve(splineState.handles);
    const midIdx = Math.floor(baseCurve.length / 2);
    const half1 = baseCurve.slice(0, midIdx + 1).reverse(); // Midline -> Molar 1 (Mesial -> Distal)
    const half2 = baseCurve.slice(midIdx); // Midline -> Molar 2 (Mesial -> Distal)

    const { u } = worldToLocal(frame, { x: sticker.ox, y: sticker.oy });
    const useHalf = u <= 0 ? half1 : half2;
    const sampler = buildArcLengthSampler(useHalf);
    refTangentRad = sampler.nearestTangent({ x: sticker.ox, y: sticker.oy });
  } else if (activeCurve && activeCurve.length >= 5) {
    const first = activeCurve[0];
    const last = activeCurve[activeCurve.length - 1];
    const mid = activeCurve[Math.floor(activeCurve.length / 2)];
    palateCenter = {
      x: (first.x + last.x) * 0.5,
      y: (first.y + last.y) * 0.5 + (mid.y - (first.y + last.y) * 0.5) * 0.22,
    };
    const midIdx = Math.floor(activeCurve.length / 2);
    const half1 = activeCurve.slice(0, midIdx + 1).reverse();
    const half2 = activeCurve.slice(midIdx);
    const d1 = Math.min(
      ...half1.map((p) => Math.hypot(p.x - sticker.ox, p.y - sticker.oy))
    );
    const d2 = Math.min(
      ...half2.map((p) => Math.hypot(p.x - sticker.ox, p.y - sticker.oy))
    );
    const sampler = buildArcLengthSampler(d1 <= d2 ? half1 : half2);
    refTangentRad = sampler.nearestTangent({ x: sticker.ox, y: sticker.oy });
  }

  // 2. Determine Mesio-Distal axis angle (rad)
  let mdAxisRad = refTangentRad;
  let source: 'manual' | 'pca' | 'arch' = 'arch';

  if (sticker.mdAxisManual && Number.isFinite(sticker.mdAxisRad)) {
    mdAxisRad = wrapAngleRad(sticker.mdAxisRad!);
    source = 'manual';
  } else if (view !== 'frontal' && sticker.polyLocal && sticker.polyLocal.length >= 4) {
    const pca = computeResampledPolygonPCA(sticker.polyLocal);
    if (pca) {
      const fdiNum = parseInt(sticker.fdi, 10);
      const quad = Number.isNaN(fdiNum) ? 0 : Math.floor(fdiNum / 10);
      const toothNum = Number.isNaN(fdiNum) ? 0 : fdiNum % 10;

      const isIncisor = toothNum === 1 || toothNum === 2;
      const isUpperPremolar =
        (quad === 1 || quad === 2) && (toothNum === 4 || toothNum === 5);
      const isLowerMolar =
        (quad === 3 || quad === 4) && (toothNum === 6 || toothNum === 7);

      if (isIncisor && pca.aspect >= 1.18) {
        // Incisors: occlusally elongated Mesio-Distally (incisal edge = major axis)
        const cand = alignAngleToReference(pca.majorRad, refTangentRad);
        if (Math.abs(wrapAngleRad(cand - refTangentRad)) <= (65 * Math.PI) / 180) {
          mdAxisRad = cand;
          source = 'pca';
        }
      } else if (isUpperPremolar && pca.aspect >= 1.14) {
        // Upper premolars: occlusally wider Bucco-Lingually, so Mesio-Distal is the SHORT (minor) axis!
        const cand = alignAngleToReference(pca.minorRad, refTangentRad);
        if (Math.abs(wrapAngleRad(cand - refTangentRad)) <= (55 * Math.PI) / 180) {
          mdAxisRad = cand;
          source = 'pca';
        }
      } else if (isLowerMolar && pca.aspect >= 1.16) {
        // Lower molars: slightly elongated Mesio-Distally
        const cand = alignAngleToReference(pca.majorRad, refTangentRad);
        if (Math.abs(wrapAngleRad(cand - refTangentRad)) <= (35 * Math.PI) / 180) {
          mdAxisRad = cand;
          source = 'pca';
        }
      } else if (pca.aspect >= 1.24) {
        // Other crowns (canines, upper molars, lower premolars): only snap to PCA if clearly elongated & close to arch
        const candMaj = alignAngleToReference(pca.majorRad, refTangentRad);
        const candMin = alignAngleToReference(pca.minorRad, refTangentRad);
        const diffMaj = Math.abs(wrapAngleRad(candMaj - refTangentRad));
        const diffMin = Math.abs(wrapAngleRad(candMin - refTangentRad));
        const bestCand = diffMaj <= diffMin ? candMaj : candMin;
        const bestDiff = Math.min(diffMaj, diffMin);
        if (bestDiff <= (28 * Math.PI) / 180) {
          mdAxisRad = bestCand;
          source = 'pca';
        }
      }
    }
  }

  // 3. Determine outward Buccal / Labial normal perpendicular to mdAxisRad
  const nPlus = { x: -Math.sin(mdAxisRad), y: Math.cos(mdAxisRad) };
  const outX = sticker.ox - palateCenter.x;
  const outY = sticker.oy - palateCenter.y;
  const dotOut = nPlus.x * outX + nPlus.y * outY;
  const buccalSign: 1 | -1 =
    Math.hypot(outX, outY) > 1e-2
      ? dotOut >= 0
        ? 1
        : -1
      : view === 'lower'
      ? 1
      : -1;
  const blAxisRad = wrapAngleRad(mdAxisRad + buccalSign * (Math.PI / 2));

  // 4. Project tooth polygon onto true MD and BL axes to measure exact spans
  const cosMd = Math.cos(mdAxisRad);
  const sinMd = Math.sin(mdAxisRad);
  const cosBl = Math.cos(blAxisRad);
  const sinBl = Math.sin(blAxisRad);

  let mdSpanPx: number;
  let blSpanPx: number;
  let mdCenterOffset = 0;
  let blCenterOffset = 0;

  if (sticker.polyLocal && sticker.polyLocal.length >= 3) {
    let minMd = Infinity;
    let maxMd = -Infinity;
    let minBl = Infinity;
    let maxBl = -Infinity;
    for (const p of sticker.polyLocal) {
      const pmd = p.x * cosMd + p.y * sinMd;
      const pbl = p.x * cosBl + p.y * sinBl;
      if (pmd < minMd) minMd = pmd;
      if (pmd > maxMd) maxMd = pmd;
      if (pbl < minBl) minBl = pbl;
      if (pbl > maxBl) maxBl = pbl;
    }
    mdSpanPx = Math.max(10, maxMd - minMd);
    blSpanPx = Math.max(10, maxBl - minBl);
    mdCenterOffset = (minMd + maxMd) * 0.5;
    blCenterOffset = (minBl + maxBl) * 0.5;
  } else {
    // Project axis-aligned fallback sticker box onto MD and BL axes
    mdSpanPx = Math.max(
      12,
      Math.abs(sticker.w * cosMd) + Math.abs(sticker.h * sinMd)
    );
    blSpanPx = Math.max(
      12,
      Math.abs(sticker.w * cosBl) + Math.abs(sticker.h * sinBl)
    );
  }

  return {
    mdAxisRad,
    blAxisRad,
    buccalSign,
    mdSpanPx,
    blSpanPx,
    mdCenterOffset,
    blCenterOffset,
    source,
  };
}

function getToothEffectiveMdWidthPx(
  s: ToothStickerState,
  atom: ToothAnatomicalFrame
): number {
  const iprScale = s.iprMm > 0 ? Math.max(0.74, 1 - s.iprMm * 0.22) : 1;
  return Math.max(10, atom.mdSpanPx * s.scaleX * iprScale);
}

/**
 * Adapts all active (non-ghost) teeth onto the sculpted 5-handle spline using:
 * - Physical-side quadrant lock (NEVER teleports teeth across the palate if Q1/Q2 points were clicked reversed or photo is mirrored!)
 * - True anatomical Mesio-Distal widths projected along each tooth's MD axis (never bucco-lingual bounding width!)
 * - True anatomical MD-axis derotation (`sample.tangentRad - atom.mdAxisRad`) honoring both morphology-aware PCA and clinician manual M -> D overrides
 * - Dynamic anchor strategy:
 *   - `balanced`: keeps midline contact closed while adapting teeth smoothly to the sculpted arch
 *   - `max_anchor`: holds posteriors anchored at the Molar handle & retracts anteriors posteriorly into extraction spaces
 *   - `min_anchor`: holds anteriors anchored at the Midline handle & mesializes posteriors forward into extraction spaces
 */
export function adaptStickersToArchSpline(
  stickers: ToothStickerState[],
  splineState: OcclusalArchSplineState,
  curve: Point2D[],
  anchorStrategy: OcclusalAnchorStrategy = 'balanced'
): Array<{ id: string; x: number; y: number; rot: number }> {
  if (curve.length < 5 || stickers.length === 0) {
    return stickers.map((s) => ({ id: s.id, x: s.x, y: s.y, rot: s.rot }));
  }

  const midIdx = Math.floor(curve.length / 2);
  // Half-curve 1: Midline -> Molar 1 (u <= 0 side of orientation frame)
  const half1 = curve.slice(0, midIdx + 1).reverse();
  // Half-curve 2: Midline -> Molar 2 (u > 0 side of orientation frame)
  const half2 = curve.slice(midIdx);

  const sampler1 = buildArcLengthSampler(half1);
  const sampler2 = buildArcLengthSampler(half2);

  const frame = computeOrientationFrame(splineState.refPoints);

  // Detect whether FDI quadrant labels (1x vs 2x, or 3x vs 4x) live on the opposite physical side
  // of the orientation frame (e.g. clinician clicked Q2 before Q1, or mirror-flipped occlusal photo).
  let votesMatch = 0;
  let votesSwapped = 0;
  for (const s of stickers) {
    if (s.ghost) continue;
    const info = getQuadrantSideAndSlot(s.fdi, splineState.view);
    if (!info) continue;
    const { u } = worldToLocal(frame, { x: s.ox, y: s.oy });
    if (Math.abs(u) < 6) continue;
    const physSide: 1 | 2 = u < 0 ? 1 : 2;
    if (physSide === info.side) votesMatch++;
    else votesSwapped++;
  }
  const sidesSwapped = votesSwapped > votesMatch;

  const side1Teeth: Array<{ sticker: ToothStickerState; slot: number }> = [];
  const side2Teeth: Array<{ sticker: ToothStickerState; slot: number }> = [];

  for (const s of stickers) {
    if (s.ghost) continue;
    const info = getQuadrantSideAndSlot(s.fdi, splineState.view);
    if (info) {
      const targetSide: 1 | 2 = sidesSwapped
        ? info.side === 1
          ? 2
          : 1
        : info.side;
      if (targetSide === 1) side1Teeth.push({ sticker: s, slot: info.slot });
      else side2Teeth.push({ sticker: s, slot: info.slot });
    } else {
      // Fallback for unlabeled stickers: assign by physical side coordinate u
      const { u } = worldToLocal(frame, { x: s.ox, y: s.oy });
      const distMid = Math.hypot(
        s.ox - splineState.refPoints.midline.x,
        s.oy - splineState.refPoints.midline.y
      );
      if (u <= 0) side1Teeth.push({ sticker: s, slot: distMid });
      else side2Teeth.push({ sticker: s, slot: distMid });
    }
  }

  // Sort from anterior midline (1) -> posterior molar (7)
  side1Teeth.sort((a, b) => a.slot - b.slot);
  side2Teeth.sort((a, b) => a.slot - b.slot);

  const placedMap = new Map<string, { x: number; y: number; rot: number }>();

  const placeSide = (
    items: Array<{ sticker: ToothStickerState; slot: number }>,
    sampler: ReturnType<typeof buildArcLengthSampler>
  ) => {
    if (items.length === 0) return;

    const atoms = items.map((it) =>
      resolveToothAnatomicalFrame(it.sticker, splineState.view, splineState, curve)
    );
    const widths = items.map((it, idx) =>
      getToothEffectiveMdWidthPx(it.sticker, atoms[idx])
    );

    const contactGap = 1.5;
    const n = items.length;
    // Arc distance from s = 0 (midline contact) to the CENTER of the last molar at s = L
    const sumToLastCenter =
      n === 1
        ? widths[0] * 0.5
        : widths.slice(0, n - 1).reduce((acc, w) => acc + w, 0) +
          (n - 1) * contactGap +
          widths[n - 1] * 0.5;
    const L = sampler.totalLen;

    const centers: number[] = new Array(n).fill(0);

    if (anchorStrategy === 'min_anchor') {
      // Anchor at Anterior Midline (s = 0) and mesialize posteriors forward with true MD widths
      const fitScale = sumToLastCenter > L ? L / Math.max(1, sumToLastCenter) : 1;
      let cursor = 0;
      for (let i = 0; i < n; i++) {
        const effW = widths[i] * fitScale;
        centers[i] = cursor + effW * 0.5;
        cursor += effW + contactGap * fitScale;
      }
    } else if (anchorStrategy === 'max_anchor') {
      // Anchor last molar center at Posterior Molar handle (s = L) and retract anteriors posteriorly
      const fitScale = sumToLastCenter > L ? L / Math.max(1, sumToLastCenter) : 1;
      centers[n - 1] = L;
      for (let i = n - 2; i >= 0; i--) {
        centers[i] =
          centers[i + 1] -
          (widths[i + 1] + widths[i]) * 0.5 * fitScale -
          contactGap * fitScale;
      }
    } else {
      // Balanced / Sculpted Curve Fit:
      // Keep central incisor cleanly seated at midline contact (never open a huge midline diastema!)
      // and distribute active teeth smoothly from midline contact to molar handle.
      if (sumToLastCenter >= L || n === 1) {
        const fitScale = L / Math.max(1, sumToLastCenter);
        let cursor = 0;
        for (let i = 0; i < n; i++) {
          const effW = widths[i] * fitScale;
          centers[i] = cursor + effW * 0.5;
          cursor += effW + contactGap * fitScale;
        }
      } else {
        const slack = L - sumToLastCenter;
        const extraGapPerInterval = slack / Math.max(1, n - 1);
        let cursor = 0;
        for (let i = 0; i < n; i++) {
          centers[i] = cursor + widths[i] * 0.5;
          cursor += widths[i] + contactGap + extraGapPerInterval;
        }
      }
    }

    for (let i = 0; i < n; i++) {
      const s = items[i].sticker;
      const atom = atoms[i];
      const sample = sampler.sample(centers[i]);
      // Align the tooth's true Mesio-Distal axis flush onto the sculpted arch tangent!
      const deltaRot = wrapAngleRad(sample.tangentRad - atom.mdAxisRad);
      const clampedRot = Math.max(-1.05, Math.min(1.05, deltaRot));
      placedMap.set(s.id, {
        x: sample.x,
        y: sample.y,
        rot: clampedRot,
      });
    }
  };

  placeSide(side1Teeth, sampler1);
  placeSide(side2Teeth, sampler2);

  return stickers.map((s) => {
    if (s.ghost) return { id: s.id, x: s.x, y: s.y, rot: s.rot };
    const hit = placedMap.get(s.id);
    return hit
      ? { id: s.id, x: hit.x, y: hit.y, rot: hit.rot }
      : { id: s.id, x: s.x, y: s.y, rot: s.rot };
  });
}

export function getThreePointPrompt(
  view: IntraoralArchView,
  stepIndex: number
): string {
  const isLower = view === 'lower';
  if (stepIndex === 0) {
    return isLower
      ? 'Step 1/3 · Click Q3 Posterior Molar (e.g. 36)'
      : 'Step 1/3 · Click Q1 Posterior Molar (e.g. 16)';
  }
  if (stepIndex === 1) {
    return isLower
      ? 'Step 2/3 · Click Lower Dental Midline (31 / 41)'
      : 'Step 2/3 · Click Upper Dental Midline (11 / 21)';
  }
  return isLower
    ? 'Step 3/3 · Click Q4 Opposite Molar (e.g. 46)'
    : 'Step 3/3 · Click Q2 Opposite Molar (e.g. 26)';
}
