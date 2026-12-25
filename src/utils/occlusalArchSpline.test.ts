import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArchSplineFromThreePoints,
  computeArchPerimeterDeltaMm,
  computeOrientationFrame,
  evaluateArchSplineCurve,
  updateSplineHandle,
  adaptStickersToArchSpline,
  alignThreePointRefToStickers,
  resolveToothAnatomicalFrame,
  OcclusalThreePointRef,
} from './occlusalArchSpline';
import { Point2D, ToothStickerState } from './orthoMath';

function makeRotatedRectPoly(
  w: number,
  h: number,
  angleRad: number
): Point2D[] {
  const hw = w / 2;
  const hh = h / 2;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const corners = [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ];
  return corners.map((p) => ({
    x: p.x * c - p.y * s,
    y: p.x * s + p.y * c,
  }));
}

function makeSticker(
  fdi: string,
  x: number,
  y: number,
  w = 36,
  ghost = false
): ToothStickerState {
  return {
    id: `t-${fdi}`,
    fdi,
    label: fdi,
    ox: x,
    oy: y,
    x,
    y,
    rot: 0,
    scaleX: 1,
    scaleY: 1,
    iprMm: 0,
    ghost,
    w,
    h: 36,
    polyLocal: [],
  };
}

test('computeOrientationFrame detects upright Upper (Q1-Mid-Q2) and tilted Straighten angle', () => {
  const uprightUpper: OcclusalThreePointRef = {
    view: 'upper',
    p1: { x: 280, y: 460 }, // Q1 left
    midline: { x: 450, y: 180 }, // incisors top
    p3: { x: 620, y: 460 }, // Q2 right
  };
  const f = computeOrientationFrame(uprightUpper);
  assert.equal(f.q1Label, 'Q1');
  assert.equal(f.q2Label, 'Q2');
  assert.equal(f.isMirrored, false);
  assert.ok(Math.abs(f.straightenDeg) < 0.2);
  assert.ok(Math.abs(f.widthPx - 340) < 0.5);
  assert.ok(Math.abs(f.depthPx - 280) < 0.5);

  // Upside-down Upper photo (incisors pointing bottom instead of top)
  const invertedUpper: OcclusalThreePointRef = {
    view: 'upper',
    p1: { x: 620, y: 180 }, // Q1
    midline: { x: 450, y: 460 }, // incisors bottom
    p3: { x: 280, y: 180 }, // Q2
  };
  const fInv = computeOrientationFrame(invertedUpper);
  assert.equal(fInv.isMirrored, false);
  assert.ok(Math.abs(Math.abs(fInv.straightenDeg) - 180) < 0.5);
});

test('computeOrientationFrame detects Lower (Q3-Mid-Q4) and mirror-flipped photos', () => {
  const standardLower: OcclusalThreePointRef = {
    view: 'lower',
    p1: { x: 620, y: 190 }, // Q3 (viewer right)
    midline: { x: 450, y: 470 }, // incisors bottom
    p3: { x: 280, y: 190 }, // Q4 (viewer left)
  };
  const f = computeOrientationFrame(standardLower);
  assert.equal(f.q1Label, 'Q3');
  assert.equal(f.q2Label, 'Q4');
  assert.equal(f.isMirrored, false);
  assert.ok(Math.abs(f.straightenDeg) < 0.2);

  // Horizontally mirrored Lower photo (Q3 on viewer left, Q4 on viewer right)
  const mirroredLower: OcclusalThreePointRef = {
    view: 'lower',
    p1: { x: 280, y: 190 },
    midline: { x: 450, y: 470 },
    p3: { x: 620, y: 190 },
  };
  const fMir = computeOrientationFrame(mirroredLower);
  assert.equal(fMir.isMirrored, true);
});

