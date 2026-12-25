import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MASTER_ADMIN_EMAIL_CANONICAL,
  ACCESS_CODE_MAX_ATTEMPTS,
  ACCESS_CODE_COOLDOWN_MS,
  isMasterAdminIdentity,
  isGoogleSignInAllowedForUser,
  canAccessAdminModule,
  resolveCaseOwnerScope,
  hashAccessCodeSha256,
  hashStealthTriggerCandidates,
  isValidSha256Hex,
  isValidStealthTriggerCode,
  evaluateSeatQuota,
  canDeleteClinicalRecord,
  canReplaceApprovedPhoto,
  evaluateAccessCodeThrottle,
  recordAccessCodeFailure,
  mapClinicAuthError,
} from './clinicAccessPolicy';
import { generateRandomClinicAccessCode } from './freeLabMath';

test('isMasterAdminIdentity allows only verified illuld76@gmail.com', () => {
  assert.equal(isMasterAdminIdentity(MASTER_ADMIN_EMAIL_CANONICAL, true), true);
  assert.equal(isMasterAdminIdentity('ILLULD76@GMAIL.COM', true), true);
  assert.equal(isMasterAdminIdentity('  illuld76@gmail.com ', true), true);
  assert.equal(isMasterAdminIdentity('illuld76@gmail.com', false), false);
  assert.equal(isMasterAdminIdentity('associate@clinic.com', true), false);
  assert.equal(isMasterAdminIdentity('', true), false);
  assert.equal(isMasterAdminIdentity(null, true), false);
});

test('isGoogleSignInAllowedForUser blocks non-admin Google accounts', () => {
  assert.equal(isGoogleSignInAllowedForUser('illuld76@gmail.com', true), true);
  assert.equal(isGoogleSignInAllowedForUser('other.doctor@gmail.com', true), false);
  assert.equal(isGoogleSignInAllowedForUser('illuld76@gmail.com', false), false);
});

test('canAccessAdminModule blocks all access-code clinicians and unauthorized sessions', () => {
  assert.equal(canAccessAdminModule(null), false);
  assert.equal(
    canAccessAdminModule({ isAdmin: false, status: 'authorized' }),
    false
  );
  assert.equal(
    canAccessAdminModule({ isAdmin: true, status: 'revoked' }),
    false
  );
  assert.equal(
    canAccessAdminModule({ isAdmin: true, status: 'authorized' }),
    true
  );
});

test('resolveCaseOwnerScope prefers permanent seatId, falls back to accessCodeId, and uses uid for admin', () => {
  assert.equal(
    resolveCaseOwnerScope({
      isAdmin: true,
      userUid: 'admin_uid_1',
      accessCodeId: 'SOME-CODE',
      seatId: 'SEAT-1',
    }),
    'admin_uid_1'
  );
  assert.equal(
    resolveCaseOwnerScope({
      isAdmin: false,
      userUid: 'anon_uid_99',
      accessCodeId: 'NEW-ROTATED-CODE',
      seatId: 'ORIGINAL-SEAT-ID',
    }),
    'ORIGINAL-SEAT-ID'
  );
  assert.equal(
    resolveCaseOwnerScope({
      isAdmin: false,
      userUid: 'anon_uid_99',
      accessCodeId: 'LEGACY-CODE',
    }),
    'LEGACY-CODE'
  );
});

test('hashAccessCodeSha256 and hashStealthTriggerCandidates support symbol-containing codes like Drived@21', async () => {
  assert.equal(isValidStealthTriggerCode('Drived@21'), true);
  assert.equal(isValidStealthTriggerCode('has space'), false);
  assert.equal(isValidStealthTriggerCode('ab'), false);

  const hashA = await hashAccessCodeSha256('SYNTH-SAMPLE-9999');
  const hashB = await hashAccessCodeSha256('SYNTH-SAMPLE-9999');
  const hashC = await hashAccessCodeSha256('SYNTH-OTHER-1111');
  assert.equal(isValidSha256Hex(hashA), true);
  assert.equal(hashA, hashB);
  assert.notEqual(hashA, hashC);
  assert.equal(isValidSha256Hex('not-a-hash'), false);

  const candidates = await hashStealthTriggerCandidates('Drived@21');
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0], await hashAccessCodeSha256('Drived@21'));
  assert.equal(candidates[1], await hashAccessCodeSha256('DRIVED-21'));
});

