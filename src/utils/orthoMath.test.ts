import test from 'node:test';
import assert from 'node:assert/strict';
import {
  smoothStylusStroke,
  prepareClosedToothPolygon,
  evaluateCatmullRomSpline,
  autoPlotBasePinsFromProfileTrace,
  pointInPolygon,
  solveTwoPointTransform,
  cephToPhotoCoords,
  snapProfilePinsToSketch,
  calculateArchSpaceMechanics,
  computeSimulatedCephLandmarks,
  computeCephMetrics,
  generateIdealArchCurve,
  snapStickersToArchCurve,
  computeMandibularAutorotationDeltas,
  computeSoftTissueGrowthProjection,
  snapPointToCurve,
  sanitizeProfileTrace,
  mergeProfileOutlineStrokes,
  deformTracedSilhouette,
  computeAnatomicalAnchorDeltas,
  computeSurgicalSoftTissueDeltas,
  buildAnatomicalWarpEnvelope,
  evaluateAnatomicalEnvelopeWeight,
  stepLandmarkIndex,
  getNextUnmarkedFdi,
  getFdiToothLabel,
  rotatePointAroundCenter,
  rotateArchCurve,
} from './orthoMath';

test('smoothStylusStroke resamples and smooths stylus points', () => {
  const raw = [
    { x: 100, y: 100, pressure: 0.4 },
    { x: 120, y: 130, pressure: 0.6 },
    { x: 150, y: 140, pressure: 0.8 },
    { x: 180, y: 180, pressure: 0.5 },
  ];
  const smoothed = smoothStylusStroke(raw, 2);
  assert.ok(smoothed.length > raw.length);
  assert.deepEqual(smoothed[0], raw[0]);
  assert.deepEqual(smoothed[smoothed.length - 1], raw[raw.length - 1]);
});

test('evaluateCatmullRomSpline produces a smooth continuous curve passing through all anchor pins', () => {
  const anchors = [
    { x: 515, y: 195 },
    { x: 568, y: 290 },
    { x: 526, y: 320 },
    { x: 548, y: 368 },
    { x: 514, y: 492 },
  ];
  const spline = evaluateCatmullRomSpline(anchors, 12);
  assert.equal(spline.length, (anchors.length - 1) * 12 + 1);
  assert.deepEqual(spline[0], anchors[0]);
  assert.deepEqual(spline[spline.length - 1], anchors[anchors.length - 1]);
});

test('autoPlotBasePinsFromProfileTrace extracts all 8 ordered anatomical pins along a sketched profile silhouette', () => {
  const trace = [
    { x: 515, y: 195 }, // Forehead G'
    { x: 540, y: 245 },
    { x: 568, y: 290 }, // Nose tip Pn
    { x: 526, y: 320 }, // Subnasale Sn
    { x: 548, y: 368 }, // Upper lip Ls
    { x: 525, y: 384 }, // Stomion St
    { x: 542, y: 416 }, // Lower lip Li
    { x: 508, y: 448 },
    { x: 516, y: 492 }, // Chin Pg'
    { x: 470, y: 530 },
    { x: 415, y: 550 }, // Throat C
  ];
  const pins = autoPlotBasePinsFromProfileTrace(trace);
  assert.ok(pins !== null);
  assert.ok(pins.G.y < pins.Pn.y);
  assert.ok(pins.Pn.y < pins.Sn.y);
  assert.ok(pins.Sn.y < pins.Ls.y);
  assert.ok(pins.Ls.y < pins.Li.y);
  assert.ok(pins.Li.y < pins.Pg.y);
  assert.ok(pins.Pn.x > pins.Sn.x + 15);
});

test('mergeProfileOutlineStrokes stitches multi-stroke traces continuously without losing prior segments', () => {
  const stroke1 = [
    { x: 515, y: 195 },
    { x: 532, y: 240 },
    { x: 568, y: 290 },
    { x: 526, y: 320 },
  ];
  const stroke2 = [
    { x: 528, y: 325 },
    { x: 548, y: 368 },
    { x: 525, y: 384 },
    { x: 542, y: 416 },
    { x: 514, y: 492 },
    { x: 420, y: 548 },
  ];
  const first = mergeProfileOutlineStrokes([], stroke1);
  const merged = mergeProfileOutlineStrokes(first, stroke2);
  assert.ok(merged[0].y < 210, 'Upper forehead segment from stroke 1 is preserved');
  assert.ok(merged[merged.length - 1].y > 535, 'Lower throat segment from stroke 2 is appended');
  assert.ok(merged.length > first.length);
});