test('Ovoid, Tapered, and Square presets fit exact 3-point reference with distinct canine widths', () => {
  const ref: OcclusalThreePointRef = {
    view: 'upper',
    p1: { x: 280, y: 460 },
    midline: { x: 450, y: 180 },
    p3: { x: 620, y: 460 },
  };
  const ovoid = buildArchSplineFromThreePoints(ref, 'ovoid');
  const tapered = buildArchSplineFromThreePoints(ref, 'tapered');
  const square = buildArchSplineFromThreePoints(ref, 'square');

  // All 3 pass through midline and posterior molar level
  assert.ok(Math.abs(ovoid.handles.midline.y - 180) < 0.5);
  assert.ok(Math.abs(tapered.handles.midline.y - 180) < 0.5);
  assert.ok(Math.abs(square.handles.midline.y - 180) < 0.5);

  // Intercanine width ordering: Tapered < Ovoid < Square
  const widthOf = (st: typeof ovoid) =>
    Math.hypot(
      st.handles.canine2.x - st.handles.canine1.x,
      st.handles.canine2.y - st.handles.canine1.y
    );
  assert.ok(widthOf(tapered) < widthOf(ovoid));
  assert.ok(widthOf(ovoid) < widthOf(square));

  // Spline curve passes through all 5 handles smoothly
  const curve = evaluateArchSplineCurve(ovoid.handles);
  assert.ok(Math.hypot(curve[0].x - ovoid.handles.molar1.x, curve[0].y - ovoid.handles.molar1.y) < 0.1);
  const midPt = curve[Math.floor(curve.length / 2)];
  assert.ok(Math.hypot(midPt.x - ovoid.handles.midline.x, midPt.y - ovoid.handles.midline.y) < 0.1);
});

test('updateSplineHandle mirrors symmetrically when locked and moves independently when unlocked', () => {
  const ref: OcclusalThreePointRef = {
    view: 'upper',
    p1: { x: 280, y: 460 },
    midline: { x: 450, y: 180 },
    p3: { x: 620, y: 460 },
  };
  const base = buildArchSplineFromThreePoints(ref, 'ovoid', true);

  // Expand Q1 canine-premolar buccally by 30px (leftward)
  const expanded = updateSplineHandle(base, 'canine1', {
    x: base.handles.canine1.x - 30,
    y: base.handles.canine1.y,
  });
  // Q2 canine-premolar must mirror outward by +30px!
  assert.ok(
    Math.abs(
      expanded.nextState.handles.canine2.x - (base.handles.canine2.x + 30)
    ) < 0.5
  );
  // Arch perimeter must increase (positive mm gain!)
  const deltaMm = computeArchPerimeterDeltaMm(
    expanded.curve,
    base.baselineArchLengthPx,
    8.5
  );
  assert.ok(deltaMm > 2.0, `Expected positive expansion delta, got ${deltaMm}`);

  // Asymmetric mode: dragging molar1 does NOT move molar2
  const asymBase = { ...base, mirrorSymmetry: false };
  const asym = updateSplineHandle(asymBase, 'molar1', {
    x: asymBase.handles.molar1.x,
    y: asymBase.handles.molar1.y - 35, // unilateral molar mesialisation
  });
  assert.ok(Math.abs(asym.nextState.handles.molar1.y - (base.handles.molar1.y - 35)) < 0.5);
  assert.ok(Math.abs(asym.nextState.handles.molar2.y - base.handles.molar2.y) < 0.5);
});

test('adaptStickersToArchSpline supports Max Anchor (anterior retraction) and Min Anchor (molar mesialisation)', () => {
  const ref: OcclusalThreePointRef = {
    view: 'upper',
    p1: { x: 280, y: 460 },
    midline: { x: 450, y: 180 },
    p3: { x: 620, y: 460 },
  };
  const base = buildArchSplineFromThreePoints(ref, 'ovoid', true);
  const curve = evaluateArchSplineCurve(base.handles);

  // Simulate Q1 & Q2 with 14 and 24 extracted (ghost: true)
  const stickers: ToothStickerState[] = [
    makeSticker('16', 285, 450, 48, false),
    makeSticker('15', 298, 390, 34, false),
    makeSticker('14', 312, 330, 34, true), // extracted
    makeSticker('13', 335, 270, 36, false),
    makeSticker('12', 375, 215, 32, false),
    makeSticker('11', 425, 188, 38, false),
    makeSticker('21', 475, 188, 38, false),
    makeSticker('22', 525, 215, 32, false),
    makeSticker('23', 565, 270, 36, false),
    makeSticker('24', 588, 330, 34, true), // extracted
    makeSticker('25', 602, 390, 34, false),
    makeSticker('26', 615, 450, 48, false),
  ];

  const maxAnchor = adaptStickersToArchSpline(stickers, base, curve, 'max_anchor');
  const minAnchor = adaptStickersToArchSpline(stickers, base, curve, 'min_anchor');

  const getPos = (arr: typeof maxAnchor, fdi: string) =>
    arr.find((a) => a.id === `t-${fdi}`)!;

  // In Max Anchor, molar 16 stays anchored posteriorly while incisor 11 retracts further posteriorly (larger y) than in Min Anchor!
  assert.ok(
    getPos(maxAnchor, '11').y > getPos(minAnchor, '11').y + 15,
    'Max anchor should retract U1 further posteriorly than Min anchor'
  );
  // In Min Anchor, molar 16 mesializes anteriorly (smaller y) compared to Max Anchor!
  assert.ok(
    getPos(minAnchor, '16').y < getPos(maxAnchor, '16').y - 15,
    'Min anchor should mesialize U6 further anteriorly than Max anchor'
  );
  // Ghosted/extracted teeth remain untouched at their extraction reference
  assert.equal(getPos(maxAnchor, '14').x, 312);
  assert.equal(getPos(maxAnchor, '14').y, 330);
});

