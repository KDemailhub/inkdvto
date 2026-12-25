import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CEPH_VTO_PLAN,
  CephWorkspaceState,
} from './cephMath';
import { createBlankCephWorkspaceState } from './workspaceLifecycle';
import {
  buildVtoCompareOptions,
  computeHeadToHeadVtoComparison,
  pickDefaultComparePair,
} from './cephVtoCompare';
import { CephScenarioExportEntry } from './cephReportExporter';

function makeSampleCephState(): CephWorkspaceState {
  const base = createBlankCephWorkspaceState();
  return {
    ...base,
    viewMode: 'blend',
    landmarks: {
      Cal1: { x: 80, y: 100 },
      Cal2: { x: 80, y: 200 }, // 100 px = 50 mm -> 0.5 mm/px
      S: { x: 350, y: 200 },
      N: { x: 560, y: 200 },
      Po: { x: 280, y: 260 },
      Or: { x: 520, y: 260 },
      A: { x: 550, y: 360 },
      B: { x: 520, y: 470 },
      Pog: { x: 525, y: 520 },
      Gn: { x: 515, y: 535 },
      Me: { x: 500, y: 540 },
      Go: { x: 320, y: 460 },
      U1i: { x: 565, y: 410 },
      U1a: { x: 540, y: 365 },
      L1i: { x: 552, y: 416 },
      L1a: { x: 525, y: 468 },
      OcA: { x: 558, y: 413 },
      OcP: { x: 430, y: 418 },
      G: { x: 580, y: 195 },
      Pn: { x: 635, y: 325 },
      Cm: { x: 610, y: 345 },
      Sn: { x: 590, y: 355 },
      UL: { x: 602, y: 392 },
      LL: { x: 592, y: 432 },
      "Pog'": { x: 572, y: 515 },
      "Me'": { x: 548, y: 555 },
    },
    calibrationMm: 50,
    vto: { ...DEFAULT_CEPH_VTO_PLAN },
  };
}

test('buildVtoCompareOptions & pickDefaultComparePair prioritize two saved VTO plans when present', () => {
  const baseState = makeSampleCephState();
  const saved: CephScenarioExportEntry[] = [
    {
      id: 'baseline',
      name: 'Baseline (T0)',
      kind: 'baseline',
      visitDate: '2026-12-01',
      vtoPlan: { ...DEFAULT_CEPH_VTO_PLAN, enabled: false },
    },
    {
      id: 'plan_a',
      name: 'Plan A · Camouflage',
      kind: 'plan',
      visitDate: '2026-12-05',
      vtoPlan: { ...DEFAULT_CEPH_VTO_PLAN, enabled: true, u1ApMm: -4.5, l1ApMm: -1.0 },
    },
    {
      id: 'plan_b',
      name: 'Plan B · Surgical BSSO',
      kind: 'plan',
      visitDate: '2026-12-05',
      vtoPlan: { ...DEFAULT_CEPH_VTO_PLAN, enabled: true, bssoApMm: 6.0, genioApMm: 3.0 },
    },
  ];

  const options = buildVtoCompareOptions(baseState, saved);
  assert.ok(options.some((o) => o.id === 'saved_plan_a'));
  assert.ok(options.some((o) => o.id === 'saved_plan_b'));
  assert.ok(options.some((o) => o.id === 'baseline_t0'));
  const [slotA, slotB] = pickDefaultComparePair(options);
  assert.equal(slotA, 'saved_plan_a');
  assert.equal(slotB, 'saved_plan_b');
});

test('computeHeadToHeadVtoComparison computes endpoint-consistent diffs and soft-tissue chin separation', () => {
  const state = makeSampleCephState();
  const planCamouflage = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1ApMm: -4.5,
  };
  const planSurgical = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    bssoApMm: 6.0,
    genioApMm: 3.0,
  };

  const cmp = computeHeadToHeadVtoComparison(state, planCamouflage, planSurgical);

  const snbRow = cmp.metrics.find((m) => m.key === 'SNB')!;
  const anbRow = cmp.metrics.find((m) => m.key === 'ANB')!;
  assert.ok(snbRow.baseline !== null && snbRow.planA !== null && snbRow.planB !== null);
  // Surgical BSSO raises SNB significantly vs camouflage (which leaves SNB near baseline)
  assert.ok((snbRow.diffBvsA ?? 0) > 1.5, `Expected SNB B>A by >1.5°, got ${snbRow.diffBvsA}`);
  // Surgical BSSO reduces ANB vs camouflage
  assert.ok((anbRow.diffBvsA ?? 0) < -1.5, `Expected ANB B<A by >1.5°, got ${anbRow.diffBvsA}`);
  // Endpoint consistency: diffBvsA must equal round1(planB - planA)
  assert.equal(
    anbRow.diffBvsA,
    Number((anbRow.planB! - anbRow.planA!).toFixed(1))
  );
  // Chin projection difference should be clearly > 5 mm (6mm BSSO + 3mm Genio)
  assert.ok((cmp.chinDiffMm ?? 0) > 5.0, `Expected chinDiffMm > 5, got ${cmp.chinDiffMm}`);
  // Upper lip differs because camouflage retracted U1 by -4.5 mm
  assert.ok((cmp.upperLipDiffMm ?? 0) > 1.0);
  assert.ok(cmp.movementsA.length >= 1);
  assert.ok(cmp.movementsB.length >= 1);
});
