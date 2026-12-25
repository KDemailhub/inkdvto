import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CEPH_LANDMARKS,
  CEPH_SECTIONS,
  PHOTO_SECTION,
  computeCephMeasurements,
  computePhotoMeasurements,
  computeTwoPointRegistration,
  computeMultiPointRegistration,
  autoRegisterPhotoToCeph,
  applyPhotoOverlayTransform,
  invertPhotoOverlayTransform,
  createDemoCephWorkspaceState,
  detectFacingDirection,
  detectLandmarkAnomalies,
  evaluateMeasurement,
  generateClinicalSummary,
  round1,
  computeDisplayDelta,
  classifyVtoDeltaTrajectory,
} from './cephMath';
import {
  buildPlainTextClinicalSummary,
  buildStandaloneHtmlReport,
  parseCephCaseJson,
  serializeCephCaseJson,
} from './cephReportExporter';

test('calibration safety: linear mm measurements stay null until calibrated, while angles & % compute', () => {
  const demo = createDemoCephWorkspaceState();
  const uncalibrated = computeCephMeasurements(demo.landmarks, null);
  assert.equal(uncalibrated.calibrated, false);
  assert.equal(uncalibrated.mmPerPx, null);

  // Angular & proportional parameters still compute without calibration
  assert.ok(typeof uncalibrated.values.SNA === 'number' && uncalibrated.values.SNA > 70);
  assert.ok(typeof uncalibrated.values.SNB === 'number' && uncalibrated.values.SNB > 65);
  assert.ok(typeof uncalibrated.values.ANB === 'number');
  assert.ok(typeof uncalibrated.values.FMA === 'number');
  assert.ok(typeof uncalibrated.values.IMPA === 'number');
  assert.ok(typeof uncalibrated.values.Jarabak === 'number');

  // Linear mm parameters MUST be null when uncalibrated (never leak raw pixels!)
  const linearKeys = [
    'Wits',
    'AtoNperp',
    'PogToNperp',
    'CoA',
    'CoGn',
    'MaxMandDiff',
    'U1NAmm',
    'L1NBmm',
    'PogNBmm',
    'Overjet',
    'Overbite',
    'ULE',
    'LLE',
    'ULbasic',
    'ULverm',
    'ULstrain',
    'tvlULA',
    'tvlPog',
    'TAFHmm',
    'PFHmm',
  ];
  for (const key of linearKeys) {
    assert.equal(
      uncalibrated.values[key],
      null,
      `Expected linear parameter ${key} to be null when uncalibrated`
    );
  }

  // Once calibrated, linear mm parameters compute cleanly
  const calibrated = computeCephMeasurements(demo.landmarks, 40);
  assert.equal(calibrated.calibrated, true);
  assert.ok(typeof calibrated.values.Wits === 'number');
  assert.ok(typeof calibrated.values.ULE === 'number');
  assert.ok(typeof calibrated.values.LLE === 'number');
  assert.ok(typeof calibrated.values.TAFHmm === 'number' && calibrated.values.TAFHmm > 90);
});

test('Quick Core completeness: all 13 chairside screening metrics compute using ONLY core landmarks', () => {
  const demo = createDemoCephWorkspaceState();
  const coreOnly: Record<string, { x: number; y: number }> = {};
  for (const lm of CEPH_LANDMARKS) {
    if (lm.core && demo.landmarks[lm.id]) {
      coreOnly[lm.id] = demo.landmarks[lm.id];
    }
  }
  const quickRes = computeCephMeasurements(coreOnly, demo.calibrationMm);
  const quickKeys = [
    'SNA',
    'SNB',
    'ANB',
    'Wits',
    'FMA',
    'SNGoGn',
    'Jarabak',
    'U1SN',
    'IMPA',
    'Interincisal',
    'ULE',
    'LLE',
    'Nasolabial',
  ];
  for (const key of quickKeys) {
    assert.ok(
      typeof quickRes.values[key] === 'number' && Number.isFinite(quickRes.values[key]),
      `Expected Quick Screening metric ${key} to compute from core landmarks only`
    );
  }
});

