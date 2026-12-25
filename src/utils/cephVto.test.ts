import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CEPH_VTO_PLAN,
  createDemoCephWorkspaceState,
  invertPhotoOverlayTransform,
  round1,
} from './cephMath';
import {
  CEPH_VTO_PRESETS,
  computeCephVto,
  buildProfileMorphBridgeFromCephVto,
  buildCephPhotoWarpInputs,
  interpolateCephVtoPlan,
} from './cephVto';

test('VTO orthodontic biomechanics: U1 retraction, torque, L1 torque, and CCW autorotation behave accurately', () => {
  const demo = createDemoCephWorkspaceState();

  // 1. U1 retraction (-5 mm) reduces Overjet and retracts upper lip (UL)
  const retract = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1ApMm: -5,
  });
  assert.equal(retract.active, true);
  assert.ok(retract.t2Values.Overjet! < retract.t1Values.Overjet! - 4.0);
  assert.ok(retract.t2Landmarks.UL.x < retract.t1Landmarks.UL.x);
  assert.ok(retract.t2Values.ULE! < retract.t1Values.ULE!);

  // 2. +10° U1 labial torque increases U1-SN by ~10°
  const u1Torque = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1TorqueDeg: 10,
  });
  const dU1Sn = u1Torque.t2Values.U1SN! - u1Torque.t1Values.U1SN!;
  assert.ok(Math.abs(dU1Sn - 10) < 0.25, `Expected +10° U1-SN change, got ${dU1Sn}`);

  // 3. +10° L1 proclination increases IMPA by ~10°
  const l1Torque = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    l1TorqueDeg: 10,
  });
  const dImpa = l1Torque.t2Values.IMPA! - l1Torque.t1Values.IMPA!;
  assert.ok(Math.abs(dImpa - 10) < 0.25, `Expected +10° IMPA change, got ${dImpa}`);

  // 4. -2° CCW mandibular autorotation decreases FMA by ~2° and advances Pog & Pog'
  const ccw = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    mandAutorotDeg: -2,
  });
  const dFma = ccw.t2Values.FMA! - ccw.t1Values.FMA!;
  assert.ok(Math.abs(dFma + 2) < 0.25, `Expected -2° FMA change, got ${dFma}`);
  assert.ok(ccw.t2Landmarks.Pog.x > ccw.t1Landmarks.Pog.x);
  assert.ok(ccw.t2Landmarks["Pog'"].x > ccw.t1Landmarks["Pog'"].x);
});

test('VTO surgical biomechanics: BSSO advancement increases SNB & decreases ANB; genioplasty advances chin cleanly', () => {
  const demo = createDemoCephWorkspaceState();

  const bsso = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    bssoApMm: 5,
  });
  assert.ok(bsso.t2Values.SNB! > bsso.t1Values.SNB! + 1.0);
  assert.ok(bsso.t2Values.ANB! < bsso.t1Values.ANB! - 1.0);
  assert.ok(bsso.t2Landmarks["Pog'"].x > bsso.t1Landmarks["Pog'"].x);

  const genio = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    genioApMm: 4,
  });
  assert.ok(Math.abs(genio.t2Values.SNB! - genio.t1Values.SNB!) < 1e-6);
  assert.ok(genio.t2Landmarks["Pog'"].x > genio.t1Landmarks["Pog'"].x + 5);
});

test('VTO facing-direction invariance & uncalibrated safety', () => {
  const demo = createDemoCephWorkspaceState();
  const plan = { ...DEFAULT_CEPH_VTO_PLAN, ...CEPH_VTO_PRESETS[0].plan };
  const rightVto = computeCephVto(demo.landmarks, demo.calibrationMm, plan);

  const mirrored: Record<string, { x: number; y: number }> = {};
  for (const [k, pt] of Object.entries(demo.landmarks)) {
    mirrored[k] = { x: 900 - pt.x, y: pt.y };
  }
  const leftVto = computeCephVto(mirrored, demo.calibrationMm, plan);
  assert.equal(leftVto.facing, -1);

  for (let i = 0; i < rightVto.comparisonRows.length; i++) {
    const r = rightVto.comparisonRows[i];
    const l = leftVto.comparisonRows[i];
    assert.ok(
      r.delta !== null && l.delta !== null && Math.abs(r.delta - l.delta) < 1e-4,
      `Expected identical VTO delta for ${r.key}: right=${r.delta}, left=${l.delta}`
    );
  }

  // Uncalibrated ceph keeps linear T2 mm values null while angular T2 values compute
  const uncal = computeCephVto(demo.landmarks, null, plan);
  assert.equal(uncal.calibrated, false);
  assert.equal(uncal.t2Values.Overjet, null);
  assert.equal(uncal.t2Values.ULE, null);
  assert.ok(typeof uncal.t2Values.U1SN === 'number');
});

