import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MANDATORY_SIMULATION_DISCLAIMER,
  buildPatientTakeHomeSummaryHtml,
  clampPrivacyMask,
  createDefaultPrivacyMask,
  resolveExportFilenamePrefix,
  resolveExportPatientLabel,
} from './exportCompliance';
import { derivePlainLanguageGoalCards } from './chairsideShowUtils';

test('clampPrivacyMask constrains normalized mask boxes safely within [0, 1]', () => {
  const clamped = clampPrivacyMask({
    id: 'm1',
    kind: 'bar',
    x: -0.2,
    y: 0.98,
    w: 0.01,
    h: 1.5,
  });
  assert.ok(clamped.x >= 0 && clamped.x + clamped.w <= 1.0001);
  assert.ok(clamped.y >= 0 && clamped.y + clamped.h <= 1.0001);
  assert.ok(clamped.w >= 0.06 && clamped.h >= 0.04);

  const defMask = createDefaultPrivacyMask('blur', 0);
  assert.equal(defMask.kind, 'blur');
  assert.ok(defMask.w > 0.2 && defMask.h > 0.05);
});

test('resolveExportPatientLabel and filename prefix strip patient name when anonymize is true', () => {
  const full = resolveExportPatientLabel({
    patientName: 'Aarav Sharma',
    caseNumber: 'INKD-2041',
    anonymize: false,
  });
  assert.equal(full, 'Aarav Sharma · INKD-2041');

  const anon = resolveExportPatientLabel({
    patientName: 'Aarav Sharma',
    caseNumber: 'INKD-2041',
    anonymize: true,
  });
  assert.doesNotMatch(anon, /Aarav/i);
  assert.match(anon, /INKD-2041/);

  const anonFile = resolveExportFilenamePrefix({
    patientName: 'Aarav Sharma',
    caseNumber: 'INKD-2041',
    anonymize: true,
  });
  assert.equal(anonFile, 'inkd-2041');
});

test('buildPatientTakeHomeSummaryHtml includes disclaimer, signature block, and honors anonymization', () => {
  const html = buildPatientTakeHomeSummaryHtml({
    clinicName: 'inKD Orthodontic Studio',
    doctorName: 'Dr. Kartik Dholakia',
    patientName: 'Aarav Sharma',
    caseNumber: 'INKD-2041',
    anonymize: true,
    includeDisclaimer: true,
    includeSignatureBlock: true,
    goals: derivePlainLanguageGoalCards({
      studioMode: 'profile',
      profileUpperLipMm: -2,
    }),
    optionsComparison: [
      { name: 'Non-Extraction Alignment', summary: 'Conservative arch leveling', isRecommended: true },
      { name: '4-Premolar Extraction', summary: 'Maximum profile retraction' },
    ],
  });

  assert.doesNotMatch(html, /Aarav Sharma/i);
  assert.match(html, /INKD-2041/);
  assert.match(html, new RegExp(MANDATORY_SIMULATION_DISCLAIMER.slice(0, 28)));
  assert.match(html, /Patient \/ Parent Acknowledgment/);
  assert.match(html, /Option A/);
  assert.match(html, /Option B/);
});