test('pointInPolygon accurately detects points inside and outside a tooth lasso', () => {
  const toothPoly = [
    { x: 200, y: 200 },
    { x: 240, y: 200 },
    { x: 240, y: 250 },
    { x: 200, y: 250 },
  ];
  assert.equal(pointInPolygon(220, 225, toothPoly), true);
  assert.equal(pointInPolygon(180, 225, toothPoly), false);
  assert.equal(pointInPolygon(220, 270, toothPoly), false);
});

test('solveTwoPointTransform and cephToPhotoCoords are exact inverses', () => {
  const c1 = { x: 500, y: 200 };
  const c2 = { x: 520, y: 450 };
  const p1 = { x: 250, y: 100 };
  const p2 = { x: 260, y: 225 };

  const t = solveTwoPointTransform(c1, c2, p1, p2);
  assert.ok(Math.abs(t.scale - 2.0) < 1e-4);

  const back1 = cephToPhotoCoords(c1, t);
  const back2 = cephToPhotoCoords(c2, t);
  assert.ok(Math.abs(back1.x - p1.x) < 1e-3);
  assert.ok(Math.abs(back1.y - p1.y) < 1e-3);
  assert.ok(Math.abs(back2.x - p2.x) < 1e-3);
  assert.ok(Math.abs(back2.y - p2.y) < 1e-3);
});

test('snapProfilePinsToSketch locks Pg in orthodontic mode and unlocks Pg in surgical mode', () => {
  const basePins = {
    Sn: { x: 526, y: 320 },
    Ls: { x: 546, y: 366 },
    St: { x: 525, y: 384 },
    Li: { x: 540, y: 414 },
    Pg: { x: 514, y: 492 },
  };
  const sketch = [
    { x: 524, y: 320 },
    { x: 520, y: 366 },
    { x: 518, y: 384 },
    { x: 520, y: 414 },
    { x: 534, y: 492 },
  ];
  const orthoDeltas = snapProfilePinsToSketch(basePins, sketch, 'orthodontic');
  assert.ok(orthoDeltas.Ls.dx < -15);
  assert.ok(orthoDeltas.Li.dx < -10);
  assert.equal(orthoDeltas.Pg.dx, 0, 'Orthodontic mode must lock skeletal chin Pg');
  assert.equal(orthoDeltas.Pg.dy, 0);
  assert.ok(Math.abs(orthoDeltas.Sn.dx) <= 6.2, 'Sn shift is biologically capped in ortho mode');

  const surgicalDeltas = snapProfilePinsToSketch(basePins, sketch, 'surgical');
  assert.ok(surgicalDeltas.Pg.dx > 10, 'Surgical mode unlocks chin Pg');
});