test('buildProfileMorphBridgeFromCephVto transforms VTO displacements cleanly into Photo Space (including flipX)', () => {
  const demo = createDemoCephWorkspaceState();
  const plan = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1ApMm: -5,
    l1ApMm: -2,
    bssoApMm: 4,
  };
  const vto = computeCephVto(demo.landmarks, demo.calibrationMm, plan);

  // Case 1: Identity transform (photo faces right like ceph)
  const bridgeNormal = buildProfileMorphBridgeFromCephVto({
    cephLandmarks: demo.landmarks,
    photoLandmarks: demo.photoLandmarks,
    photoTransform: { tx: 0, ty: 0, scale: 1, rotRad: 0, opacity: 0.55, flipX: false },
    vtoResult: vto,
    vtoPlan: plan,
  });
  assert.ok(bridgeNormal.mappedPinCount >= 9);
  // Retracting U1 moves Ls posteriorly (-x) while BSSO +4mm advances Pg anteriorly (+x)
  assert.ok(bridgeNormal.profileDeltas.Ls.dx < -3);
  assert.ok(bridgeNormal.profileDeltas.Pg.dx > 3);
  assert.equal(bridgeNormal.autorotateDeg, 0);

  // Case 2: Flipped & scaled photo (photo faces left, ceph faces right, scale = 2.0)
  const flippedTransform = {
    tx: 40,
    ty: -20,
    scale: 2.0,
    rotRad: 0,
    opacity: 0.55,
    flipX: true,
  };
  const flippedPhotoPts: Record<string, { x: number; y: number }> = {};
  for (const id of ['G', 'Pn', 'Sn', 'UL', 'Sto', 'LL', "Pog'", "Me'"]) {
    flippedPhotoPts[id] = invertPhotoOverlayTransform(demo.landmarks[id], flippedTransform, 900);
  }
  const bridgeFlipped = buildProfileMorphBridgeFromCephVto({
    cephLandmarks: demo.landmarks,
    photoLandmarks: flippedPhotoPts,
    photoTransform: flippedTransform,
    vtoResult: vto,
    vtoPlan: plan,
  });
  // In flipped Photo Space, a ceph -x retraction maps to +x (and scaled by 1/2)!
  assert.ok(
    Math.abs(bridgeFlipped.profileDeltas.Ls.dx + bridgeNormal.profileDeltas.Ls.dx / 2) < 1e-3
  );
  assert.ok(
    Math.abs(bridgeFlipped.profileDeltas.Pg.dx + bridgeNormal.profileDeltas.Pg.dx / 2) < 1e-3
  );
});

