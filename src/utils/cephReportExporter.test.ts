import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CEPH_VTO_PLAN,
  createDemoCephWorkspaceState,
} from './cephMath';
import { clampVtoCalloutBox } from './cephVto';
import {
  DEFAULT_CEPH_REPORT_EXPORT_OPTIONS,
  buildPrintableReportBodyHtml,
  buildStandaloneHtmlReport,
  describeVtoMovements,
  resolveChosenExportScenarios,
} from './cephReportExporter';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('describeVtoMovements includes surgical vertical movements, growth forecast, and unified vertical arrows', () => {
  const desc = describeVtoMovements({
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1VertMm: 2,
    lefortVertMm: -1.5,
    bssoApMm: 5,
    bssoVertMm: 1,
    genioVertMm: 2,
    growthYears: 2,
    growthPattern: 'anterior',
  });
  const joined = desc.join(' | ');
  assert.match(joined, /U1 Vert ↑\+2\.0 mm/);
  assert.match(joined, /Le Fort I Vert ↓−1\.5 mm/);
  assert.match(joined, /BSSO Vert ↑\+1\.0 mm/);
  assert.match(joined, /Genio Vert ↑\+2\.0 mm/);
  assert.match(joined, /Growth \+2\.0 yrs/);
});

test('default report options omit bare VTO superimposition outline unless explicitly opted in', () => {
  assert.equal(DEFAULT_CEPH_REPORT_EXPORT_OPTIONS.includeVtoSuperimposition, false);
  const demo = createDemoCephWorkspaceState();
  demo.vto = { ...DEFAULT_CEPH_VTO_PLAN, enabled: true, genioApMm: -6, growthYears: 4 };

  const defaultHtml = buildStandaloneHtmlReport({
    state: demo,
    meta: { patientName: 'Default Check', age: '16y', sex: 'Female', recordId: 'INKD-303' },
    visualPlates: {
      tracedCephDataUrl: TINY_PNG,
      simBeforeDataUrl: TINY_PNG,
      simAfterDataUrl: TINY_PNG,
      vtoSuperimpositionDataUrl: TINY_PNG,
    },
  });
  assert.match(defaultHtml, /Traced Cephalogram &amp; Landmarks/);
  assert.match(defaultHtml, /Before · Baseline \(T1\)/);
  assert.doesNotMatch(defaultHtml, /VTO Skeletal &amp; Dental Overlay/);
  assert.doesNotMatch(defaultHtml, /VTO Tracing Superimposition/);
});

test('buildStandaloneHtmlReport builds responsive section-tabbed HTML honoring custom export options and selected scenarios', () => {
  const demo = createDemoCephWorkspaceState();
  demo.vto = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    bssoApMm: 5,
    genioApMm: 2,
  };

  const html = buildStandaloneHtmlReport({
    state: demo,
    meta: {
      patientName: 'Aarav <script>alert(1)</script>',
      age: '15y',
      sex: 'Male',
      recordId: 'INKD-101',
    },
    visualPlates: {
      tracedCephDataUrl: TINY_PNG,
      simBeforeDataUrl: TINY_PNG,
      simAfterDataUrl: TINY_PNG,
      vtoSuperimpositionDataUrl: TINY_PNG,
    },
    options: {
      includeSummary: true,
      includeTracedCeph: true,
      includeSimBeforeAfter: true,
      includeVtoSuperimposition: true,
      includeCompositeCeph: true,
      includeArnettTvl: false,
      includePhotographic: true,
      includeVtoMetrics: true,
      includeClinicianNotes: true,
      selectedScenarioIds: ['baseline', 'plan_b'],
    },
    scenarios: [
      {
        id: 'baseline',
        name: 'Baseline (T0)',
        kind: 'baseline',
        visitDate: '2026-01-10',
      },
      {
        id: 'plan_b',
        name: 'Plan B: BSSO +5mm',
        kind: 'plan',
        visitDate: '2026-01-10',
        vtoPlan: demo.vto,
      },
      {
        id: 'plan_excluded',
        name: 'Excluded Scenario',
        kind: 'plan',
        visitDate: '2026-01-10',
      },
    ],
  });

  // XSS escaping verified
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);

  // Interactive section tabs + All Sections + responsive print auto-expand verified
  assert.match(html, /role="tablist"/);
  assert.match(html, /data-tab-target="overview"/);
  assert.match(html, /data-tab-target="ceph"/);
  assert.match(html, /data-tab-target="photo"/);
  assert.match(html, /data-tab-target="vto"/);
  assert.match(html, /data-tab-target="all"/);
  assert.doesNotMatch(html, /data-tab-target="arnett"/);

  // Before/After Simulation Blend, opt-in Skeletal Overlay & Selected Scenarios verified
  assert.match(html, /Before · Baseline \(T1\)/);
  assert.match(html, /After · Predicted VTO \(T2\)/);
  assert.match(html, /VTO Skeletal &amp; Dental Overlay \(T1 vs T2\)/);
  assert.match(html, /Plan B: BSSO \+5mm/);
  assert.doesNotMatch(html, /Excluded Scenario/);

  // Printable body omits tab bar and expands selected sections cleanly
  const printable = buildPrintableReportBodyHtml({
    state: demo,
    meta: { patientName: 'Aarav', age: '15y', sex: 'Male', recordId: 'INKD-101' },
    visualPlates: { tracedCephDataUrl: TINY_PNG },
    options: { includeArnettTvl: false },
  });
  assert.match(printable, /inkd-print-article/);
  assert.doesNotMatch(printable, /class="tab-bar"/);
});