test('facing-direction invariance: mirroring all landmarks horizontally gives identical clinical metrics', () => {
  const demo = createDemoCephWorkspaceState();
  const rightFacing = computeCephMeasurements(demo.landmarks, demo.calibrationMm);
  assert.equal(rightFacing.facing, 1);

  const mirrored: Record<string, { x: number; y: number }> = {};
  for (const [k, pt] of Object.entries(demo.landmarks)) {
    mirrored[k] = { x: 900 - pt.x, y: pt.y };
  }
  const leftFacing = computeCephMeasurements(mirrored, demo.calibrationMm);
  assert.equal(leftFacing.facing, -1);

  const keysToVerify = [
    'SNA',
    'SNB',
    'ANB',
    'Wits',
    'AtoNperp',
    'PogToNperp',
    'FacialAngle',
    'Convexity',
    'ABPlane',
    'SNGoGn',
    'FMA',
    'U1SN',
    'IMPA',
    'FMIA',
    'Interincisal',
    'U1NAang',
    'U1NAmm',
    'L1NBang',
    'L1NBmm',
    'Overjet',
    'Overbite',
    'Nasolabial',
    'ULE',
    'LLE',
    'ZAngle',
    'tvlULA',
    'tvlPog',
  ];

  for (const key of keysToVerify) {
    const r = rightFacing.values[key];
    const l = leftFacing.values[key];
    assert.ok(r !== null && l !== null, `Expected ${key} to be computed on both orientations`);
    assert.ok(
      Math.abs(r! - l!) < 1e-6,
      `Facing mismatch for ${key}: right=${r}, left=${l}`
    );
  }
});

test('canonical orthodontic invariants: Tweed triangle, Björk sum, and facial height proportions', () => {
  const demo = createDemoCephWorkspaceState();
  const { values } = computeCephMeasurements(demo.landmarks, demo.calibrationMm);

  // Tweed triangle: FMA + IMPA + FMIA === 180°
  assert.ok(
    Math.abs((values.FMA! + values.IMPA! + values.FMIA!) - 180) < 1e-6
  );

  // Björk sum = Saddle + Articular + Gonial
  assert.ok(
    Math.abs((values.NSAr! + values.SArGo! + values.ArGoMe!) - values.BjorkSum!) < 1e-6
  );

  // Upper + Lower Anterior Face Height percentages sum to ~100%
  assert.ok(values.UAFHpct! + values.LAFHpct! >= 99 && values.UAFHpct! + values.LAFHpct! <= 102);

  // Maxillo-mandibular differential = Co-Gn - Co-A
  assert.ok(Math.abs((values.CoGn! - values.CoA!) - values.MaxMandDiff!) < 1e-6);
});