test('buildCephPhotoWarpInputs generates anatomically locked Photo-Space warp pairs for live VTO morphing', () => {
  const demo = createDemoCephWorkspaceState();

  // Inactive VTO yields no movement
  const inactiveVto = computeCephVto(demo.landmarks, demo.calibrationMm, DEFAULT_CEPH_VTO_PLAN);
  const inactiveWarp = buildCephPhotoWarpInputs({
    cephLandmarks: demo.landmarks,
    photoLandmarks: demo.photoLandmarks,
    photoTransform: demo.photoTransform,
    vtoResult: inactiveVto,
    vtoPlan: DEFAULT_CEPH_VTO_PLAN,
  });
  assert.equal(inactiveWarp.hasMovement, false);
  assert.equal(inactiveWarp.pairs.length, 0);

  // Active U4 Ext retraction moves lips posteriorly while locking Glabella and Pronasale at 0px
  const plan = { ...DEFAULT_CEPH_VTO_PLAN, ...CEPH_VTO_PRESETS[0].plan };
  const activeVto = computeCephVto(demo.landmarks, demo.calibrationMm, plan);
  const warp = buildCephPhotoWarpInputs({
    cephLandmarks: demo.landmarks,
    photoLandmarks: demo.photoLandmarks,
    photoTransform: demo.photoTransform,
    vtoResult: activeVto,
    vtoPlan: plan,
  });

  assert.equal(warp.hasMovement, true);
  assert.ok(warp.pairs.length >= 8);
  assert.ok(warp.interiorAnchors.length >= 2);
  assert.ok(warp.envelope !== null);

  // Glabella (index 0) and Pronasale (index 1) remain strictly static (0px movement)
  assert.equal(warp.pairs[0].tx - warp.pairs[0].sx, 0);
  assert.equal(warp.pairs[1].tx - warp.pairs[1].sx, 0);

  // Upper lip moves posteriorly (-x in right-facing profile)
  const ulPair = warp.pairs.find(
    (p) => Math.abs(p.sx - demo.photoLandmarks.UL.x) < 0.5 && Math.abs(p.sy - demo.photoLandmarks.UL.y) < 0.5
  );
  assert.ok(ulPair && ulPair.tx < ulPair.sx - 2, 'UL photo warp target should retract posteriorly');

  // Interpolation at 0.5 scales movements cleanly by half
  const halfPlan = interpolateCephVtoPlan(plan, 0.5);
  assert.equal(halfPlan.u1ApMm, plan.u1ApMm * 0.5);
  const zeroPlan = interpolateCephVtoPlan(plan, 0);
  assert.equal(zeroPlan.enabled, false);
});

test('Surgical AP + Vertical movements (Le Fort I, BSSO, Genio) morph soft tissue reliably even on Quick traces without hard Pog/Me', () => {
  const demo = createDemoCephWorkspaceState();

  // Le Fort I advancement + impaction elevates/projects Pn, Sn, and UL and generates Le Fort shift callout
  const lefortPlan = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    lefortApMm: 4,
    lefortVertMm: 3,
  };
  const lefort = computeCephVto(demo.landmarks, demo.calibrationMm, lefortPlan);
  assert.ok(lefort.t2Landmarks.Pn.x > lefort.t1Landmarks.Pn.x + 1);
  assert.ok(lefort.t2Landmarks.Pn.y < lefort.t1Landmarks.Pn.y);
  assert.ok(lefort.t2Landmarks.UL.x > lefort.t1Landmarks.UL.x + 3);
  assert.ok(lefort.shiftCallouts.some((c) => c.id === 'lefort' && c.label.includes('+4.0 AP') && c.label.includes('↑3.0')));

  const lefortWarp = buildCephPhotoWarpInputs({
    cephLandmarks: demo.landmarks,
    photoLandmarks: demo.photoLandmarks,
    photoTransform: demo.photoTransform,
    vtoResult: lefort,
    vtoPlan: lefortPlan,
  });
  assert.equal(lefortWarp.hasMovement, true);
  // Pronasale moves during Le Fort I surgery
  const pnPair = lefortWarp.pairs[1];
  assert.ok(pnPair.tx > pnPair.sx + 0.5);

  // Sparse/Quick trace fallback: remove hard Pog, Me, B and verify BSSO + Genio AP/Vert STILL move Pog' and Me'
  const sparseLandmarks = { ...demo.landmarks };
  delete sparseLandmarks.Pog;
  delete sparseLandmarks.Me;
  delete sparseLandmarks.B;

  const bssoGenioPlan = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    bssoApMm: 6,
    bssoVertMm: 2,
    genioApMm: 4,
    genioVertMm: 2,
  };
  const sparseRes = computeCephVto(sparseLandmarks, demo.calibrationMm, bssoGenioPlan);
  assert.equal(sparseRes.active, true);
  assert.ok(
    sparseRes.t2Landmarks["Pog'"].x > sparseRes.t1Landmarks["Pog'"].x + 12,
    'Soft-tissue chin should advance substantially even when hard Pog is unplotted'
  );
  assert.ok(
    sparseRes.t2Landmarks["Me'"].y < sparseRes.t1Landmarks["Me'"].y - 4,
    'Superior BSSO + Genio vertical reduction should elevate soft-tissue Menton'
  );
  assert.ok(sparseRes.shiftCallouts.some((c) => c.id === 'bsso' && c.label.includes('+6.0 AP')));
  assert.ok(sparseRes.shiftCallouts.some((c) => c.id === 'genio' && c.label.includes('+4.0 AP')));

  const halfSurg = interpolateCephVtoPlan(bssoGenioPlan, 0.5);
  assert.equal(halfSurg.bssoVertMm, 1);
  assert.equal(halfSurg.genioVertMm, 1);
});

