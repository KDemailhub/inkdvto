import {
  AnatomicalWarpEnvelope,
  Point2D,
  buildAnatomicalWarpEnvelope,
} from './orthoMath';
import type { WarpPair, WeightedWarpPair } from './canvasEngines';
import {
  CephGrowthPattern,
  CephGrowthVelocity,
  CephVtoPlanData,
  DEFAULT_CEPH_VTO_PLAN,
  NormPackId,
  PhotoOverlayTransform,
  VtoDeltaTrajectory,
  CEPH_SECTIONS,
  classifyVtoDeltaTrajectory,
  computeCephMeasurements,
  computeDisplayDelta,
  computeMmPerPx,
  detectFacingDirection,
  invertPhotoOverlayTransform,
} from './cephMath';

export interface CephVtoPreset {
  id: string;
  label: string;
  subtitle: string;
  category?: 'dental' | 'surgical' | 'growth';
  plan: Partial<CephVtoPlanData>;
}

export const CEPH_VTO_PRESETS: ReadonlyArray<CephVtoPreset> = [
  {
    id: 'u4_ext',
    label: 'U4 Ext Camouflage',
    subtitle: 'U1 −5 mm · L1 −2 mm · −1° CCW',
    category: 'dental',
    plan: {
      enabled: true,
      u1ApMm: -5,
      u1VertMm: 0.5,
      u1TorqueDeg: -6,
      l1ApMm: -2,
      l1VertMm: 0,
      l1TorqueDeg: -2,
      mandAutorotDeg: -1,
      lefortApMm: 0,
      lefortVertMm: 0,
      bssoApMm: 0,
      bssoVertMm: 0,
      genioApMm: 0,
      genioVertMm: 0,
      growthYears: 0,
    },
  },
  {
    id: 'bimax_retract',
    label: 'Bimax 4-Ext Retraction',
    subtitle: 'U1 −4.5 mm · L1 −4 mm · Upright',
    category: 'dental',
    plan: {
      enabled: true,
      u1ApMm: -4.5,
      u1VertMm: 0,
      u1TorqueDeg: -5,
      l1ApMm: -4,
      l1VertMm: 0,
      l1TorqueDeg: -5,
      mandAutorotDeg: -0.5,
      lefortApMm: 0,
      lefortVertMm: 0,
      bssoApMm: 0,
      bssoVertMm: 0,
      genioApMm: 0,
      genioVertMm: 0,
      growthYears: 0,
    },
  },
  {
    id: 'class2_adv',
    label: 'Class II Mand Adv',
    subtitle: 'Mand +4.5 mm · U1 −2 mm',
    category: 'dental',
    plan: {
      enabled: true,
      u1ApMm: -2,
      u1VertMm: 0,
      u1TorqueDeg: -2,
      l1ApMm: 0,
      l1VertMm: 0,
      l1TorqueDeg: 0,
      mandAutorotDeg: -1,
      lefortApMm: 0,
      lefortVertMm: 0,
      bssoApMm: 4.5,
      bssoVertMm: 0,
      genioApMm: 0,
      genioVertMm: 0,
      growthYears: 0,
    },
  },
  {
    id: 'vme_intrude',
    label: 'Molar Intrusion CCW',
    subtitle: '−2.5° CCW Autorot · U1 ↑1.5 mm',
    category: 'dental',
    plan: {
      enabled: true,
      u1ApMm: -1.5,
      u1VertMm: 1.5,
      u1TorqueDeg: -2,
      l1ApMm: -1,
      l1VertMm: 0,
      l1TorqueDeg: 0,
      mandAutorotDeg: -2.5,
      lefortApMm: 0,
      lefortVertMm: 0,
      bssoApMm: 0,
      bssoVertMm: 0,
      genioApMm: 0,
      genioVertMm: 0,
      growthYears: 0,
    },
  },
];

export const CEPH_SURGICAL_VTO_PRESETS: ReadonlyArray<CephVtoPreset> = [
  {
    id: 'surg_class2_bsso',
    label: 'Class II BSSO Adv',
    subtitle: 'BSSO +6 AP · Genio +3 AP',
    category: 'surgical',
    plan: {
      enabled: true,
      lefortApMm: 0,
      lefortVertMm: 0,
      bssoApMm: 6,
      bssoVertMm: 0,
      genioApMm: 3,
      genioVertMm: 0,
    },
  },
  {
    id: 'surg_class3_bimax',
    label: 'Class III Bimax',
    subtitle: 'Le Fort +4.5 AP · BSSO −4 AP',
    category: 'surgical',
    plan: {
      enabled: true,
      lefortApMm: 4.5,
      lefortVertMm: 0,
      bssoApMm: -4,
      bssoVertMm: 0,
      genioApMm: 0,
      genioVertMm: 0,
    },
  },
  {
    id: 'surg_vme_impaction',
    label: 'VME Le Fort Impact',
    subtitle: 'Le Fort ↑4 · BSSO +3 ↑2',
    category: 'surgical',
    plan: {
      enabled: true,
      lefortApMm: 1.5,
      lefortVertMm: 4,
      bssoApMm: 3,
      bssoVertMm: 2,
      genioApMm: 2,
      genioVertMm: 1.5,
    },
  },
  {
    id: 'surg_genio_adv',
    label: 'Adv Genioplasty',
    subtitle: 'Genio +5 AP · ↑1.5 Vert',
    category: 'surgical',
    plan: {
      enabled: true,
      lefortApMm: 0,
      lefortVertMm: 0,
      bssoApMm: 0,
      bssoVertMm: 0,
      genioApMm: 5,
      genioVertMm: 1.5,
    },
  },
];

export const CEPH_GROWTH_VTO_PRESETS: ReadonlyArray<CephVtoPreset> = [
  {
    id: 'growth_2y_neutral',
    label: '2y Balanced',
    subtitle: 'Neutral Björk · 2.0 yrs',
    category: 'growth',
    plan: {
      enabled: true,
      growthYears: 2,
      growthPattern: 'neutral',
      growthVelocity: 'female',
    },
  },
  {
    id: 'growth_2y_anterior',
    label: '2y Hypo (CCW)',
    subtitle: 'Forward chin catch-up',
    category: 'growth',
    plan: {
      enabled: true,
      growthYears: 2,
      growthPattern: 'anterior',
      growthVelocity: 'male',
    },
  },
  {
    id: 'growth_2y_posterior',
    label: '2y Hyper (CW)',
    subtitle: 'Vertical downward risk',
    category: 'growth',
    plan: {
      enabled: true,
      growthYears: 2,
      growthPattern: 'posterior',
      growthVelocity: 'female',
    },
  },
  {
    id: 'growth_3y_peak',
    label: '3y Peak Pubertal',
    subtitle: 'Peak adolescent spurt',
    category: 'growth',
    plan: {
      enabled: true,
      growthYears: 3,
      growthPattern: 'neutral',
      growthVelocity: 'peak',
    },
  },
];