test('independent Photo Space: photographic metrics use photoLandmarks and never mutate ceph metrics', () => {
  const demo = createDemoCephWorkspaceState();
  const baseCeph = computeCephMeasurements(demo.landmarks, demo.calibrationMm);

  // Shift photoLandmarks dramatically in Photo Space
  const shiftedPhoto: Record<string, { x: number; y: number }> = {};
  for (const [k, pt] of Object.entries(demo.photoLandmarks)) {
    shiftedPhoto[k] = { x: pt.x * 0.8 + 40, y: pt.y * 0.8 + 25 };
  }
  // Place photo-only calibration ruler in Photo Space
  shiftedPhoto.Cal1 = { x: 100, y: 100 };
  shiftedPhoto.Cal2 = { x: 100, y: 200 };

  const photoWithOwnCal = computePhotoMeasurements(
    demo.landmarks,
    shiftedPhoto,
    null,
    { photoCalibrationMm: 50 }
  );
  assert.equal(photoWithOwnCal.calibrated, true);
  assert.ok(
    Math.abs((photoWithOwnCal.values.thirdU! + photoWithOwnCal.values.thirdM! + photoWithOwnCal.values.thirdL!) - 100) < 1e-6
  );
  assert.ok(
    Math.abs((photoWithOwnCal.values.ulRatio! + photoWithOwnCal.values.llRatio!) - 100) < 1e-6
  );
  assert.ok(typeof photoWithOwnCal.values.goodeRatio === 'number' && photoWithOwnCal.values.goodeRatio > 20);
  assert.ok(typeof photoWithOwnCal.values.lowerFaceMM === 'number' && photoWithOwnCal.values.lowerFaceMM > 20);

  // Scale transfer from calibrated Ceph via photoTransform.scale when Photo has no own ruler
  const photoNoRuler = { ...demo.photoLandmarks };
  const photoViaCephScale = computePhotoMeasurements(
    demo.landmarks,
    photoNoRuler,
    demo.calibrationMm,
    { photoTransform: { ...demo.photoTransform, scale: 1.2 } }
  );
  assert.equal(photoViaCephScale.calibrated, true);
  assert.ok(photoViaCephScale.mmPerPx !== null);

  // Without any calibration, linear mm stay null while % and angles still compute
  const uncalPhoto = computePhotoMeasurements(demo.landmarks, photoNoRuler, null);
  assert.equal(uncalPhoto.values.lowerFaceMM, null);
  assert.equal(uncalPhoto.values.earLength, null);
  assert.ok(typeof uncalPhoto.values.thirdU === 'number');
  assert.ok(typeof uncalPhoto.values.nasolabialP === 'number');

  // Ceph measurements remain 100% untouched
  const afterCeph = computeCephMeasurements(demo.landmarks, demo.calibrationMm);
  assert.equal(afterCeph.values.SNA, baseCeph.values.SNA);
  assert.equal(afterCeph.values.Nasolabial, baseCeph.values.Nasolabial);
});

test('norm packs override population-specific norms and classify status accurately', () => {
  const u1snDef = CEPH_SECTIONS.flatMap((s) => s.rows).find((r) => r.key === 'U1SN')!;
  // 111° is HIGH in Composite Default (97-109), but NORMAL in Indian norms (103-113)
  const evalDefault = evaluateMeasurement(u1snDef, 111, 'default', true);
  const evalIndian = evaluateMeasurement(u1snDef, 111, 'indian', true);
  assert.equal(evalDefault.status, 'high');
  assert.equal(evalDefault.adjusted, false);
  assert.equal(evalIndian.status, 'normal');
  assert.equal(evalIndian.adjusted, true);
});

