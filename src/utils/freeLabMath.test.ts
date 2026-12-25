import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FreeRegionData,
  buildLocalRegionAffine,
  applyAffineToPoint,
  composeRegionWorldTransform,
  moveRegionPivotPreservingPosition,
  wouldCreateRegionCycle,
  computeCalibrationPxPerMm,
  computeLineLengthMm,
  computeAngleBetweenLinesDeg,
  normalizeAccessCode,
  isValidNormalizedAccessCode,
} from './freeLabMath.ts';
import {
  normalizeHexColor,
  hexToRgb,
  rgbToHex,
  shadeHexColor,
  DEFAULT_GUM_FILL_HEX,
} from './canvasEngines.ts';

function makeRegion(overrides: Partial<FreeRegionData>): FreeRegionData {
  return {
    id: 'reg_1',
    name: 'Mandible',
    color: '#f59e0b',
    polyWorld: [
      { x: 400, y: 400 },
      { x: 500, y: 400 },
      { x: 500, y: 480 },
      { x: 400, y: 480 },
    ],
    ox: 450,
    oy: 440,
    dx: 0,
    dy: 0,
    rotDeg: 0,
    pivotLocal: { x: 0, y: 0 },
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    visible: true,
    fillMode: 'acetate_ghost',
    fillColor: '#0b1018',
    parentId: null,
    ...overrides,
  };
}

test('Pivot rotation keeps hinge point stationary while rotating region body', () => {
  // Mandible rotated 90 deg around condyle located at local (-100, -140) -> world (350, 300)
  const mandible = makeRegion({
    id: 'mandible',
    ox: 450,
    oy: 440,
    rotDeg: 90,
    pivotLocal: { x: -100, y: -140 },
  });
  const m = buildLocalRegionAffine(mandible);
  const hingeWorld = applyAffineToPoint(m, { x: 350, y: 300 });
  assert.ok(Math.abs(hingeWorld.x - 350) < 1e-6);
  assert.ok(Math.abs(hingeWorld.y - 300) < 1e-6);

  // Center (450, 440) is (+100, +140) from hinge -> rotated +90 deg becomes (-140, +100) from hinge = (210, 400)
  const centerAfter = applyAffineToPoint(m, { x: 450, y: 440 });
  assert.ok(Math.abs(centerAfter.x - 210) < 1e-5);
  assert.ok(Math.abs(centerAfter.y - 400) < 1e-5);
});

test('Parent-child region linking carries child with parent while preserving independent child movement', () => {
  const mandible = makeRegion({
    id: 'mandible',
    name: 'Mandible',
    ox: 450,
    oy: 440,
    dx: 20,
    dy: -10,
    rotDeg: 0,
  });
  const lowerIncisor = makeRegion({
    id: 'l1',
    name: 'L1 Lower Incisor',
    ox: 500,
    oy: 410,
    dx: -6,
    dy: 2,
    rotDeg: -8,
    parentId: 'mandible',
  });

  const composed = composeRegionWorldTransform('l1', [mandible, lowerIncisor]);
  assert.ok(composed);
  // Net displacement = mandible (+20, -10) + local L1 (-6, +2) = (+14, -8)
  assert.ok(Math.abs(composed.netDxPx - 14) < 1e-6);
  assert.ok(Math.abs(composed.netDyPx - -8) < 1e-6);
  assert.equal(composed.totalRotDeg, -8);
});

test('Moving a region pivot preserves exact visual world coordinates without jump', () => {
  const incisor = makeRegion({
    id: 'u1',
    ox: 510,
    oy: 340,
    dx: 12,
    dy: -5,
    rotDeg: -15,
    pivotLocal: { x: 0, y: 0 },
  });
  const before = applyAffineToPoint(buildLocalRegionAffine(incisor), {
    x: 525,
    y: 375,
  });

  const movedPivot = moveRegionPivotPreservingPosition(incisor, {
    x: -18,
    y: -30,
  });
  const after = applyAffineToPoint(buildLocalRegionAffine(movedPivot), {
    x: 525,
    y: 375,
  });

  assert.ok(Math.abs(before.x - after.x) < 1e-6);
  assert.ok(Math.abs(before.y - after.y) < 1e-6);
});

test('Cycle detection blocks direct and indirect parent-child loops', () => {
  const a = makeRegion({ id: 'a', parentId: null });
  const b = makeRegion({ id: 'b', parentId: 'a' });
  const c = makeRegion({ id: 'c', parentId: 'b' });
  assert.equal(wouldCreateRegionCycle('a', 'a', [a, b, c]), true);
  assert.equal(wouldCreateRegionCycle('a', 'c', [a, b, c]), true);
  assert.equal(wouldCreateRegionCycle('c', 'a', [a, b, c]), false);
});

test('Millimeter calibration and inter-plane angle measurements are exact', () => {
  const pxPerMm = computeCalibrationPxPerMm({ x: 100, y: 100 }, { x: 200, y: 100 }, 10);
  assert.equal(pxPerMm, 10);
  assert.equal(computeLineLengthMm({ x: 0, y: 0 }, { x: 30, y: 40 }, pxPerMm), 5);

  const angle90 = computeAngleBetweenLinesDeg(
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 100 }
  );
  assert.equal(angle90, 90);

  const angle45 = computeAngleBetweenLinesDeg(
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 0, y: 0 },
    { x: 100, y: 100 }
  );
  assert.equal(angle45, 45);
});

test('Access code normalizer and gingival hex helpers produce safe normalized values', () => {
  const normalized = normalizeAccessCode('  Kartik Dholakia ');
  assert.equal(normalized, 'KARTIK-DHOLAKIA');
  assert.equal(isValidNormalizedAccessCode(normalized), true);
  assert.equal(isValidNormalizedAccessCode('ab'), false);

  assert.equal(normalizeHexColor('#ABC'), '#aabbcc');
  assert.equal(normalizeHexColor('invalid'), DEFAULT_GUM_FILL_HEX);
  assert.deepEqual(hexToRgb('#b85c68'), { r: 184, g: 92, b: 104 });
  assert.equal(rgbToHex(184, 92, 104), '#b85c68');
  assert.equal(shadeHexColor('#ffffff', 0.5), '#808080');
});