test('Craniofacial Growth VTO differentiates Anterior vs Posterior Bjork archetypes and produces growth summary + callout', () => {
  const demo = createDemoCephWorkspaceState();

  const hypo = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    growthYears: 2.5,
    growthPattern: 'anterior',
    growthVelocity: 'male',
  });
  const hyper = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    growthYears: 2.5,
    growthPattern: 'posterior',
    growthVelocity: 'male',
  });

  assert.equal(hypo.active, true);
  assert.ok(hypo.growthSummary.mandibleApMm > hyper.growthSummary.mandibleApMm + 2);
  assert.ok(hyper.growthSummary.verticalMm > hypo.growthSummary.verticalMm + 2);
  assert.ok(hypo.t2Landmarks["Pog'"].x > hyper.t2Landmarks["Pog'"].x);
  assert.ok(hyper.t2Landmarks["Me'"].y > hypo.t2Landmarks["Me'"].y);
  assert.ok(hypo.shiftCallouts.some((c) => c.id === 'growth' && c.label.includes('+2.5y')));
});

test('Unified vertical VTO sign convention: + moves superiorly (up/smaller Y) and - moves inferiorly (down/larger Y) for all 4 vertical sliders', () => {
  const demo = createDemoCephWorkspaceState();

  // U1 Vertical: +3mm intrudes upward (-y), -3mm extrudes downward (+y)
  const u1Up = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1VertMm: 3,
  });
  const u1Down = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1VertMm: -3,
  });
  assert.ok(u1Up.t2Landmarks.U1i.y < u1Up.t1Landmarks.U1i.y - 3, 'Positive u1VertMm must intrude U1i upward');
  assert.ok(u1Up.t2Landmarks.UL.y < u1Up.t1Landmarks.UL.y, 'Positive u1VertMm must elevate UL slightly');
  assert.ok(u1Down.t2Landmarks.U1i.y > u1Down.t1Landmarks.U1i.y + 3, 'Negative u1VertMm must extrude U1i downward');

  // Le Fort I Vertical: +3mm impacts upward (-y), -3mm downgrafts downward (+y)
  const lfUp = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    lefortVertMm: 3,
  });
  const lfDown = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    lefortVertMm: -3,
  });
  assert.ok(lfUp.t2Landmarks.ANS.y < lfUp.t1Landmarks.ANS.y - 3);
  assert.ok(lfDown.t2Landmarks.ANS.y > lfDown.t1Landmarks.ANS.y + 3);

  // BSSO Vertical: +3mm elevates upward (-y), -3mm lowers downward (+y)
  const bssoUp = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    bssoVertMm: 3,
  });
  const bssoDown = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    bssoVertMm: -3,
  });
  assert.ok(bssoUp.t2Landmarks.Pog.y < bssoUp.t1Landmarks.Pog.y - 3);
  assert.ok(bssoDown.t2Landmarks.Pog.y > bssoDown.t1Landmarks.Pog.y + 3);

  // Genioplasty Vertical: +3mm reduces/elevates chin (-y), -3mm elongates downward (+y)
  const genioUp = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    genioVertMm: 3,
  });
  const genioDown = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    genioVertMm: -3,
  });
  assert.ok(genioUp.t2Landmarks["Me'"].y < genioUp.t1Landmarks["Me'"].y - 3);
  assert.ok(genioDown.t2Landmarks["Me'"].y > genioDown.t1Landmarks["Me'"].y + 3);
});

test('Isolated Le Fort I AP -1.5 mm drops SNA cleanly and leaves SNB unchanged', () => {
  const demo = createDemoCephWorkspaceState();
  const lfSetback = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    lefortApMm: -1.5,
  });
  const dSna = lfSetback.t2Values.SNA! - lfSetback.t1Values.SNA!;
  const dSnb = lfSetback.t2Values.SNB! - lfSetback.t1Values.SNB!;
  assert.ok(
    dSna < -0.8 && dSna > -3.0,
    `Expected Le Fort I AP -1.5 mm to decrease SNA by ~1.5°, got ${dSna}`
  );
  assert.ok(Math.abs(dSnb) < 1e-6, `Expected SNB to stay unchanged during isolated Le Fort I AP, got ${dSnb}`);
});