test('2-point, multi-point Procrustes, opposite-facing flipX registration and inverse round-trip', () => {
  const pA = { x: 100, y: 120 };
  const pB = { x: 140, y: 300 };
  const cA = { x: 515, y: 195 };
  const cB = { x: 514, y: 492 };

  const xform = computeTwoPointRegistration(pA, pB, cA, cB, 0.55);
  assert.ok(xform !== null);

  const mappedA = applyPhotoOverlayTransform(pA, xform!);
  const mappedB = applyPhotoOverlayTransform(pB, xform!);
  assert.ok(Math.hypot(mappedA.x - cA.x, mappedA.y - cA.y) < 1e-4);
  assert.ok(Math.hypot(mappedB.x - cB.x, mappedB.y - cB.y) < 1e-4);

  // Round-trip inverse transform accuracy
  const invA = invertPhotoOverlayTransform(mappedA, xform!);
  assert.ok(Math.hypot(invA.x - pA.x, invA.y - pA.y) < 1e-4);

  // Multi-point Procrustes registration with known scale, rotation, translation, AND horizontal flipX
  const demo = createDemoCephWorkspaceState();
  const trueTransform = {
    tx: 112,
    ty: -48,
    scale: 1.18,
    rotRad: 0.14,
    opacity: 0.55,
    flipX: true,
  };
  const syntheticPhotoLandmarks: Record<string, { x: number; y: number }> = {};
  for (const id of ['G', 'Pn', 'Sn', 'UL', 'LL', "Pog'", "Me'"]) {
    const cephPt = demo.landmarks[id];
    if (cephPt) {
      syntheticPhotoLandmarks[id] = invertPhotoOverlayTransform(cephPt, trueTransform, 900);
    }
  }

  const autoReg = autoRegisterPhotoToCeph(demo.landmarks, syntheticPhotoLandmarks, {
    opacity: 0.55,
    canvasW: 900,
  });
  assert.ok(autoReg !== null);
  assert.equal(autoReg!.transform.flipX, true);
  assert.ok(autoReg!.anchorIds.length >= 6);
  assert.ok(autoReg!.rmsPx < 0.01, `Expected sub-pixel RMS, got ${autoReg!.rmsPx}`);

  // Verify forward & inverse transform round-trip when flipX = true
  const samplePhoto = syntheticPhotoLandmarks.Pn;
  const worldPn = applyPhotoOverlayTransform(samplePhoto, autoReg!.transform, 900);
  assert.ok(Math.hypot(worldPn.x - demo.landmarks.Pn.x, worldPn.y - demo.landmarks.Pn.y) < 0.01);
  const backPhoto = invertPhotoOverlayTransform(worldPn, autoReg!.transform, 900);
  assert.ok(Math.hypot(backPhoto.x - samplePhoto.x, backPhoto.y - samplePhoto.y) < 1e-4);

  // Direct computeMultiPointRegistration sanity check
  const direct = computeMultiPointRegistration(
    [
      { id: 'A', photo: pA, ceph: cA },
      { id: 'B', photo: pB, ceph: cB },
    ],
    { opacity: 0.6, flipX: false }
  );
  assert.ok(direct !== null && direct.rmsPx < 1e-4);
});

test('HTML report, plain-text summary, and .inkd.json round-trip cleanly with HTML escaping', () => {
  const demo = createDemoCephWorkspaceState();
  demo.caseNotes = 'Consider U4 extraction & maximum anchorage.';
  const meta = {
    patientName: 'A. Sharma <Test>',
    age: '15y',
    sex: 'Female',
    recordId: 'INKD-2026',
  };

  const summary = buildPlainTextClinicalSummary(demo, meta);
  assert.ok(summary.includes('CLINICAL IMPRESSION:'));
  assert.ok(summary.includes('SNA:'));
  assert.ok(summary.includes('PHOTOGRAPHIC ANALYSIS:'));

  const html = buildStandaloneHtmlReport({
    state: demo,
    meta,
    tracedImageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  });
  assert.ok(html.includes('<!DOCTYPE html>'));
  assert.ok(html.includes('A. Sharma &lt;Test&gt;'));
  assert.ok(!html.includes('A. Sharma <Test>'));
  assert.ok(html.includes('1. Skeletal — Sagittal'));
  assert.ok(html.includes('6. Photographic Facial Analysis'));
  assert.ok(html.includes('window.print()'));

  const json = serializeCephCaseJson(demo, meta);
  const restored = parseCephCaseJson(json);
  assert.ok(restored !== null);
  assert.equal(restored!.state.calibrationMm, 40);
  assert.equal(restored!.state.landmarks.S.x, demo.landmarks.S.x);
  assert.equal(restored!.meta?.patientName, meta.patientName);

  // Clinical summary helper returns meaningful statements
  const ceph = computeCephMeasurements(demo.landmarks, demo.calibrationMm);
  const photo = computePhotoMeasurements(demo.landmarks, demo.photoLandmarks, demo.calibrationMm);
  const impressions = generateClinicalSummary(ceph.values, photo.values, 'default', true);
  assert.ok(impressions.length >= 4);
  assert.equal(detectFacingDirection({ S: { x: 400, y: 200 }, N: { x: 250, y: 190 } }), -1);
  assert.equal(PHOTO_SECTION.rows.length, 20);
});

