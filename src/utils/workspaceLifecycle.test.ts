import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBlankCephWorkspaceState,
  resolvePreferredStudioForAssets,
  shouldPromptUnsavedCaseSwitch,
} from './workspaceLifecycle';

test('createBlankCephWorkspaceState starts completely clean without demo landmarks', () => {
  const blank = createBlankCephWorkspaceState();
  assert.equal(Object.keys(blank.landmarks).length, 0);
  assert.equal(Object.keys(blank.photoLandmarks).length, 0);
  assert.equal(blank.calibrationMm, null);
  assert.equal(blank.photoCalibrationMm, null);
  assert.equal(blank.viewMode, 'ceph');
  assert.equal(blank.vto?.enabled, false);
});

test('resolvePreferredStudioForAssets opens the first studio that has saved patient records', () => {
  assert.equal(
    resolvePreferredStudioForAssets(
      {
        hasCephXray: true,
        hasOcclusalUpper: false,
        hasOcclusalLower: false,
        hasFrontalSmile: false,
        hasProfilePhoto: false,
        hasFreeLabImage: false,
      },
      'occlusal'
    ),
    'ceph'
  );

  assert.equal(
    resolvePreferredStudioForAssets(
      {
        hasCephXray: false,
        hasOcclusalUpper: false,
        hasOcclusalLower: true,
        hasFrontalSmile: false,
        hasProfilePhoto: false,
        hasFreeLabImage: false,
      },
      'ceph'
    ),
    'occlusal'
  );

  assert.equal(
    resolvePreferredStudioForAssets(
      {
        hasCephXray: false,
        hasOcclusalUpper: false,
        hasOcclusalLower: false,
        hasFrontalSmile: false,
        hasProfilePhoto: true,
        hasFreeLabImage: false,
      },
      'occlusal'
    ),
    'profile'
  );

  assert.equal(
    resolvePreferredStudioForAssets(
      {
        hasCephXray: false,
        hasOcclusalUpper: false,
        hasOcclusalLower: false,
        hasFrontalSmile: false,
        hasProfilePhoto: false,
        hasFreeLabImage: true,
      },
      'occlusal'
    ),
    'freelab'
  );

  // When a brand-new case has zero uploaded images yet, keep current studio
  assert.equal(
    resolvePreferredStudioForAssets(
      {
        hasCephXray: false,
        hasOcclusalUpper: false,
        hasOcclusalLower: false,
        hasFrontalSmile: false,
        hasProfilePhoto: false,
        hasFreeLabImage: false,
      },
      'ceph'
    ),
    'ceph'
  );
});

test('shouldPromptUnsavedCaseSwitch guards only when switching away from a dirty active case', () => {
  assert.equal(
    shouldPromptUnsavedCaseSwitch({
      activeCaseId: 'case_1',
      targetCaseId: 'case_2',
      hasUnsavedChanges: true,
    }),
    true
  );

  // Signing out (targetCaseId = null) while dirty should also prompt
  assert.equal(
    shouldPromptUnsavedCaseSwitch({
      activeCaseId: 'case_1',
      targetCaseId: null,
      hasUnsavedChanges: true,
    }),
    true
  );

  // Re-opening the same case or clean state should never prompt
  assert.equal(
    shouldPromptUnsavedCaseSwitch({
      activeCaseId: 'case_1',
      targetCaseId: 'case_1',
      hasUnsavedChanges: true,
    }),
    false
  );
  assert.equal(
    shouldPromptUnsavedCaseSwitch({
      activeCaseId: 'case_1',
      targetCaseId: 'case_2',
      hasUnsavedChanges: false,
    }),
    false
  );
  assert.equal(
    shouldPromptUnsavedCaseSwitch({
      activeCaseId: null,
      targetCaseId: 'case_2',
      hasUnsavedChanges: true,
    }),
    false
  );
});
