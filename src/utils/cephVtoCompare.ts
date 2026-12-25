import {
  CEPH_SECTIONS,
  CephVtoPlanData,
  CephWorkspaceState,
  DEFAULT_CEPH_VTO_PLAN,
  computeMmPerPx,
  round1,
} from './cephMath';
import {
  CEPH_GROWTH_VTO_PRESETS,
  CEPH_SURGICAL_VTO_PRESETS,
  CEPH_VTO_PRESETS,
  CephVtoResult,
  computeCephVto,
  isVtoPlanNonZero,
} from './cephVto';
import {
  CephScenarioExportEntry,
  describeVtoMovements,
} from './cephReportExporter';

export interface CephComparePlanOption {
  id: string;
  label: string;
  source: 'active' | 'saved' | 'baseline' | 'preset';
  subtitle: string;
  vtoPlan: CephVtoPlanData;
}

export interface HeadToHeadMetricRow {
  key: string;
  label: string;
  unit: string;
  normText: string;
  baseline: number | null;
  planA: number | null;
  planB: number | null;
  deltaA: number | null;
  deltaB: number | null;
  diffBvsA: number | null;
}

export interface HeadToHeadVtoComparison {
  resultA: CephVtoResult;
  resultB: CephVtoResult;
  movementsA: string[];
  movementsB: string[];
  metrics: HeadToHeadMetricRow[];
  chinDiffMm: number | null;
  upperLipDiffMm: number | null;
  lowerLipDiffMm: number | null;
}

const COMPARE_METRIC_KEYS = [
  'SNA',
  'SNB',
  'ANB',
  'Wits',
  'FMA',
  'SNGoGn',
  'U1SN',
  'IMPA',
  'Interincisal',
  'Overjet',
  'Overbite',
  'Nasolabial',
  'ELineU',
  'ELineL',
];

function normalizeVtoPlanForCompare(
  raw: CephVtoPlanData | null | undefined,
  forceEnabled: boolean
): CephVtoPlanData {
  const merged: CephVtoPlanData = {
    ...DEFAULT_CEPH_VTO_PLAN,
    ...(raw || {}),
  };
  return {
    ...merged,
    enabled: forceEnabled ? isVtoPlanNonZero(merged) : Boolean(merged.enabled),
  };
}

/**
 * Builds the full catalog of selectable VTO scenarios for side-by-side comparison:
 * Active live VTO, saved patient visits/plans, T0 Baseline, and clinical quick-compare presets.
 */
export function buildVtoCompareOptions(
  activeState: CephWorkspaceState,
  savedScenarios: CephScenarioExportEntry[] = []
): CephComparePlanOption[] {
  const options: CephComparePlanOption[] = [];

  const activePlan = normalizeVtoPlanForCompare(activeState.vto, true);
  if (isVtoPlanNonZero(activePlan)) {
    options.push({
      id: 'active_live',
      label: 'Current Live VTO',
      source: 'active',
      subtitle: describeVtoMovements(activePlan).slice(0, 3).join(' · ') || 'Active edits',
      vtoPlan: { ...activePlan, enabled: true },
    });
  }

  // Saved patient scenarios / visits with distinct VTO plans (or baseline records)
  for (const sc of savedScenarios) {
    const scVto = normalizeVtoPlanForCompare(sc.vtoPlan, true);
    const hasMoves = isVtoPlanNonZero(scVto);
    const isBaselineId =
      sc.id === 'baseline' || sc.name.toLowerCase().includes('baseline');
    if (isBaselineId && !hasMoves) continue;
    options.push({
      id: `saved_${sc.id}`,
      label: sc.name,
      source: 'saved',
      subtitle: hasMoves
        ? describeVtoMovements(scVto).slice(0, 3).join(' · ')
        : sc.visitDate || 'Saved record (no VTO shift)',
      vtoPlan: { ...scVto, enabled: hasMoves },
    });
  }

  // Always include clean T0 Baseline reference
  options.push({
    id: 'baseline_t0',
    label: 'Baseline (T0)',
    source: 'baseline',
    subtitle: 'Pre-treatment baseline (0 mm)',
    vtoPlan: { ...DEFAULT_CEPH_VTO_PLAN, enabled: false },
  });

  // Clinical quick-compare presets (Dental, Surgical, Growth)
  const allPresets = [
    ...CEPH_VTO_PRESETS,
    ...CEPH_SURGICAL_VTO_PRESETS,
    ...CEPH_GROWTH_VTO_PRESETS,
  ];
  for (const preset of allPresets) {
    const presetPlan: CephVtoPlanData = {
      ...DEFAULT_CEPH_VTO_PLAN,
      ...preset.plan,
      enabled: true,
    };
    options.push({
      id: `preset_${preset.id}`,
      label: `${preset.label} (Preset)`,
      source: 'preset',
      subtitle: preset.subtitle,
      vtoPlan: presetPlan,
    });
  }

  return options;
}

