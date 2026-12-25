export type ClinicalTheme = 'light' | 'dark';
export type ExperienceMode = 'guided' | 'pro';
export type TextComfortScale = 'comfort' | 'large';

export interface UiPreferences {
  theme: ClinicalTheme;
  experienceMode: ExperienceMode;
  textScale: TextComfortScale;
}

export interface GuidedStep {
  id: string;
  number: number;
  label: string;
  status: 'completed' | 'current' | 'upcoming';
  disabled?: boolean;
}

export interface GuidedWorkflowState {
  steps: GuidedStep[];
  activeStepIndex: number;
  nextStepHelper: string;
}

export const UI_PREFERENCES_STORAGE_KEY = 'inkd_ui_preferences_v1';

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  theme: 'light',
  experienceMode: 'guided',
  textScale: 'comfort',
};

export function normalizeUiPreferences(raw: unknown): UiPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_UI_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  const theme: ClinicalTheme = obj.theme === 'dark' ? 'dark' : 'light';
  const experienceMode: ExperienceMode = obj.experienceMode === 'pro' ? 'pro' : 'guided';
  const textScale: TextComfortScale = obj.textScale === 'large' ? 'large' : 'comfort';
  return { theme, experienceMode, textScale };
}

export function loadUiPreferences(): UiPreferences {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_UI_PREFERENCES };
    }
    const raw = window.localStorage.getItem(UI_PREFERENCES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_UI_PREFERENCES };
    return normalizeUiPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_UI_PREFERENCES };
  }
}

export function saveUiPreferences(prefs: UiPreferences): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(UI_PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore private-mode storage quota errors
  }
}

export interface StageRibbonVisibilityInput {
  isGuided: boolean;
  hasGuidedSteps: boolean;
  guidedRibbonExpanded: boolean;
  proRibbonCollapsed: boolean;
}

/**
 * Determines whether the full Pro-mode top command ribbon is expanded.
 * - In Guided Mode (when a guided step bar is present), the full Pro ribbon
 *   starts collapsed to keep the layout airy and expands on demand.
 * - In Pro Mode, the command ribbon is visible by default and can be tucked
 *   away manually for maximum canvas height.
 */
export function resolveStageTopRibbonVisible(
  input: StageRibbonVisibilityInput
): boolean {
  if (input.isGuided && input.hasGuidedSteps) {
    return input.guidedRibbonExpanded;
  }
  return !input.proRibbonCollapsed;
}

/**
 * Floating-point-safe slider stepping with clamping.
 * Avoids IEEE-754 drift like 0.30000000000000004 on 0.1 / 0.25 / 0.5 steps.
 */
export function stepSliderValue(
  current: number,
  direction: -1 | 1,
  min: number,
  max: number,
  step: number = 1
): number {
  const safeStep = Number.isFinite(step) && step > 0 ? step : 1;
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) && max >= safeMin ? max : safeMin;
  const safeCurrent = Number.isFinite(current) ? current : safeMin;

  const stepStr = safeStep.toString();
  const decimals = stepStr.includes('.') ? stepStr.split('.')[1].length : 0;
  const factor = Math.pow(10, Math.min(decimals, 6));

  const nextRaw = safeCurrent + direction * safeStep;
  const clamped = Math.min(safeMax, Math.max(safeMin, nextRaw));
  const rounded = Math.round(clamped * factor) / factor;
  // Prevent -0
  return Object.is(rounded, -0) ? 0 : rounded;
}

function buildStepList(
  defs: Array<{ id: string; label: string; completed: boolean; disabled?: boolean }>,
  currentIndex: number
): GuidedStep[] {
  const boundedIndex = Math.max(0, Math.min(defs.length - 1, currentIndex));
  return defs.map((def, idx) => ({
    id: def.id,
    number: idx + 1,
    label: def.label,
    status: idx === boundedIndex ? 'current' : def.completed ? 'completed' : 'upcoming',
    disabled: def.disabled,
  }));
}

export interface OcclusalGuidedInput {
  hasPhoto: boolean;
  hasOrientation: boolean;
  toothCount: number;
  hasArch: boolean;
  hasMovedTeeth: boolean;
  activeTool: string;
}

