import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CUSTOM_CLINIC_DOMAIN,
  PATIENT_BRIEF_CEPH_EXPORT_OPTIONS,
  buildPhoneCaptureQrUrl,
  detectCephExportPreset,
  normalizeCustomClinicDomain,
  resolvePatientHandoutAfterPlate,
  resolvePublicClinicOrigin,
  selectPatientHandoutOptions,
} from './publicDomainUtils';
import { DEFAULT_CEPH_REPORT_EXPORT_OPTIONS } from './cephReportExporter';
import { computeBoltonAnalysis } from './occlusalSpaceMath';

test('normalizeCustomClinicDomain normalizes bare hostnames and rejects preview hosts', () => {
  assert.equal(
    normalizeCustomClinicDomain('inkd.snaponbraces.in'),
    'https://inkd.snaponbraces.in'
  );
  assert.equal(
    normalizeCustomClinicDomain('  HTTPS://Inkd.SnapOnBraces.in/some/path/ '),
    'https://inkd.snaponbraces.in'
  );
  assert.equal(
    normalizeCustomClinicDomain(
      'https://ais-dev-lgbuzktwcafvitw4j542o5-164495662222.europe-west2.run.app'
    ),
    null
  );
  assert.equal(
    normalizeCustomClinicDomain(
      'https://ais-pre-lgbuzktwcafvitw4j542o5-164495662222.europe-west2.run.app'
    ),
    null
  );
  assert.equal(normalizeCustomClinicDomain('javascript:alert(1)'), null);
  assert.equal(normalizeCustomClinicDomain(''), null);
});

test('resolvePublicClinicOrigin masks ais-dev and localhost with default custom domain', () => {
  assert.equal(
    resolvePublicClinicOrigin({
      currentOrigin:
        'https://ais-dev-lgbuzktwcafvitw4j542o5-164495662222.europe-west2.run.app',
    }),
    DEFAULT_CUSTOM_CLINIC_DOMAIN
  );
  assert.equal(
    resolvePublicClinicOrigin({
      currentOrigin: 'http://localhost:3000',
    }),
    DEFAULT_CUSTOM_CLINIC_DOMAIN
  );
  assert.equal(
    resolvePublicClinicOrigin({
      configuredDomain: 'clinic.example.org',
      currentOrigin: 'https://ais-dev-foo.europe-west2.run.app',
    }),
    'https://clinic.example.org'
  );
});

test('buildPhoneCaptureQrUrl encodes token and slot on clean custom domain', () => {
  const url = buildPhoneCaptureQrUrl({
    tokenId: 'abc123token456789012345678',
    slot: 'profile_photo',
    currentOrigin: 'https://ais-dev-xyz.europe-west2.run.app',
  });
  assert.equal(
    url,
    'https://inkd.snaponbraces.in/?capture=abc123token456789012345678&s=profile_photo'
  );
  assert.equal(url.includes('ais-dev'), false);
});

test('detectCephExportPreset identifies Full Clinical, Patient Visual Brief, and Custom', () => {
  assert.equal(
    detectCephExportPreset(DEFAULT_CEPH_REPORT_EXPORT_OPTIONS),
    'full_clinical'
  );
  assert.equal(
    detectCephExportPreset(PATIENT_BRIEF_CEPH_EXPORT_OPTIONS),
    'patient_brief'
  );
  assert.equal(
    detectCephExportPreset({
      ...DEFAULT_CEPH_REPORT_EXPORT_OPTIONS,
      includeArnettTvl: false,
    }),
    'custom'
  );
});