test('Le Fort I vertical impaction (+2 mm) couples CCW mandibular autorotation and reduces FMA; downgraft (-2 mm) opens FMA', () => {
  const demo = createDemoCephWorkspaceState();
  const impaction = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    lefortVertMm: 2.0,
  });
  assert.ok(
    impaction.coupledLeFortAutorotDeg < -1.0,
    `Expected CCW coupled autorotation (< -1°), got ${impaction.coupledLeFortAutorotDeg}`
  );
  const dFmaImpact = impaction.t2Values.FMA! - impaction.t1Values.FMA!;
  assert.ok(
    dFmaImpact < -1.0,
    `Expected Le Fort I impaction to reduce FMA via mandibular autorotation, got ${dFmaImpact}`
  );
  assert.ok(
    impaction.t2Landmarks["Pog'"].x > impaction.t1Landmarks["Pog'"].x,
    'Mandibular CCW autorotation during Le Fort I impaction should project soft chin anteriorly'
  );

  const downgraft = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    lefortVertMm: -2.0,
  });
  assert.ok(downgraft.coupledLeFortAutorotDeg > 1.0);
  const dFmaDown = downgraft.t2Values.FMA! - downgraft.t1Values.FMA!;
  assert.ok(
    dFmaDown > 1.0,
    `Expected Le Fort I downgraft to increase FMA via CW mandibular autorotation, got ${dFmaDown}`
  );
});

test('Isolated Genioplasty +5.5 mm keeps SNB, FMA, SNGoMe, SNGoGn, and IMPA unchanged while advancing SNPog, PogNBmm, and soft chin', () => {
  const demo = createDemoCephWorkspaceState();
  const genio = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    genioApMm: 5.5,
  });

  // Corpus & dentoalveolar angles must NOT change from isolated osseous genioplasty
  assert.ok(Math.abs(genio.t2Values.SNB! - genio.t1Values.SNB!) < 1e-6, 'Genioplasty must not change SNB');
  assert.ok(Math.abs(genio.t2Values.ANB! - genio.t1Values.ANB!) < 1e-6, 'Genioplasty must not change ANB');
  assert.ok(Math.abs(genio.t2Values.FMA! - genio.t1Values.FMA!) < 1e-6, 'Genioplasty must not change FMA');
  assert.ok(Math.abs(genio.t2Values.SNGoMe! - genio.t1Values.SNGoMe!) < 1e-6, 'Genioplasty must not change SN-GoMe');
  assert.ok(Math.abs(genio.t2Values.SNGoGn! - genio.t1Values.SNGoGn!) < 1e-6, 'Genioplasty must not change SN-GoGn');
  assert.ok(Math.abs(genio.t2Values.IMPA! - genio.t1Values.IMPA!) < 1e-6, 'Genioplasty must not change IMPA');

  // Chin-tip metrics & soft-tissue Pog' MUST advance meaningfully
  assert.ok(genio.t2Values.SNPog! > genio.t1Values.SNPog! + 1.5, 'Genioplasty +5.5 mm must increase SN-Pog');
  assert.ok(genio.t2Values.PogNBmm! > genio.t1Values.PogNBmm! + 4.0, 'Genioplasty +5.5 mm must increase Pog-NB mm');
  assert.ok(genio.t2Landmarks["Pog'"].x > genio.t1Landmarks["Pog'"].x + 8);
});

test('VTO comparisonRows reconcile rounded 1-decimal endpoints exactly and include SNPog with semantic trajectory', () => {
  const demo = createDemoCephWorkspaceState();
  const res = computeCephVto(
    demo.landmarks,
    demo.calibrationMm,
    {
      ...DEFAULT_CEPH_VTO_PLAN,
      enabled: true,
      lefortApMm: -1.5,
      lefortVertMm: 2.0,
      bssoApMm: 3.5,
      genioApMm: 3.0,
    },
    'default'
  );

  assert.ok(res.comparisonRows.some((r) => r.key === 'SNPog'), 'SNPog row must be included in VTO comparisonRows');

  for (const row of res.comparisonRows) {
    assert.ok(['improved', 'neutral', 'worsened'].includes(row.trajectory));
    if (row.t1 !== null && row.t2 !== null && row.delta !== null) {
      const reconciled = round1(round1(row.t2) - round1(row.t1));
      assert.ok(
        Math.abs(row.delta - reconciled) < 1e-9,
        `Delta mismatch on ${row.key}: t1=${row.t1}, t2=${row.t2}, delta=${row.delta}, expected=${reconciled}`
      );
    }
  }
});

