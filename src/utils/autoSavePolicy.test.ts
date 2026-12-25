import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_SAVE_INTERVAL_MS,
  formatShortClockTime,
  shouldRunCloudAutoSave,
} from './autoSavePolicy';

test('shouldRunCloudAutoSave triggers only when dirty, authorized, open case, and >= 5 minutes elapsed', () => {
  const t0 = 1_700_000_000_000;
  const base = {
    autoSaveEnabled: true,
    hasActiveCase: true,
    isAuthorized: true,
    isSaving: false,
    workspaceRevision: 4,
    lastSavedRevision: 2,
    nowMs: t0 + AUTO_SAVE_INTERVAL_MS,
    lastSaveOrAttemptMs: t0,
  };

  assert.equal(shouldRunCloudAutoSave(base), true);
  // Not enough time elapsed yet (4 min 59 sec)
  assert.equal(
    shouldRunCloudAutoSave({ ...base, nowMs: t0 + AUTO_SAVE_INTERVAL_MS - 1000 }),
    false
  );
  // No unsaved changes (clean revision)
  assert.equal(
    shouldRunCloudAutoSave({ ...base, workspaceRevision: 2, lastSavedRevision: 2 }),
    false
  );
  // Disabled by user toggle
  assert.equal(shouldRunCloudAutoSave({ ...base, autoSaveEnabled: false }), false);
  // No open cloud case or unauthorized
  assert.equal(shouldRunCloudAutoSave({ ...base, hasActiveCase: false }), false);
  assert.equal(shouldRunCloudAutoSave({ ...base, isAuthorized: false }), false);
  // Save already in progress
  assert.equal(shouldRunCloudAutoSave({ ...base, isSaving: true }), false);
});

test('formatShortClockTime formats valid timestamps as HH:MM and returns null otherwise', () => {
  assert.equal(formatShortClockTime(null), null);
  assert.equal(formatShortClockTime(0), null);
  const sample = new Date(2026, 4, 15, 9, 7, 0).getTime();
  assert.equal(formatShortClockTime(sample), '09:07');
});