test('resolvePatientHandoutAfterPlate prefers simulated after plate over T0 baseline', () => {
  const baselineFirst = [
    {
      scenarioId: 's0',
      name: 'Baseline (T0)',
      kind: 'baseline' as const,
      movements: [],
      simDataUrl: 'data:image/jpeg;base64,BASELINE',
    },
    {
      scenarioId: 's1',
      name: 'Plan A · Extraction',
      kind: 'plan' as const,
      movements: ['U1 AP -4.0 mm'],
      simDataUrl: 'data:image/jpeg;base64,PLANA',
    },
  ];

  assert.equal(
    resolvePatientHandoutAfterPlate({
      simAfterDataUrl: 'data:image/jpeg;base64,ACTIVESIM',
      scenarioSimPlates: baselineFirst,
      tracedCephDataUrl: 'data:image/jpeg;base64,TRACED',
    }),
    'data:image/jpeg;base64,ACTIVESIM'
  );

  assert.equal(
    resolvePatientHandoutAfterPlate({
      simAfterDataUrl: null,
      scenarioSimPlates: baselineFirst,
      tracedCephDataUrl: 'data:image/jpeg;base64,TRACED',
    }),
    'data:image/jpeg;base64,PLANA'
  );
});

test('selectPatientHandoutOptions excludes Baseline (T0) and prioritizes saved treatment plans', () => {
  const opts = selectPatientHandoutOptions([
    { id: 's0', name: 'Baseline (T0)', kind: 'baseline', note: 'Initial diagnostic records' },
    { id: 's1', name: 'Initial Plan A', kind: 'plan', note: 'Non-extraction aligners' },
    { id: 's2', name: 'Plan B', kind: 'plan', note: '4-premolar extraction' },
  ]);
  assert.equal(opts.length, 2);
  assert.equal(opts[0].name, 'Initial Plan A');
  assert.equal(opts[0].isRecommended, true);
  assert.equal(opts[1].name, 'Plan B');
  assert.equal(opts[1].isRecommended, false);

  const baselineOnly = selectPatientHandoutOptions([
    { id: 's0', name: 'Baseline (T0)', kind: 'baseline' },
  ]);
  assert.equal(baselineOnly.length, 0);
});

test('computeBoltonAnalysis flags calibrationMismatch when only one arch is calibrated', () => {
  const dummyUpper = [
    {
      id: 'u1',
      fdi: '11',
      label: 'UR1',
      ox: 100,
      oy: 100,
      x: 100,
      y: 100,
      rot: 0,
      scaleX: 1,
      scaleY: 1,
      ghost: false,
      iprMm: 0,
      w: 85,
      h: 70,
    },
  ];
  const dummyLower = [
    {
      id: 'l1',
      fdi: '31',
      label: 'LL1',
      ox: 100,
      oy: 100,
      x: 100,
      y: 100,
      rot: 0,
      scaleX: 1,
      scaleY: 1,
      ghost: false,
      iprMm: 0,
      w: 54,
      h: 60,
    },
  ];

  const mismatched = computeBoltonAnalysis(
    dummyUpper,
    [],
    {
      mode: 'ruler',
      rulerP1: { x: 0, y: 0 },
      rulerP2: { x: 200, y: 0 },
      rulerMm: 20,
      refToothMm: 8.5,
    },
    dummyLower,
    [],
    {
      mode: 'default',
      rulerP1: null,
      rulerP2: null,
      rulerMm: 20,
      refToothMm: 5.4,
    }
  );
  assert.equal(mismatched.upperCalibrated, true);
  assert.equal(mismatched.lowerCalibrated, false);
  assert.equal(mismatched.calibrationMismatch, true);

  const bothCalibrated = computeBoltonAnalysis(
    dummyUpper,
    [],
    {
      mode: 'ruler',
      rulerP1: { x: 0, y: 0 },
      rulerP2: { x: 200, y: 0 },
      rulerMm: 20,
      refToothMm: 8.5,
    },
    dummyLower,
    [],
    {
      mode: 'ruler',
      rulerP1: { x: 0, y: 0 },
      rulerP2: { x: 200, y: 0 },
      rulerMm: 20,
      refToothMm: 5.4,
    }
  );
  assert.equal(bothCalibrated.calibrationMismatch, false);
});
