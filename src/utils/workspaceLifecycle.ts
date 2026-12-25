import {
  CephWorkspaceState,
  DEFAULT_CEPH_VTO_PLAN,
  DEFAULT_PHOTO_TRANSFORM,
  DEFAULT_TRACE_LAYERS,
} from './cephMath';
import { StudioNavMode } from './hudLayout';

/**
 * Creates a completely clean, blank Cephalometric & Photographic workspace
 * with zero pre-populated demo landmarks or synthetic calibrations.
 */
export function createBlankCephWorkspaceState(): CephWorkspaceState {
  return {
    landmarks: {},
    photoLandmarks: {},
    calibrationMm: null,
    photoCalibrationMm: null,
    normPack: 'default',
    depthMode: 'quick',
    viewMode: 'ceph',
    photoTransform: { ...DEFAULT_PHOTO_TRANSFORM },
    traceLayers: { ...DEFAULT_TRACE_LAYERS },
    showTracings: true,
    showLandmarks: true,
    cephOpacity: 1,
    tracingOpacity: 1,
    radiographFilter: 'original',
    tracingOnly: false,
    labelMode: 'abbr',
    caseNotes: '',
    vto: { ...DEFAULT_CEPH_VTO_PLAN },
  };
}

export interface CaseAssetPresence {
  hasCephXray: boolean;
  hasOcclusalUpper: boolean;
  hasOcclusalLower: boolean;
  hasFrontalSmile: boolean;
  hasProfilePhoto: boolean;
  hasFreeLabImage: boolean;
}

/**
 * Selects the best studio to open automatically when loading a saved patient case,
 * prioritizing whichever studio already has clinical records saved for that patient.
 * If no images have been uploaded to the case yet, preserves the clinician's current studio.
 */
export function resolvePreferredStudioForAssets(
  assets: CaseAssetPresence,
  fallbackStudio: StudioNavMode
): StudioNavMode {
  if (assets.hasCephXray) return 'ceph';
  if (assets.hasOcclusalUpper || assets.hasOcclusalLower || assets.hasFrontalSmile) {
    return 'occlusal';
  }
  if (assets.hasProfilePhoto) return 'profile';
  if (assets.hasFreeLabImage) return 'freelab';
  return fallbackStudio;
}

/**
 * Returns true when switching away from the currently open cloud case could lose
 * unsaved edits and should show an inline Save / Discard / Cancel confirmation.
 */
export function shouldPromptUnsavedCaseSwitch(params: {
  activeCaseId: string | null;
  targetCaseId: string | null;
  hasUnsavedChanges: boolean;
}): boolean {
  if (!params.activeCaseId || !params.hasUnsavedChanges) return false;
  if (params.targetCaseId && params.targetCaseId === params.activeCaseId) {
    return false;
  }
  return true;
}