test('computeSurgicalSoftTissueDeltas applies authentic Le Fort I, BSSO, and Genioplasty ratios with unified +Up/-Down vertical & facing-invariant AP signs', () => {
  // Positive lefortVertMm = Superior impaction (dy < 0), positive lefortMm = Anterior advancement (dx > 0 for right-facing)
  const lefortImpact = computeSurgicalSoftTissueDeltas(
    { lefortMm: 5, lefortVertMm: 3, bssoMm: 0, genioMm: 0, genioVertMm: 0 },
    true
  );
  assert.deepEqual(lefortImpact.G, { dx: 0, dy: 0 });
  assert.deepEqual(lefortImpact.C, { dx: 0, dy: 0 });
  assert.ok(lefortImpact.Ls.dx > lefortImpact.Sn.dx && lefortImpact.Sn.dx > lefortImpact.Pn.dx && lefortImpact.Pn.dx > 0);
  assert.ok(lefortImpact.Ls.dy < 0 && lefortImpact.Sn.dy < 0 && lefortImpact.Pn.dy < 0, 'Positive Le Fort vertical must move superiorly (up, dy < 0)');
  assert.equal(lefortImpact.Pg.dx, 0);

  // Negative lefortVertMm = Inferior downgraft (dy > 0)
  const lefortDowngraft = computeSurgicalSoftTissueDeltas(
    { lefortMm: 0, lefortVertMm: -3, bssoMm: 0, genioMm: 0, genioVertMm: 0 },
    true
  );
  assert.ok(lefortDowngraft.Ls.dy > 0 && lefortDowngraft.Sn.dy > 0, 'Negative Le Fort vertical must move inferiorly (down, dy > 0)');

  // Positive genioVertMm = Superior reduction (dy < 0), negative = Inferior elongation (dy > 0)
  const genioReduce = computeSurgicalSoftTissueDeltas(
    { lefortMm: 0, lefortVertMm: 0, bssoMm: 0, genioMm: 0, genioVertMm: 3 },
    true
  );
  const genioElongate = computeSurgicalSoftTissueDeltas(
    { lefortMm: 0, lefortVertMm: 0, bssoMm: 0, genioMm: 0, genioVertMm: -3 },
    true
  );
  assert.ok(genioReduce.Pg.dy < 0 && genioReduce.Me.dy < 0, 'Positive genioVertMm must elevate chin (dy < 0)');
  assert.ok(genioElongate.Pg.dy > 0 && genioElongate.Me.dy > 0, 'Negative genioVertMm must elongate chin (dy > 0)');

  // BSSO advancement: positive advances forward (+x for right-facing, -x for left-facing)
  const bssoRight = computeSurgicalSoftTissueDeltas(
    { lefortMm: 0, lefortVertMm: 0, bssoMm: 6, genioMm: 0, genioVertMm: 0 },
    true
  );
  const bssoLeft = computeSurgicalSoftTissueDeltas(
    { lefortMm: 0, lefortVertMm: 0, bssoMm: 6, genioMm: 0, genioVertMm: 0 },
    false
  );
  assert.ok(bssoRight.Pg.dx > bssoRight.Li.dx && bssoRight.Li.dx > 0);
  assert.equal(bssoRight.Pn.dx, 0);
  assert.equal(bssoRight.Sn.dx, 0);
  assert.ok(Math.abs(bssoLeft.Pg.dx + bssoRight.Pg.dx) < 1e-6, 'Left-facing advancement must mirror cleanly to -x');
  assert.ok(Math.abs(bssoLeft.Li.dx + bssoRight.Li.dx) < 1e-6);
});

test('buildAnatomicalWarpEnvelope strictly zeroes forehead, orbit, nose tip, ear, gonion, and neck in non-surgical ortho', () => {
  const pins = {
    G: { x: 515, y: 195 },
    Pn: { x: 568, y: 290 },
    Sn: { x: 526, y: 320 },
    Ls: { x: 548, y: 368 },
    St: { x: 525, y: 384 },
    Li: { x: 542, y: 416 },
    Pg: { x: 514, y: 492 },
    Me: { x: 472, y: 534 },
    C: { x: 415, y: 550 },
    Or: { x: 472, y: 256 },
    Al: { x: 500, y: 306 },
    Ch: { x: 486, y: 390 },
    Tr: { x: 354, y: 286 },
    Go: { x: 374, y: 462 },
  };

  const orthoEnv = buildAnatomicalWarpEnvelope(pins, true, {
    allowNoseTip: false,
    allowMandible: false,
  })!;
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.G.x, pins.G.y, orthoEnv), 0);
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.Or.x, pins.Or.y, orthoEnv), 0);
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.Pn.x, pins.Pn.y, orthoEnv), 0);
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.Tr.x, pins.Tr.y, orthoEnv), 0);
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.Go.x, pins.Go.y, orthoEnv), 0);
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.C.x, pins.C.y, orthoEnv), 0);
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.Me.x, pins.Me.y, orthoEnv), 0);
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.Ls.x, pins.Ls.y, orthoEnv), 1);
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.Li.x, pins.Li.y, orthoEnv), 1);

  const surgicalEnv = buildAnatomicalWarpEnvelope(pins, true, {
    allowNoseTip: true,
    allowMandible: true,
  })!;
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.G.x, pins.G.y, surgicalEnv), 0);
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.Or.x, pins.Or.y, surgicalEnv), 0);
  assert.equal(evaluateAnatomicalEnvelopeWeight(pins.Tr.x, pins.Tr.y, surgicalEnv), 0);
  assert.ok(evaluateAnatomicalEnvelopeWeight(pins.Pg.x, pins.Pg.y, surgicalEnv) > 0.9);
});

