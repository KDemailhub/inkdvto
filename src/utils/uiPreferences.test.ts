import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_UI_PREFERENCES,
  normalizeUiPreferences,
  stepSliderValue,
  resolveOcclusalGuidedSteps,
  resolveProfileGuidedSteps,
  resolveFreeLabGuidedSteps,
  resolveCephGuidedSteps,
  resolveStageTopRibbonVisible,
} from './uiPreferences.ts';

describe('uiPreferences normalization', () => {
  it('defaults to Clinical Daylight light theme, guided mode, and comfort text scale', () => {
    assert.deepEqual(normalizeUiPreferences(null), DEFAULT_UI_PREFERENCES);
    assert.deepEqual(normalizeUiPreferences({}), {
      theme: 'light',
      experienceMode: 'guided',
      textScale: 'comfort',
    });
  });

  it('preserves valid dark/pro/large preferences and rejects unknown values', () => {
    assert.deepEqual(
      normalizeUiPreferences({ theme: 'dark', experienceMode: 'pro', textScale: 'large' }),
      { theme: 'dark', experienceMode: 'pro', textScale: 'large' }
    );
    assert.deepEqual(
      normalizeUiPreferences({ theme: 'neon', experienceMode: 'expert', textScale: 'huge' }),
      DEFAULT_UI_PREFERENCES
    );
  });
});

describe('stepSliderValue', () => {
  it('avoids floating-point drift on decimal steps', () => {
    assert.equal(stepSliderValue(0.1, 1, -5, 5, 0.2), 0.3);
    assert.equal(stepSliderValue(-0.5, 1, -10, 10, 0.5), 0);
    assert.equal(Object.is(stepSliderValue(-0.5, 1, -10, 10, 0.5), -0), false);
    assert.equal(stepSliderValue(1.25, -1, 0, 10, 0.25), 1);
  });

  it('clamps cleanly to min and max bounds', () => {
    assert.equal(stepSliderValue(10, 1, -10, 10, 0.5), 10);
    assert.equal(stepSliderValue(-10, -1, -10, 10, 0.5), -10);
    assert.equal(stepSliderValue(9.8, 1, 0, 10, 0.5), 10);
  });
});