test('empty or newly uploaded ceph/photo landmarks always return null (never undefined) for all parameter keys', () => {
  const emptyCeph = computeCephMeasurements({}, null);
  for (const sec of CEPH_SECTIONS) {
    for (const row of sec.rows) {
      assert.strictEqual(
        emptyCeph.values[row.key],
        null,
        `Expected empty ceph metric ${row.key} to be null, got ${String(emptyCeph.values[row.key])}`
      );
    }
  }

  // Fresh photo upload clears photoLandmarks while Ceph may or may not have landmarks
  const emptyPhoto = computePhotoMeasurements({}, {}, null);
  for (const row of PHOTO_SECTION.rows) {
    assert.strictEqual(
      emptyPhoto.values[row.key],
      null,
      `Expected empty photo metric ${row.key} to be null, got ${String(emptyPhoto.values[row.key])}`
    );
  }
  assert.strictEqual(emptyPhoto.values.thirdU, null);
  assert.strictEqual(emptyPhoto.values.thirdM, null);
  assert.strictEqual(emptyPhoto.values.thirdL, null);
});

test('upright registration guards: 2-point soft-tissue facing, opposite-facing auto-flip, inverted outlier filtering, and never spinning upside-down', () => {
  // 1. 2-point soft-tissue facing detection (Pn anterior to Pog')
  assert.equal(
    detectFacingDirection({ Pn: { x: 640, y: 310 }, "Pog'": { x: 560, y: 500 } }),
    1
  );
  assert.equal(
    detectFacingDirection({ Pn: { x: 260, y: 310 }, "Pog'": { x: 340, y: 500 } }),
    -1
  );

  // 2. Opposite-facing 2-point auto-alignment (Ceph faces right, Photo faces left)
  const cephTwo = {
    S: { x: 300, y: 210 },
    N: { x: 540, y: 200 },
    Pn: { x: 650, y: 330 },
    "Pog'": { x: 585, y: 520 },
  };
  const photoLeftTwo = {
    Pn: { x: 250, y: 335 }, // mirrored around canvasW=900, slight scale/shift
    "Pog'": { x: 315, y: 525 },
  };
  const oppRes = autoRegisterPhotoToCeph(cephTwo, photoLeftTwo, {
    opacity: 0.55,
    canvasW: 900,
  });
  assert.ok(oppRes !== null);
  assert.equal(oppRes!.transform.flipX, true, 'Opposite-facing 2-pt photo should auto-flip horizontally');
  assert.ok(
    Math.abs((oppRes!.transform.rotRad * 180) / Math.PI) < 20,
    `Expected upright rotation, got ${(oppRes!.transform.rotRad * 180) / Math.PI}°`
  );

  // 3. Real clinical bug guard: accidental G placed BELOW Pn on Ceph alongside valid Pn & Pog'
  const cephWithMisplacedG = {
    S: { x: 300, y: 210 },
    N: { x: 540, y: 200 },
    G: { x: 645, y: 390 }, // accidentally clicked below Pn!
    Pn: { x: 650, y: 330 },
    "Pog'": { x: 585, y: 520 },
  };
  const cleanPhotoThree = {
    G: { x: 600, y: 195 },
    Pn: { x: 640, y: 325 },
    "Pog'": { x: 575, y: 515 },
  };
  const filteredRes = autoRegisterPhotoToCeph(cephWithMisplacedG, cleanPhotoThree, {
    opacity: 0.55,
    canvasW: 900,
  });
  assert.ok(filteredRes !== null);
  assert.ok(
    filteredRes!.excludedOutlierIds?.includes('G'),
    `Expected misplaced G to be filtered as outlier, got ${JSON.stringify(filteredRes!.excludedOutlierIds)}`
  );
  assert.ok(
    Math.abs((filteredRes!.transform.rotRad * 180) / Math.PI) < 15,
    `Expected upright alignment after filtering G, got ${(filteredRes!.transform.rotRad * 180) / Math.PI}°`
  );
  assert.ok(filteredRes!.rmsPx < 1.0, `Expected tiny RMS on clean Pn+Pog', got ${filteredRes!.rmsPx}`);

  // 4. Strictly 2 vertically swapped anchors NEVER spin the photo upside-down (-161°)
  const cephSwappedTwo = {
    G: { x: 640, y: 400 }, // below Pn
    Pn: { x: 650, y: 320 },
  };
  const photoNormalTwo = {
    G: { x: 600, y: 200 }, // above Pn
    Pn: { x: 640, y: 320 },
  };
  const fallbackRes = autoRegisterPhotoToCeph(cephSwappedTwo, photoNormalTwo, {
    opacity: 0.55,
    canvasW: 900,
  });
  assert.ok(fallbackRes !== null);
  assert.equal(fallbackRes!.transform.rotRad, 0, 'Swapped 2-anchor fallback must stay upright (0°)');
  assert.ok(
    typeof fallbackRes!.warning === 'string' && fallbackRes!.warning.length > 0,
    'Expected a clear clinical warning when anchors are vertically swapped'
  );
});