test('calculateArchSpaceMechanics computes non-extraction flare vs 4-premolar extraction retraction', () => {
  const nonExt = calculateArchSpaceMechanics({
    crowdingMm: 6,
    expansionMm: 2,
    iprMm: 0,
    extractionMode: 'none',
  });
  assert.ok(nonExt.netSpaceMm < 0);
  assert.ok(nonExt.u1ApMm > 1.0);
  assert.ok(nonExt.l1ApMm > 1.0);

  const ext4 = calculateArchSpaceMechanics({
    crowdingMm: 6,
    expansionMm: 0,
    iprMm: 0,
    extractionMode: 'all4',
  });
  assert.equal(ext4.netSpaceMm, 8);
  assert.ok(ext4.u1ApMm < -2.0);
  assert.ok(ext4.l1ApMm < -2.0);
});

test('computeSimulatedCephLandmarks couples U1 retraction and BSSO advancement to soft-tissue lips and chin', () => {
  const base = {
    S: { x: 365, y: 230 },
    N: { x: 498, y: 210 },
    Po: { x: 332, y: 255 },
    A: { x: 506, y: 324 },
    B: { x: 488, y: 430 },
    Pog: { x: 498, y: 485 },
    U1t: { x: 524, y: 378 },
    U1a: { x: 492, y: 314 },
    L1t: { x: 512, y: 385 },
    L1a: { x: 484, y: 445 },
    Ls: { x: 546, y: 366 },
    Li: { x: 540, y: 414 },
    Pg_p: { x: 514, y: 492 },
  };

  const sim = computeSimulatedCephLandmarks(base, {
    u1ApMm: -4,
    u1TorqueDeg: -5,
    l1ApMm: -3,
    l1TorqueDeg: 0,
    autorotateDeg: 0,
    bssoMm: 5,
    lefortMm: 0,
    genioMm: 2,
  });

  assert.ok(sim.Ls.x < base.Ls.x);
  assert.ok(sim.Pg_p.x > base.Pg_p.x + 15);
});

test('computeCephMetrics computes SNA, SNB, ANB, and E-line distances', () => {
  const pts = {
    S: { x: 365, y: 230 },
    N: { x: 498, y: 210 },
    Po: { x: 332, y: 255 },
    Or: { x: 476, y: 262 },
    A: { x: 506, y: 324 },
    B: { x: 488, y: 430 },
    Pog: { x: 498, y: 485 },
    Me: { x: 486, y: 504 },
    Go: { x: 368, y: 455 },
    G_p: { x: 515, y: 195 },
    Pn: { x: 568, y: 290 },
    Sn: { x: 526, y: 320 },
    Ls: { x: 546, y: 366 },
    Li: { x: 540, y: 414 },
    Pg_p: { x: 514, y: 492 },
    U1t: { x: 524, y: 378 },
    U1a: { x: 492, y: 314 },
    L1t: { x: 512, y: 385 },
    L1a: { x: 484, y: 445 },
  };
  const m = computeCephMetrics(pts);
  assert.ok(m.sna !== null && m.sna > 70 && m.sna < 95);
  assert.ok(m.snb !== null && m.snb > 65 && m.snb < 90);
  assert.ok(m.anb !== null);
  assert.ok(m.nasolabial !== null && m.nasolabial > 70 && m.nasolabial < 130);
});