test('computeCephVto fast scrub mode (skipMetrics: true) produces identical T2 landmarks, soft-tissue deltas, autorotation, and callouts', () => {
  const demo = createDemoCephWorkspaceState();
  const plan = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1ApMm: -3.5,
    u1VertMm: 2.0,
    lefortApMm: 2.5,
    lefortVertMm: 2.0,
    bssoApMm: 4.0,
    bssoVertMm: -1.5,
    genioApMm: 3.5,
    genioVertMm: 1.5,
    growthYears: 2.0,
  };

  const full = computeCephVto(demo.landmarks, demo.calibrationMm, plan, 'default');
  const fast = computeCephVto(demo.landmarks, demo.calibrationMm, plan, 'default', {
    skipMetrics: true,
    lipStrainHint: full.t1Values.ULstrain,
  });

  assert.equal(fast.active, full.active);
  assert.equal(fast.coupledLeFortAutorotDeg, full.coupledLeFortAutorotDeg);
  assert.deepEqual(fast.shiftCallouts, full.shiftCallouts);
  for (const id of Object.keys(full.t2Landmarks)) {
    assert.ok(
      Math.abs(fast.t2Landmarks[id].x - full.t2Landmarks[id].x) < 1e-9 &&
        Math.abs(fast.t2Landmarks[id].y - full.t2Landmarks[id].y) < 1e-9,
      `Fast scrub landmark mismatch on ${id}`
    );
  }
  for (const id of Object.keys(full.softTissueDeltaPx)) {
    assert.ok(
      Math.abs(fast.softTissueDeltaPx[id].dx - full.softTissueDeltaPx[id].dx) < 1e-9 &&
        Math.abs(fast.softTissueDeltaPx[id].dy - full.softTissueDeltaPx[id].dy) < 1e-9,
      `Fast scrub softTissueDeltaPx mismatch on ${id}`
    );
  }
});

test('Lower Incisor Vertical (l1VertMm): + moves L1 superiorly (extrudes/deepens overbite) and - moves L1 inferiorly (intrudes/opens deep bite)', () => {
  const demo = createDemoCephWorkspaceState();

  const l1ExtrudeUp = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    l1VertMm: 3,
  });
  const l1IntrudeDown = computeCephVto(demo.landmarks, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    l1VertMm: -3,
  });

  assert.equal(l1ExtrudeUp.active, true);
  assert.ok(l1ExtrudeUp.t2Landmarks.L1i.y < l1ExtrudeUp.t1Landmarks.L1i.y - 3, '+l1VertMm must move L1i UP (-y)');
  assert.ok(l1ExtrudeUp.t2Values.Overbite! > l1ExtrudeUp.t1Values.Overbite! + 2.0, '+l1VertMm extrusion must increase Overbite');
  assert.ok(l1ExtrudeUp.t2Landmarks.LL.y < l1ExtrudeUp.t1Landmarks.LL.y, '+l1VertMm should subtly elevate lower lip');

  assert.equal(l1IntrudeDown.active, true);
  assert.ok(l1IntrudeDown.t2Landmarks.L1i.y > l1IntrudeDown.t1Landmarks.L1i.y + 3, '-l1VertMm must move L1i DOWN (+y)');
  assert.ok(l1IntrudeDown.t2Values.Overbite! < l1IntrudeDown.t1Values.Overbite! - 2.0, '-l1VertMm intrusion must reduce Overbite');

  // Even when Sella is accidentally misplaced anterior to Nasion, BSSO -5mm setback must STILL retract chin LEFT (-x) on right-facing ceph
  const strayS = {
    ...demo.landmarks,
    S: { x: demo.landmarks.N.x + 150, y: demo.landmarks.N.y + 120 },
  };
  const setback = computeCephVto(strayS, demo.calibrationMm, {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    bssoApMm: -5,
  });
  assert.equal(setback.facing, 1);
  assert.ok(
    setback.t2Landmarks["Pog'"].x < setback.t1Landmarks["Pog'"].x - 8,
    'BSSO -5mm setback must retract Pog posteriorly (-x) even if Sella was misplaced'
  );
});