/**
 * Picks the most clinically useful default Plan A vs Plan B pair when opening Compare.
 */
export function pickDefaultComparePair(
  options: CephComparePlanOption[]
): [string, string] {
  const savedNonZero = options.filter(
    (o) => o.source === 'saved' && isVtoPlanNonZero(o.vtoPlan)
  );
  if (savedNonZero.length >= 2) {
    return [savedNonZero[0].id, savedNonZero[1].id];
  }

  const activeOpt = options.find((o) => o.source === 'active');
  if (activeOpt && savedNonZero.length === 1) {
    return [activeOpt.id, savedNonZero[0].id];
  }
  if (activeOpt) {
    const contrastingPreset =
      options.find(
        (o) => o.id === 'preset_surg_class2_bsso' || o.id === 'preset_u4_ext'
      ) || options.find((o) => o.id === 'baseline_t0');
    return [activeOpt.id, contrastingPreset?.id || 'baseline_t0'];
  }
  if (savedNonZero.length === 1) {
    return [savedNonZero[0].id, 'baseline_t0'];
  }

  // Brand-new case: immediately showcase Camouflage vs Surgical BSSO head-to-head
  const camou = options.find((o) => o.id === 'preset_u4_ext');
  const bsso = options.find((o) => o.id === 'preset_surg_class2_bsso');
  if (camou && bsso) return [camou.id, bsso.id];

  const first = options[0]?.id || 'baseline_t0';
  const second = options[1]?.id || first;
  return [first, second];
}

function distMmBetweenLandmarks(
  pA: { x: number; y: number } | undefined,
  pB: { x: number; y: number } | undefined,
  mmPerPx: number
): number | null {
  if (!pA || !pB) return null;
  return round1(Math.hypot(pB.x - pA.x, pB.y - pA.y) * mmPerPx);
}

/**
 * Computes side-by-side VTO geometries, endpoint-consistent cephalometric deltas,
 * and soft-tissue landmark separation between Plan A and Plan B.
 */
export function computeHeadToHeadVtoComparison(
  state: CephWorkspaceState,
  planA: CephVtoPlanData,
  planB: CephVtoPlanData
): HeadToHeadVtoComparison {
  const normA = normalizeVtoPlanForCompare(planA, true);
  const normB = normalizeVtoPlanForCompare(planB, true);

  const resultA = computeCephVto(
    state.landmarks,
    state.calibrationMm,
    normA,
    state.normPack
  );
  const resultB = computeCephVto(
    state.landmarks,
    state.calibrationMm,
    normB,
    state.normPack
  );

  const rowDefMap = new Map(
    CEPH_SECTIONS.flatMap((s) => s.rows).map((r) => [r.key, r])
  );

  const metrics: HeadToHeadMetricRow[] = [];
  for (const key of COMPARE_METRIC_KEYS) {
    const def = rowDefMap.get(key);
    if (!def) continue;
    const rawBase = resultA.t1Values[key];
    const rawA = resultA.t2Values[key];
    const rawB = resultB.t2Values[key];

    const baseline =
      typeof rawBase === 'number' && Number.isFinite(rawBase)
        ? round1(rawBase)
        : null;
    const valA =
      typeof rawA === 'number' && Number.isFinite(rawA) ? round1(rawA) : null;
    const valB =
      typeof rawB === 'number' && Number.isFinite(rawB) ? round1(rawB) : null;

    metrics.push({
      key,
      label: def.label,
      unit: def.unit,
      normText: def.normTxt,
      baseline,
      planA: valA,
      planB: valB,
      deltaA:
        baseline !== null && valA !== null ? round1(valA - baseline) : null,
      deltaB:
        baseline !== null && valB !== null ? round1(valB - baseline) : null,
      diffBvsA: valA !== null && valB !== null ? round1(valB - valA) : null,
    });
  }

  const mmPerPx = computeMmPerPx(state.landmarks, state.calibrationMm) ?? 0.25;

  return {
    resultA,
    resultB,
    movementsA: describeVtoMovements(normA),
    movementsB: describeVtoMovements(normB),
    metrics,
    chinDiffMm: distMmBetweenLandmarks(
      resultA.t2Landmarks["Pog'"],
      resultB.t2Landmarks["Pog'"],
      mmPerPx
    ),
    upperLipDiffMm: distMmBetweenLandmarks(
      resultA.t2Landmarks.UL,
      resultB.t2Landmarks.UL,
      mmPerPx
    ),
    lowerLipDiffMm: distMmBetweenLandmarks(
      resultA.t2Landmarks.LL,
      resultB.t2Landmarks.LL,
      mmPerPx
    ),
  };
}