test('Downs A-B plane sign is negative in Class II (even with retrusive chin), positive in Class III, and facing-invariant', () => {
  const demo = createDemoCephWorkspaceState();
  // Class II with retrusive chin (Pog posterior to B, A well ahead of B)
  const classIIRetrusive = {
    ...demo.landmarks,
    A: { x: demo.landmarks.N.x + 12, y: demo.landmarks.A.y },
    B: { x: demo.landmarks.N.x - 10, y: demo.landmarks.B.y },
    Pog: { x: demo.landmarks.N.x - 22, y: demo.landmarks.Pog.y },
  };
  const rClassII = computeCephMeasurements(classIIRetrusive, demo.calibrationMm);
  assert.ok(
    rClassII.values.ABPlane! < -3,
    `Expected negative Downs A-B plane angle in Class II with retrusive chin, got ${rClassII.values.ABPlane}`
  );

  // Mirror horizontally -> exact same negative value
  const mirroredII: Record<string, { x: number; y: number }> = {};
  for (const [k, pt] of Object.entries(classIIRetrusive)) {
    mirroredII[k] = { x: 900 - pt.x, y: pt.y };
  }
  const lClassII = computeCephMeasurements(mirroredII, demo.calibrationMm);
  assert.ok(Math.abs(rClassII.values.ABPlane! - lClassII.values.ABPlane!) < 1e-6);

  // Class III (B ahead of A) -> positive A-B plane angle
  const classIII = {
    ...demo.landmarks,
    A: { x: demo.landmarks.N.x - 6, y: demo.landmarks.A.y },
    B: { x: demo.landmarks.N.x + 12, y: demo.landmarks.B.y },
    Pog: { x: demo.landmarks.N.x + 16, y: demo.landmarks.Pog.y },
  };
  const rClassIII = computeCephMeasurements(classIII, demo.calibrationMm);
  assert.ok(
    rClassIII.values.ABPlane! > 2,
    `Expected positive Downs A-B plane angle in Class III, got ${rClassIII.values.ABPlane}`
  );
});