test('generateIdealArchCurve and snapStickersToArchCurve align displaced teeth onto arch', () => {
  const curve = generateIdealArchCurve(450, 190, 300, 260, true, 40);
  assert.equal(curve.length, 41);

  const displacedCanine = {
    id: 'tooth_13',
    fdi: '13',
    label: 'UR3 Canine',
    ox: 315,
    oy: 245,
    x: 315,
    y: 245,
    rot: -0.45,
    scaleX: 1,
    scaleY: 1,
    w: 44,
    h: 44,
    ghost: false,
    iprMm: 0,
    polyLocal: [],
  };

  const snapped = snapStickersToArchCurve([displacedCanine], curve);
  assert.equal(snapped.length, 1);
  assert.ok(Math.abs(snapped[0].rot) < Math.abs(displacedCanine.rot));
});

test('computeMandibularAutorotationDeltas swings chin up-and-forward on CCW closing and down-and-back on CW opening', () => {
  const pins = {
    Tr: { x: 354, y: 286 },
    St: { x: 525, y: 384 },
    Li: { x: 542, y: 416 },
    Pg: { x: 514, y: 492 },
    Me: { x: 472, y: 534 },
  };
  const ccw = computeMandibularAutorotationDeltas(pins, -4, true);
  assert.ok(ccw.Pg.dx > 5, 'CCW closing should advance Pg forward (+X)');
  assert.ok(ccw.Pg.dy < -5, 'CCW closing should elevate Pg upward (-Y)');
  assert.ok(ccw.Me.dx > 5 && ccw.Me.dy < -3);

  const cw = computeMandibularAutorotationDeltas(pins, 4, true);
  assert.ok(cw.Pg.dx < -5, 'CW opening should retrude Pg backward (-X)');
  assert.ok(cw.Pg.dy > 5, 'CW opening should lengthen Pg downward (+Y)');
});

test('computeSoftTissueGrowthProjection differentiates Bjork anterior vs posterior rotation archetypes', () => {
  const pins = {
    G: { x: 515, y: 195 },
    Pn: { x: 568, y: 290 },
    Sn: { x: 526, y: 320 },
    Ls: { x: 548, y: 368 },
    St: { x: 525, y: 384 },
    Li: { x: 542, y: 416 },
    Pg: { x: 514, y: 492 },
    Me: { x: 472, y: 534 },
    C: { x: 415, y: 550 },
    Tr: { x: 354, y: 286 },
    Go: { x: 374, y: 462 },
  };

  const anterior = computeSoftTissueGrowthProjection(pins, {
    enabled: true,
    years: 3,
    age: 12,
    sex: 'male',
    bjorkPattern: 'anterior',
  });
  const posterior = computeSoftTissueGrowthProjection(pins, {
    enabled: true,
    years: 3,
    age: 12,
    sex: 'male',
    bjorkPattern: 'posterior',
  });

  assert.ok(anterior.projectedChinForwardMm > posterior.projectedChinForwardMm * 2);
  assert.ok(posterior.projectedChinVerticalMm > anterior.projectedChinVerticalMm * 2);
  assert.ok(anterior.projectedNoseGrowthMm > 2);
  assert.ok(anterior.estimatedLafhPct !== null);
  assert.ok(anterior.estimatedGonialDeg !== null);
});

test('deformTracedSilhouette preserves exact traced outline at zero morph and bends smoothly when morphing', () => {
  const traced = [
    { x: 515, y: 195 },
    { x: 518, y: 230 },
    { x: 568, y: 290 },
    { x: 526, y: 320 },
    { x: 548, y: 368 },
    { x: 525, y: 384 },
    { x: 542, y: 416 },
    { x: 514, y: 492 },
    { x: 472, y: 534 },
    { x: 415, y: 550 },
  ];
  const pins = autoPlotBasePinsFromProfileTrace(traced)!;
  assert.ok(pins.Or && pins.Al && pins.Ch && pins.Tr && pins.Go);

  const ids = ['G', 'Pn', 'Sn', 'Ls', 'St', 'Li', 'Pg', 'Me', 'C'];
  const atRest = deformTracedSilhouette(traced, pins, ids, () => ({ dx: 0, dy: 0 }));
  for (let i = 0; i < traced.length; i++) {
    assert.equal(atRest.morphedCurve[i].x, traced[i].x);
    assert.equal(atRest.morphedCurve[i].y, traced[i].y);
  }

  const morphed = deformTracedSilhouette(traced, pins, ids, (id) =>
    id === 'Ls' ? { dx: -15, dy: 0 } : { dx: 0, dy: 0 }
  );
  assert.equal(morphed.morphedCurve[0].x, traced[0].x);
  assert.ok(morphed.morphedCurve[4].x < traced[4].x - 10);

  const snapped = snapPointToCurve({ x: 545, y: 370 }, traced, 18);
  assert.ok(Math.hypot(snapped.x - 548, snapped.y - 368) < 4);
});