test('evaluateSeatQuota enforces monotonic case and session limits for associates and exempts Master Admin', () => {
  const adminEval = evaluateSeatQuota({
    isAdmin: true,
    maxCases: 2,
    casesCreatedCount: 99,
    maxSessionsPerCase: 1,
    caseSessionsCreatedCount: 50,
  });
  assert.equal(adminEval.canCreateCase, true);
  assert.equal(adminEval.canCreateSession, true);

  const assocWithin = evaluateSeatQuota({
    isAdmin: false,
    maxCases: 5,
    casesCreatedCount: 3,
    maxSessionsPerCase: 4,
    caseSessionsCreatedCount: 2,
  });
  assert.equal(assocWithin.canCreateCase, true);
  assert.equal(assocWithin.casesRemaining, 2);
  assert.equal(assocWithin.canCreateSession, true);
  assert.equal(assocWithin.sessionsRemaining, 2);

  const assocExhausted = evaluateSeatQuota({
    isAdmin: false,
    maxCases: 5,
    casesCreatedCount: 5,
    maxSessionsPerCase: 3,
    caseSessionsCreatedCount: 3,
  });
  assert.equal(assocExhausted.canCreateCase, false);
  assert.equal(assocExhausted.casesRemaining, 0);
  assert.ok(assocExhausted.caseLimitReason);
  assert.equal(assocExhausted.canCreateSession, false);
  assert.equal(assocExhausted.sessionsRemaining, 0);
  assert.ok(assocExhausted.sessionLimitReason);

  const assocUnlimited = evaluateSeatQuota({
    isAdmin: false,
    maxCases: 0,
    casesCreatedCount: 12,
    maxSessionsPerCase: 0,
    caseSessionsCreatedCount: 8,
  });
  assert.equal(assocUnlimited.canCreateCase, true);
  assert.equal(assocUnlimited.casesRemaining, null);
  assert.equal(assocUnlimited.canCreateSession, true);
  assert.equal(assocUnlimited.sessionsRemaining, null);
});

test('canDeleteClinicalRecord and canReplaceApprovedPhoto enforce post-approval lock for non-admin seats', () => {
  assert.equal(canDeleteClinicalRecord({ isAdmin: true, lockApprovedPhotos: true }), true);
  assert.equal(canDeleteClinicalRecord({ isAdmin: false, lockApprovedPhotos: true }), false);
  assert.equal(canDeleteClinicalRecord({ isAdmin: false, lockApprovedPhotos: undefined }), false);
  assert.equal(canDeleteClinicalRecord({ isAdmin: false, lockApprovedPhotos: false }), true);

  assert.equal(
    canReplaceApprovedPhoto({ isAdmin: false, lockApprovedPhotos: true, hasExistingApprovedPhoto: false }),
    true
  );
  assert.equal(
    canReplaceApprovedPhoto({ isAdmin: false, lockApprovedPhotos: true, hasExistingApprovedPhoto: true }),
    false
  );
  assert.equal(
    canReplaceApprovedPhoto({ isAdmin: true, lockApprovedPhotos: true, hasExistingApprovedPhoto: true }),
    true
  );
});

test('evaluateAccessCodeThrottle enforces cooldown after repeated failed attempts', () => {
  let state = { failedAttempts: 0, lockedUntilMs: 0 };
  const t0 = 1_000_000;
  for (let i = 0; i < ACCESS_CODE_MAX_ATTEMPTS - 1; i++) {
    state = recordAccessCodeFailure(state, t0 + i * 500);
    assert.equal(evaluateAccessCodeThrottle(state, t0 + i * 500).blocked, false);
  }
  const tLock = t0 + 3_000;
  state = recordAccessCodeFailure(state, tLock);
  const blocked = evaluateAccessCodeThrottle(state, tLock + 1_000);
  assert.equal(blocked.blocked, true);
  assert.ok(blocked.remainingSec >= 13 && blocked.remainingSec <= 15);

  const unlocked = evaluateAccessCodeThrottle(state, tLock + ACCESS_CODE_COOLDOWN_MS + 100);
  assert.equal(unlocked.blocked, false);
});

test('generateRandomClinicAccessCode produces high-entropy 8-char grouped codes', () => {
  const c1 = generateRandomClinicAccessCode('DR');
  const c2 = generateRandomClinicAccessCode('DR');
  assert.match(c1, /^DR-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.notEqual(c1, c2);
});

test('mapClinicAuthError keeps clinician permission errors neutral without disclosing admin login details', () => {
  const anonErr = mapClinicAuthError(
    new Error('Firebase: Error (auth/admin-restricted-operation).')
  );
  assert.match(anonErr, /Anonymous/i);

  const permErr = mapClinicAuthError(
    new Error('Missing or insufficient permissions.')
  );
  assert.match(permErr, /invalid or currently paused/i);
  assert.doesNotMatch(permErr, /master admin|google/i);
});
