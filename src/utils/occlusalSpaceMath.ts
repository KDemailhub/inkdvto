import {
  FDI_LOWER_ORDER,
  FDI_UPPER_ORDER,
  IntraoralArchView,
  PX_PER_MM,
  Point2D,
} from './orthoMath';

export type OcclusalCalibrationMode = 'default' | 'ruler' | 'tooth';

export interface OcclusalArchCalibration {
  mode: OcclusalCalibrationMode;
  /** 2-point millimeter ruler endpoints in canvas world coordinates */
  rulerP1?: Point2D | null;
  rulerP2?: Point2D | null;
  /** Real-world distance between rulerP1 and rulerP2 in mm */
  rulerMm: number;
  /** Reference FDI tooth ID for known-tooth-width calibration */
  refToothFdi?: string;
  /** Clinician-entered mesiodistal width of refToothFdi in mm */
  refToothMm: number;
}

export type OcclusalCalibrationMap = Record<
  IntraoralArchView,
  OcclusalArchCalibration
>;

export interface MinimalOcclusalTooth {
  id: string;
  fdi: string;
  label: string;
  ox: number;
  oy: number;
  x: number;
  y: number;
  rot: number;
  scaleX: number;
  scaleY: number;
  ghost: boolean;
  iprMm: number;
  isDuplicate?: boolean;
  w: number;
  h: number;
  polyLocal?: Point2D[];
}

/**
 * Mean permanent crown mesiodistal widths (mm) — Moyers / Proffit / Wheeler reference norms.
 * Used as smart defaults when calibrating via a known tooth width (editable by clinician).
 */
export const STANDARD_MESIODISTAL_MM: Record<string, number> = {
  // Maxillary Right (Q1) & Left (Q2)
  '11': 8.5,
  '21': 8.5,
  '12': 6.5,
  '22': 6.5,
  '13': 7.5,
  '23': 7.5,
  '14': 7.0,
  '24': 7.0,
  '15': 6.8,
  '25': 6.8,
  '16': 10.2,
  '26': 10.2,
  '17': 9.2,
  '27': 9.2,
  // Mandibular Left (Q3) & Right (Q4)
  '31': 5.4,
  '41': 5.4,
  '32': 5.9,
  '42': 5.9,
  '33': 6.8,
  '43': 6.8,
  '34': 7.0,
  '44': 7.0,
  '35': 7.1,
  '45': 7.1,
  '36': 11.0,
  '46': 11.0,
  '37': 10.2,
  '47': 10.2,
};

export function getDefaultToothWidthMm(fdi: string): number {
  return STANDARD_MESIODISTAL_MM[fdi] ?? 7.5;
}

export function createDefaultOcclusalArchCalibration(
  view: IntraoralArchView
): OcclusalArchCalibration {
  return {
    mode: 'default',
    rulerP1: null,
    rulerP2: null,
    rulerMm: 20,
    refToothFdi: view === 'lower' ? '31' : '11',
    refToothMm: view === 'lower' ? 5.4 : 8.5,
  };
}

export function createDefaultOcclusalCalibrationMap(): OcclusalCalibrationMap {
  return {
    upper: createDefaultOcclusalArchCalibration('upper'),
    lower: createDefaultOcclusalArchCalibration('lower'),
    frontal: createDefaultOcclusalArchCalibration('frontal'),
  };
}