test('VTO report uses semantic delta trajectory classes (d-improved/d-neutral/d-worsened) and shows coupled Le Fort autorotation', () => {
  const demo = createDemoCephWorkspaceState();
  demo.vto = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    lefortVertMm: 2.5,
    bssoApMm: 4.0,
    genioApMm: 3.0,
  };

  const desc = describeVtoMovements(demo.vto);
  assert.ok(
    desc.some((d) => /Le Fort I Vert ↑\+2\.5 mm/.test(d)),
    'Le Fort I impaction movement must be described cleanly'
  );

  const html = buildStandaloneHtmlReport({
    state: demo,
    meta: { patientName: 'Clinical Test', age: '18y', sex: 'Female', recordId: 'INKD-202' },
    options: { includeVtoMetrics: true, includeCompositeCeph: true },
  });

  // Borderline & semantic trajectory CSS classes exist in exported HTML
  assert.match(html, /\.v-borderline/);
  assert.match(html, /\.d-improved/);
  assert.match(html, /\.d-neutral/);
  assert.match(html, /\.d-worsened/);
  assert.match(html, /class="mono d-(improved|neutral|worsened)"/);
  // Coupled Le Fort I mandibular autorotation note appears in VTO section
  assert.match(html, /Coupled Mand Autorot/i);
  // SN-Pog is included in VTO comparison table
  assert.match(html, /SN–Pog/);
});

test('clampVtoCalloutBox keeps wide right-edge and bottom-edge VTO tags strictly inside canvas without overlap', () => {
  const placedYs: number[] = [];
  const first = clampVtoCalloutBox({
    anchorX: 880,
    anchorY: 730,
    boxW: 190,
    boxH: 20,
    dir: 1,
    profileEdgeX: 890,
    canvasW: 1000,
    canvasH: 760,
    placedYs,
    margin: 16,
  });
  assert.ok(first.bx >= 16, 'first bx within left margin');
  assert.ok(first.bx + 190 <= 1000 - 16, 'first box never clips right edge');
  assert.ok(first.by >= 16 && first.by + 20 <= 760 - 16, 'first box within vertical bounds');
  placedYs.push(first.by);

  const second = clampVtoCalloutBox({
    anchorX: 880,
    anchorY: 732,
    boxW: 185,
    boxH: 20,
    dir: 1,
    profileEdgeX: 890,
    canvasW: 1000,
    canvasH: 760,
    placedYs,
    margin: 16,
  });
  assert.ok(second.bx + 185 <= 1000 - 16, 'second box never clips right edge');
  assert.ok(second.by >= 16 && second.by + 20 <= 760 - 16, 'second box within vertical bounds');
  assert.ok(Math.abs(second.by - first.by) >= 25, 'second box stacks cleanly upward when near bottom edge');
});

test('resolveChosenExportScenarios honors explicit empty selection, subset selection, and default all-selection', () => {
  const list = [
    { id: 'baseline', name: 'Baseline (T0)', kind: 'baseline' as const },
    { id: 'plan_a', name: 'Plan A', kind: 'plan' as const },
    { id: 'plan_b', name: 'Plan B', kind: 'plan' as const },
  ];
  assert.deepEqual(
    resolveChosenExportScenarios(list, []).map((s) => s.id),
    [],
    'explicit empty array must not silently fall back to all scenarios'
  );
  assert.deepEqual(
    resolveChosenExportScenarios(list, ['plan_a', 'plan_b']).map((s) => s.id),
    ['plan_a', 'plan_b']
  );
  assert.deepEqual(
    resolveChosenExportScenarios(list, undefined).map((s) => s.id),
    ['baseline', 'plan_a', 'plan_b']
  );
});