test('computeAnatomicalAnchorDeltas locks Or/Tr/Go/Al in ortho mode and unlocks Al only in surgical maxilla mode', () => {
  const mockGet = (id: string) => {
    if (id === 'Sn') return { dx: -5, dy: 0 };
    if (id === 'Ls') return { dx: -15, dy: 0 };
    if (id === 'Li') return { dx: -15, dy: 0 };
    if (id === 'St') return { dx: -10, dy: 4 };
    return { dx: 0, dy: 0 };
  };

  const orthoAnchors = computeAnatomicalAnchorDeltas(mockGet, {
    surgicalMaxilla: false,
    allowMandible: false,
  });
  assert.deepEqual(orthoAnchors.Or, { dx: 0, dy: 0 });
  assert.deepEqual(orthoAnchors.Tr, { dx: 0, dy: 0 });
  assert.deepEqual(orthoAnchors.Go, { dx: 0, dy: 0 });
  assert.deepEqual(orthoAnchors.Al, { dx: 0, dy: 0 }, 'Alar base locked in non-surgical ortho');
  assert.ok(Math.abs(orthoAnchors.Ch.dx) > 2 && Math.abs(orthoAnchors.Ch.dx) < 6);

  const surgicalAnchors = computeAnatomicalAnchorDeltas(mockGet, {
    surgicalMaxilla: true,
    allowMandible: true,
  });
  assert.ok(surgicalAnchors.Al.dx < 0 && Math.abs(surgicalAnchors.Al.dx) < 2);
});

test('sanitizeProfileTrace trims accidental lift-off hooks and preserves top-to-bottom ordering', () => {
  const hookedStroke = [
    { x: 515, y: 195 },
    { x: 525, y: 240 },
    { x: 565, y: 290 },
    { x: 528, y: 325 },
    { x: 548, y: 370 },
    { x: 535, y: 420 },
    { x: 514, y: 492 },
    { x: 430, y: 545 },
    { x: 428, y: 535 },
    { x: 425, y: 520 },
  ];
  const clean = sanitizeProfileTrace(hookedStroke);
  assert.ok(clean.length > 6);
  assert.ok(clean[0].y < 210);
  assert.ok(clean[clean.length - 1].y >= 540);
});

test('stepLandmarkIndex clamps at start and end without wrapping back to first landmark', () => {
  assert.equal(stepLandmarkIndex(0, -1, 14), 0, 'Should stay at first landmark');
  assert.equal(stepLandmarkIndex(0, 1, 14), 1);
  assert.equal(stepLandmarkIndex(12, 1, 14), 13, 'Should advance cleanly to final landmark Go');
  assert.equal(
    stepLandmarkIndex(13, 1, 14),
    13,
    'Moving further right from the final landmark must stay on the final landmark, never snap to 0'
  );
  assert.equal(stepLandmarkIndex(13, -1, 14), 12);
});

test('generateIdealArchCurve builds open-bottom horseshoe for Upper and open-top horseshoe for Lower, with rotation', () => {
  const upper = generateIdealArchCurve(450, 190, 300, 270, true, 40);
  const upperMid = upper[20];
  assert.ok(upper[0].y > upperMid.y + 200, 'Upper arch molars should open downward');
  assert.ok(upper[40].y > upperMid.y + 200, 'Upper arch left molars should open downward');

  const lower = generateIdealArchCurve(450, 470, 300, 270, false, 40);
  const lowerMid = lower[20];
  assert.ok(lower[0].y < lowerMid.y - 200, 'Lower arch molars should open upward');
  assert.ok(lower[40].y < lowerMid.y - 200, 'Lower arch left molars should open upward');

  const rotated90 = rotatePointAroundCenter({ x: 550, y: 330 }, 450, 330, 90);
  assert.ok(Math.abs(rotated90.x - 450) < 0.01);
  assert.ok(Math.abs(rotated90.y - 430) < 0.01);

  const rotCurve = rotateArchCurve(upper, 180, 450, 325);
  assert.ok(rotCurve[0].y < rotCurve[20].y, '180° rotated upper arch flips open end to top');
});