describe('guided workflow resolvers', () => {
  it('progresses 2D Occlusal Studio through all 5 steps', () => {
    const s0 = resolveOcclusalGuidedSteps({
      hasPhoto: false,
      hasOrientation: false,
      toothCount: 0,
      hasArch: false,
      hasMovedTeeth: false,
      activeTool: 'orient',
    });
    assert.equal(s0.activeStepIndex, 0);
    assert.equal(s0.steps[0].status, 'current');
    assert.equal(s0.steps[1].disabled, true);

    const s1 = resolveOcclusalGuidedSteps({
      hasPhoto: true,
      hasOrientation: false,
      toothCount: 0,
      hasArch: false,
      hasMovedTeeth: false,
      activeTool: 'orient',
    });
    assert.equal(s1.activeStepIndex, 1);
    assert.equal(s1.steps[0].status, 'completed');

    const s2 = resolveOcclusalGuidedSteps({
      hasPhoto: true,
      hasOrientation: true,
      toothCount: 0,
      hasArch: true,
      hasMovedTeeth: false,
      activeTool: 'lasso',
    });
    assert.equal(s2.activeStepIndex, 2);

    const s3 = resolveOcclusalGuidedSteps({
      hasPhoto: true,
      hasOrientation: true,
      toothCount: 6,
      hasArch: true,
      hasMovedTeeth: false,
      activeTool: 'move',
    });
    assert.equal(s3.activeStepIndex, 3);

    const s4 = resolveOcclusalGuidedSteps({
      hasPhoto: true,
      hasOrientation: true,
      toothCount: 6,
      hasArch: true,
      hasMovedTeeth: true,
      activeTool: 'move',
    });
    assert.equal(s4.activeStepIndex, 4);
  });

  it('progresses Profile Morph through all 4 steps', () => {
    assert.equal(
      resolveProfileGuidedSteps({
        hasPhoto: false,
        pinCount: 0,
        hasSilhouette: false,
        hasMorph: false,
        activeTool: 'pin',
      }).activeStepIndex,
      0
    );
    assert.equal(
      resolveProfileGuidedSteps({
        hasPhoto: true,
        pinCount: 1,
        hasSilhouette: false,
        hasMorph: false,
        activeTool: 'pin',
      }).activeStepIndex,
      1
    );
    assert.equal(
      resolveProfileGuidedSteps({
        hasPhoto: true,
        pinCount: 5,
        hasSilhouette: true,
        hasMorph: false,
        activeTool: 'morph',
      }).activeStepIndex,
      2
    );
    assert.equal(
      resolveProfileGuidedSteps({
        hasPhoto: true,
        pinCount: 5,
        hasSilhouette: true,
        hasMorph: true,
        activeTool: 'morph',
      }).activeStepIndex,
      3
    );
  });

  it('progresses Free-Form Lab through all 4 steps', () => {
    assert.equal(
      resolveFreeLabGuidedSteps({
        hasImage: false,
        cutoutCount: 0,
        hasMovedCutout: false,
        activeTool: 'lasso',
      }).activeStepIndex,
      0
    );
    assert.equal(
      resolveFreeLabGuidedSteps({
        hasImage: true,
        cutoutCount: 0,
        hasMovedCutout: false,
        activeTool: 'lasso',
      }).activeStepIndex,
      1
    );
    assert.equal(
      resolveFreeLabGuidedSteps({
        hasImage: true,
        cutoutCount: 2,
        hasMovedCutout: false,
        activeTool: 'move',
      }).activeStepIndex,
      2
    );
    assert.equal(
      resolveFreeLabGuidedSteps({
        hasImage: true,
        cutoutCount: 2,
        hasMovedCutout: true,
        activeTool: 'move',
      }).activeStepIndex,
      3
    );
  });

  it('progresses Ceph & Photo through X-Ray, Photo, Trace, Simulate, and Report', () => {
    assert.equal(
      resolveCephGuidedSteps({
        hasCeph: false,
        hasPhoto: false,
        landmarkCount: 0,
        photoLandmarkCount: 0,
        hasVto: false,
        viewMode: 'ceph',
      }).activeStepIndex,
      0
    );
    assert.equal(
      resolveCephGuidedSteps({
        hasCeph: true,
        hasPhoto: false,
        landmarkCount: 2,
        photoLandmarkCount: 0,
        hasVto: false,
        viewMode: 'ceph',
      }).activeStepIndex,
      2
    );
    assert.equal(
      resolveCephGuidedSteps({
        hasCeph: true,
        hasPhoto: true,
        landmarkCount: 12,
        photoLandmarkCount: 6,
        hasVto: false,
        viewMode: 'overlay',
      }).activeStepIndex,
      3
    );
    assert.equal(
      resolveCephGuidedSteps({
        hasCeph: true,
        hasPhoto: true,
        landmarkCount: 12,
        photoLandmarkCount: 6,
        hasVto: true,
        viewMode: 'overlay',
      }).activeStepIndex,
      4
    );
  });
});

describe('resolveStageTopRibbonVisible', () => {
  it('collapses the Pro command ribbon by default in Guided Mode and expands on demand', () => {
    assert.equal(
      resolveStageTopRibbonVisible({
        isGuided: true,
        hasGuidedSteps: true,
        guidedRibbonExpanded: false,
        proRibbonCollapsed: false,
      }),
      false
    );
    assert.equal(
      resolveStageTopRibbonVisible({
        isGuided: true,
        hasGuidedSteps: true,
        guidedRibbonExpanded: true,
        proRibbonCollapsed: false,
      }),
      true
    );
  });

  it('shows the command ribbon by default in Pro Mode and allows collapsing it', () => {
    assert.equal(
      resolveStageTopRibbonVisible({
        isGuided: false,
        hasGuidedSteps: true,
        guidedRibbonExpanded: false,
        proRibbonCollapsed: false,
      }),
      true
    );
    assert.equal(
      resolveStageTopRibbonVisible({
        isGuided: false,
        hasGuidedSteps: true,
        guidedRibbonExpanded: false,
        proRibbonCollapsed: true,
      }),
      false
    );
  });
});