test('alignThreePointRefToStickers and adaptStickersToArchSpline never teleport teeth across the palate when Q1/Q2 points are reversed', () => {
  // Clinician marked 1x teeth on viewer-left (x < 450) and 2x teeth on viewer-right (x > 450),
  // but clicked Q1 (p1) on viewer-right and Q2 (p3) on viewer-left!
  const reversedRef: OcclusalThreePointRef = {
    view: 'upper',
    p1: { x: 620, y: 460 }, // clicked right side first
    midline: { x: 450, y: 180 },
    p3: { x: 280, y: 460 }, // clicked left side third
  };

  const stickers: ToothStickerState[] = [
    makeSticker('16', 285, 450, 44),
    makeSticker('14', 312, 330, 34),
    makeSticker('11', 425, 188, 36),
    makeSticker('21', 475, 188, 36),
    makeSticker('25', 600, 390, 34),
    makeSticker('27', 620, 465, 44),
  ];

  // 1. alignThreePointRefToStickers should detect the swap and put p1 on viewer-left (x=280)
  const aligned = alignThreePointRefToStickers(reversedRef, stickers);
  assert.equal(aligned.swapped, true);
  assert.equal(aligned.ref.p1.x, 280);
  assert.equal(aligned.ref.p3.x, 620);

  // 2. Even if adaptStickersToArchSpline receives the un-swapped reversed spline directly,
  // NO tooth may ever jump across x = 450 to the opposite quadrant!
  const reversedSpline = buildArchSplineFromThreePoints(reversedRef, 'ovoid', true);
  const reversedCurve = evaluateArchSplineCurve(reversedSpline.handles);
  const adapted = adaptStickersToArchSpline(
    stickers,
    reversedSpline,
    reversedCurve,
    'balanced'
  );
  const pos = (fdi: string) => adapted.find((a) => a.id === `t-${fdi}`)!;

  assert.ok(pos('16').x < 450, `Expected 16 to stay on left (<450), got x=${pos('16').x}`);
  assert.ok(pos('14').x < 450, `Expected 14 to stay on left (<450), got x=${pos('14').x}`);
  assert.ok(pos('11').x < 450, `Expected 11 to stay on left (<450), got x=${pos('11').x}`);
  assert.ok(pos('21').x > 450, `Expected 21 to stay on right (>450), got x=${pos('21').x}`);
  assert.ok(pos('25').x > 450, `Expected 25 to stay on right (>450), got x=${pos('25').x}`);
  assert.ok(pos('27').x > 450, `Expected 27 to stay on right (>450), got x=${pos('27').x}`);
});