export function resolveOcclusalGuidedSteps(input: OcclusalGuidedInput): GuidedWorkflowState {
  const { hasPhoto, hasOrientation, toothCount, hasArch, hasMovedTeeth } = input;
  const hasTeeth = toothCount > 0;
  const isSimulated = hasMovedTeeth || (hasTeeth && hasArch);

  let activeStepIndex = 0;
  let nextStepHelper = 'Upload an upper or lower arch photo, or open a Demo Case to begin.';

  if (!hasPhoto) {
    activeStepIndex = 0;
    nextStepHelper = 'Upload an occlusal arch photo (or tap Load Demo Case) to start.';
  } else if (!hasOrientation) {
    activeStepIndex = 1;
    nextStepHelper = 'Place 3 orientation points (Molar → Midline → Opposite Molar) to set the arch direction.';
  } else if (!hasTeeth) {
    activeStepIndex = 2;
    nextStepHelper = 'Click "Mark Teeth" and outline the teeth you want to move on the photo.';
  } else if (!hasMovedTeeth) {
    activeStepIndex = 3;
    nextStepHelper = 'Drag teeth directly, adjust the arch curve, or click "Align to Arch" to simulate alignment.';
  } else {
    activeStepIndex = 4;
    nextStepHelper = 'Drag the Before/After wipe or tap Export / Patient View to show the result.';
  }

  const steps = buildStepList(
    [
      { id: 'upload', label: 'Add Photo', completed: hasPhoto },
      { id: 'orient', label: 'Set Direction', completed: hasOrientation, disabled: !hasPhoto },
      { id: 'mark', label: 'Mark Teeth', completed: hasTeeth, disabled: !hasPhoto },
      { id: 'simulate', label: 'Align & Simulate', completed: isSimulated, disabled: !hasPhoto },
      { id: 'share', label: 'Compare & Share', completed: hasMovedTeeth, disabled: !hasPhoto },
    ],
    activeStepIndex
  );

  return { steps, activeStepIndex, nextStepHelper };
}

export interface ProfileGuidedInput {
  hasPhoto: boolean;
  pinCount: number;
  hasSilhouette: boolean;
  hasMorph: boolean;
  activeTool: string;
}

export function resolveProfileGuidedSteps(input: ProfileGuidedInput): GuidedWorkflowState {
  const { hasPhoto, pinCount, hasSilhouette, hasMorph } = input;
  const hasLandmarks = pinCount >= 3 || hasSilhouette;

  let activeStepIndex = 0;
  let nextStepHelper = 'Upload a side-profile facial photo (or load a sample) to start.';

  if (!hasPhoto) {
    activeStepIndex = 0;
    nextStepHelper = 'Upload a side-profile photo facing right or left to begin profile simulation.';
  } else if (!hasLandmarks) {
    activeStepIndex = 1;
    nextStepHelper = 'Place soft-tissue landmarks (nose tip, upper lip, lower lip, chin) on the profile.';
  } else if (!hasMorph) {
    activeStepIndex = 2;
    nextStepHelper = 'Use the Lip & Chin sliders (with − / + buttons) to preview facial profile changes.';
  } else {
    activeStepIndex = 3;
    nextStepHelper = 'Compare Before & After with the wipe slider, or export the preview for your patient.';
  }

  const steps = buildStepList(
    [
      { id: 'upload', label: 'Add Photo', completed: hasPhoto },
      { id: 'landmarks', label: 'Place Landmarks', completed: hasLandmarks, disabled: !hasPhoto },
      { id: 'morph', label: 'Adjust Profile', completed: hasMorph, disabled: !hasPhoto },
      { id: 'share', label: 'Compare & Share', completed: hasMorph, disabled: !hasPhoto },
    ],
    activeStepIndex
  );

  return { steps, activeStepIndex, nextStepHelper };
}

export interface FreeLabGuidedInput {
  hasImage: boolean;
  cutoutCount: number;
  hasMovedCutout: boolean;
  activeTool: string;
}