export interface VtoDeltaMetricRow {
  key: string;
  label: string;
  unit: '°' | 'mm' | '%';
  t1: number | null;
  t2: number | null;
  delta: number | null;
  trajectory: VtoDeltaTrajectory;
}

export interface VtoGrowthSummary {
  years: number;
  pattern: CephGrowthPattern;
  velocity: CephGrowthVelocity;
  noseMm: number;
  maxillaApMm: number;
  mandibleApMm: number;
  verticalMm: number;
}

export interface VtoShiftCallout {
  id: 'lefort' | 'bsso' | 'genio' | 'growth';
  label: string;
  anchor: Point2D;
  color: string;
}

export interface CephVtoResult {
  active: boolean;
  calibrated: boolean;
  pxPerMm: number;
  facing: 1 | -1;
  /** Physiological mandibular autorotation (deg, - = CCW, + = CW) coupled to Le Fort I vertical movement */
  coupledLeFortAutorotDeg: number;
  t1Landmarks: Record<string, Point2D>;
  t2Landmarks: Record<string, Point2D>;
  t1Values: Record<string, number | null>;
  t2Values: Record<string, number | null>;
  /** Exact Ceph-Space pixel displacement per soft-tissue landmark */
  softTissueDeltaPx: Record<string, { dx: number; dy: number }>;
  /** Key T1 -> T2 comparison table rows */
  comparisonRows: VtoDeltaMetricRow[];
  /** Quantified craniofacial growth projection metrics */
  growthSummary: VtoGrowthSummary;
  /** Ready-to-draw clinical mm shift tags next to moved surgical/growth regions */
  shiftCallouts: VtoShiftCallout[];
}

const VTO_SUMMARY_KEYS = [
  'SNA',
  'SNB',
  'ANB',
  'SNPog',
  'FMA',
  'U1SN',
  'IMPA',
  'Interincisal',
  'Overjet',
  'ULE',
  'LLE',
  'Nasolabial',
];

function rotatePointAround(pt: Point2D, pivot: Point2D, angleRad: number): Point2D {
  const dx = pt.x - pivot.x;
  const dy = pt.y - pivot.y;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return {
    x: pivot.x + dx * c - dy * s,
    y: pivot.y + dx * s + dy * c,
  };
}

export function suggestGrowthPatternFromCeph(
  values: Record<string, number | null>
): CephGrowthPattern {
  const fma = values.FMA;
  if (typeof fma === 'number' && Number.isFinite(fma)) {
    if (fma < 21) return 'anterior';
    if (fma > 29) return 'posterior';
  }
  const snGoGn = values.SNGoGn;
  if (typeof snGoGn === 'number' && Number.isFinite(snGoGn)) {
    if (snGoGn < 28) return 'anterior';
    if (snGoGn > 37) return 'posterior';
  }
  return 'neutral';
}

export function isVtoPlanNonZero(plan: CephVtoPlanData | undefined): boolean {
  if (!plan || !plan.enabled) return false;
  return (
    Math.abs(plan.u1ApMm) > 0.05 ||
    Math.abs(plan.u1VertMm) > 0.05 ||
    Math.abs(plan.u1TorqueDeg) > 0.05 ||
    Math.abs(plan.l1ApMm) > 0.05 ||
    Math.abs(plan.l1VertMm || 0) > 0.05 ||
    Math.abs(plan.l1TorqueDeg) > 0.05 ||
    Math.abs(plan.mandAutorotDeg) > 0.05 ||
    Math.abs(plan.lefortApMm) > 0.05 ||
    Math.abs(plan.lefortVertMm) > 0.05 ||
    Math.abs(plan.bssoApMm) > 0.05 ||
    Math.abs(plan.bssoVertMm || 0) > 0.05 ||
    Math.abs(plan.genioApMm) > 0.05 ||
    Math.abs(plan.genioVertMm || 0) > 0.05 ||
    (plan.growthYears || 0) > 0.05
  );
}