test('signed angles (PP-FH, Soft/Photo Convexity, Facial Tilt) and obtuse angles (Z-angle, Mentocervical) preserve true sign & range', () => {
  const demo = createDemoCephWorkspaceState();

  // Palatal plane tilted anteriorly downward (ANS lower than PNS) -> positive PPFH; tilted upward -> negative PPFH
  const ppCw = {
    ...demo.landmarks,
    Po: { x: 250, y: 260 },
    Or: { x: 500, y: 260 },
    PNS: { x: 420, y: 340 },
    ANS: { x: 520, y: 358 },
  };
  const ppCcw = {
    ...ppCw,
    ANS: { x: 520, y: 322 },
  };
  assert.ok(computeCephMeasurements(ppCw, 40).values.PPFH! > 5);
  assert.ok(computeCephMeasurements(ppCcw, 40).values.PPFH! < -5);

  // Concave Class III soft-tissue profile -> negative SoftConvexity & negative photo convexityP & negative facialTilt
  const concaveCeph = {
    ...demo.landmarks,
    G: { x: 540, y: 210 },
    Sn: { x: 530, y: 345 },
    "Pog'": { x: 565, y: 495 },
  };
  const concaveRes = computeCephMeasurements(concaveCeph, 40);
  assert.ok(
    concaveRes.values.SoftConvexity! < -2,
    `Expected negative SoftConvexity on concave Class III profile, got ${concaveRes.values.SoftConvexity}`
  );

  const concavePhoto = {
    ...demo.photoLandmarks,
    G: { x: 540, y: 210 },
    Pn: { x: 585, y: 320 },
    Sn: { x: 530, y: 345 },
    "Pog'": { x: 565, y: 495 },
    "Me'": { x: 520, y: 525 },
    C: { x: 430, y: 550 },
  };
  const photoRes = computePhotoMeasurements(concaveCeph, concavePhoto, 40);
  assert.ok(photoRes.values.convexityP! < -2, `Expected negative convexityP, got ${photoRes.values.convexityP}`);
  assert.ok(photoRes.values.facialTilt! < -2, `Expected negative prognathic facialTilt, got ${photoRes.values.facialTilt}`);
  assert.ok(
    photoRes.values.mentocervical! > 95,
    `Expected obtuse mentocervical angle > 95° without 90° folding, got ${photoRes.values.mentocervical}`
  );

  // Retrusive lip / prominent chin Z-angle exceeds 90° without folding back below 90°
  const retrusiveLip = {
    ...demo.landmarks,
    Po: { x: 250, y: 260 },
    Or: { x: 500, y: 260 },
    UL: { x: 540, y: 390 },
    LL: { x: 545, y: 420 },
    "Pog'": { x: 575, y: 495 },
  };
  const zRes = computeCephMeasurements(retrusiveLip, 40);
  assert.ok(
    zRes.values.ZAngle! > 90,
    `Expected retrusive-lip Z-angle > 90° without folding, got ${zRes.values.ZAngle}`
  );
});

test('SN-FH identity (SN-GoMe - FMA === SN-FH) and explicit GoMe labels', () => {
  const demo = createDemoCephWorkspaceState();
  const { values } = computeCephMeasurements(demo.landmarks, demo.calibrationMm);
  assert.ok(typeof values.SNFH === 'number', 'SNFH must be computed');
  assert.ok(
    Math.abs((values.SNGoMe! - values.FMA!) - values.SNFH!) < 0.05,
    `Expected SN-GoMe (${values.SNGoMe}) - FMA (${values.FMA}) === SN-FH (${values.SNFH})`
  );
  const fmaRow = CEPH_SECTIONS.flatMap((s) => s.rows).find((r) => r.key === 'FMA')!;
  const impaRow = CEPH_SECTIONS.flatMap((s) => s.rows).find((r) => r.key === 'IMPA')!;
  assert.match(fmaRow.label, /GoMe/);
  assert.match(impaRow.label, /GoMe/);
});

