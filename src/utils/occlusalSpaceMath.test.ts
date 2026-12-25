import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MinimalOcclusalTooth,
  OcclusalArchCalibration,
  STANDARD_MESIODISTAL_MM,
  computeArchWidthMetrics,
  computeBoltonAnalysis,
  computeOcclusalSpaceAnalysis,
  createDefaultOcclusalArchCalibration,
  resolveOcclusalPxPerMm,
} from './occlusalSpaceMath';

function makeTooth(
  fdi: string,
  cx: number,
  cy: number,
  widthPx: number,
  heightPx = 40,
  opts: Partial<MinimalOcclusalTooth> = {}
): MinimalOcclusalTooth {
  const hw = widthPx / 2;
  const hh = heightPx / 2;
  return {
    id: `t_${fdi}`,
    fdi,
    label: `Tooth ${fdi}`,
    ox: cx,
    oy: cy,
    x: opts.x ?? cx,
    y: opts.y ?? cy,
    rot: opts.rot ?? 0,
    scaleX: 1,
    scaleY: 1,
    ghost: opts.ghost ?? false,
    iprMm: opts.iprMm ?? 0,
    w: widthPx,
    h: heightPx,
    polyLocal: opts.polyLocal ?? [
      { x: -hw, y: -hh },
      { x: hw, y: -hh },
      { x: hw, y: hh },
      { x: -hw, y: hh },
    ],
  };
}

test('2-point ruler calibration computes exact px/mm and flags calibrated', () => {
  const cal: OcclusalArchCalibration = {
    mode: 'ruler',
    rulerP1: { x: 100, y: 200 },
    rulerP2: { x: 400, y: 200 },
    rulerMm: 20,
    refToothFdi: '11',
    refToothMm: 8.5,
  };
  const scale = resolveOcclusalPxPerMm(cal, [], [], 'upper');
  assert.equal(scale.isCalibrated, true);
  assert.equal(scale.mode, 'ruler');
  assert.ok(Math.abs(scale.pxPerMm - 15) < 0.001);
});

test('known tooth width calibration derives px/mm from reference tooth polygon along arch tangent', () => {
  // 10 px/mm: Tooth #11 has width 85 px -> known 8.5 mm => 10.0 px/mm
  const t12 = makeTooth('12', 200, 100, 65);
  const t11 = makeTooth('11', 275, 100, 85);
  const t21 = makeTooth('21', 360, 100, 85);
  const cal: OcclusalArchCalibration = {
    mode: 'tooth',
    rulerP1: null,
    rulerP2: null,
    rulerMm: 20,
    refToothFdi: '11',
    refToothMm: 8.5,
  };
  const scale = resolveOcclusalPxPerMm(cal, [t12, t11, t21], [], 'upper');
  assert.equal(scale.isCalibrated, true);
  assert.equal(scale.mode, 'tooth');
  assert.ok(Math.abs(scale.pxPerMm - 10) < 0.01);
});

test('crowding (negative ALD), extraction gain, IPR gain, and arch expansion balance cleanly', () => {
  // Scale = 10 px/mm via 2-point ruler (200 px = 20 mm)
  const cal: OcclusalArchCalibration = {
    ...createDefaultOcclusalArchCalibration('upper'),
    mode: 'ruler',
    rulerP1: { x: 0, y: 0 },
    rulerP2: { x: 200, y: 0 },
    rulerMm: 20,
  };
  // 4 anterior teeth (12, 11, 21, 22) with total required width = 6.5 + 8.5 + 8.5 + 6.5 = 30.0 mm
  // Packed tightly along horizontal line: centroids at x = 100, 165, 235, 300 -> centroid span = 200 px = 20 mm
  // Available perimeter = 20 mm + 6.5/2 + 6.5/2 = 26.5 mm -> Initial ALD = 26.5 - 30.0 = -3.5 mm (crowding!)
  const crowded = [
    makeTooth('12', 100, 200, 65),
    makeTooth('11', 165, 200, 85),
    makeTooth('21', 235, 200, 85),
    makeTooth('22', 300, 200, 65),
  ];

  const baseline = computeOcclusalSpaceAnalysis('upper', crowded, [], cal);
  assert.ok(Math.abs(baseline.requiredSpaceMm - 30.0) < 0.05);
  assert.ok(Math.abs(baseline.baselineAvailableMm - 26.5) < 0.05);
  assert.ok(Math.abs(baseline.initialAldMm - -3.5) < 0.05);
  assert.equal(baseline.status, 'crowding');

  // Add 0.4 mm IPR on each of the 4 teeth (+1.6 mm) + expand centroids by 20 px (+2.0 mm) => net = -3.5 + 1.6 + 2.0 = +0.1 mm (balanced!)
  const planned = [
    makeTooth('12', 100, 200, 65, 40, { x: 90, iprMm: 0.4 }),
    makeTooth('11', 165, 200, 85, 40, { x: 162, iprMm: 0.4 }),
    makeTooth('21', 235, 200, 85, 40, { x: 238, iprMm: 0.4 }),
    makeTooth('22', 300, 200, 65, 40, { x: 310, iprMm: 0.4 }),
  ];
  const resolved = computeOcclusalSpaceAnalysis('upper', planned, [], cal);
  assert.ok(Math.abs(resolved.iprGainMm - 1.6) < 0.01);
  assert.ok(Math.abs(resolved.archExpansionGainMm - 2.0) < 0.05);
  assert.ok(Math.abs(resolved.netSpaceBalanceMm - 0.1) < 0.05);
  assert.equal(resolved.status, 'balanced');
  assert.equal(resolved.iprOverLimitFdis.length, 0);

  // Extracting #12 adds its 6.5 mm crown width to extractionGainMm, and IPR > 0.5 flags enamel safety
  const extAndHighIpr = [
    makeTooth('12', 100, 200, 65, 40, { ghost: true }),
    makeTooth('11', 165, 200, 85, 40, { iprMm: 0.6 }),
    makeTooth('21', 235, 200, 85, 40, { iprMm: 0.3 }),
    makeTooth('22', 300, 200, 65, 40, { iprMm: 0 }),
  ];
  const extResult = computeOcclusalSpaceAnalysis('upper', extAndHighIpr, [], cal);
  assert.ok(Math.abs(extResult.extractionGainMm - 6.5) < 0.05);
  assert.deepEqual(extResult.extractedFdis, ['12']);
  assert.deepEqual(extResult.iprOverLimitFdis, ['11']);
});