test('multi-scenario report embeds distinct facial morph simulation plates for EVERY selected scenario', () => {
  const demo = createDemoCephWorkspaceState();
  demo.normPack = 'indian';
  const planA = { ...DEFAULT_CEPH_VTO_PLAN, enabled: true, u1ApMm: -4, l1ApMm: -3 };
  const planB = { ...DEFAULT_CEPH_VTO_PLAN, enabled: true, bssoApMm: 6, genioApMm: 3 };
  const IMG_BASE = `${TINY_PNG}`;
  const IMG_A =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const IMG_B =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  const scenarios = [
    { id: 'baseline', name: 'Baseline (T0)', kind: 'baseline' as const, visitDate: '2026-01-10' },
    { id: 'plan_a', name: 'Plan A: Camouflage', kind: 'plan' as const, visitDate: '2026-01-10', vtoPlan: planA },
    { id: 'plan_b', name: 'Plan B: BSSO + Genio', kind: 'plan' as const, visitDate: '2026-01-10', vtoPlan: planB },
  ];

  // 1) All 3 scenarios selected -> all 3 distinct morph plates embedded in HTML and Print body
  const htmlAll = buildStandaloneHtmlReport({
    state: demo,
    meta: { patientName: 'Multi Morph Test', age: '19y', sex: 'Female', recordId: 'INKD-505' },
    scenarios,
    options: {
      includeSimBeforeAfter: true,
      selectedScenarioIds: ['baseline', 'plan_a', 'plan_b'],
    },
    visualPlates: {
      simBeforeDataUrl: IMG_BASE,
      simAfterDataUrl: IMG_B,
      scenarioSimPlates: [
        { scenarioId: 'baseline', name: 'Baseline (T0)', kind: 'baseline', simDataUrl: IMG_BASE, movements: [] },
        { scenarioId: 'plan_a', name: 'Plan A: Camouflage', kind: 'plan', simDataUrl: IMG_A, movements: ['U1 AP -4.0 mm', 'L1 AP -3.0 mm'] },
        { scenarioId: 'plan_b', name: 'Plan B: BSSO + Genio', kind: 'plan', simDataUrl: IMG_B, movements: ['BSSO AP +6.0 mm', 'Genio AP +3.0 mm'] },
      ],
    },
  });

  assert.match(htmlAll, /data-scenario-sim-id="baseline"/);
  assert.match(htmlAll, /data-scenario-sim-id="plan_a"/);
  assert.match(htmlAll, /data-scenario-sim-id="plan_b"/);
  assert.ok(htmlAll.includes(IMG_BASE), 'Baseline morph plate embedded');
  assert.ok(htmlAll.includes(IMG_A), 'Plan A morph plate embedded');
  assert.ok(htmlAll.includes(IMG_B), 'Plan B morph plate embedded');
  assert.match(htmlAll, /Selected Scenarios \(3\)/);

  // 2) Selecting only [plan_a, plan_b] without baseline auto-prepends Before · Baseline (T1) reference
  const printableSubset = buildPrintableReportBodyHtml({
    state: demo,
    meta: { patientName: 'Subset Morph Test', age: '19y', sex: 'Female', recordId: 'INKD-506' },
    scenarios,
    options: {
      includeSimBeforeAfter: true,
      selectedScenarioIds: ['plan_a', 'plan_b'],
    },
    visualPlates: {
      simBeforeDataUrl: IMG_BASE,
      scenarioSimPlates: [
        { scenarioId: 'plan_a', name: 'Plan A: Camouflage', kind: 'plan', simDataUrl: IMG_A, movements: ['U1 AP -4.0 mm'] },
        { scenarioId: 'plan_b', name: 'Plan B: BSSO + Genio', kind: 'plan', simDataUrl: IMG_B, movements: ['BSSO AP +6.0 mm'] },
      ],
    },
  });
  assert.match(printableSubset, /data-scenario-sim-id="baseline-ref"/);
  assert.match(printableSubset, /data-scenario-sim-id="plan_a"/);
  assert.match(printableSubset, /data-scenario-sim-id="plan_b"/);

  // 3) Explicit empty selectedScenarioIds: [] omits multi-scenario comparison table
  const htmlNone = buildStandaloneHtmlReport({
    state: demo,
    meta: { patientName: 'No Scenarios Test', age: '19y', sex: 'Female', recordId: 'INKD-507' },
    scenarios,
    options: {
      includeVtoMetrics: true,
      selectedScenarioIds: [],
    },
  });
  assert.doesNotMatch(htmlNone, /Saved Treatment Scenarios &amp; Visit Timeline Comparison/);
});