export function resolveFreeLabGuidedSteps(input: FreeLabGuidedInput): GuidedWorkflowState {
  const { hasImage, cutoutCount, hasMovedCutout } = input;
  const hasCutouts = cutoutCount > 0;

  let activeStepIndex = 0;
  let nextStepHelper = 'Upload any clinical photo or radiograph to start free-form simulation.';

  if (!hasImage) {
    activeStepIndex = 0;
    nextStepHelper = 'Upload any dental photo, smile view, or X-ray to begin.';
  } else if (!hasCutouts) {
    activeStepIndex = 1;
    nextStepHelper = 'Trace around a tooth or tissue area using "Cut Region" to separate it for movement.';
  } else if (!hasMovedCutout) {
    activeStepIndex = 2;
    nextStepHelper = 'Switch to "Move & Rotate" and drag or rotate the separated region into its new position.';
  } else {
    activeStepIndex = 3;
    nextStepHelper = 'Toggle Before/After or export a photo or GIF animation to explain the plan.';
  }

  const steps = buildStepList(
    [
      { id: 'upload', label: 'Add Image', completed: hasImage },
      { id: 'cut', label: 'Cut Region', completed: hasCutouts, disabled: !hasImage },
      { id: 'move', label: 'Move & Adjust', completed: hasMovedCutout, disabled: !hasImage },
      { id: 'share', label: 'Compare & Share', completed: hasMovedCutout, disabled: !hasImage },
    ],
    activeStepIndex
  );

  return { steps, activeStepIndex, nextStepHelper };
}

export interface CephGuidedInput {
  hasCeph: boolean;
  hasPhoto: boolean;
  landmarkCount: number;
  photoLandmarkCount: number;
  hasVto: boolean;
  viewMode: string;
}

export function resolveCephGuidedSteps(input: CephGuidedInput): GuidedWorkflowState {
  const { hasCeph, hasPhoto, landmarkCount, photoLandmarkCount, hasVto, viewMode } = input;
  const hasTraced = landmarkCount >= 5;
  const isReadyToSimulate = hasTraced || photoLandmarkCount >= 3;

  let activeStepIndex = 0;
  let nextStepHelper = 'Upload a Lateral Ceph X-ray or tap Load Demo Case to start tracing.';

  if (!hasCeph) {
    activeStepIndex = 0;
    nextStepHelper = 'Upload a Lateral Ceph X-ray (or load a sample case) to start cephalometric analysis.';
  } else if (!hasPhoto && viewMode === 'photo') {
    activeStepIndex = 1;
    nextStepHelper = 'Upload a matching side-profile photo to unlock live soft-tissue morphing.';
  } else if (!hasTraced) {
    activeStepIndex = 2;
    nextStepHelper = `Click each highlighted landmark on the X-ray (${landmarkCount} placed so far) to build the tracing.`;
  } else if (!hasPhoto) {
    activeStepIndex = 1;
    nextStepHelper = 'Optional: Add a matching Profile Photo to preview soft-tissue changes, or jump straight to Simulate Plan.';
  } else if (!hasVto) {
    activeStepIndex = 3;
    nextStepHelper = 'Open "Simulate Plan" to move incisors, jaws, or chin with − / + controls and preview the profile.';
  } else {
    activeStepIndex = 4;
    nextStepHelper = 'Compare treatment plans side-by-side or click "Report" to print or save the patient summary.';
  }

  const steps = buildStepList(
    [
      { id: 'ceph', label: 'Add X-Ray', completed: hasCeph },
      { id: 'photo', label: 'Add Photo', completed: hasPhoto, disabled: !hasCeph },
      { id: 'trace', label: 'Trace & Align', completed: hasTraced, disabled: !hasCeph },
      { id: 'simulate', label: 'Simulate Plan', completed: hasCeph && hasVto, disabled: !isReadyToSimulate },
      { id: 'report', label: 'Export Report', completed: hasCeph && hasVto, disabled: !hasCeph },
    ],
    activeStepIndex
  );

  return { steps, activeStepIndex, nextStepHelper };
}