test('getNextUnmarkedFdi and snapStickersToArchCurve handle Upper, Lower, and Frontal Upper+Lower FDI sets', () => {
  assert.equal(getFdiToothLabel('43'), 'LR3 Canine');
  assert.equal(getNextUnmarkedFdi(['17', '16'], 'upper', 'upper', '16'), '15');
  assert.equal(getNextUnmarkedFdi(['47', '46'], 'lower', 'lower', '46'), '45');
  assert.equal(getNextUnmarkedFdi(['43'], 'frontal', 'lower', '43'), '42');

  const frontalCurve = generateIdealArchCurve(450, 306, 290, -32, true, 40);
  const dualStickers = [
    { id: 'u1', fdi: '11', label: 'UR1', w: 30, h: 35, ox: 420, oy: 295, x: 420, y: 295, rot: 0, scaleX: 1, scaleY: 1, ghost: false, iprMm: 0, polyLocal: [] },
    { id: 'u2', fdi: '21', label: 'UL1', w: 30, h: 35, ox: 480, oy: 295, x: 480, y: 295, rot: 0, scaleX: 1, scaleY: 1, ghost: false, iprMm: 0, polyLocal: [] },
    { id: 'l1', fdi: '41', label: 'LR1', w: 20, h: 26, ox: 426, oy: 380, x: 426, y: 380, rot: 0, scaleX: 1, scaleY: 1, ghost: false, iprMm: 0, polyLocal: [] },
    { id: 'l2', fdi: '31', label: 'LL1', w: 20, h: 26, ox: 472, oy: 380, x: 472, y: 380, rot: 0, scaleX: 1, scaleY: 1, ghost: false, iprMm: 0, polyLocal: [] },
  ];
  const snapped = snapStickersToArchCurve(dualStickers, frontalCurve, 'frontal');
  const u1 = snapped.find((s) => s.id === 'u1')!;
  const l1 = snapped.find((s) => s.id === 'l1')!;
  assert.ok(l1.y > u1.y + 45, 'Lower frontal teeth should snap cleanly inferior to upper frontal teeth');
});

test('prepareClosedToothPolygon and smoothStylusStroke preserve slow dense careful tracing without collapsing shape', () => {
  // Simulate slow careful mouse/stylus tracing around a 36x44 oval tooth (1px steps — previously collapsed!)
  const denseOval: Array<{ x: number; y: number }> = [];
  const cx = 400;
  const cy = 300;
  const rx = 18;
  const ry = 22;
  for (let i = 0; i <= 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    denseOval.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }

  const closed = prepareClosedToothPolygon(denseOval);
  assert.ok(
    closed.length >= 45,
    `Expected dense slow tooth trace to preserve perimeter detail (got ${closed.length} pts)`
  );

  // Check bounding box closely matches the exact drawn oval (within 1.5px on all 4 sides)
  const xs = closed.map((p) => p.x);
  const ys = closed.map((p) => p.y);
  assert.ok(Math.abs(Math.min(...xs) - (cx - rx)) < 1.5);
  assert.ok(Math.abs(Math.max(...xs) - (cx + rx)) < 1.5);
  assert.ok(Math.abs(Math.min(...ys) - (cy - ry)) < 1.5);
  assert.ok(Math.abs(Math.max(...ys) - (cy + ry)) < 1.5);

  // Also verify smoothStylusStroke keeps dense slow open strokes intact
  const slowArc = denseOval.slice(0, 60);
  const smoothed = smoothStylusStroke(slowArc, 1);
  assert.ok(smoothed.length >= 25, 'Slow careful stroke must not drop intermediate points');
});