test('borderline tolerance prevents false pathology flags (Jarabak 61.9%) and keeps summary reconciled with table', () => {
  const jarabakRow = CEPH_SECTIONS.flatMap((s) => s.rows).find((r) => r.key === 'Jarabak')!;
  const eval619 = evaluateMeasurement(jarabakRow, 61.9, 'default', true);
  assert.equal(eval619.status, 'borderline_low', 'Jarabak 61.9% (0.1% below 62%) must be borderline_low, not hard low');

  const eval590 = evaluateMeasurement(jarabakRow, 59.0, 'default', true);
  assert.equal(eval590.status, 'low', 'Jarabak 59.0% must remain clearly low');

  // Reconciled summary: normodivergent FMA/SN-GoGn/SN-GoMe with borderline Jarabak 61.9% must NOT contradict itself
  const summaryLines = generateClinicalSummary(
    {
      SNA: 82.0,
      SNB: 79.5,
      ANB: 2.5,
      Wits: 0.5,
      FMA: 25.0,
      SNGoGn: 32.0,
      SNGoMe: 32.5,
      Jarabak: 61.9,
      U1SN: 103.0,
      IMPA: 92.0,
    },
    {},
    'default',
    true
  );
  const joined = summaryLines.join(' ');
  assert.match(joined, /Normodivergent/i);
  assert.match(joined, /borderline/i);
  assert.doesNotMatch(joined, /Hyperdivergent/i);

  // Large GoGn vs GoMe divergence (> 3.5°) flags a symphysis landmark placement note
  const divergentSummary = generateClinicalSummary(
    {
      FMA: 26.9,
      SNGoGn: 32.5,
      SNGoMe: 36.5,
      Jarabak: 61.9,
    },
    {},
    'default',
    true
  );
  assert.ok(
    divergentSummary.some((s) => /Gn vs Me/i.test(s) && /4\.0°/.test(s)),
    'Expected symphysis landmark check note when SN-GoMe and SN-GoGn diverge by 4.0°'
  );
});

test('computeDisplayDelta reconciles 1-decimal endpoints exactly and classifyVtoDeltaTrajectory separates improvement from pathology', () => {
  // Exact user-reported rounding mismatches:
  // 26.94 -> 27.18 displays as 26.9 -> 27.2; raw delta was 0.24 (+0.2), reconciled delta MUST be +0.3!
  assert.equal(round1(26.94), 26.9);
  assert.equal(round1(27.18), 27.2);
  assert.equal(computeDisplayDelta(26.94, 27.18), 0.3);

  // 90.54 -> 91.26 displays as 90.5 -> 91.3; raw delta was 0.72 (+0.7), reconciled delta MUST be +0.8!
  assert.equal(round1(90.54), 90.5);
  assert.equal(round1(91.26), 91.3);
  assert.equal(computeDisplayDelta(90.54, 91.26), 0.8);

  // Semantic VTO trajectory: ANB improving from 4.8° (Class II) -> 2.4° (ideal) is 'improved'
  assert.equal(classifyVtoDeltaTrajectory('ANB', 4.8, 2.4, 'default'), 'improved');
  // ANB worsening from 2.4° (ideal) -> 5.8° (severe Class II) is 'worsened'
  assert.equal(classifyVtoDeltaTrajectory('ANB', 2.4, 5.8, 'default'), 'worsened');
  // Zero / negligible delta is 'neutral'
  assert.equal(classifyVtoDeltaTrajectory('SNB', 79.0, 79.0, 'default'), 'neutral');
});

test('detectFacingDirection uses multi-landmark consensus so a single misplaced Sella never inverts the radiograph, and detectLandmarkAnomalies flags it', () => {
  const demo = createDemoCephWorkspaceState();
  // Reproduce exact chairside bug from user case: Sella accidentally dragged far anterior to Nasion on a right-facing ceph
  const brokenS = {
    ...demo.landmarks,
    S: { x: demo.landmarks.N.x + 150, y: demo.landmarks.N.y + 120 },
  };
  assert.equal(
    detectFacingDirection(brokenS),
    1,
    'Consensus across Po->Or, Go->Pog, PNS->ANS, Sn->Pn must keep right-facing (+1) even when S is misplaced'
  );

  const anomalies = detectLandmarkAnomalies(brokenS);
  assert.ok(
    anomalies.some((a) => a.id === 'S'),
    'detectLandmarkAnomalies must flag Sella placed anterior to Nasion'
  );

  // Clean demo trace has zero anomalies
  assert.deepEqual(detectLandmarkAnomalies(demo.landmarks), []);
});