function dist2D(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Computes unit tangent along the arch at a given world position so mesiodistal crown width
 * is projected along the true dental arch tangent (rather than axis-aligned screen X/Y).
 */
export function computeLocalArchTangent(
  pt: Point2D,
  archCurve: Point2D[],
  orderedTeeth: MinimalOcclusalTooth[],
  toothFdi: string,
  useBaseline: boolean
): Point2D {
  // 1. Prefer smooth arch curve tangent when an arch curve is present
  if (archCurve && archCurve.length >= 2) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < archCurve.length; i++) {
      const d = dist2D(pt, archCurve[i]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const i0 = Math.max(0, bestIdx - 1);
    const i1 = Math.min(archCurve.length - 1, bestIdx + 1);
    const dx = archCurve[i1].x - archCurve[i0].x;
    const dy = archCurve[i1].y - archCurve[i0].y;
    const len = Math.hypot(dx, dy);
    if (len > 1e-4) {
      return { x: dx / len, y: dy / len };
    }
  }

  // 2. Fall back to neighbor tooth centroids along FDI order
  const idx = orderedTeeth.findIndex((t) => t.fdi === toothFdi);
  if (idx >= 0 && orderedTeeth.length >= 2) {
    const prev = orderedTeeth[Math.max(0, idx - 1)];
    const next = orderedTeeth[Math.min(orderedTeeth.length - 1, idx + 1)];
    const px = useBaseline ? prev.ox : prev.x;
    const py = useBaseline ? prev.oy : prev.y;
    const nx = useBaseline ? next.ox : next.x;
    const ny = useBaseline ? next.oy : next.y;
    const dx = nx - px;
    const dy = ny - py;
    const len = Math.hypot(dx, dy);
    if (len > 1e-4) {
      return { x: dx / len, y: dy / len };
    }
  }

  // 3. Final fallback: horizontal tangent
  return { x: 1, y: 0 };
}

/**
 * Measures the true baseline mesiodistal crown width in pixels by projecting the segmented
 * tooth polygon onto the local arch tangent. Falls back gracefully to sticker width.
 */
export function measureToothMesiodistalPx(
  tooth: MinimalOcclusalTooth,
  orderedTeeth: MinimalOcclusalTooth[],
  archCurve: Point2D[]
): number {
  const tangent = computeLocalArchTangent(
    { x: tooth.ox, y: tooth.oy },
    archCurve,
    orderedTeeth,
    tooth.fdi,
    true
  );

  if (tooth.polyLocal && tooth.polyLocal.length >= 3) {
    let minProj = Infinity;
    let maxProj = -Infinity;
    for (const p of tooth.polyLocal) {
      const proj = p.x * tangent.x + p.y * tangent.y;
      if (proj < minProj) minProj = proj;
      if (proj > maxProj) maxProj = proj;
    }
    const span = maxProj - minProj;
    if (Number.isFinite(span) && span > 4) {
      return span;
    }
  }

  // Fallback to oriented bounding width approximation
  return Math.max(8, Math.abs(tooth.w));
}

export interface ResolvedOcclusalScale {
  pxPerMm: number;
  isCalibrated: boolean;
  mode: OcclusalCalibrationMode;
  label: string;
  rulerPx?: number;
}

export function resolveOcclusalPxPerMm(
  calibration: OcclusalArchCalibration | null | undefined,
  stickers: MinimalOcclusalTooth[],
  archCurve: Point2D[],
  archView: IntraoralArchView
): ResolvedOcclusalScale {
  if (!calibration || calibration.mode === 'default') {
    return {
      pxPerMm: PX_PER_MM,
      isCalibrated: false,
      mode: 'default',
      label: `Est. (${PX_PER_MM.toFixed(0)} px/mm)`,
    };
  }

  if (
    calibration.mode === 'ruler' &&
    calibration.rulerP1 &&
    calibration.rulerP2 &&
    calibration.rulerMm > 0.5
  ) {
    const rulerPx = dist2D(calibration.rulerP1, calibration.rulerP2);
    if (rulerPx >= 8) {
      const pxPerMm = rulerPx / calibration.rulerMm;
      return {
        pxPerMm,
        isCalibrated: true,
        mode: 'ruler',
        label: `Ruler ${calibration.rulerMm.toFixed(1).replace(/\.0$/, '')} mm (${pxPerMm.toFixed(1)} px/mm)`,
        rulerPx,
      };
    }
  }

  if (
    calibration.mode === 'tooth' &&
    calibration.refToothFdi &&
    calibration.refToothMm > 2
  ) {
    const ordered = getOrderedArchTeeth(stickers, archView);
    const refTooth = ordered.find((t) => t.fdi === calibration.refToothFdi);
    if (refTooth) {
      const widthPx = measureToothMesiodistalPx(refTooth, ordered, archCurve);
      if (widthPx >= 6) {
        const pxPerMm = widthPx / calibration.refToothMm;
        return {
          pxPerMm,
          isCalibrated: true,
          mode: 'tooth',
          label: `#${refTooth.fdi} = ${calibration.refToothMm.toFixed(1)} mm (${pxPerMm.toFixed(1)} px/mm)`,
        };
      }
    }
  }

  return {
    pxPerMm: PX_PER_MM,
    isCalibrated: false,
    mode: 'default',
    label: `Pending ${calibration.mode === 'ruler' ? 'ruler points' : 'ref tooth'}`,
  };
}

export function getOrderedArchTeeth(
  stickers: MinimalOcclusalTooth[],
  archView: IntraoralArchView
): MinimalOcclusalTooth[] {
  const order =
    archView === 'lower' ? FDI_LOWER_ORDER : FDI_UPPER_ORDER;
  const orderMap = new Map<string, number>();
  order.forEach((fdi, i) => orderMap.set(fdi, i));

  // Deduplicate by FDI (ignore duplicates created via Copy Tooth)
  const uniqueByFdi = new Map<string, MinimalOcclusalTooth>();
  for (const s of stickers) {
    if (s.isDuplicate) continue;
    if (!uniqueByFdi.has(s.fdi)) {
      uniqueByFdi.set(s.fdi, s);
    }
  }

  return Array.from(uniqueByFdi.values()).sort((a, b) => {
    const ia = orderMap.has(a.fdi) ? orderMap.get(a.fdi)! : 999;
    const ib = orderMap.has(b.fdi) ? orderMap.get(b.fdi)! : 999;
    if (ia !== ib) return ia - ib;
    return a.ox - b.ox;
  });
}

export interface ArchWidthMeasurement {
  id: 'intercanine' | 'interpremolar' | 'intermolar';
  label: string;
  pairLabel: string;
  leftFdi: string;
  rightFdi: string;
  baselineMm: number | null;
  currentMm: number | null;
  deltaMm: number | null;
  p1Baseline?: Point2D;
  p2Baseline?: Point2D;
  p1Current?: Point2D;
  p2Current?: Point2D;
}

export function computeArchWidthMetrics(
  archView: IntraoralArchView,
  stickers: MinimalOcclusalTooth[],
  pxPerMm: number
): ArchWidthMeasurement[] {
  const pairs: Array<{
    id: ArchWidthMeasurement['id'];
    label: string;
    pairLabel: string;
    rightFdi: string;
    leftFdi: string;
  }> =
    archView === 'lower'
      ? [
          {
            id: 'intercanine',
            label: 'Intercanine (3–3)',
            pairLabel: '43–33',
            rightFdi: '43',
            leftFdi: '33',
          },
          {
            id: 'interpremolar',
            label: '1st Premolar (4–4)',
            pairLabel: '44–34',
            rightFdi: '44',
            leftFdi: '34',
          },
          {
            id: 'intermolar',
            label: 'Intermolar (6–6)',
            pairLabel: '46–36',
            rightFdi: '46',
            leftFdi: '36',
          },
        ]
      : [
          {
            id: 'intercanine',
            label: 'Intercanine (3–3)',
            pairLabel: '13–23',
            rightFdi: '13',
            leftFdi: '23',
          },
          {
            id: 'interpremolar',
            label: '1st Premolar (4–4)',
            pairLabel: '14–24',
            rightFdi: '14',
            leftFdi: '24',
          },
          {
            id: 'intermolar',
            label: 'Intermolar (6–6)',
            pairLabel: '16–26',
            rightFdi: '16',
            leftFdi: '26',
          },
        ];

  const byFdi = new Map<string, MinimalOcclusalTooth>();
  for (const s of stickers) {
    if (!s.isDuplicate && !byFdi.has(s.fdi)) {
      byFdi.set(s.fdi, s);
    }
  }

  return pairs.map((pair) => {
    const tR = byFdi.get(pair.rightFdi);
    const tL = byFdi.get(pair.leftFdi);
    if (!tR || !tL || tR.ghost || tL.ghost) {
      return {
        ...pair,
        baselineMm: null,
        currentMm: null,
        deltaMm: null,
      };
    }
    const p1Baseline = { x: tR.ox, y: tR.oy };
    const p2Baseline = { x: tL.ox, y: tL.oy };
    const p1Current = { x: tR.x, y: tR.y };
    const p2Current = { x: tL.x, y: tL.y };
    const baselineMm = dist2D(p1Baseline, p2Baseline) / pxPerMm;
    const currentMm = dist2D(p1Current, p2Current) / pxPerMm;
    return {
      ...pair,
      baselineMm,
      currentMm,
      deltaMm: currentMm - baselineMm,
      p1Baseline,
      p2Baseline,
      p1Current,
      p2Current,
    };
  });
}

function polylineLength(pts: Point2D[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += dist2D(pts[i - 1], pts[i]);
  }
  return total;
}

/**
 * Computes arc length of a curve strictly between the closest projected points of startPt & endPt.
 */
function arcLengthBetweenPointsOnCurve(
  curve: Point2D[],
  startPt: Point2D,
  endPt: Point2D
): number | null {
  if (curve.length < 2) return null;
  const projectArcPos = (target: Point2D): number => {
    let bestDist = Infinity;
    let bestS = 0;
    let accum = 0;
    for (let i = 0; i < curve.length - 1; i++) {
      const a = curve[i];
      const b = curve[i + 1];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abLenSq = abx * abx + aby * aby;
      const segLen = Math.sqrt(abLenSq);
      let t = 0;
      if (abLenSq > 1e-6) {
        t = ((target.x - a.x) * abx + (target.y - a.y) * aby) / abLenSq;
        t = Math.max(0, Math.min(1, t));
      }
      const px = a.x + abx * t;
      const py = a.y + aby * t;
      const d = Math.hypot(target.x - px, target.y - py);
      if (d < bestDist) {
        bestDist = d;
        bestS = accum + segLen * t;
      }
      accum += segLen;
    }
    return bestS;
  };

  const s1 = projectArcPos(startPt);
  const s2 = projectArcPos(endPt);
  const diff = Math.abs(s2 - s1);
  return diff > 1 ? diff : null;
}

export interface ToothWidthEntry {
  id: string;
  fdi: string;
  label: string;
  widthPx: number;
  widthMm: number;
  iprMm: number;
  effectiveWidthMm: number;
  extracted: boolean;
  iprOverLimit: boolean;
}

export interface OcclusalSpaceAnalysisResult {
  archView: IntraoralArchView;
  scale: ResolvedOcclusalScale;
  teeth: ToothWidthEntry[];
  segmentSpanLabel: string;
  /** Sum of baseline mesiodistal widths of all marked teeth (Space Required) */
  requiredSpaceMm: number;
  /** Baseline arch perimeter available across marked segment (Space Available at T0) */
  baselineAvailableMm: number;
  /** Simulated current arch perimeter available (after arch expansion / movement) */
  currentAvailableMm: number;
  /** Baseline Arch Length Discrepancy = Available - Required (negative = crowding, positive = spacing) */
  initialAldMm: number;
  /** Space gained from extracted teeth (ghost === true) */
  extractionGainMm: number;
  /** Space gained from interproximal reduction across active teeth */
  iprGainMm: number;
  /** Space gained or lost from arch expansion / constriction (currentAvailable - baselineAvailable) */
  archExpansionGainMm: number;
  /** Net Space Balance = initialAld + extractionGain + iprGain + archExpansionGain */
  netSpaceBalanceMm: number;
  status: 'balanced' | 'crowding' | 'spacing' | 'insufficient';
  extractedFdis: string[];
  iprOverLimitFdis: string[];
  archWidths: ArchWidthMeasurement[];
}

export const MAX_SAFE_IPR_PER_TOOTH_MM = 0.5;

/**
 * Full 2D Occlusal Clinical Space Analysis:
 * - Calibrated per-tooth mesiodistal widths
 * - Arch Length Discrepancy (crowding / spacing)
 * - Intercanine (3-3), Interpremolar (4-4), Intermolar (6-6) widths (Baseline vs Current + Δ)
 * - Live Space Balance integrating Extractions + IPR + Arch Perimeter Change
 */
export function computeOcclusalSpaceAnalysis(
  archView: IntraoralArchView,
  stickers: MinimalOcclusalTooth[],
  archCurve: Point2D[],
  calibration: OcclusalArchCalibration | null | undefined
): OcclusalSpaceAnalysisResult {
  const scale = resolveOcclusalPxPerMm(calibration, stickers, archCurve, archView);
  const ordered = getOrderedArchTeeth(stickers, archView);
  const archWidths = computeArchWidthMetrics(archView, stickers, scale.pxPerMm);

  const teeth: ToothWidthEntry[] = ordered.map((t) => {
    const widthPx = measureToothMesiodistalPx(t, ordered, archCurve);
    const widthMm = widthPx / scale.pxPerMm;
    const iprMm = t.ghost ? 0 : Math.max(0, t.iprMm || 0);
    const effectiveWidthMm = Math.max(2, widthMm - iprMm);
    return {
      id: t.id,
      fdi: t.fdi,
      label: t.label,
      widthPx,
      widthMm,
      iprMm,
      effectiveWidthMm,
      extracted: Boolean(t.ghost),
      iprOverLimit: !t.ghost && iprMm > MAX_SAFE_IPR_PER_TOOTH_MM + 0.001,
    };
  });

  if (teeth.length < 2) {
    return {
      archView,
      scale,
      teeth,
      segmentSpanLabel: teeth.length === 1 ? `#${teeth[0].fdi}` : 'No teeth marked',
      requiredSpaceMm: teeth.reduce((acc, t) => acc + t.widthMm, 0),
      baselineAvailableMm: 0,
      currentAvailableMm: 0,
      initialAldMm: 0,
      extractionGainMm: 0,
      iprGainMm: 0,
      archExpansionGainMm: 0,
      netSpaceBalanceMm: 0,
      status: 'insufficient',
      extractedFdis: teeth.filter((t) => t.extracted).map((t) => t.fdi),
      iprOverLimitFdis: teeth.filter((t) => t.iprOverLimit).map((t) => t.fdi),
      archWidths,
    };
  }

  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const firstHalfMm = teeth[0].widthMm / 2;
  const lastHalfMm = teeth[teeth.length - 1].widthMm / 2;

  // Baseline Available Arch Perimeter:
  // Measured along the smooth baseline tooth-centroid horseshoe + half-widths of terminal teeth
  // (brass-wire equivalent from distal of first tooth to distal of last tooth).
  const baselinePts = ordered.map((t) => ({ x: t.ox, y: t.oy }));
  const baselineAvailableMm =
    polylineLength(baselinePts) / scale.pxPerMm + firstHalfMm + lastHalfMm;

  // Current Simulated Available Arch Perimeter:
  // If clinician traced/adjusted an arch curve spanning the arch, measure the active arch curve span
  // between the current terminal teeth (or active tooth centroids if no arch curve exists).
  const activeOrdered = ordered.filter((t) => !t.ghost);
  let currentAvailableMm = baselineAvailableMm;
  if (activeOrdered.length >= 2) {
    const activeFirst = activeOrdered[0];
    const activeLast = activeOrdered[activeOrdered.length - 1];
    const activeFirstEntry = teeth.find((t) => t.fdi === activeFirst.fdi)!;
    const activeLastEntry = teeth.find((t) => t.fdi === activeLast.fdi)!;

    const currentPts = activeOrdered.map((t) => ({ x: t.x, y: t.y }));
    const centroidPerimeterMm =
      polylineLength(currentPts) / scale.pxPerMm +
      activeFirstEntry.widthMm / 2 +
      activeLastEntry.widthMm / 2;

    if (archCurve && archCurve.length >= 4) {
      const curveSpanPx = arcLengthBetweenPointsOnCurve(
        archCurve,
        { x: activeFirst.x, y: activeFirst.y },
        { x: activeLast.x, y: activeLast.y }
      );
      if (curveSpanPx !== null) {
        const curvePerimeterMm =
          curveSpanPx / scale.pxPerMm +
          activeFirstEntry.widthMm / 2 +
          activeLastEntry.widthMm / 2;
        // Blend smoothly: use curve perimeter if close to tooth centroids, otherwise centroid perimeter
        const ratio = curvePerimeterMm / Math.max(1, centroidPerimeterMm);
        currentAvailableMm =
          ratio >= 0.72 && ratio <= 1.35 ? curvePerimeterMm : centroidPerimeterMm;
      } else {
        currentAvailableMm = centroidPerimeterMm;
      }
    } else {
      currentAvailableMm = centroidPerimeterMm;
    }
  }

  const requiredSpaceMm = teeth.reduce((acc, t) => acc + t.widthMm, 0);
  const initialAldMm = baselineAvailableMm - requiredSpaceMm;
  const extractionGainMm = teeth
    .filter((t) => t.extracted)
    .reduce((acc, t) => acc + t.widthMm, 0);
  const iprGainMm = teeth.reduce((acc, t) => acc + t.iprMm, 0);
  const archExpansionGainMm = currentAvailableMm - baselineAvailableMm;
  const netSpaceBalanceMm =
    initialAldMm + extractionGainMm + iprGainMm + archExpansionGainMm;

  const status: OcclusalSpaceAnalysisResult['status'] =
    Math.abs(netSpaceBalanceMm) <= 1.0
      ? 'balanced'
      : netSpaceBalanceMm < -1.0
      ? 'crowding'
      : 'spacing';

  return {
    archView,
    scale,
    teeth,
    segmentSpanLabel: `#${first.fdi}–#${last.fdi} (${teeth.length} teeth)`,
    requiredSpaceMm,
    baselineAvailableMm,
    currentAvailableMm,
    initialAldMm,
    extractionGainMm,
    iprGainMm,
    archExpansionGainMm,
    netSpaceBalanceMm,
    status,
    extractedFdis: teeth.filter((t) => t.extracted).map((t) => t.fdi),
    iprOverLimitFdis: teeth.filter((t) => t.iprOverLimit).map((t) => t.fdi),
    archWidths,
  };
}

export interface BoltonRatioBand {
  label: string;
  normPct: number;
  sdPct: number;
  maxSumMm: number | null;
  mandSumMm: number | null;
  ratioPct: number | null;
  excessArch: 'mandibular' | 'maxillary' | 'balanced' | 'incomplete';
  excessMm: number | null;
  missingUpperFdis: string[];
  missingLowerFdis: string[];
}

export interface BoltonAnalysisResult {
  anterior: BoltonRatioBand;
  overall: BoltonRatioBand;
  upperCalibrated: boolean;
  lowerCalibrated: boolean;
  /** True when one arch is calibrated in real mm while the opposite arch still uses default estimated px/mm */
  calibrationMismatch: boolean;
}

const UPPER_ANTERIOR_6 = ['13', '12', '11', '21', '22', '23'];
const LOWER_ANTERIOR_6 = ['43', '42', '41', '31', '32', '33'];
const UPPER_OVERALL_12 = ['16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26'];
const LOWER_OVERALL_12 = ['46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36'];

function computeSingleBoltonBand(
  label: string,
  normPct: number,
  sdPct: number,
  upperFdis: string[],
  lowerFdis: string[],
  upperWidths: Map<string, number>,
  lowerWidths: Map<string, number>
): BoltonRatioBand {
  const missingUpperFdis = upperFdis.filter((fdi) => !upperWidths.has(fdi));
  const missingLowerFdis = lowerFdis.filter((fdi) => !lowerWidths.has(fdi));

  if (missingUpperFdis.length > 0 || missingLowerFdis.length > 0) {
    return {
      label,
      normPct,
      sdPct,
      maxSumMm: null,
      mandSumMm: null,
      ratioPct: null,
      excessArch: 'incomplete',
      excessMm: null,
      missingUpperFdis,
      missingLowerFdis,
    };
  }

  const maxSumMm = upperFdis.reduce((s, fdi) => s + (upperWidths.get(fdi) || 0), 0);
  const mandSumMm = lowerFdis.reduce((s, fdi) => s + (lowerWidths.get(fdi) || 0), 0);
  if (maxSumMm <= 0 || mandSumMm <= 0) {
    return {
      label,
      normPct,
      sdPct,
      maxSumMm: null,
      mandSumMm: null,
      ratioPct: null,
      excessArch: 'incomplete',
      excessMm: null,
      missingUpperFdis,
      missingLowerFdis,
    };
  }

  const ratioPct = (mandSumMm / maxSumMm) * 100;
  const normFrac = normPct / 100;
  const lowBound = normPct - sdPct;
  const highBound = normPct + sdPct;

  if (ratioPct > highBound) {
    const excessMm = mandSumMm - maxSumMm * normFrac;
    return {
      label,
      normPct,
      sdPct,
      maxSumMm,
      mandSumMm,
      ratioPct,
      excessArch: 'mandibular',
      excessMm,
      missingUpperFdis,
      missingLowerFdis,
    };
  }

  if (ratioPct < lowBound) {
    const excessMm = maxSumMm - mandSumMm / normFrac;
    return {
      label,
      normPct,
      sdPct,
      maxSumMm,
      mandSumMm,
      ratioPct,
      excessArch: 'maxillary',
      excessMm,
      missingUpperFdis,
      missingLowerFdis,
    };
  }

  return {
    label,
    normPct,
    sdPct,
    maxSumMm,
    mandSumMm,
    ratioPct,
    excessArch: 'balanced',
    excessMm: 0,
    missingUpperFdis,
    missingLowerFdis,
  };
}

/**
 * Computes classic Anterior (6:6, norm 77.2% ± 1.65%) and Overall (12:12, norm 91.3% ± 1.91%)
 * Bolton tooth-size ratios using effective (post-IPR) calibrated widths across Upper & Lower arches.
 */
export function computeBoltonAnalysis(
  upperStickers: MinimalOcclusalTooth[],
  upperArchCurve: Point2D[],
  upperCalibration: OcclusalArchCalibration | null | undefined,
  lowerStickers: MinimalOcclusalTooth[],
  lowerArchCurve: Point2D[],
  lowerCalibration: OcclusalArchCalibration | null | undefined,
  usePostIprWidths = false
): BoltonAnalysisResult {
  const upperAnalysis = computeOcclusalSpaceAnalysis(
    'upper',
    upperStickers,
    upperArchCurve,
    upperCalibration
  );
  const lowerAnalysis = computeOcclusalSpaceAnalysis(
    'lower',
    lowerStickers,
    lowerArchCurve,
    lowerCalibration
  );

  const upperMap = new Map<string, number>();
  for (const t of upperAnalysis.teeth) {
    if (!t.extracted) {
      upperMap.set(t.fdi, usePostIprWidths ? t.effectiveWidthMm : t.widthMm);
    }
  }
  const lowerMap = new Map<string, number>();
  for (const t of lowerAnalysis.teeth) {
    if (!t.extracted) {
      lowerMap.set(t.fdi, usePostIprWidths ? t.effectiveWidthMm : t.widthMm);
    }
  }

  const upperCalibrated = upperAnalysis.scale.isCalibrated;
  const lowerCalibrated = lowerAnalysis.scale.isCalibrated;

  return {
    anterior: computeSingleBoltonBand(
      'Anterior Bolton (6:6)',
      77.2,
      1.65,
      UPPER_ANTERIOR_6,
      LOWER_ANTERIOR_6,
      upperMap,
      lowerMap
    ),
    overall: computeSingleBoltonBand(
      'Overall Bolton (12:12)',
      91.3,
      1.91,
      UPPER_OVERALL_12,
      LOWER_OVERALL_12,
      upperMap,
      lowerMap
    ),
    upperCalibrated,
    lowerCalibrated,
    calibrationMismatch: upperCalibrated !== lowerCalibrated,
  };
}
