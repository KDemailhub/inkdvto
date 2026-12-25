import { DeviceFormFactor } from './deviceErgonomics';
import { Handedness } from './tabletGestures';

export type StudioNavMode = 'occlusal' | 'profile' | 'freelab' | 'ceph';

export type HudDrawerPanel = 'none' | 'inspector' | 'scenarios';

export type HudAnchorSide = 'left' | 'right';

export interface HudDrawerState {
  panel: HudDrawerPanel;
  sectionId: string | null;
  zenCollapsed: boolean;
}

export type HudDrawerAction =
  | { type: 'select_section'; sectionId: string }
  | { type: 'toggle_inspector'; fallbackSectionId: string | null }
  | { type: 'toggle_scenarios' }
  | { type: 'close_all' }
  | { type: 'toggle_zen' };

/**
 * Pure state machine governing the unified Chairside Floating HUD drawers.
 * Enforces strict mutual exclusivity between the Tool Inspector Drawer,
 * the Scenarios/Compare Popover, and Zen minimal-capsule mode so overlays
 * never stack or occlude the clinical photo.
 */
export function reduceHudDrawerState(
  state: HudDrawerState,
  action: HudDrawerAction
): HudDrawerState {
  switch (action.type) {
    case 'select_section': {
      // Tapping the already-open inspector section closes it smoothly
      if (
        !state.zenCollapsed &&
        state.panel === 'inspector' &&
        state.sectionId === action.sectionId
      ) {
        return {
          ...state,
          panel: 'none',
        };
      }
      return {
        panel: 'inspector',
        sectionId: action.sectionId,
        zenCollapsed: false,
      };
    }

    case 'toggle_inspector': {
      if (!state.zenCollapsed && state.panel === 'inspector') {
        return { ...state, panel: 'none' };
      }
      return {
        panel: 'inspector',
        sectionId: state.sectionId ?? action.fallbackSectionId,
        zenCollapsed: false,
      };
    }

    case 'toggle_scenarios': {
      if (!state.zenCollapsed && state.panel === 'scenarios') {
        return { ...state, panel: 'none' };
      }
      return {
        ...state,
        panel: 'scenarios',
        zenCollapsed: false,
      };
    }

    case 'close_all': {
      return {
        ...state,
        panel: 'none',
      };
    }

    case 'toggle_zen': {
      const nextZen = !state.zenCollapsed;
      return {
        ...state,
        panel: nextZen ? 'none' : state.panel,
        zenCollapsed: nextZen,
      };
    }
  }
}

export interface HudErgonomicAnchors {
  /** Which horizontal edge the docked floating drawer aligns to for thumb reach */
  drawerAnchor: HudAnchorSide;
  /** Opposite horizontal edge for the vertical Edge Zoom + 360° Pan Control Node */
  zoomRailSide: HudAnchorSide;
  /** Whether the bottom floating HUD dock shifts toward the active thumb on tablets */
  dockJustify: 'center' | 'start' | 'end';
}

/**
 * Resolves ergonomic left/right placement for one-handed tablet operation:
 * - Right-handed clinician: drawer & HUD bias right for thumb reach, zoom rail rests on left.
 * - Left-handed clinician: drawer & HUD bias left for thumb reach, zoom rail rests on right.
 * - Desktop keeps the main floating toolbar centered while aligning the drawer to handedness.
 * - Mobile spans full width cleanly at the bottom thumb zone.
 */
export function resolveHudErgonomicAnchors(
  handedness: Handedness,
  formFactor: DeviceFormFactor
): HudErgonomicAnchors {
  const drawerAnchor: HudAnchorSide = handedness === 'left' ? 'left' : 'right';
  const zoomRailSide: HudAnchorSide = drawerAnchor === 'right' ? 'left' : 'right';

  if (formFactor === 'mobile') {
    return {
      drawerAnchor,
      zoomRailSide: 'right',
      dockJustify: 'center',
    };
  }

  if (formFactor === 'tablet') {
    return {
      drawerAnchor,
      zoomRailSide,
      dockJustify: handedness === 'left' ? 'start' : 'end',
    };
  }

  return {
    drawerAnchor,
    zoomRailSide,
    dockJustify: 'center',
  };
}

/**
 * Dedicated Compact Phone Mode hides the floating vertical EdgeZoomPanRail on phones
 * so 100% of the narrow mobile canvas stays unobstructed (native pinch-zoom + Fit chip).
 * Tablets & desktops retain the opposite-side EdgeZoomPanRail + 360° Pan Node.
 */
export function shouldShowEdgeZoomRail(formFactor: DeviceFormFactor): boolean {
  return formFactor !== 'mobile';
}

/**
 * Partitions visible studio tools into inline toolbar slots and overflow drawer slots
 * based on viewport form factor so buttons remain >=44px without clipping.
 * On mobile (<=767px), 2 primary tools + Undo + Plans + Tools = guaranteed 5-slot fit at 360px.
 */
export function partitionHudTools<T>(
  tools: ReadonlyArray<T>,
  formFactor: DeviceFormFactor
): { primary: T[]; overflow: T[] } {
  const maxInline =
    formFactor === 'mobile' ? 2 : formFactor === 'tablet' ? 4 : 6;
  if (tools.length <= maxInline) {
    return { primary: [...tools], overflow: [] };
  }
  return {
    primary: tools.slice(0, maxInline),
    overflow: tools.slice(maxInline),
  };
}