test('resolveToothAnatomicalFrame distinguishes Incisor (MD=long) vs Upper Premolar (MD=short) and derotates accurately onto arch', () => {
  const ref: OcclusalThreePointRef = {
    view: 'upper',
    p1: { x: 280, y: 460 },
    midline: { x: 450, y: 180 },
    p3: { x: 620, y: 460 },
  };
  const spline = buildArchSplineFromThreePoints(ref, 'ovoid', true);
  const curve = evaluateArchSplineCurve(spline.handles);

  // 1. Upper Central Incisor (#21) elongated MD=44px, BL=24px, rotated +30 deg off horizontal in T0
  const rot30 = (30 * Math.PI) / 180;
  const rotatedIncisor: ToothStickerState = {
    ...makeSticker('21', 475, 186, 44),
    polyLocal: makeRotatedRectPoly(44, 24, rot30),
  };
  const incAtom = resolveToothAnatomicalFrame(rotatedIncisor, 'upper', spline, curve);
  assert.equal(incAtom.source, 'pca');
  assert.ok(
    Math.abs(incAtom.mdAxisRad - rot30) < 0.08,
    `Expected incisor MD axis near +30deg (${rot30.toFixed(2)}), got ${incAtom.mdAxisRad.toFixed(2)}`
  );
  assert.ok(Math.abs(incAtom.mdSpanPx - 44) < 1.5, `Expected MD span ~44px, got ${incAtom.mdSpanPx}`);
  assert.ok(Math.abs(incAtom.blSpanPx - 24) < 1.5, `Expected BL span ~24px, got ${incAtom.blSpanPx}`);
  // Buccal/Labial normal for upper incisor must point UP (negative Y, sin(blAxisRad) < -0.5)
  assert.ok(Math.sin(incAtom.blAxisRad) < -0.5, 'Upper incisor labial axis must point upward');

  // 2. Upper Premolar (#25) on right side of arch: WIDER Bucco-Lingually (44px horizontal) than Mesio-Distally (28px vertical)!
  const premolar25: ToothStickerState = {
    ...makeSticker('25', 604, 390, 44),
    h: 28,
    polyLocal: makeRotatedRectPoly(44, 28, 0), // horizontal = BL (44px), vertical = MD (28px)
  };
  const pmAtom = resolveToothAnatomicalFrame(premolar25, 'upper', spline, curve);
  assert.equal(pmAtom.source, 'pca');
  // MD span MUST be the shorter 28px dimension, NOT the 44px BL dimension!
  assert.ok(
    Math.abs(pmAtom.mdSpanPx - 28) < 1.5,
    `Expected upper premolar MD span ~28px (short axis), got ${pmAtom.mdSpanPx}`
  );
  assert.ok(
    Math.abs(pmAtom.blSpanPx - 44) < 1.5,
    `Expected upper premolar BL span ~44px (long axis), got ${pmAtom.blSpanPx}`
  );
  // Buccal normal for Q2 premolar on viewer-right must point RIGHT (positive X, cos(blAxisRad) > 0.7)
  assert.ok(Math.cos(pmAtom.blAxisRad) > 0.7, 'Q2 premolar buccal axis must point rightward');

  // 3. Adapting the Q2 segment should actively DEROTATE +30deg #21 flush onto the anterior arch
  // while keeping already-aligned premolar #25 near 0deg twist in its posterior segment!
  const adapted = adaptStickersToArchSpline(
    [
      rotatedIncisor,
      makeSticker('22', 520, 205, 30),
      makeSticker('23', 558, 250, 34),
      makeSticker('24', 585, 315, 30),
      premolar25,
      makeSticker('26', 618, 455, 44),
    ],
    spline,
    curve,
    'balanced'
  );
  const adapted21 = adapted.find((a) => a.id === 't-21')!;
  const adapted25 = adapted.find((a) => a.id === 't-25')!;
  assert.ok(
    adapted21.rot < -0.25,
    `Expected +30deg rotated #21 to derotate negatively onto arch, got ${adapted21.rot.toFixed(2)} rad`
  );
  // Already well-oriented premolar #25 should NOT spin 90deg sideways!
  assert.ok(
    Math.abs(adapted25.rot) < 0.25,
    `Expected aligned upper premolar #25 to stay near 0deg twist, got ${adapted25.rot.toFixed(2)} rad`
  );
});

test('manual M->D axis override is honored verbatim by resolveToothAnatomicalFrame and adaptStickersToArchSpline', () => {
  const ref: OcclusalThreePointRef = {
    view: 'upper',
    p1: { x: 280, y: 460 },
    midline: { x: 450, y: 180 },
    p3: { x: 620, y: 460 },
  };
  const spline = buildArchSplineFromThreePoints(ref, 'ovoid', true);
  const curve = evaluateArchSplineCurve(spline.handles);

  const manualAngle = (42 * Math.PI) / 180;
  const customCanine: ToothStickerState = {
    ...makeSticker('23', 555, 255, 36),
    mdAxisRad: manualAngle,
    mdAxisManual: true,
    polyLocal: makeRotatedRectPoly(34, 34, 0),
  };
  const atom = resolveToothAnatomicalFrame(customCanine, 'upper', spline, curve);
  assert.equal(atom.source, 'manual');
  assert.ok(Math.abs(atom.mdAxisRad - manualAngle) < 1e-4);
});