function formatSignedMm(val: number): string {
  const rounded = Math.round(val * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}`;
}

function formatVertMm(val: number): string {
  const rounded = Math.round(val * 10) / 10;
  return `${rounded > 0 ? '↑' : '↓'}${Math.abs(rounded).toFixed(1)}`;
}

/**
 * Computes a biomechanically grounded Cephalometric Visual Treatment Objective (VTO)
 * covering Dental, Orthognathic Surgical (Le Fort I, BSSO, Genioplasty AP & Vertical),
 * and Craniofacial Growth (Björk / Ricketts) predictions.
 * - Facing-direction invariant (works identically for right- and left-facing radiographs)
 * - Uses Condylion / Articulare / Porion hinge for mandibular autorotation
 * - Uses center-of-resistance rotation for incisor torque
 * - Resilient on Quick traces: derives direct surgical soft-tissue displacements even if
 *   optional hard-tissue landmarks (Pog, Me, B) have not been plotted yet
 */
export function computeCephVto(
  landmarks: Record<string, Point2D>,
  calibrationMm: number | null,
  rawPlan?: CephVtoPlanData,
  normPack: NormPackId = 'default',
  options?: { skipMetrics?: boolean; lipStrainHint?: number | null }
): CephVtoResult {
  const skipMetrics = Boolean(options?.skipMetrics);
  const plan: CephVtoPlanData = { ...DEFAULT_CEPH_VTO_PLAN, ...(rawPlan || {}) };
  const l1VertMm = plan.l1VertMm || 0;
  const bssoVertMm = plan.bssoVertMm || 0;
  const genioVertMm = plan.genioVertMm || 0;
  const growthYears = Math.max(0, plan.growthYears || 0);
  const growthPattern: CephGrowthPattern = plan.growthPattern || 'neutral';
  const growthVelocity: CephGrowthVelocity = plan.growthVelocity || 'female';

  const f = detectFacingDirection(landmarks);
  const mmPerPx = computeMmPerPx(landmarks, calibrationMm);
  const calibrated = mmPerPx !== null;
  const pxPerMm = mmPerPx !== null ? 1 / mmPerPx : 2.5;

  const active = isVtoPlanNonZero(plan);

  const zeroGrowthSummary: VtoGrowthSummary = {
    years: 0,
    pattern: growthPattern,
    velocity: growthVelocity,
    noseMm: 0,
    maxillaApMm: 0,
    mandibleApMm: 0,
    verticalMm: 0,
  };

  if (!active) {
    if (skipMetrics) {
      return {
        active: false,
        calibrated,
        pxPerMm,
        facing: f,
        coupledLeFortAutorotDeg: 0,
        t1Landmarks: landmarks,
        t2Landmarks: landmarks,
        t1Values: {},
        t2Values: {},
        softTissueDeltaPx: {},
        comparisonRows: [],
        growthSummary: zeroGrowthSummary,
        shiftCallouts: [],
      };
    }
    const t1EvalIdle = computeCephMeasurements(landmarks, calibrationMm);
    const allParams = CEPH_SECTIONS.flatMap((s) => s.rows);
    const comparisonRows: VtoDeltaMetricRow[] = VTO_SUMMARY_KEYS.map((key) => {
      const def = allParams.find((r) => r.key === key);
      const val = t1EvalIdle.values[key] ?? null;
      return {
        key,
        label: def?.label || key,
        unit: def?.unit || '°',
        t1: val,
        t2: val,
        delta: val !== null ? 0 : null,
        trajectory: 'neutral',
      };
    });
    return {
      active: false,
      calibrated,
      pxPerMm,
      facing: f,
      coupledLeFortAutorotDeg: 0,
      t1Landmarks: landmarks,
      t2Landmarks: landmarks,
      t1Values: t1EvalIdle.values,
      t2Values: t1EvalIdle.values,
      softTissueDeltaPx: {},
      comparisonRows,
      growthSummary: zeroGrowthSummary,
      shiftCallouts: [],
    };
  }

  const t1Eval = skipMetrics ? null : computeCephMeasurements(landmarks, calibrationMm);

  // Establish anatomical anterior & inferior unit axes from Frankfort Horizontal (Po -> Or)
  let uAnt: Point2D = { x: f, y: 0 };
  if (landmarks.Po && landmarks.Or) {
    const dx = landmarks.Or.x - landmarks.Po.x;
    const dy = landmarks.Or.y - landmarks.Po.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      const ux = dx / d;
      const uy = dy / d;
      uAnt = ux * f >= 0 ? { x: ux, y: uy } : { x: -ux, y: -uy };
    }
  }
  const n1 = { x: -uAnt.y, y: uAnt.x };
  const n2 = { x: uAnt.y, y: -uAnt.x };
  const uInf: Point2D = n1.y >= n2.y ? n1 : n2; // Canvas y points inferiorly

  const shiftVec = (apMm: number, infMm: number): { dx: number; dy: number } => ({
    dx: (apMm * uAnt.x + infMm * uInf.x) * pxPerMm,
    dy: (apMm * uAnt.y + infMm * uInf.y) * pxPerMm,
  });

  const t2: Record<string, Point2D> = {};
  for (const [k, v] of Object.entries(landmarks)) {
    t2[k] = { x: v.x, y: v.y };
  }

  // 0. Longitudinal Craniofacial Growth Vectors (Björk / Ricketts / Riolo norms)
  const velScale =
    growthVelocity === 'peak' ? 1.5 : growthVelocity === 'male' ? 1.2 : 1.0;
  const gUnits = growthYears * velScale;
  const gNoseApMm = 0.85 * gUnits;
  const gNoseInfMm = 0.45 * gUnits;
  const gMaxApMm = 0.75 * gUnits;
  const gMaxInfMm =
    growthPattern === 'posterior'
      ? 0.85 * gUnits
      : growthPattern === 'anterior'
      ? 0.50 * gUnits
      : 0.65 * gUnits;
  const gMandApMm =
    growthPattern === 'anterior'
      ? 2.35 * gUnits
      : growthPattern === 'posterior'
      ? 0.95 * gUnits
      : 1.75 * gUnits;
  const gMandInfMm =
    growthPattern === 'anterior'
      ? 0.85 * gUnits
      : growthPattern === 'posterior'
      ? 1.95 * gUnits
      : 1.25 * gUnits;
  const gAutorotDeg =
    growthPattern === 'anterior'
      ? -0.45 * gUnits
      : growthPattern === 'posterior'
      ? 0.55 * gUnits
      : 0;

  const growthSummary: VtoGrowthSummary = {
    years: growthYears,
    pattern: growthPattern,
    velocity: growthVelocity,
    noseMm: Math.hypot(gNoseApMm, gNoseInfMm),
    maxillaApMm: gMaxApMm,
    mandibleApMm: gMandApMm,
    verticalMm: gMandInfMm,
  };

  if (growthYears > 0.05) {
    const dMaxG = shiftVec(gMaxApMm, gMaxInfMm);
    for (const id of ['ANS', 'PNS', 'A', 'Aalv', 'U1i', 'U1a', 'U1L']) {
      if (t2[id]) t2[id] = { x: t2[id].x + dMaxG.dx, y: t2[id].y + dMaxG.dy };
    }
    const dMandG = shiftVec(gMandApMm, gMandInfMm);
    for (const id of ['B', 'Pog', 'Gn', 'Me', 'L1i', 'L1a']) {
      if (t2[id]) t2[id] = { x: t2[id].x + dMandG.dx, y: t2[id].y + dMandG.dy };
    }
    if (t2.Go) {
      const dGoG = shiftVec(gMandApMm * 0.25, gMandInfMm * 0.75);
      t2.Go = { x: t2.Go.x + dGoG.dx, y: t2.Go.y + dGoG.dy };
    }
  }

  // 1. Maxillary Le Fort I skeletal translation (lefortVertMm > 0 = superior impaction -> -uInf)
  const dMax = shiftVec(plan.lefortApMm, -plan.lefortVertMm);
  const maxIds = ['ANS', 'PNS', 'A', 'Aalv', 'U1i', 'U1a', 'U1L'];
  for (const id of maxIds) {
    if (t2[id]) {
      t2[id] = { x: t2[id].x + dMax.dx, y: t2[id].y + dMax.dy };
    }
  }

  // 2. Upper Incisor orthodontic translation + torque around Center of Resistance
  // Unified vertical sign convention across all VTO sliders: + = Superior/Up (↑ Intrusion), - = Inferior/Down (↓ Extrusion)
  const dU1 = shiftVec(plan.u1ApMm, -plan.u1VertMm);
  for (const id of ['U1i', 'U1a', 'U1L']) {
    if (t2[id]) {
      t2[id] = { x: t2[id].x + dU1.dx, y: t2[id].y + dU1.dy };
    }
  }
  if (Math.abs(plan.u1TorqueDeg) > 0.01 && t2.U1i && t2.U1a) {
    const crU1: Point2D = {
      x: t2.U1a.x * 0.6 + t2.U1i.x * 0.4,
      y: t2.U1a.y * 0.6 + t2.U1i.y * 0.4,
    };
    const thetaU1 = -plan.u1TorqueDeg * f * (Math.PI / 180);
    t2.U1i = rotatePointAround(t2.U1i, crU1, thetaU1);
    t2.U1a = rotatePointAround(t2.U1a, crU1, thetaU1);
    if (t2.U1L) t2.U1L = rotatePointAround(t2.U1L, crU1, thetaU1);
  }
  // Subtle alveolar remodeling at Point A & Aalv with U1 bodily retraction (~25%)
  if (Math.abs(plan.u1ApMm) > 0.01) {
    const dRemodelA = shiftVec(plan.u1ApMm * 0.25, 0);
    if (t2.A) t2.A = { x: t2.A.x + dRemodelA.dx, y: t2.A.y + dRemodelA.dy };
    if (t2.Aalv) t2.Aalv = { x: t2.Aalv.x + dRemodelA.dx, y: t2.Aalv.y + dRemodelA.dy };
  }

  // 3. Mandibular Autorotation around Condylion (fallback: Ar -> Po -> derived hinge)
  // Includes physiological mandibular autorotation coupled to Le Fort I vertical impaction/downgraft
  const hinge: Point2D | null =
    landmarks.Co ||
    landmarks.Ar ||
    landmarks.Po ||
    (landmarks.S && landmarks.Go
      ? { x: landmarks.S.x - f * 14, y: landmarks.S.y + 34 }
      : landmarks.S
      ? { x: landmarks.S.x - f * 14, y: landmarks.S.y + 42 }
      : null);

  let coupledLeFortAutorotDeg = 0;
  if (hinge && Math.abs(plan.lefortVertMm) > 0.01) {
    const ocRef = landmarks.OcA || landmarks.U1i || landmarks.B || landmarks.Pog;
    let leverArmMm = 75;
    if (ocRef) {
      const rawArmMm = Math.abs(
        ((ocRef.x - hinge.x) * uAnt.x + (ocRef.y - hinge.y) * uAnt.y) / pxPerMm
      );
      if (Number.isFinite(rawArmMm) && rawArmMm > 20) {
        leverArmMm = Math.max(55, Math.min(95, rawArmMm));
      }
    }
    // Positive lefortVertMm (superior impaction) -> negative (CCW) autorotation reducing FMA & advancing chin
    coupledLeFortAutorotDeg = -(plan.lefortVertMm / leverArmMm) * (180 / Math.PI);
  }

  const totalAutorotDeg = plan.mandAutorotDeg + gAutorotDeg + coupledLeFortAutorotDeg;
  const mandIds = ['Go', 'B', 'Pog', 'Gn', 'Me', 'L1i', 'L1a'];
  if (hinge && Math.abs(totalAutorotDeg) > 0.01) {
    const rotRad = totalAutorotDeg * f * (Math.PI / 180);
    for (const id of mandIds) {
      if (t2[id]) {
        t2[id] = rotatePointAround(t2[id], hinge, rotRad);
      }
    }
  }

  // 4. BSSO / Functional Mandibular AP & Vertical shift (bssoVertMm > 0 = superior -> -uInf)
  const dBsso = shiftVec(plan.bssoApMm, -bssoVertMm);
  if (Math.abs(plan.bssoApMm) > 0.01 || Math.abs(bssoVertMm) > 0.01) {
    for (const id of ['B', 'Pog', 'Gn', 'Me', 'L1i', 'L1a']) {
      if (t2[id]) {
        t2[id] = { x: t2[id].x + dBsso.dx, y: t2[id].y + dBsso.dy };
      }
    }
  }

  // Snapshot mandibular corpus landmarks BEFORE genioplasty so isolated chin surgery
  // updates chin-tip metrics (SN-Pog, Pog-NB, facial height, soft chin) without artificially tilting Go-Me (FMA / IMPA)
  const preGenioMe = t2.Me ? { ...t2.Me } : undefined;
  const preGenioGn = t2.Gn ? { ...t2.Gn } : undefined;
  const hasGenioShift =
    Math.abs(plan.genioApMm) > 0.01 || Math.abs(genioVertMm) > 0.01;

  // 5. Genioplasty AP & Vertical chin shift (genioVertMm > 0 = vertical reduction/impaction -> -uInf)
  const dGenio = shiftVec(plan.genioApMm, -genioVertMm);
  if (hasGenioShift) {
    for (const id of ['Pog', 'Gn', 'Me']) {
      if (t2[id]) {
        t2[id] = { x: t2[id].x + dGenio.dx, y: t2[id].y + dGenio.dy };
      }
    }
  }

  // 6. Lower Incisor orthodontic movement (AP + Vertical) + torque around Center of Resistance
  // Unified vertical sign: +l1VertMm = Superior/Up (Extrusion toward occlusal plane -> -uInf),
  // -l1VertMm = Inferior/Down (Intrusion into mandibular symphysis -> +uInf)
  if (Math.abs(plan.l1ApMm) > 0.01 || Math.abs(l1VertMm) > 0.01) {
    const dL1 = shiftVec(plan.l1ApMm, -l1VertMm);
    if (t2.L1i) t2.L1i = { x: t2.L1i.x + dL1.dx, y: t2.L1i.y + dL1.dy };
    if (t2.L1a) t2.L1a = { x: t2.L1a.x + dL1.dx, y: t2.L1a.y + dL1.dy };
    if (t2.B && Math.abs(plan.l1ApMm) > 0.01) {
      const dRemodelB = shiftVec(plan.l1ApMm * 0.2, 0);
      t2.B = { x: t2.B.x + dRemodelB.dx, y: t2.B.y + dRemodelB.dy };
    }
  }
  if (Math.abs(plan.l1TorqueDeg) > 0.01 && t2.L1i && t2.L1a) {
    const crL1: Point2D = {
      x: t2.L1a.x * 0.6 + t2.L1i.x * 0.4,
      y: t2.L1a.y * 0.6 + t2.L1i.y * 0.4,
    };
    const thetaL1 = plan.l1TorqueDeg * f * (Math.PI / 180);
    t2.L1i = rotatePointAround(t2.L1i, crL1, thetaL1);
    t2.L1a = rotatePointAround(t2.L1a, crL1, thetaL1);
  }

  // Update anterior occlusal plane midpoint cleanly if both incisal tips exist
  if (t2.OcA && t2.U1i && t2.L1i) {
    t2.OcA = {
      x: (t2.U1i.x + t2.L1i.x) / 2,
      y: (t2.U1i.y + t2.L1i.y) / 2,
    };
  }

  // 7. Evidence-Based Soft-Tissue Response Ratios (Proffit / Sarver / Holdaway / Talass / Arnett)
  // Resilient against Quick / partial traces: derives analytical mandibular/chin fallback when
  // hard-tissue Pog/Me/B are not plotted.
  const netApMmOf = (id: string): number => {
    if (!landmarks[id] || !t2[id]) return 0;
    const dx = t2[id].x - landmarks[id].x;
    const dy = t2[id].y - landmarks[id].y;
    return (dx * uAnt.x + dy * uAnt.y) / pxPerMm;
  };

  const fallbackMandDispPx = (
    hardId: 'Pog' | 'Me' | 'B',
    softFallbackId: string,
    includeGenio: boolean
  ): { dx: number; dy: number } => {
    if (landmarks[hardId] && t2[hardId]) {
      return {
        dx: t2[hardId].x - landmarks[hardId].x,
        dy: t2[hardId].y - landmarks[hardId].y,
      };
    }
    const refPt = landmarks[softFallbackId];
    const dGrowth = growthYears > 0.05 ? shiftVec(gMandApMm, gMandInfMm) : { dx: 0, dy: 0 };
    let rotDx = 0;
    let rotDy = 0;
    if (hinge && refPt && Math.abs(totalAutorotDeg) > 0.01) {
      const shiftedRef = { x: refPt.x + dGrowth.dx, y: refPt.y + dGrowth.dy };
      const rotPt = rotatePointAround(shiftedRef, hinge, totalAutorotDeg * f * (Math.PI / 180));
      rotDx = rotPt.x - shiftedRef.x;
      rotDy = rotPt.y - shiftedRef.y;
    }
    const gPart = includeGenio ? dGenio : { dx: 0, dy: 0 };
    return {
      dx: dGrowth.dx + rotDx + dBsso.dx + gPart.dx,
      dy: dGrowth.dy + rotDy + dBsso.dy + gPart.dy,
    };
  };

  // Pure dental component of U1 tip shift (excluding Le Fort I & maxillary growth)
  const u1TotalApMm = landmarks.U1i
    ? netApMmOf('U1i')
    : plan.lefortApMm + gMaxApMm + plan.u1ApMm;
  const u1DentalApMm = u1TotalApMm - plan.lefortApMm - gMaxApMm;

  const l1TotalApMm = landmarks.L1i
    ? netApMmOf('L1i')
    : plan.bssoApMm + gMandApMm + plan.l1ApMm;

  // Lip-strain adaptation (Holdaway)
  const lipStrain = skipMetrics
    ? options?.lipStrainHint ?? null
    : t1Eval!.values.ULstrain;
  const ulDentalRatio =
    lipStrain !== null && lipStrain > 3 && u1DentalApMm < 0 ? 0.55 : 0.65;

  // Nasal tip & columella: responds ONLY to Le Fort I surgery and craniofacial growth (0px in pure ortho!)
  const dPn = shiftVec(
    0.28 * plan.lefortApMm + gNoseApMm,
    -0.22 * plan.lefortVertMm + gNoseInfMm
  );
  const dCm = shiftVec(
    0.38 * plan.lefortApMm + gNoseApMm * 0.9,
    -0.24 * plan.lefortVertMm + gNoseInfMm * 0.9
  );
  const dSn = shiftVec(
    0.50 * plan.lefortApMm + 0.20 * u1DentalApMm + gMaxApMm * 0.78,
    -0.28 * plan.lefortVertMm + gMaxInfMm * 0.78
  );
  const dSoftA = shiftVec(
    0.70 * plan.lefortApMm + 0.45 * u1DentalApMm + gMaxApMm * 0.85,
    -0.32 * plan.lefortVertMm + gMaxInfMm * 0.85
  );
  const dUL = shiftVec(
    0.70 * plan.lefortApMm + ulDentalRatio * u1DentalApMm + gMaxApMm * 0.88,
    -0.20 * plan.u1VertMm - 0.35 * plan.lefortVertMm + gMaxInfMm * 0.90
  );

  // Lower lip, labiomental sulcus, and chin
  const pogDisp = fallbackMandDispPx('Pog', "Pog'", true);
  const meDisp = fallbackMandDispPx('Me', "Me'", true);
  const bDisp = fallbackMandDispPx('B', 'Si', false);

  const pogNonGenio = { dx: pogDisp.dx - dGenio.dx, dy: pogDisp.dy - dGenio.dy };
  const meNonGenio = { dx: meDisp.dx - dGenio.dx, dy: meDisp.dy - dGenio.dy };

  const dLLBase = shiftVec(0.75 * l1TotalApMm + 0.22 * u1DentalApMm, -0.18 * l1VertMm);
  const dLL = {
    dx: dLLBase.dx,
    dy: dLLBase.dy + pogNonGenio.dy * 0.62 + dGenio.dy * 0.22,
  };
  const dSto = {
    dx: (dUL.dx + dLL.dx) * 0.5,
    dy: (dUL.dy + dLL.dy) * 0.5,
  };
  const dSi = {
    dx: bDisp.dx * 0.85 + dGenio.dx * 0.2,
    dy: bDisp.dy * 0.85 + dGenio.dy * 0.25,
  };
  // Soft chin tracks 90% of BSSO/autorotation/growth and 85% AP / 85% Vert of Genioplasty
  const dPogSoft = {
    dx: pogNonGenio.dx * 0.90 + dGenio.dx * 0.85,
    dy: pogNonGenio.dy * 0.90 + dGenio.dy * 0.85,
  };
  const dMeSoft = {
    dx: meNonGenio.dx * 0.90 + dGenio.dx * 0.75,
    dy: meNonGenio.dy * 0.90 + dGenio.dy * 0.90,
  };

  const softTissueDeltaPx: Record<string, { dx: number; dy: number }> = {
    Pn: dPn,
    Cm: dCm,
    Sn: dSn,
    "A'": dSoftA,
    UL: dUL,
    Sto: dSto,
    LL: dLL,
    Si: dSi,
    "Pog'": dPogSoft,
    "Me'": dMeSoft,
  };

  for (const [id, d] of Object.entries(softTissueDeltaPx)) {
    if (t2[id]) {
      t2[id] = { x: t2[id].x + d.dx, y: t2[id].y + d.dy };
    }
  }

  // 8. Build compact clinical millimeter shift callouts for moved surgical & growth units
  const shiftCallouts: VtoShiftCallout[] = [];
  if (Math.abs(plan.lefortApMm) > 0.05 || Math.abs(plan.lefortVertMm) > 0.05) {
    const parts: string[] = [];
    if (Math.abs(plan.lefortApMm) > 0.05) parts.push(`${formatSignedMm(plan.lefortApMm)} AP`);
    if (Math.abs(plan.lefortVertMm) > 0.05) parts.push(formatVertMm(plan.lefortVertMm));
    const anchor = t2.ANS || t2.A || t2.Sn || t2.UL;
    if (anchor) {
      shiftCallouts.push({
        id: 'lefort',
        label: `Le Fort ${parts.join(' · ')} mm`,
        anchor,
        color: '#fbbf24',
      });
    }
  }
  if (Math.abs(plan.bssoApMm) > 0.05 || Math.abs(bssoVertMm) > 0.05) {
    const parts: string[] = [];
    if (Math.abs(plan.bssoApMm) > 0.05) parts.push(`${formatSignedMm(plan.bssoApMm)} AP`);
    if (Math.abs(bssoVertMm) > 0.05) parts.push(formatVertMm(bssoVertMm));
    const anchor = t2.B || t2.Go || t2.LL;
    if (anchor) {
      shiftCallouts.push({
        id: 'bsso',
        label: `BSSO ${parts.join(' · ')} mm`,
        anchor,
        color: '#22d3ee',
      });
    }
  }
  if (Math.abs(plan.genioApMm) > 0.05 || Math.abs(genioVertMm) > 0.05) {
    const parts: string[] = [];
    if (Math.abs(plan.genioApMm) > 0.05) parts.push(`${formatSignedMm(plan.genioApMm)} AP`);
    if (Math.abs(genioVertMm) > 0.05) parts.push(formatVertMm(genioVertMm));
    const anchor = t2["Pog'"] || t2.Pog || t2.Me;
    if (anchor) {
      shiftCallouts.push({
        id: 'genio',
        label: `Genio ${parts.join(' · ')} mm`,
        anchor,
        color: '#f59e0b',
      });
    }
  }
  if (growthYears > 0.05) {
    const patShort =
      growthPattern === 'anterior'
        ? 'Hypo'
        : growthPattern === 'posterior'
        ? 'Hyper'
        : 'Bal';
    const anchor = t2["Me'"] || t2.Me || t2["Pog'"] || t2.Pn;
    if (anchor) {
      shiftCallouts.push({
        id: 'growth',
        label: `Growth +${growthYears.toFixed(1)}y (${patShort})`,
        anchor,
        color: '#34d399',
      });
    }
  }

  if (skipMetrics) {
    return {
      active: true,
      calibrated,
      pxPerMm,
      facing: f,
      coupledLeFortAutorotDeg,
      t1Landmarks: landmarks,
      t2Landmarks: t2,
      t1Values: {},
      t2Values: {},
      softTissueDeltaPx,
      comparisonRows: [],
      growthSummary,
      shiftCallouts,
    };
  }

  const t2Eval = computeCephMeasurements(t2, calibrationMm);
  const t2Values = { ...t2Eval.values };

  // Keep mandibular corpus plane metrics anchored to pre-genioplasty Go-Me / Go-Gn
  // so sliding genioplasty never falsely tilts FMA, SN-GoMe, ML-NL, or IMPA
  if (hasGenioShift && (preGenioMe || preGenioGn)) {
    const corpusLandmarks: Record<string, Point2D> = {
      ...t2,
      ...(preGenioMe ? { Me: preGenioMe } : {}),
      ...(preGenioGn ? { Gn: preGenioGn } : {}),
    };
    const corpusEval = computeCephMeasurements(corpusLandmarks, calibrationMm);
    const corpusKeys = [
      'FMA',
      'SNGoMe',
      'SNGoGn',
      'MLNL',
      'IMPA',
      'FMIA',
      'ArGoMe',
      'BjorkSum',
      'NGoMe',
    ];
    for (const k of corpusKeys) {
      t2Values[k] = corpusEval.values[k];
    }
  }

  const allParams = CEPH_SECTIONS.flatMap((s) => s.rows);
  const comparisonRows: VtoDeltaMetricRow[] = VTO_SUMMARY_KEYS.map((key) => {
    const def = allParams.find((r) => r.key === key);
    const v1 = t1Eval!.values[key] ?? null;
    const v2 = t2Values[key] ?? null;
    return {
      key,
      label: def?.label || key,
      unit: def?.unit || '°',
      t1: v1,
      t2: v2,
      delta: computeDisplayDelta(v1, v2),
      trajectory: classifyVtoDeltaTrajectory(key, v1, v2, normPack),
    };
  });

  return {
    active: true,
    calibrated,
    pxPerMm,
    facing: f,
    coupledLeFortAutorotDeg,
    t1Landmarks: landmarks,
    t2Landmarks: t2,
    t1Values: t1Eval!.values,
    t2Values,
    softTissueDeltaPx,
    comparisonRows,
    growthSummary,
    shiftCallouts,
  };
}

export interface ProfileMorphBridgePayload {
  profilePins: Record<string, Point2D>;
  profileDeltas: {
    Sn: { dx: number; dy: number };
    Ls: { dx: number; dy: number };
    St: { dx: number; dy: number };
    Li: { dx: number; dy: number };
    Pg: { dx: number; dy: number };
    Me: { dx: number; dy: number };
  };
  autorotateDeg: number;
  mappedPinCount: number;
}

/**
 * Converts a registered Ceph & Photo VTO into Profile Morph Studio's pin & delta format.
 */
export function buildProfileMorphBridgeFromCephVto(params: {
  cephLandmarks: Record<string, Point2D>;
  photoLandmarks: Record<string, Point2D>;
  photoTransform: PhotoOverlayTransform;
  vtoResult: CephVtoResult;
  vtoPlan: CephVtoPlanData;
  existingProfilePins?: Record<string, Point2D>;
  canvasW?: number;
}): ProfileMorphBridgePayload {
  const {
    cephLandmarks,
    photoLandmarks,
    photoTransform,
    vtoResult,
    vtoPlan,
    existingProfilePins = {},
    canvasW = 900,
  } = params;

  const toPhotoPt = (cephId: string): Point2D | undefined => {
    if (photoLandmarks[cephId]) return { ...photoLandmarks[cephId] };
    if (cephLandmarks[cephId]) {
      return invertPhotoOverlayTransform(cephLandmarks[cephId], photoTransform, canvasW);
    }
    return undefined;
  };

  const nextPins: Record<string, Point2D> = { ...existingProfilePins };
  const pinMap: Array<[string, string]> = [
    ['G', 'G'],
    ['Pn', 'Pn'],
    ['Sn', 'Sn'],
    ['UL', 'Ls'],
    ['Sto', 'St'],
    ['LL', 'Li'],
    ["Pog'", 'Pg'],
    ["Me'", 'Me'],
    ['C', 'C'],
    ["OR'", 'Or'],
    ['Go', 'Go'],
  ];

  let mappedPinCount = 0;
  for (const [srcId, dstId] of pinMap) {
    const pt = toPhotoPt(srcId);
    if (pt) {
      nextPins[dstId] = pt;
      mappedPinCount++;
    }
  }

  if (photoLandmarks.Sa && photoLandmarks.Sba) {
    nextPins.Tr = {
      x: (photoLandmarks.Sa.x + photoLandmarks.Sba.x) / 2,
      y: (photoLandmarks.Sa.y + photoLandmarks.Sba.y) / 2,
    };
    mappedPinCount++;
  } else if (cephLandmarks.Po) {
    nextPins.Tr = invertPhotoOverlayTransform(cephLandmarks.Po, photoTransform, canvasW);
    mappedPinCount++;
  }

  const convertDeltaToPhotoSpace = (cephId: string): { dx: number; dy: number } => {
    const d = vtoResult.softTissueDeltaPx[cephId];
    if (!d) return { dx: 0, dy: 0 };
    const origin = cephLandmarks[cephId] || { x: canvasW / 2, y: 330 };
    const p0 = invertPhotoOverlayTransform(origin, photoTransform, canvasW);
    const p1 = invertPhotoOverlayTransform(
      { x: origin.x + d.dx, y: origin.y + d.dy },
      photoTransform,
      canvasW
    );
    return {
      dx: p1.x - p0.x,
      dy: p1.y - p0.y,
    };
  };

  const hasSurgicalOrGenio =
    Math.abs(vtoPlan.bssoApMm) > 0.05 ||
    Math.abs(vtoPlan.bssoVertMm || 0) > 0.05 ||
    Math.abs(vtoPlan.genioApMm) > 0.05 ||
    Math.abs(vtoPlan.genioVertMm || 0) > 0.05 ||
    Math.abs(vtoPlan.lefortApMm) > 0.05 ||
    Math.abs(vtoPlan.lefortVertMm) > 0.05 ||
    (vtoPlan.growthYears || 0) > 0.05;

  return {
    profilePins: nextPins,
    profileDeltas: {
      Sn: convertDeltaToPhotoSpace('Sn'),
      Ls: convertDeltaToPhotoSpace('UL'),
      St: convertDeltaToPhotoSpace('Sto'),
      Li: convertDeltaToPhotoSpace('LL'),
      Pg: hasSurgicalOrGenio
        ? convertDeltaToPhotoSpace("Pog'")
        : { dx: 0, dy: 0 },
      Me: hasSurgicalOrGenio
        ? convertDeltaToPhotoSpace("Me'")
        : { dx: 0, dy: 0 },
    },
    autorotateDeg: hasSurgicalOrGenio ? 0 : vtoPlan.mandAutorotDeg,
    mappedPinCount,
  };
}

/**
 * Scales a VTO plan smoothly from 0 (Baseline T0) to 1 (full predicted T2)
 * for live morph animation and Before->After GIF exports.
 */
export function interpolateCephVtoPlan(
  plan: CephVtoPlanData,
  progress01: number
): CephVtoPlanData {
  const t = Math.max(0, Math.min(1, progress01));
  if (!plan.enabled || t <= 0.001) {
    return { ...DEFAULT_CEPH_VTO_PLAN, enabled: false, showT1Ghost: plan.showT1Ghost };
  }
  return {
    ...DEFAULT_CEPH_VTO_PLAN,
    ...plan,
    enabled: true,
    u1ApMm: plan.u1ApMm * t,
    u1VertMm: plan.u1VertMm * t,
    u1TorqueDeg: plan.u1TorqueDeg * t,
    l1ApMm: plan.l1ApMm * t,
    l1VertMm: (plan.l1VertMm || 0) * t,
    l1TorqueDeg: plan.l1TorqueDeg * t,
    mandAutorotDeg: plan.mandAutorotDeg * t,
    lefortApMm: plan.lefortApMm * t,
    lefortVertMm: plan.lefortVertMm * t,
    bssoApMm: plan.bssoApMm * t,
    bssoVertMm: (plan.bssoVertMm || 0) * t,
    genioApMm: plan.genioApMm * t,
    genioVertMm: (plan.genioVertMm || 0) * t,
    growthYears: (plan.growthYears || 0) * t,
    showT1Ghost: plan.showT1Ghost,
  };
}

export interface CephPhotoWarpInputs {
  hasMovement: boolean;
  pairs: WarpPair[];
  interiorAnchors: WeightedWarpPair[];
  envelope: AnatomicalWarpEnvelope | null;
  facingRight: boolean;
  craniumAnchor: Point2D | null;
}

const PHOTO_WARP_CONTOUR_IDS: ReadonlyArray<string> = [
  'G',
  'Pn',
  'Cm',
  'Sn',
  "A'",
  'UL',
  'Sto',
  'LL',
  'Si',
  "Pog'",
  "Me'",
  'C',
];

/**
 * Builds Photo-Space anatomically-gated warp inputs directly from a live Ceph VTO
 * so the patient's facial profile photograph morphs dynamically in real time as
 * Dental, Surgical, or Growth sliders change—while keeping forehead, eyes, ear, and neck locked at 0px.
 */
export function buildCephPhotoWarpInputs(params: {
  cephLandmarks: Record<string, Point2D>;
  photoLandmarks: Record<string, Point2D>;
  photoTransform: PhotoOverlayTransform;
  vtoResult: CephVtoResult;
  vtoPlan: CephVtoPlanData;
  canvasW?: number;
}): CephPhotoWarpInputs {
  const {
    cephLandmarks,
    photoLandmarks,
    photoTransform,
    vtoResult,
    vtoPlan,
    canvasW = 900,
  } = params;

  if (!vtoResult.active) {
    return {
      hasMovement: false,
      pairs: [],
      interiorAnchors: [],
      envelope: null,
      facingRight: true,
      craniumAnchor: null,
    };
  }

  const toPhotoPt = (id: string): Point2D | undefined => {
    if (photoLandmarks[id]) return { ...photoLandmarks[id] };
    if (cephLandmarks[id]) {
      return invertPhotoOverlayTransform(cephLandmarks[id], photoTransform, canvasW);
    }
    return undefined;
  };

  const deltaToPhoto = (id: string): { dx: number; dy: number } => {
    const d = vtoResult.softTissueDeltaPx[id];
    if (!d || (Math.abs(d.dx) < 1e-4 && Math.abs(d.dy) < 1e-4)) {
      return { dx: 0, dy: 0 };
    }
    const origin = cephLandmarks[id] || { x: canvasW / 2, y: 330 };
    const p0 = invertPhotoOverlayTransform(origin, photoTransform, canvasW);
    const p1 = invertPhotoOverlayTransform(
      { x: origin.x + d.dx, y: origin.y + d.dy },
      photoTransform,
      canvasW
    );
    return { dx: p1.x - p0.x, dy: p1.y - p0.y };
  };

  const hasLeFort =
    Math.abs(vtoPlan.lefortApMm) > 0.05 || Math.abs(vtoPlan.lefortVertMm) > 0.05;
  const hasGrowth = (vtoPlan.growthYears || 0) > 0.05;
  const hasMandChange =
    Math.abs(vtoPlan.mandAutorotDeg) > 0.05 ||
    Math.abs(vtoResult.coupledLeFortAutorotDeg) > 0.05 ||
    Math.abs(vtoPlan.lefortVertMm) > 0.05 ||
    Math.abs(vtoPlan.bssoApMm) > 0.05 ||
    Math.abs(vtoPlan.bssoVertMm || 0) > 0.05 ||
    Math.abs(vtoPlan.genioApMm) > 0.05 ||
    Math.abs(vtoPlan.genioVertMm || 0) > 0.05 ||
    hasGrowth;

  const pairs: WarpPair[] = [];
  let maxDisp = 0;

  for (const id of PHOTO_WARP_CONTOUR_IDS) {
    const base = toPhotoPt(id);
    if (!base) continue;

    let d = deltaToPhoto(id);
    // Keep Pronasale and Columella strictly locked at 0px during pure orthodontic dental movements
    if ((id === 'Pn' || id === 'Cm') && !hasLeFort && !hasGrowth) {
      d = { dx: 0, dy: 0 };
    }
    const mag = Math.hypot(d.dx, d.dy);
    if (mag > maxDisp) maxDisp = mag;

    pairs.push({
      sx: base.x,
      sy: base.y,
      tx: base.x + d.dx,
      ty: base.y + d.dy,
    });
  }

  // Interior static anatomical locks (orbit, tragus/ear; relax Gonion during BSSO/Growth)
  const interiorAnchors: WeightedWarpPair[] = [];
  const orPt = toPhotoPt("OR'") || toPhotoPt('Or');
  const trPt =
    photoLandmarks.Sa && photoLandmarks.Sba
      ? {
          x: (photoLandmarks.Sa.x + photoLandmarks.Sba.x) / 2,
          y: (photoLandmarks.Sa.y + photoLandmarks.Sba.y) / 2,
        }
      : toPhotoPt('Po');
  const goPt = toPhotoPt('Go');

  for (const pt of [orPt, trPt]) {
    if (!pt) continue;
    interiorAnchors.push({
      sx: pt.x,
      sy: pt.y,
      tx: pt.x,
      ty: pt.y,
      weight: 4.8,
    });
  }
  if (goPt) {
    interiorAnchors.push({
      sx: goPt.x,
      sy: goPt.y,
      tx: goPt.x,
      ty: goPt.y,
      weight: hasMandChange ? 1.6 : 4.8,
    });
  }

  // Build Profile Morph pin dictionary for strict AnatomicalWarpEnvelope gating
  const envPins: Record<string, Point2D> = {};
  const pinMap: Array<[string, string]> = [
    ['G', 'G'],
    ['Pn', 'Pn'],
    ['Sn', 'Sn'],
    ['UL', 'Ls'],
    ['Sto', 'St'],
    ['LL', 'Li'],
    ["Pog'", 'Pg'],
    ["Me'", 'Me'],
    ['C', 'C'],
  ];
  for (const [srcId, dstId] of pinMap) {
    const pt = toPhotoPt(srcId);
    if (pt) envPins[dstId] = pt;
  }
  if (orPt) envPins.Or = orPt;
  if (trPt) envPins.Tr = trPt;
  if (goPt) envPins.Go = goPt;

  const photoFacingVotes: Array<[Point2D | undefined, Point2D | undefined]> = [
    [envPins.Tr, envPins.Pn],
    [envPins.Go, envPins.Pg],
    [envPins.C, envPins.Pg],
    [envPins.Or, envPins.Pn],
    [envPins.G, envPins.Pn],
    [envPins.Sn, envPins.Pn],
  ];
  let pfScore = 0;
  let pfVotes = 0;
  for (const [post, ant] of photoFacingVotes) {
    if (post && ant && Math.abs(ant.x - post.x) > 4) {
      pfScore += ant.x > post.x ? 1 : -1;
      pfVotes++;
    }
  }
  const photoFacingRight =
    pfVotes > 0
      ? pfScore >= 0
      : photoTransform.flipX
      ? vtoResult.facing < 0
      : vtoResult.facing > 0;

  const envelope =
    Object.keys(envPins).length >= 5
      ? buildAnatomicalWarpEnvelope(envPins, photoFacingRight, {
          allowNoseTip: hasLeFort || hasGrowth,
          allowMandible: hasMandChange,
        })
      : null;

  return {
    hasMovement: maxDisp > 0.25 && pairs.length >= 4,
    pairs,
    interiorAnchors,
    envelope,
    facingRight: photoFacingRight,
    craniumAnchor: envPins.G ?? null,
  };
}

export interface VtoCalloutLayoutInput {
  anchorX: number;
  anchorY: number;
  boxW: number;
  boxH: number;
  dir: 1 | -1;
  profileEdgeX: number | null;
  canvasW: number;
  canvasH: number;
  placedYs: number[];
  margin?: number;
}

export interface VtoCalloutLayoutResult {
  bx: number;
  by: number;
  leaderX: number;
  leaderY: number;
}

/**
 * Places a VTO movement callout badge anterior to the profile while clamping
 * strictly inside [margin, canvasW - boxW - margin] and de-colliding vertically
 * so wide labels (e.g. Genio, Growth) never clip off canvas edges.
 */
export function clampVtoCalloutBox(
  input: VtoCalloutLayoutInput
): VtoCalloutLayoutResult {
  const {
    anchorX,
    anchorY,
    boxW,
    boxH,
    dir,
    profileEdgeX,
    canvasW,
    canvasH,
    placedYs,
    margin = 16,
  } = input;

  const baseAnchorX =
    profileEdgeX !== null
      ? dir > 0
        ? Math.max(profileEdgeX + 28, anchorX + 32)
        : Math.min(profileEdgeX - 28, anchorX - 32)
      : anchorX + 32 * dir;

  const rawBx = dir > 0 ? baseAnchorX : baseAnchorX - boxW;
  const maxBx = Math.max(margin, canvasW - boxW - margin);
  const bx = Math.max(margin, Math.min(maxBx, rawBx));

  const maxBy = Math.max(margin, canvasH - boxH - margin);
  let by = Math.max(margin, Math.min(maxBy, anchorY - boxH / 2));

  // De-collide vertically (push downward first; if hitting bottom edge, stack upward cleanly)
  const step = boxH + 6;
  const collides = (candY: number) =>
    placedYs.some((prevY) => Math.abs(candY - prevY) < boxH + 5);

  if (collides(by)) {
    let downY = by;
    while (collides(downY) && downY + step <= maxBy) {
      downY += step;
    }
    if (!collides(downY)) {
      by = downY;
    } else {
      let upY = by;
      while (collides(upY) && upY - step >= margin) {
        upY -= step;
      }
      by = Math.max(margin, Math.min(maxBy, upY));
    }
  }

  const leaderX =
    anchorX <= bx ? bx : anchorX >= bx + boxW ? bx + boxW : bx + boxW / 2;
  const leaderY = by + boxH / 2;

  return { bx, by, leaderX, leaderY };
}