test('intercanine (3-3) and intermolar (6-6) arch widths measure baseline, expansion, and delta', () => {
  // 10 px/mm: Canines 13 & 23 start 340 px apart (34.0 mm) and expand to 365 px (36.5 mm -> +2.5 mm)
  // Molars 16 & 26 start 480 px apart (48.0 mm) and expand to 510 px (51.0 mm -> +3.0 mm)
  const teeth = [
    makeTooth('16', 210, 400, 100, 60, { x: 195 }),
    makeTooth('13', 280, 250, 75, 50, { x: 267.5 }),
    makeTooth('23', 620, 250, 75, 50, { x: 632.5 }),
    makeTooth('26', 690, 400, 100, 60, { x: 705 }),
  ];
  const widths = computeArchWidthMetrics('upper', teeth, 10);
  const ic = widths.find((w) => w.id === 'intercanine')!;
  const im = widths.find((w) => w.id === 'intermolar')!;
  assert.ok(Math.abs((ic.baselineMm ?? 0) - 34.0) < 0.01);
  assert.ok(Math.abs((ic.currentMm ?? 0) - 36.5) < 0.01);
  assert.ok(Math.abs((ic.deltaMm ?? 0) - 2.5) < 0.01);
  assert.ok(Math.abs((im.baselineMm ?? 0) - 48.0) < 0.01);
  assert.ok(Math.abs((im.currentMm ?? 0) - 51.0) < 0.01);
  assert.ok(Math.abs((im.deltaMm ?? 0) - 3.0) < 0.01);
});

test('Bolton Anterior (6:6) and Overall (12:12) ratios compute norm balance and exact mm excess', () => {
  const cal10: OcclusalArchCalibration = {
    ...createDefaultOcclusalArchCalibration('upper'),
    mode: 'ruler',
    rulerP1: { x: 0, y: 0 },
    rulerP2: { x: 100, y: 0 },
    rulerMm: 10,
  };

  // Construct upper 6-6 with standard widths placed along a horizontal line (10 px/mm)
  const upperFdis = ['16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26'];
  const lowerFdis = ['46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36'];

  const makeRow = (fdis: string[], widthOverrides: Record<string, number> = {}) => {
    let x = 50;
    return fdis.map((fdi) => {
      const mm = widthOverrides[fdi] ?? STANDARD_MESIODISTAL_MM[fdi];
      const wPx = mm * 10;
      const t = makeTooth(fdi, x + wPx / 2, 200, wPx);
      x += wPx + 2;
      return t;
    });
  };

  // Standard Moyers widths: Upper 6 = 45.0 mm, Lower 6 = 36.2 mm -> 36.2/45 = 80.44% (> 78.85%, mandibular anterior excess!)
  const upperStd = makeRow(upperFdis);
  const lowerStd = makeRow(lowerFdis);
  const boltonMandExcess = computeBoltonAnalysis(upperStd, [], cal10, lowerStd, [], cal10);
  assert.equal(boltonMandExcess.anterior.excessArch, 'mandibular');
  assert.ok(Math.abs((boltonMandExcess.anterior.ratioPct ?? 0) - (36.2 / 45.0) * 100) < 0.1);
  // Excess = 36.2 - 45.0 * 0.772 = 36.2 - 34.74 = 1.46 mm
  assert.ok(Math.abs((boltonMandExcess.anterior.excessMm ?? 0) - 1.46) < 0.05);

  // Peg laterals (12 & 22 = 4.5 mm instead of 6.5 mm -> Upper 6 = 41.0 mm, Lower 6 = 34.74 mm)
  // Now test maxillary excess: widen upper centrals to 10.5 mm (Upper 6 = 49.0 mm, Lower 6 = 35.0 mm -> 71.4% < 75.55%)
  const upperWide = makeRow(upperFdis, { '11': 10.5, '21': 10.5 });
  const lowerNarrow = makeRow(lowerFdis, { '31': 5.0, '41': 5.0, '32': 5.5, '42': 5.5 });
  const boltonMaxExcess = computeBoltonAnalysis(upperWide, [], cal10, lowerNarrow, [], cal10);
  assert.equal(boltonMaxExcess.anterior.excessArch, 'maxillary');
  assert.ok((boltonMaxExcess.anterior.excessMm ?? 0) > 2.0);
  assert.equal(boltonMaxExcess.overall.missingUpperFdis.length, 0);
  assert.equal(boltonMaxExcess.overall.missingLowerFdis.length, 0);
});
