import React, { useEffect, useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  SlidersHorizontal,
  X,
  SplitSquareHorizontal,
  Eye,
  CalendarClock,
  UserCheck,
  Stethoscope,
  GripVertical,
  Hand,
  Plus,
  Minus,
  Maximize2,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Move,
  Play,
  Pause,
  Film,
  Scan,
  User,
  Compass,
  Crosshair,
} from 'lucide-react';
import { DeviceFormFactor, InputMode } from '../utils/deviceErgonomics';
import { Handedness } from '../utils/tabletGestures';
import {
  HudDrawerState,
  StudioNavMode,
  partitionHudTools,
  reduceHudDrawerState,
  resolveHudErgonomicAnchors,
  shouldShowEdgeZoomRail,
} from '../utils/hudLayout';
import {
  RailToolItem,
  RailActionItem,
  DrawerSectionItem,
} from './TabletChrome';
import { ClinicalTooltip } from './ClinicalTooltip';
import {
  PanJoystickVector,
  computeJoystickFrameDelta,
  computeJoystickVector,
} from '../utils/panJoystick';
import {
  VisitTimelineSummary,
  computeSmoothRevealPercent,
  formatDockHistoryLabel,
  inferVisitKindFromName,
} from '../utils/visitHistory';
import {
  SaveVisitEntryInput,
  VisitHistoryPanel,
} from './VisitHistoryPanel';
import { GuidedStep, resolveStageTopRibbonVisible } from '../utils/uiPreferences';
import { GuidedStepBar } from './GuidedStepBar';
import { useUiPreferences } from './UiPreferencesContext';
import { PatientGoalCard } from '../utils/chairsideShowUtils';
import { MANDATORY_SIMULATION_DISCLAIMER } from '../utils/exportCompliance';

export interface ScenarioSummary {
  id: string;
  name: string;
  kind?: VisitTimelineSummary['kind'];
  visitDate?: string;
  visitNumber?: number;
  note?: string;
  syncedToCloud?: boolean;
}

export interface ChairsideVisitContextValue {
  items: VisitTimelineSummary[];
  onSaveVisitEntry: (input: SaveVisitEntryInput) => void;
  onUpdateVisitEntry: (id: string) => void;
  onDeleteVisitEntry: (id: string) => void;
  cloudCaseLabel: string | null;
  onOpenCloudPortal: () => void;
  onSyncCloud: () => void;
  savingCloud: boolean;
  autoSaveEnabled: boolean;
  onToggleAutoSave: () => void;
  lastCloudSavedAt: number | null;
  hasUnsavedChanges: boolean;
  patientGoalCards?: PatientGoalCard[];
  onRequestQrCapture?: () => void;
  localOnlyMode?: boolean;
}

export const ChairsideVisitContext =
  React.createContext<ChairsideVisitContextValue | null>(null);

export interface StudioShellProps {
  formFactor: DeviceFormFactor;
  handedness: Handedness;
  onToggleHandedness: () => void;
  patientMode: boolean;
  onTogglePatientMode: () => void;
  inputMode: InputMode;
  stylusDetected: boolean;
  onToggleInputMode: () => void;

  // Integrated Studio Navigation inside the unified floating chairside HUD
  activeStudioMode?: StudioNavMode;
  onSelectStudioMode?: (mode: StudioNavMode) => void;

  // Tool rail & quick actions
  tools: RailToolItem[];
  activeTool: string;
  onSelectTool: (id: string) => void;
  quickActions?: RailActionItem[];

  // Inspector sections
  sections: DrawerSectionItem[];
  activeSectionId: string | null;
  onSelectSection: (id: string | null) => void;

  // Undo / Redo
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;

  // Viewport Zoom & Pan
  zoom: number;
  onSetZoom?: (nextZoom: number) => void;
  onPanDelta?: (dx: number, dy: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitScreen: () => void;

  // Scenarios
  scenarios: ScenarioSummary[];
  activeScenarioId: string;
  onSelectScenario: (id: string) => void;
  onSaveScenario: (name: string) => void;

  // Before/After Compare
  peekingBefore: boolean;
  onPeekBeforeChange: (peeking: boolean) => void;
  splitActive: boolean;
  splitPercent: number;
  onToggleSplit: () => void;
  onSplitPercentChange: (pct: number) => void;

  // Stage top content (Upload + Step/View switcher + inline metrics)
  stageTopBar?: React.ReactNode;
  stageSubBar?: React.ReactNode;
  stageTelemetry?: React.ReactNode;
  shortcutsHelp?: Array<{ keys: string; desc: string }>;

  // Media-Only Before/After GIF Export trigger
  onExportGif?: () => void;
  exportingGifPct?: number | null;

  // Optional Studio-Specific Patient Presentation Controls (e.g., Tracings toggle, Layers & Live VTO popovers)
  patientBarControls?: React.ReactNode;
  patientFloatingPanel?: React.ReactNode;

  // Guided Mode workflow bar & single-line Next Step helper
  guidedSteps?: GuidedStep[];
  nextStepHelper?: string;
  onSelectGuidedStep?: (stepId: string) => void;

  // Optional floating studio panel anchored cleanly inside the stage area (e.g. Ceph VTO Deck)
  stageOverlay?: React.ReactNode;

  // Imperative request from studio controls (e.g. Overlay "Layers" button) to open a drawer tab
  openSectionRequest?: { sectionId: string; nonce: number } | null;

  // Main Canvas Stage
  children: React.ReactNode;
}

interface SplitCurtainOverlayProps {
  active: boolean;
  percent: number;
  onChange: (pct: number) => void;
  leftLabel?: string;
  rightLabel?: string;
}

export const SplitCurtainOverlay: React.FC<SplitCurtainOverlayProps> = ({
  active,
  percent,
  onChange,
  leftLabel = 'Simulated',
  rightLabel = 'Before',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<boolean>(false);

  if (!active) return null;

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const raw = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    onChange(Math.max(4, Math.min(96, Math.round(raw))));
  };

  return (
    <div
      ref={containerRef}
      data-testid="split-curtain-overlay"
      className="absolute inset-0 pointer-events-none z-20 select-none"
    >
      <div
        style={{ left: `${percent}%` }}
        className="absolute top-0 bottom-0 -translate-x-1/2 w-[2px] bg-sky-400/95 shadow-[0_0_14px_rgba(56,189,248,0.55)]"
      />

      <div className="absolute top-2.5 left-3 text-[11px] font-semibold text-slate-100 bg-slate-950/82 px-2 py-0.5 rounded-md border border-white/[0.14] backdrop-blur-md">
        {leftLabel}
      </div>
      <div className="absolute top-2.5 right-3 text-[11px] font-semibold text-slate-200 bg-slate-950/82 px-2 py-0.5 rounded-md border border-white/[0.14] backdrop-blur-md">
        {rightLabel}
      </div>

      <button
        type="button"
        aria-label="Drag Before and After Split Divider"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          e.stopPropagation();
          updateFromClientX(e.clientX);
        }}
        onPointerUp={(e) => {
          if (!draggingRef.current) return;
          e.stopPropagation();
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        style={{ left: `${percent}%` }}
        className="pointer-events-auto absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-12 rounded-xl chairside-hud-glass border-sky-400/80 text-sky-300 flex items-center justify-center cursor-ew-resize touch-none hover:brightness-110 active:scale-95 transition-transform"
      >
        <GripVertical className="w-4 h-4" />
      </button>
    </div>
  );
};

interface EdgeZoomPanRailProps {
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
  onSetZoom: (z: number) => void;
  onPanDelta?: (dx: number, dy: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitScreen: () => void;
  isPanActive: boolean;
  onTogglePan: () => void;
  positionClass: string;
  side: 'left' | 'right';
  compact?: boolean;
}

/**
 * High-contrast frosted vertical edge zoom slider + 360° interactive Pan Control Node.
 * Automatically mirrors to the non-dominant edge opposite the clinician's thumb drawer.
 */
const EdgeZoomPanRail: React.FC<EdgeZoomPanRailProps> = ({
  zoom,
  minZoom = 0.8,
  maxZoom = 4.0,
  onSetZoom,
  onPanDelta,
  onZoomIn,
  onZoomOut,
  onFitScreen,
  isPanActive,
  onTogglePan,
  positionClass,
  side,
  compact = false,
}) => {
  const railTipPlacement = side === 'left' ? 'right' : 'left';
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState<boolean>(false);
  const [panDragging, setPanDragging] = useState<boolean>(false);
  const [puckOffset, setPuckOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [activeDir, setActiveDir] = useState<{
    nx: number;
    ny: number;
    mag: number;
  }>({ nx: 0, ny: 0, mag: 0 });
  const panNodeRef = useRef<{
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const joystickVecRef = useRef<PanJoystickVector>({
    active: false,
    nx: 0,
    ny: 0,
    magnitude: 0,
    puckX: 0,
    puckY: 0,
    vx: 0,
    vy: 0,
  });
  const onPanDeltaRef = useRef(onPanDelta);
  onPanDeltaRef.current = onPanDelta;
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number>(0);
  const lastPanTapRef = useRef<number>(0);

  const stopJoystickLoop = () => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastFrameTsRef.current = 0;
    joystickVecRef.current = {
      active: false,
      nx: 0,
      ny: 0,
      magnitude: 0,
      puckX: 0,
      puckY: 0,
      vx: 0,
      vy: 0,
    };
    setActiveDir({ nx: 0, ny: 0, mag: 0 });
  };

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  const startJoystickLoop = () => {
    if (rafIdRef.current !== null) return;
    lastFrameTsRef.current = performance.now();
    const tick = (now: number) => {
      if (!panNodeRef.current) {
        rafIdRef.current = null;
        return;
      }
      const dtSec = Math.max(0, (now - lastFrameTsRef.current) / 1000);
      lastFrameTsRef.current = now;
      const vec = joystickVecRef.current;
      if (vec.active && onPanDeltaRef.current) {
        const delta = computeJoystickFrameDelta(vec, dtSec);
        if (Math.abs(delta.dx) > 0.001 || Math.abs(delta.dy) > 0.001) {
          onPanDeltaRef.current(delta.dx, delta.dy);
        }
      }
      rafIdRef.current = window.requestAnimationFrame(tick);
    };
    rafIdRef.current = window.requestAnimationFrame(tick);
  };

  const clamped = Math.max(minZoom, Math.min(maxZoom, zoom));
  const pct = ((clamped - minZoom) / (maxZoom - minZoom)) * 100;
  const isZoomed = Math.abs(zoom - 1) > 0.03;

  const updateZoomFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - (clientY - rect.top) / Math.max(1, rect.height);
    const next = Math.max(
      minZoom,
      Math.min(
        maxZoom,
        minZoom + Math.max(0, Math.min(1, ratio)) * (maxZoom - minZoom)
      )
    );
    onSetZoom(Number(next.toFixed(2)));
  };

  return (
    <div
      data-testid="edge-zoom-pan-rail"
      className={`absolute ${positionClass} z-25 flex flex-col items-center gap-1.5 select-none transition-opacity duration-150 ${
        dragging || panDragging || isPanActive
          ? 'opacity-100'
          : 'opacity-65 hover:opacity-100 focus-within:opacity-100'
      }`}
    >
      {(dragging || isZoomed) && (
        <ClinicalTooltip
          placement={railTipPlacement}
          label="Reset Zoom to 100%"
          shortcut="0"
          hint="Reframe clinical image to fit the stage"
        >
          <button
            type="button"
            onClick={onFitScreen}
            className="px-1.5 py-0.5 rounded-md chairside-ribbon-glass text-[11px] font-mono font-semibold tabular-nums text-sky-700 dark:text-sky-300 hover:border-sky-400/70"
          >
            {Math.round(zoom * 100)}%
          </button>
        </ClinicalTooltip>
      )}

      <div className="flex flex-col items-center py-1.5 px-1 rounded-full chairside-hud-glass">
        <ClinicalTooltip
          placement={railTipPlacement}
          label="Zoom In"
          shortcut="+"
          hint="Magnify clinical view for landmark & margin precision"
        >
          <button
            type="button"
            aria-label="Zoom In"
            onClick={onZoomIn}
            className="w-7 h-7 rounded-full text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.1] flex items-center justify-center transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </ClinicalTooltip>

        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Zoom Level"
          aria-orientation="vertical"
          aria-valuemin={Math.round(minZoom * 100)}
          aria-valuemax={Math.round(maxZoom * 100)}
          aria-valuenow={Math.round(zoom * 100)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === '+') {
              e.preventDefault();
              onZoomIn();
            } else if (e.key === 'ArrowDown' || e.key === '-') {
              e.preventDefault();
              onZoomOut();
            } else if (e.key === '0') {
              e.preventDefault();
              onFitScreen();
            }
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            setDragging(true);
            e.currentTarget.setPointerCapture(e.pointerId);
            updateZoomFromClientY(e.clientY);
          }}
          onPointerMove={(e) => {
            if (!dragging) return;
            e.stopPropagation();
            updateZoomFromClientY(e.clientY);
          }}
          onPointerUp={(e) => {
            if (!dragging) return;
            e.stopPropagation();
            setDragging(false);
          }}
          onPointerCancel={() => setDragging(false)}
          className={`relative ${
            compact ? 'h-20 w-7' : 'h-28 w-7'
          } my-1 flex items-center justify-center cursor-ns-resize touch-none`}
        >
          <div className="w-[3px] h-full rounded-full bg-slate-300 dark:bg-white/[0.2] relative overflow-hidden">
            <div
              style={{ height: `${pct}%` }}
              className="absolute bottom-0 inset-x-0 rounded-full bg-sky-600 dark:bg-sky-400"
            />
          </div>
          <div
            style={{ bottom: `calc(${pct}% - 7px)` }}
            className={`absolute w-4 h-3.5 rounded-full border transition-transform ${
              dragging
                ? 'bg-sky-500 dark:bg-sky-300 border-white scale-110 shadow-[0_0_12px_rgba(56,189,248,0.85)]'
                : 'bg-sky-600 dark:bg-sky-400 border-white dark:border-slate-950 shadow-md'
            }`}
          />
        </div>

        <ClinicalTooltip
          placement={railTipPlacement}
          label="Zoom Out"
          shortcut="-"
          hint="Widen stage view to inspect full facial or arch balance"
        >
          <button
            type="button"
            aria-label="Zoom Out"
            onClick={onZoomOut}
            className="w-7 h-7 rounded-full text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.1] flex items-center justify-center transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
        </ClinicalTooltip>

        {isZoomed && (
          <ClinicalTooltip
            placement={railTipPlacement}
            label="Fit 100%"
            shortcut="0"
            hint="Re-center and reset canvas magnification"
          >
            <button
              type="button"
              aria-label="Reset Zoom to Fit"
              onClick={onFitScreen}
              className="mt-0.5 w-7 h-6 rounded-full text-sky-700 dark:text-sky-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.1] flex items-center justify-center transition-colors"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </ClinicalTooltip>
        )}
      </div>

      {/* Continuous-Velocity 360° Analog Pan Joystick */}
      <ClinicalTooltip
        placement={railTipPlacement}
        label="360° Continuous Pan Joystick"
        shortcut="Space"
        hint="Hold & push in any direction to glide continuously · Tap to lock Pan · Double-tap to Fit"
        disabled={panDragging}
      >
        <button
          type="button"
          data-testid="pan-control-node"
          data-joystick-active={panDragging ? '1' : '0'}
          aria-label="Pan Control Node — Hold and push in any direction for continuous glide, tap to lock Pan, double-tap to fit"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            panNodeRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              moved: false,
            };
            setPanDragging(true);
            startJoystickLoop();
          }}
          onPointerMove={(e) => {
            if (!panNodeRef.current) return;
            e.stopPropagation();
            const totalDx = e.clientX - panNodeRef.current.startX;
            const totalDy = e.clientY - panNodeRef.current.startY;
            const vec = computeJoystickVector(totalDx, totalDy);
            joystickVecRef.current = vec;
            if (vec.active && !panNodeRef.current.moved) {
              panNodeRef.current.moved = true;
            }
            setPuckOffset({ x: vec.puckX, y: vec.puckY });
            setActiveDir({ nx: vec.nx, ny: vec.ny, mag: vec.magnitude });
          }}
          onPointerUp={(e) => {
            if (!panNodeRef.current) return;
            e.stopPropagation();
            const wasDrag = panNodeRef.current.moved;
            panNodeRef.current = null;
            stopJoystickLoop();
            setPanDragging(false);
            setPuckOffset({ x: 0, y: 0 });
            if (!wasDrag) {
              const now = Date.now();
              if (now - lastPanTapRef.current < 320) {
                lastPanTapRef.current = 0;
                onFitScreen();
              } else {
                lastPanTapRef.current = now;
                onTogglePan();
              }
            }
          }}
          onPointerCancel={() => {
            panNodeRef.current = null;
            stopJoystickLoop();
            setPanDragging(false);
            setPuckOffset({ x: 0, y: 0 });
          }}
          className={`relative w-10 h-10 rounded-full border flex items-center justify-center transition-all touch-none ${
            panDragging
              ? 'bg-sky-600 dark:bg-sky-400 border-white text-white dark:text-slate-950 scale-110 cursor-grabbing ring-4 ring-sky-400/35 shadow-xl'
              : isPanActive
              ? 'bg-sky-600 dark:bg-sky-400 border-sky-200 text-white dark:text-slate-950 scale-105 cursor-grab shadow-xl'
              : 'chairside-hud-glass text-slate-800 dark:text-slate-100 hover:border-sky-400/70 cursor-grab'
          }`}
        >
          <span
            className={`pointer-events-none absolute top-1 rounded-full transition-all ${
              activeDir.mag > 0.1 && activeDir.ny < -0.45
                ? 'w-1.5 h-1.5 bg-slate-950 opacity-100 scale-125'
                : 'w-1 h-1 bg-current opacity-45'
            }`}
          />
          <span
            className={`pointer-events-none absolute bottom-1 rounded-full transition-all ${
              activeDir.mag > 0.1 && activeDir.ny > 0.45
                ? 'w-1.5 h-1.5 bg-slate-950 opacity-100 scale-125'
                : 'w-1 h-1 bg-current opacity-45'
            }`}
          />
          <span
            className={`pointer-events-none absolute left-1 rounded-full transition-all ${
              activeDir.mag > 0.1 && activeDir.nx < -0.45
                ? 'w-1.5 h-1.5 bg-slate-950 opacity-100 scale-125'
                : 'w-1 h-1 bg-current opacity-45'
            }`}
          />
          <span
            className={`pointer-events-none absolute right-1 rounded-full transition-all ${
              activeDir.mag > 0.1 && activeDir.nx > 0.45
                ? 'w-1.5 h-1.5 bg-slate-950 opacity-100 scale-125'
                : 'w-1 h-1 bg-current opacity-45'
            }`}
          />
          <span
            style={{
              transform: `translate(${puckOffset.x}px, ${puckOffset.y}px)`,
            }}
            className="pointer-events-none flex items-center justify-center transition-transform duration-75"
          >
            {panDragging ? (
              <Move className="w-4 h-4" />
            ) : (
              <Hand className="w-4 h-4" />
            )}
          </span>
        </button>
      </ClinicalTooltip>
    </div>
  );
};

const STUDIO_NAV_ITEMS: Array<{
  id: StudioNavMode;
  shortLabel: string;
  label: string;
  shortcut: string;
  hint: string;
  accent: 'sky' | 'emerald' | 'amber' | 'cyan';
  icon: React.ReactNode;
}> = [
  {
    id: 'occlusal',
    shortLabel: '2D',
    label: '2D Occlusal Studio',
    shortcut: '1',
    hint: 'Arch alignment, tooth cutouts, extraction & IPR mechanics',
    accent: 'sky',
    icon: <Scan className="w-3.5 h-3.5" />,
  },
  {
    id: 'profile',
    shortLabel: 'Profile',
    label: 'Profile Morph',
    shortcut: '2',
    hint: 'Soft-tissue silhouette morph & orthognathic profile preview',
    accent: 'emerald',
    icon: <User className="w-3.5 h-3.5" />,
  },
  {
    id: 'freelab',
    shortLabel: 'Lab',
    label: 'Free-Form Lab',
    shortcut: '3',
    hint: 'Freehand radiograph & clinical region transformation canvas',
    accent: 'amber',
    icon: <Compass className="w-3.5 h-3.5" />,
  },
  {
    id: 'ceph',
    shortLabel: 'Ceph',
    label: 'Ceph & Photo',
    shortcut: '4',
    hint: 'Cephalometric tracing, photo superimposition, VTO & reports',
    accent: 'cyan',
    icon: <Crosshair className="w-3.5 h-3.5" />,
  },
];

export const StudioShell: React.FC<StudioShellProps> = ({
  formFactor,
  handedness,
  onToggleHandedness,
  patientMode,
  onTogglePatientMode,
  inputMode,
  stylusDetected,
  onToggleInputMode,
  activeStudioMode,
  onSelectStudioMode,
  tools,
  activeTool,
  onSelectTool,
  quickActions = [],
  sections,
  activeSectionId,
  onSelectSection,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onSetZoom,
  onPanDelta,
  onZoomIn,
  onZoomOut,
  onFitScreen,
  scenarios,
  activeScenarioId,
  onSelectScenario,
  onSaveScenario,
  peekingBefore,
  onPeekBeforeChange,
  splitActive,
  splitPercent,
  onToggleSplit,
  onSplitPercentChange,
  stageTopBar,
  stageSubBar,
  stageTelemetry,
  shortcutsHelp = [],
  onExportGif,
  exportingGifPct = null,
  patientBarControls,
  patientFloatingPanel,
  guidedSteps,
  nextStepHelper,
  onSelectGuidedStep,
  stageOverlay,
  openSectionRequest,
  children,
}) => {
  const { isGuided, textScale } = useUiPreferences();
  const visibleTools = tools.filter((t) => !t.hidden);
  const visibleSections = sections.filter((s) => !s.hidden);

  const visitCtx = React.useContext(ChairsideVisitContext);
  const [hudState, setHudState] = useState<HudDrawerState>(() => ({
    panel: 'none',
    sectionId: activeSectionId || visibleSections[0]?.id || null,
    zenCollapsed: false,
  }));
  const [guidedRibbonExpanded, setGuidedRibbonExpanded] = useState<boolean>(false);
  const [proRibbonCollapsed, setProRibbonCollapsed] = useState<boolean>(false);
  const [drawerDragY, setDrawerDragY] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [patientAutoReveal, setPatientAutoReveal] = useState<boolean>(false);
  const [showPatientGoals, setShowPatientGoals] = useState<boolean>(true);

  const drawerDragStartYRef = useRef<number | null>(null);
  const patientSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const prevExternalSectionRef = useRef<string | null>(activeSectionId);
  const prevOpenReqNonceRef = useRef<number>(openSectionRequest?.nonce ?? 0);
  const onSplitPercentChangeRef = useRef(onSplitPercentChange);
  onSplitPercentChangeRef.current = onSplitPercentChange;

  // If a studio programmatically switches activeSectionId (e.g., selecting a tooth),
  // keep hudState.sectionId aligned without forcing an unwanted popup on mount.
  useEffect(() => {
    if (
      activeSectionId &&
      activeSectionId !== prevExternalSectionRef.current
    ) {
      setHudState((prev) => ({ ...prev, sectionId: activeSectionId }));
    }
    prevExternalSectionRef.current = activeSectionId;
  }, [activeSectionId]);

  // Allow studio ribbon buttons (e.g., Overlay "Layers") to open a specific inspector section
  useEffect(() => {
    if (
      openSectionRequest &&
      openSectionRequest.nonce !== prevOpenReqNonceRef.current
    ) {
      prevOpenReqNonceRef.current = openSectionRequest.nonce;
      setHudState((prev) => ({
        ...prev,
        zenCollapsed: false,
        panel: 'inspector',
        sectionId: openSectionRequest.sectionId,
      }));
    }
  }, [openSectionRequest]);

  // Silky smooth cubic-eased Before <-> After curtain sweep in Patient Consult Mode
  useEffect(() => {
    if (!patientMode) {
      setPatientAutoReveal(false);
      return;
    }
    if (!patientAutoReveal) return;
    if (!splitActive) {
      onToggleSplit();
    }
    onPeekBeforeChange(false);

    const startTs = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const nextPct = computeSmoothRevealPercent(now - startTs, 4400);
      onSplitPercentChangeRef.current(nextPct);
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [patientMode, patientAutoReveal, splitActive, onToggleSplit, onPeekBeforeChange]);

  // Left/Right arrow scenario carousel + Esc exit in Chairside Show Mode
  useEffect(() => {
    if (!patientMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPatientAutoReveal(false);
        onPeekBeforeChange(false);
        onTogglePatientMode();
        return;
      }
      if (scenarios.length <= 1) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const idx = scenarios.findIndex((s) => s.id === activeScenarioId);
      const curr = idx >= 0 ? idx : 0;
      const nextIdx =
        e.key === 'ArrowRight'
          ? (curr + 1) % scenarios.length
          : (curr - 1 + scenarios.length) % scenarios.length;
      onSelectScenario(scenarios[nextIdx].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [patientMode, scenarios, activeScenarioId, onSelectScenario, onPeekBeforeChange, onTogglePatientMode]);

  const lastNonPanToolRef = useRef<string>(
    activeTool !== 'pan' ? activeTool : 'move'
  );
  if (activeTool !== 'pan') {
    lastNonPanToolRef.current = activeTool;
  }

  const handleToggleQuickPan = () => {
    if (activeTool === 'pan') {
      const fallback =
        tools.find((t) => !t.hidden && t.id !== 'pan')?.id || 'move';
      onSelectTool(
        lastNonPanToolRef.current && lastNonPanToolRef.current !== 'pan'
          ? lastNonPanToolRef.current
          : fallback
      );
    } else {
      onSelectTool('pan');
    }
  };

  const handleEdgeSetZoom = (nextZoom: number) => {
    if (onSetZoom) {
      onSetZoom(nextZoom);
    } else if (nextZoom > zoom) {
      onZoomIn();
    } else {
      onZoomOut();
    }
  };

  const resolvedSection =
    visibleSections.find((s) => s.id === hudState.sectionId) ||
    visibleSections.find((s) => s.id === activeSectionId) ||
    visibleSections[0] ||
    null;

  const timelineItems: VisitTimelineSummary[] = React.useMemo(() => {
    if (visitCtx?.items && visitCtx.items.length > 0) return visitCtx.items;
    return scenarios.map((sc) => ({
      id: sc.id,
      name: sc.name,
      kind: sc.kind ?? inferVisitKindFromName(sc.id, sc.name),
      visitDate: sc.visitDate ?? '',
      visitNumber: sc.visitNumber,
      note: sc.note,
      syncedToCloud: sc.syncedToCloud,
    }));
  }, [visitCtx?.items, scenarios]);

  const activeTimelineItem =
    timelineItems.find((s) => s.id === activeScenarioId) || timelineItems[0] || null;
  const activeScenarioName = formatDockHistoryLabel(activeTimelineItem);
  const activeToolObj =
    visibleTools.find((t) => t.id === activeTool) || visibleTools[0] || null;

  const handleSelectSectionTab = (secId: string) => {
    onSelectSection(secId);
    setHudState((prev) =>
      reduceHudDrawerState(prev, { type: 'select_section', sectionId: secId })
    );
  };

  const handleToggleInspector = () => {
    const fallback = resolvedSection?.id || visibleSections[0]?.id || null;
    if (fallback && hudState.panel !== 'inspector') {
      onSelectSection(fallback);
    }
    setHudState((prev) =>
      reduceHudDrawerState(prev, {
        type: 'toggle_inspector',
        fallbackSectionId: fallback,
      })
    );
  };

  const handleToggleScenarios = () => {
    setHudState((prev) =>
      reduceHudDrawerState(prev, { type: 'toggle_scenarios' })
    );
  };

  const handleCloseDrawer = () => {
    setHudState((prev) => reduceHudDrawerState(prev, { type: 'close_all' }));
  };

  const handleToggleZen = () => {
    setHudState((prev) => reduceHudDrawerState(prev, { type: 'toggle_zen' }));
  };

  // =========================================================================
  // PATIENT CONSULTATION PRESENTATION MODE (Clean Full-Screen Reveal Deck)
  // =========================================================================
  if (patientMode) {
    const activeIdx = Math.max(
      0,
      timelineItems.findIndex((s) => s.id === activeScenarioId)
    );
    const activeScen = timelineItems[activeIdx];
    const stepScenario = (delta: -1 | 1) => {
      if (timelineItems.length <= 1) return;
      setPatientAutoReveal(false);
      const nextIdx =
        (activeIdx + delta + timelineItems.length) % timelineItems.length;
      onSelectScenario(timelineItems[nextIdx].id);
    };

    const patientCompareMode: 'after' | 'reveal' | 'before' = peekingBefore
      ? 'before'
      : splitActive
      ? 'reveal'
      : 'after';

    const setPatientCompareMode = (mode: 'after' | 'reveal' | 'before') => {
      setPatientAutoReveal(false);
      if (mode === 'before') {
        if (splitActive) onToggleSplit();
        onPeekBeforeChange(true);
      } else if (mode === 'reveal') {
        onPeekBeforeChange(false);
        if (!splitActive) onToggleSplit();
      } else {
        onPeekBeforeChange(false);
        if (splitActive) onToggleSplit();
      }
    };

    return (
      <div
        data-testid="patient-presentation-stage"
        className="flex-1 relative flex flex-col min-h-0 overflow-hidden studio-stage-bg"
      >
        {activeScen && (
          <div
            data-testid="patient-scenario-banner"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-4 py-1.5 rounded-2xl chairside-ribbon-glass pointer-events-none"
          >
            <span className="text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
              {peekingBefore ? 'Before (T0 Baseline)' : formatDockHistoryLabel(activeScen)}
            </span>
            {(patientCompareMode !== 'after' || activeScen.kind !== 'baseline') && (
              <>
                <span aria-hidden="true" className="text-slate-500">
                  ·
                </span>
                <span className="text-[12px] font-mono tabular-nums text-sky-700 dark:text-sky-300 whitespace-nowrap">
                  {patientCompareMode === 'reveal'
                    ? `Reveal ${splitPercent}%`
                    : patientCompareMode === 'before'
                    ? 'Original'
                    : 'Proposed Outcome'}
                </span>
              </>
            )}
            {timelineItems.length > 1 && (
              <>
                <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">
                  ·
                </span>
                <span className="text-[12px] font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                  {activeIdx + 1} / {timelineItems.length}
                </span>
              </>
            )}
          </div>
        )}

        <div
          onPointerDown={(e) => {
            if (e.pointerType === 'touch') {
              patientSwipeRef.current = { x: e.clientX, y: e.clientY };
            }
          }}
          onPointerUp={(e) => {
            if (!patientSwipeRef.current) return;
            const dx = e.clientX - patientSwipeRef.current.x;
            const dy = Math.abs(e.clientY - patientSwipeRef.current.y);
            patientSwipeRef.current = null;
            if (Math.abs(dx) > 65 && dy < 70 && timelineItems.length > 1) {
              stepScenario(dx < 0 ? 1 : -1);
            }
          }}
          className={`flex-1 relative min-h-0 flex items-center justify-center p-2 sm:p-4 pt-12 ${
            splitActive ? 'pb-32' : 'pb-20'
          }`}
        >
          {timelineItems.length > 1 && (
            <button
              type="button"
              data-testid="patient-prev-scenario"
              aria-label="Previous visit or treatment plan"
              onClick={() => stepScenario(-1)}
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full chairside-hud-glass text-slate-800 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-300 hover:border-sky-400/60 items-center justify-center transition-all active:scale-95"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          <div className="relative flex items-center justify-center max-w-full max-h-full">
            {children}
            <SplitCurtainOverlay
              active={splitActive}
              percent={splitPercent}
              onChange={(pct) => {
                setPatientAutoReveal(false);
                onSplitPercentChange(pct);
              }}
              leftLabel={formatDockHistoryLabel(activeScen)}
              rightLabel="Before (T0)"
            />
          </div>

          {timelineItems.length > 1 && (
            <button
              type="button"
              data-testid="patient-next-scenario"
              aria-label="Next visit or treatment plan"
              onClick={() => stepScenario(1)}
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full chairside-hud-glass text-slate-800 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-300 hover:border-sky-400/60 items-center justify-center transition-all active:scale-95"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Plain-Language Chairside Goal Cards (Jargon-Free Patient Summary) */}
        {showPatientGoals &&
          visitCtx?.patientGoalCards &&
          visitCtx.patientGoalCards.length > 0 && (
            <div
              data-testid="chairside-goal-cards"
              className={`absolute ${
                splitActive ? 'bottom-[118px] sm:bottom-[124px]' : 'bottom-[68px] sm:bottom-[74px]'
              } left-1/2 -translate-x-1/2 z-30 w-[min(760px,calc(100vw-24px))] grid grid-cols-1 sm:grid-cols-3 gap-2 pointer-events-auto`}
            >
              {visitCtx.patientGoalCards.slice(0, 3).map((goal) => (
                <div
                  key={goal.id}
                  className="px-3 py-2 rounded-xl chairside-ribbon-glass border border-slate-200/80 dark:border-white/[0.12] flex flex-col gap-0.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        goal.tone === 'emerald'
                          ? 'bg-emerald-500'
                          : goal.tone === 'amber'
                          ? 'bg-amber-500'
                          : 'bg-sky-500'
                      }`}
                    />
                    <span className="truncate">{goal.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug line-clamp-2">
                    {goal.subtitle}
                  </p>
                </div>
              ))}
            </div>
          )}

        {/* Smooth Before <-> After Scrub Slider when Reveal Split is Active */}
        {splitActive && (
          <div
            data-testid="patient-reveal-scrubber"
            className="absolute bottom-[68px] sm:bottom-[72px] left-1/2 -translate-x-1/2 z-30 w-[min(460px,calc(100vw-24px))] px-3.5 py-2 rounded-2xl chairside-ribbon-glass flex items-center gap-3 animate-hud-rise"
          >
            <span className="text-[12px] font-semibold text-sky-700 dark:text-sky-300 whitespace-nowrap">
              Proposed
            </span>
            <input
              type="range"
              aria-label="Before and After smooth reveal slider"
              min={4}
              max={96}
              value={splitPercent}
              onChange={(e) => {
                setPatientAutoReveal(false);
                onSplitPercentChange(Number(e.target.value));
              }}
              className="flex-1 accent-sky-600 dark:accent-sky-400 cursor-ew-resize h-2"
            />
            <span className="text-[12px] font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
              Before
            </span>
          </div>
        )}

        {/* Subtle Non-Intrusive Simulation Disclaimer */}
        <div
          data-testid="chairside-show-disclaimer"
          className="pointer-events-none absolute top-12 left-1/2 -translate-x-1/2 z-20 px-2.5 py-0.5 rounded-md bg-slate-950/65 text-[10px] text-slate-300/90 whitespace-nowrap max-w-[calc(100vw-24px)] truncate"
        >
          {MANDATORY_SIMULATION_DISCLAIMER}
        </div>

        <div
          data-testid="patient-consult-bar"
          className="absolute bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-16px)] flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl chairside-hud-glass overflow-x-auto no-scrollbar"
        >
          {/* Saved Scenarios / Visits Selector (Clean Dropdown for Comparison) */}
          {timelineItems.length > 1 ? (
            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span className="hidden sm:inline text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap pl-1">
                Scenario:
              </span>
              <select
                data-testid="patient-scenario-select"
                aria-label="Compare saved treatment scenarios and visits"
                value={activeScenarioId}
                onChange={(e) => {
                  setPatientAutoReveal(false);
                  onPeekBeforeChange(false);
                  onSelectScenario(e.target.value);
                }}
                className="min-h-[40px] max-w-[230px] pl-3 pr-7 rounded-xl text-[13px] font-semibold bg-sky-600 text-white border border-sky-600 dark:bg-sky-400 dark:text-slate-950 dark:border-sky-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-400/60"
              >
                {timelineItems.map((sc, idx) => (
                  <option
                    key={sc.id}
                    value={sc.id}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {idx + 1}/{timelineItems.length} · {formatDockHistoryLabel(sc)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            timelineItems.map((sc) => (
              <span
                key={sc.id}
                data-testid="patient-scenario-single-chip"
                className="min-h-[40px] px-3 rounded-xl text-[13px] font-semibold inline-flex items-center whitespace-nowrap shrink-0 bg-sky-600 text-white border border-sky-600 dark:bg-sky-400 dark:text-slate-950 dark:border-sky-200"
              >
                {formatDockHistoryLabel(sc)}
              </span>
            ))
          )}

          <div className="w-px h-6 bg-slate-300 dark:bg-white/[0.14] shrink-0 mx-0.5" />

          {/* Clean 3-State Patient Compare Switcher: After | Reveal | Before */}
          <div
            role="group"
            aria-label="Before and After Compare Mode"
            className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 border border-slate-200 dark:bg-white/[0.04] dark:border-white/[0.09] shrink-0"
          >
            <button
              type="button"
              data-testid="patient-mode-after-btn"
              onClick={() => setPatientCompareMode('after')}
              className={`min-h-[36px] px-2.5 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors ${
                patientCompareMode === 'after'
                  ? 'bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              After
            </button>
            <button
              type="button"
              data-testid="patient-mode-reveal-btn"
              onClick={() => setPatientCompareMode('reveal')}
              className={`min-h-[36px] px-2.5 rounded-lg text-[13px] font-semibold flex items-center gap-1 whitespace-nowrap transition-colors ${
                patientCompareMode === 'reveal'
                  ? 'bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <SplitSquareHorizontal className="w-3.5 h-3.5" />
              <span>Reveal</span>
            </button>
            <button
              type="button"
              data-testid="patient-mode-before-btn"
              onClick={() => setPatientCompareMode('before')}
              className={`min-h-[36px] px-2.5 rounded-lg text-[13px] font-semibold flex items-center gap-1 whitespace-nowrap transition-colors ${
                patientCompareMode === 'before'
                  ? 'bg-amber-500 text-white dark:bg-amber-400 dark:text-slate-950'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Before</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="patient-auto-compare-btn"
            onClick={() => setPatientAutoReveal((v) => !v)}
            title="Smoothly sweep the Before and After reveal curtain across the image"
            className={`min-h-[40px] px-3 rounded-xl text-[13px] font-semibold flex items-center gap-1.5 border whitespace-nowrap shrink-0 transition-all active:scale-[0.97] ${
              patientAutoReveal
                ? 'bg-sky-50 border-sky-400 text-sky-800 dark:bg-sky-400/22 dark:border-sky-400/80 dark:text-sky-200'
                : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200 dark:bg-white/[0.04] dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.1]'
            }`}
          >
            {patientAutoReveal ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>{patientAutoReveal ? 'Pause Sweep' : 'Auto Reveal'}</span>
          </button>

          {patientBarControls && (
            <>
              <div className="w-px h-6 bg-slate-300 dark:bg-white/[0.14] shrink-0 mx-0.5" />
              {patientBarControls}
            </>
          )}

          {visitCtx?.patientGoalCards && visitCtx.patientGoalCards.length > 0 && (
            <button
              type="button"
              data-testid="patient-toggle-goals-btn"
              onClick={() => setShowPatientGoals((v) => !v)}
              className={`min-h-[40px] px-3 rounded-xl text-[13px] font-semibold border whitespace-nowrap shrink-0 transition-all ${
                showPatientGoals
                  ? 'bg-sky-50 border-sky-400 text-sky-800 dark:bg-sky-400/20 dark:border-sky-400/60 dark:text-sky-200'
                  : 'bg-slate-100 border-slate-200 text-slate-700 dark:bg-white/[0.04] dark:border-white/[0.1] dark:text-slate-300'
              }`}
            >
              {showPatientGoals ? 'Hide Goals' : 'Show Goals'}
            </button>
          )}

          {onExportGif && (
            <button
              type="button"
              data-testid="patient-export-gif-btn"
              disabled={exportingGifPct !== null}
              onClick={onExportGif}
              title="Preview and export Before-to-After looping GIF"
              className="min-h-[40px] px-3 rounded-xl text-[13px] font-semibold flex items-center gap-1.5 border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-400/45 dark:bg-emerald-400/14 dark:text-emerald-200 dark:hover:bg-emerald-400/24 whitespace-nowrap shrink-0 transition-all active:scale-[0.97]"
            >
              <Film className="w-3.5 h-3.5" />
              <span>
                {exportingGifPct !== null
                  ? `GIF ${exportingGifPct}%`
                  : 'Export GIF'}
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="exit-patient-mode-btn"
            onClick={() => {
              setPatientAutoReveal(false);
              onPeekBeforeChange(false);
              onTogglePatientMode();
            }}
            className="min-h-[40px] px-3 rounded-xl text-[13px] font-bold bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950 hover:brightness-105 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.97]"
          >
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Doctor View</span>
          </button>
        </div>

        {patientFloatingPanel && (
          <div className="absolute bottom-[74px] left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-6 z-40 animate-hud-rise">
            {patientFloatingPanel}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // UNIFIED HIGH-CONTRAST CHAIRSIDE HUD (Tablet · Desktop · Mobile)
  // Full-Bleed Canvas + Floating Top Command Ribbon + Docked Glass Drawers
  // + One-Handed Floating Chairside Toolbar
  // =========================================================================
  const anchors = resolveHudErgonomicAnchors(handedness, formFactor);
  const { primary: primaryTools, overflow: overflowTools } = partitionHudTools(
    visibleTools,
    formFactor
  );
  const isMobile = formFactor === 'mobile';
  const isTablet = formFactor === 'tablet';
  const drawerOpen = !hudState.zenCollapsed && hudState.panel !== 'none';

  const dockJustifyClass =
    anchors.dockJustify === 'start'
      ? 'justify-start pl-3 pr-3'
      : anchors.dockJustify === 'end'
      ? 'justify-end pl-3 pr-3'
      : 'justify-center px-2 sm:px-3';

  const showEdgeZoomRail = shouldShowEdgeZoomRail(formFactor);
  const isZoomed = Math.abs(zoom - 1) > 0.03;

  const drawerAnchorClass = isMobile
    ? 'inset-x-0 bottom-[60px] rounded-t-3xl rounded-b-none border-b-0'
    : anchors.drawerAnchor === 'left'
    ? 'left-3 bottom-[64px] w-[364px] max-w-[calc(100vw-24px)] rounded-2xl'
    : 'right-3 bottom-[64px] w-[364px] max-w-[calc(100vw-24px)] rounded-2xl';

  const zoomRailPosClass = isMobile
    ? 'right-2 top-1/2 -translate-y-1/2'
    : anchors.zoomRailSide === 'left'
    ? 'left-3 top-1/2 -translate-y-1/2'
    : 'right-3 top-1/2 -translate-y-1/2';

  const getToolActiveStyles = (accent?: 'sky' | 'amber' | 'emerald' | 'violet') => {
    if (accent === 'amber') {
      return 'bg-amber-500 text-white border-amber-500 dark:bg-gradient-to-b dark:from-amber-300 dark:to-amber-400 dark:text-slate-950 dark:border-amber-200 shadow-sm';
    }
    if (accent === 'emerald') {
      return 'bg-emerald-600 text-white border-emerald-600 dark:bg-gradient-to-b dark:from-emerald-300 dark:to-emerald-400 dark:text-slate-950 dark:border-emerald-200 shadow-sm';
    }
    if (accent === 'violet') {
      return 'bg-violet-600 text-white border-violet-600 dark:bg-gradient-to-b dark:from-violet-300 dark:to-violet-400 dark:text-slate-950 dark:border-violet-200 shadow-sm';
    }
    return 'bg-sky-600 text-white border-sky-600 dark:bg-gradient-to-b dark:from-sky-300 dark:to-sky-400 dark:text-slate-950 dark:border-sky-200 shadow-sm';
  };

  const getToolRestingIconStyles = (accent?: 'sky' | 'amber' | 'emerald' | 'violet') => {
    if (accent === 'amber') return 'text-amber-600 dark:text-amber-300/90';
    if (accent === 'emerald') return 'text-emerald-600 dark:text-emerald-300/90';
    if (accent === 'violet') return 'text-violet-600 dark:text-violet-300/90';
    return 'text-sky-600 dark:text-sky-300/90';
  };

  const getSectionActiveStyles = (accent?: DrawerSectionItem['accent']) => {
    if (accent === 'violet') {
      return 'bg-violet-600 text-white border-violet-600 dark:bg-gradient-to-b dark:from-violet-300 dark:to-violet-400 dark:text-slate-950 dark:border-violet-200 shadow-sm';
    }
    if (accent === 'emerald') {
      return 'bg-emerald-600 text-white border-emerald-600 dark:bg-gradient-to-b dark:from-emerald-300 dark:to-emerald-400 dark:text-slate-950 dark:border-emerald-200 shadow-sm';
    }
    if (accent === 'amber') {
      return 'bg-amber-500 text-white border-amber-500 dark:bg-gradient-to-b dark:from-amber-300 dark:to-amber-400 dark:text-slate-950 dark:border-amber-200 shadow-sm';
    }
    return 'bg-sky-600 text-white border-sky-600 dark:bg-gradient-to-b dark:from-sky-300 dark:to-sky-400 dark:text-slate-950 dark:border-sky-200 shadow-sm';
  };

  const getSectionRestingStyles = (_accent?: DrawerSectionItem['accent']) => {
    return 'bg-slate-100/90 border-slate-200 text-slate-700 hover:text-slate-950 hover:bg-slate-200/80 dark:bg-transparent dark:border-white/[0.08] dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/[0.08] dark:hover:border-white/[0.18]';
  };

  const getSectionIconColor = (accent?: DrawerSectionItem['accent']) => {
    if (accent === 'violet') return 'text-violet-600 dark:text-violet-300';
    if (accent === 'emerald') return 'text-emerald-600 dark:text-emerald-300';
    if (accent === 'amber') return 'text-amber-600 dark:text-amber-300';
    return 'text-sky-600 dark:text-sky-300';
  };

  const getStudioActiveStyles = (accent: 'sky' | 'emerald' | 'amber' | 'cyan') => {
    if (accent === 'amber') {
      return 'bg-amber-50 text-amber-800 border-amber-400 dark:bg-amber-400/20 dark:text-amber-200 dark:border-amber-400/65';
    }
    if (accent === 'emerald') {
      return 'bg-emerald-50 text-emerald-800 border-emerald-400 dark:bg-emerald-400/20 dark:text-emerald-200 dark:border-emerald-400/65';
    }
    if (accent === 'cyan') {
      return 'bg-cyan-50 text-cyan-800 border-cyan-400 dark:bg-cyan-400/20 dark:text-cyan-200 dark:border-cyan-400/65';
    }
    return 'bg-sky-50 text-sky-800 border-sky-400 dark:bg-sky-400/20 dark:text-sky-200 dark:border-sky-400/65';
  };

  const hasGuidedSteps = Boolean(guidedSteps && guidedSteps.length > 0);
  const showTopCommandRibbon = resolveStageTopRibbonVisible({
    isGuided,
    hasGuidedSteps,
    guidedRibbonExpanded,
    proRibbonCollapsed,
  });
  const hasTopRibbonOrSubBar = showTopCommandRibbon || Boolean(stageSubBar) || (!isGuided && proRibbonCollapsed);

  return (
    <div
      data-testid="chairside-studio-stage"
      data-drawer-anchor={anchors.drawerAnchor}
      data-zoom-rail-side={anchors.zoomRailSide}
      className="flex-1 relative flex flex-col min-h-0 overflow-hidden studio-stage-bg text-slate-900 dark:text-slate-100"
    >
      {/* 0. GUIDED MODE STEP BAR + SINGLE-LINE "NEXT STEP" HELPER + COLLAPSIBLE CONTROLS TOGGLE */}
      {isGuided && !patientMode && hasGuidedSteps && guidedSteps && (
        <GuidedStepBar
          steps={guidedSteps}
          nextStepHelper={nextStepHelper || ''}
          onSelectStep={onSelectGuidedStep}
          hasCollapsibleRibbon={Boolean(stageTopBar)}
          ribbonExpanded={guidedRibbonExpanded}
          onToggleRibbon={() => setGuidedRibbonExpanded((v) => !v)}
        />
      )}

      {/* 1. COLLAPSIBLE TOP STAGE COMMAND RIBBON & SLIM SINGLE-LINE SUB-BAR */}
      {hasTopRibbonOrSubBar && (
        <div
          data-testid="chairside-top-ribbon"
          className="shrink-0 z-25 w-full px-1.5 sm:px-3 pt-1.5 pb-1 flex flex-col items-center gap-1"
        >
          {showTopCommandRibbon ? (
            <div
              data-testid="chairside-top-ribbon-bar"
              className="w-full max-w-[1380px] min-h-[38px] px-2 sm:px-2.5 py-1 rounded-xl chairside-ribbon-glass flex items-center justify-between gap-1.5"
            >
              {/* Left: Studio-Specific View / Step / Upload Actions */}
              <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto no-scrollbar pr-2 sm:pr-0 [mask-image:linear-gradient(to_right,black_calc(100%-16px),transparent)] sm:[mask-image:none]">
                {stageTopBar}
              </div>

              {/* Right: Quiet Unboxed Tabular Telemetry + High-Contrast Before / Split + Collapse */}
              <div className="flex items-center gap-1 shrink-0">
                {stageTelemetry && (
                  <div
                    className={`${
                      textScale === 'large' ? 'hidden 2xl:flex' : 'hidden xl:flex'
                    } items-center gap-2 text-[11.5px] text-slate-600 dark:text-slate-300 pr-2 border-r border-slate-200 dark:border-white/[0.12] font-mono tabular-nums whitespace-nowrap`}
                  >
                    {stageTelemetry}
                  </div>
                )}

                <ClinicalTooltip
                  placement="bottom"
                  accent="amber"
                  label="Hold to Peek Before"
                  shortcut="B"
                  hint="Press and hold to compare against the original baseline"
                >
                  <button
                    type="button"
                    onPointerDown={() => onPeekBeforeChange(true)}
                    onPointerUp={() => onPeekBeforeChange(false)}
                    onPointerLeave={() => onPeekBeforeChange(false)}
                    onPointerCancel={() => onPeekBeforeChange(false)}
                    aria-label="Hold to Peek Before"
                    className={`h-7 min-w-[28px] px-2 rounded-lg text-[11.5px] font-semibold border flex items-center justify-center gap-1 whitespace-nowrap transition-all active:scale-[0.96] cursor-pointer ${
                      peekingBefore
                        ? 'bg-amber-500 text-white border-amber-500 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-200 shadow-xs'
                        : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200 dark:bg-white/[0.06] dark:border-white/[0.14] dark:text-slate-100 dark:hover:bg-white/[0.12]'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Before</span>
                  </button>
                </ClinicalTooltip>

                <ClinicalTooltip
                  placement="bottom"
                  label="Split Compare Curtain"
                  hint="Toggle draggable Before / After divider across the stage"
                >
                  <button
                    type="button"
                    onClick={onToggleSplit}
                    aria-label="Toggle Split Compare"
                    className={`h-7 min-w-[28px] px-2 rounded-lg text-[11.5px] font-semibold border flex items-center justify-center gap-1 whitespace-nowrap transition-all active:scale-[0.96] cursor-pointer ${
                      splitActive
                        ? 'bg-sky-600 text-white border-sky-600 dark:bg-sky-400 dark:text-slate-950 dark:border-sky-200 shadow-xs'
                        : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200 dark:bg-white/[0.06] dark:border-white/[0.14] dark:text-slate-100 dark:hover:bg-white/[0.12]'
                    }`}
                  >
                    <SplitSquareHorizontal className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Split</span>
                  </button>
                </ClinicalTooltip>

                {!isGuided && (
                  <ClinicalTooltip
                    placement="bottom"
                    label="Collapse Top Ribbon"
                    hint="Tuck ribbon away for maximum vertical clinical canvas"
                  >
                    <button
                      type="button"
                      data-testid="pro-ribbon-toggle-btn"
                      aria-label="Collapse Top Command Ribbon"
                      onClick={() => setProRibbonCollapsed(true)}
                      className="h-7 w-7 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/[0.1] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                  </ClinicalTooltip>
                )}
              </div>
            </div>
          ) : (
            !isGuided && (
              <div className="w-full max-w-[1380px] flex justify-end">
                <button
                  type="button"
                  data-testid="pro-ribbon-expand-btn"
                  onClick={() => setProRibbonCollapsed(false)}
                  className="h-6 px-2.5 rounded-lg chairside-ribbon-glass text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                  <span>Show Controls</span>
                  <ChevronDown className="w-3 h-3" />
                </button>
              </div>
            )
          )}

          {/* Optional Slim Single-Line Contextual Sub-Bar (Landmark Row, Overlay Controls, Batch Mark FDI) */}
          {stageSubBar && (
            <div
              data-testid="chairside-stage-subbar"
              className="max-w-[1380px] w-full sm:w-auto px-2.5 py-1 rounded-xl chairside-ribbon-glass overflow-x-auto no-scrollbar"
            >
              {stageSubBar}
            </div>
          )}
        </div>
      )}

      {/* 2. FULL-BLEED CLINICAL PHOTO / RADIOGRAPH STAGE */}
      <div
        className={`flex-1 relative min-h-0 flex items-center justify-center overflow-hidden ${
          isMobile ? 'pt-1 pb-[68px] px-1.5' : 'pt-1 pb-[70px] px-3'
        }`}
      >
        <div className="relative inline-flex items-center justify-center max-w-full max-h-full overflow-hidden rounded-xl">
          {children}
          <SplitCurtainOverlay
            active={splitActive}
            percent={splitPercent}
            onChange={onSplitPercentChange}
          />
        </div>

        {/* Optional Floating Studio Panel (anchored cleanly inside the stage below active top chrome) */}
        {stageOverlay}
      </div>

      {/* 3. OPPOSITE-SIDE TRANSLUCENT ZOOM + 360° PAN CONTROL NODE (Tablet & Desktop Only) */}
      {showEdgeZoomRail ? (
        <EdgeZoomPanRail
          zoom={zoom}
          onSetZoom={handleEdgeSetZoom}
          onPanDelta={onPanDelta}
          onZoomIn={onZoomIn}
          onZoomOut={onZoomOut}
          onFitScreen={onFitScreen}
          isPanActive={activeTool === 'pan'}
          onTogglePan={handleToggleQuickPan}
          positionClass={zoomRailPosClass}
          side={anchors.zoomRailSide}
          compact={isTablet}
        />
      ) : (
        isZoomed &&
        !drawerOpen && (
          <button
            type="button"
            data-testid="mobile-fit-zoom-chip"
            onClick={onFitScreen}
            aria-label="Reset zoom to fit screen"
            className="absolute right-2 bottom-[74px] z-25 h-8 px-2.5 rounded-full chairside-hud-glass text-[12px] font-mono font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1 active:scale-95 transition-transform"
          >
            <Maximize2 className="w-3 h-3" />
            <span>{Math.round(zoom * 100)}% · Fit</span>
          </button>
        )
      )}

      {/* 4. DOCKED FLOATING CLINICAL INSPECTOR DRAWER */}
      {drawerOpen && (
        <aside
          data-testid="chairside-drawer"
          data-drawer-mode={hudState.panel}
          aria-label={
            hudState.panel === 'scenarios'
              ? 'Saved Visits and Treatment Plans'
              : resolvedSection?.title || 'Clinical Controls Drawer'
          }
          style={
            drawerDragY > 0
              ? { transform: `translate3d(0, ${drawerDragY}px, 0)` }
              : undefined
          }
          className={`absolute ${drawerAnchorClass} z-40 chairside-drawer-glass flex flex-col overflow-hidden animate-hud-rise text-slate-900 dark:text-slate-100 ${
            isMobile ? 'max-h-[56dvh]' : 'max-h-[58vh]'
          }`}
        >
          {/* Interactive Thumb Swipe-Down Header */}
          <div
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drawerDragStartYRef.current = e.clientY;
            }}
            onPointerMove={(e) => {
              if (drawerDragStartYRef.current === null) return;
              const dy = e.clientY - drawerDragStartYRef.current;
              if (dy > 0) setDrawerDragY(Math.min(180, dy));
            }}
            onPointerUp={() => {
              if (drawerDragY > 48) {
                handleCloseDrawer();
              }
              drawerDragStartYRef.current = null;
              setDrawerDragY(0);
            }}
            onPointerCancel={() => {
              drawerDragStartYRef.current = null;
              setDrawerDragY(0);
            }}
            className="pt-1.5 pb-2 px-3 border-b border-slate-200 dark:border-white/[0.11] shrink-0 touch-none cursor-ns-resize"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/30 mx-auto mb-2" />

            <div className="flex items-center justify-between gap-1.5">
              {hudState.panel === 'inspector' ? (
                <div className="flex-1 min-w-0 grid grid-flow-col auto-cols-fr gap-1">
                  {visibleSections.map((sec) => {
                    const active = sec.id === resolvedSection?.id;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        data-testid={`inspector-tab-${sec.id}`}
                        onClick={() => {
                          onSelectSection(sec.id);
                          setHudState((prev) => ({
                            ...prev,
                            panel: 'inspector',
                            sectionId: sec.id,
                          }));
                        }}
                        className={`min-h-[36px] px-2 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap border transition-all cursor-pointer ${
                          active
                            ? getSectionActiveStyles(sec.accent)
                            : getSectionRestingStyles(sec.accent)
                        }`}
                      >
                        <span className="truncate">{sec.label}</span>
                      </button>
                    );
                  })}
                  {isMobile && (
                    <button
                      type="button"
                      onClick={() =>
                        setHudState((prev) => ({
                          ...prev,
                          panel: 'scenarios',
                        }))
                      }
                      className="min-h-[36px] px-2 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 dark:bg-white/[0.04] dark:border-white/[0.08] dark:text-slate-200 dark:hover:bg-white/[0.1]"
                    >
                      <span>Visits</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarClock className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" />
                  <span className="text-[13px] font-bold text-slate-900 dark:text-white truncate">
                    Visit History &amp; Treatment Plans
                  </span>
                </div>
              )}

              <button
                type="button"
                data-testid="chairside-drawer-close"
                onClick={handleCloseDrawer}
                aria-label="Close Drawer"
                className="min-w-[36px] min-h-[36px] rounded-xl bg-slate-100 border border-slate-200 text-slate-700 hover:text-slate-950 hover:bg-slate-200 dark:bg-white/[0.06] dark:border-white/[0.1] dark:text-slate-200 dark:hover:text-white dark:hover:bg-white/[0.14] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Drawer Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
            {hudState.panel === 'inspector' && (
              <>
                {/* Overflow tools & quick actions (in Guided Mode or compact screens, quickActions are accessible right here) */}
                {(overflowTools.length > 0 || quickActions.length > 0) && (
                  <div
                    className={`flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-slate-200 dark:border-white/[0.1] ${
                      !isGuided && overflowTools.length === 0 ? 'xl:hidden' : ''
                    }`}
                  >
                    {overflowTools.map((t) => {
                      const isActive = activeTool === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            onSelectTool(t.id);
                            if (isMobile) handleCloseDrawer();
                          }}
                          className={`min-h-[38px] px-2.5 rounded-xl text-[12.5px] font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
                            isActive
                              ? getToolActiveStyles(t.accent)
                              : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200 dark:bg-white/[0.05] dark:border-white/[0.1] dark:text-slate-100 dark:hover:bg-white/[0.12]'
                          }`}
                        >
                          {t.icon}
                          <span>{t.shortLabel}</span>
                        </button>
                      );
                    })}
                    {quickActions.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => {
                          act.onClick();
                          if (isMobile) handleCloseDrawer();
                        }}
                        className={`${!isGuided ? 'xl:hidden' : ''} min-h-[38px] px-2.5 rounded-xl text-[12.5px] font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                          act.accent === 'emerald'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-500/20 dark:border-emerald-400/45 dark:text-emerald-200'
                            : act.active
                            ? 'bg-sky-50 border-sky-400 text-sky-800 dark:bg-sky-400/18 dark:border-sky-400/60 dark:text-sky-200'
                            : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200 dark:bg-white/[0.05] dark:border-white/[0.1] dark:text-slate-100'
                        }`}
                      >
                        {act.icon}
                        <span>{act.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {resolvedSection?.content}
              </>
            )}

            {hudState.panel === 'scenarios' && (
              <div className="flex flex-col gap-3">
                {onSelectStudioMode && (
                  <div className="sm:hidden">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Clinical Studio
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {STUDIO_NAV_ITEMS.map((item) => {
                        const active = activeStudioMode === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              onSelectStudioMode(item.id);
                              handleCloseDrawer();
                            }}
                            className={`min-h-[38px] px-2 rounded-xl text-[12.5px] font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                              active
                                ? getStudioActiveStyles(item.accent)
                                : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200 dark:bg-white/[0.04] dark:border-white/[0.09] dark:text-slate-200 dark:hover:bg-white/[0.1]'
                            }`}
                          >
                            {item.icon}
                            <span>{item.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <VisitHistoryPanel
                  items={timelineItems}
                  activeId={activeScenarioId}
                  onSelect={(id) => onSelectScenario(id)}
                  onSaveNew={(input) => {
                    if (visitCtx?.onSaveVisitEntry) {
                      visitCtx.onSaveVisitEntry(input);
                    } else {
                      onSaveScenario(input.name);
                    }
                  }}
                  onUpdateEntry={visitCtx?.onUpdateVisitEntry}
                  onDeleteEntry={visitCtx?.onDeleteVisitEntry}
                  cloudCaseLabel={visitCtx?.cloudCaseLabel ?? null}
                  onOpenCloudPortal={visitCtx?.onOpenCloudPortal}
                  onSyncCloud={visitCtx?.onSyncCloud}
                  savingCloud={visitCtx?.savingCloud ?? false}
                  autoSaveEnabled={visitCtx?.autoSaveEnabled ?? true}
                  onToggleAutoSave={visitCtx?.onToggleAutoSave}
                  lastCloudSavedAt={visitCtx?.lastCloudSavedAt ?? null}
                  hasUnsavedChanges={visitCtx?.hasUnsavedChanges ?? false}
                  splitActive={splitActive}
                  onToggleSplit={onToggleSplit}
                  zoom={zoom}
                  onFitScreen={onFitScreen}
                  inputMode={inputMode}
                  stylusDetected={stylusDetected}
                  onToggleInputMode={onToggleInputMode}
                  handedness={handedness}
                  onToggleHandedness={onToggleHandedness}
                  hasShortcuts={shortcutsHelp.length > 0}
                  onOpenShortcuts={() => {
                    handleCloseDrawer();
                    setShowShortcuts(true);
                  }}
                  onLaunchPatientMode={() => {
                    handleCloseDrawer();
                    onTogglePatientMode();
                  }}
                />
              </div>
            )}
          </div>
        </aside>
      )}

      {/* 5. UNIFIED HIGH-CONTRAST CHAIRSIDE HUD TOOLBAR */}
      <div
        className={
          isMobile
            ? 'pointer-events-auto absolute bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#070b15]/95 backdrop-blur-xl border-t border-slate-200 dark:border-white/[0.12] px-2 pt-1.5 pb-safe flex items-center justify-center'
            : `pointer-events-none absolute bottom-2.5 inset-x-0 z-30 flex items-center ${dockJustifyClass}`
        }
      >
        {hudState.zenCollapsed && !isMobile ? (
          <div
            data-testid="hud-zen-capsule"
            className="pointer-events-auto flex items-center gap-2 px-2.5 py-1 rounded-xl chairside-hud-glass animate-hud-rise"
          >
            {activeToolObj && (
              <span className="flex items-center gap-1.5 text-[12px] font-semibold text-sky-700 dark:text-sky-300 px-1">
                {activeToolObj.icon}
                <span>{activeToolObj.shortLabel}</span>
              </span>
            )}
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
              ·
            </span>
            <span className="text-[12px] font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
              {activeScenarioName}
            </span>
            <ClinicalTooltip
              placement="top"
              label="Expand Toolbar"
              hint="Restore full clinical dock and tool controls"
            >
              <button
                type="button"
                data-testid="hud-zen-expand"
                onClick={handleToggleZen}
                aria-label="Expand Chairside HUD"
                className="min-h-[34px] px-2.5 rounded-lg bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 text-[12px] font-bold flex items-center gap-1 hover:brightness-105 active:scale-[0.96] transition-all cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Tools</span>
              </button>
            </ClinicalTooltip>
          </div>
        ) : (
          <nav
            data-testid="chairside-hud-dock"
            aria-label="Unified Chairside HUD Toolbar"
            className={
              isMobile
                ? 'w-full flex items-center justify-between gap-1'
                : 'pointer-events-auto max-w-full flex items-center gap-1.5 p-1 rounded-2xl chairside-hud-glass overflow-x-auto no-scrollbar'
            }
          >
            {/* ZONE 1: Primary Active Clinical Tools with Crisp Readable Labels */}
            <div
              className={
                isMobile
                  ? 'flex-1 min-w-0 grid grid-flow-col auto-cols-fr gap-1'
                  : 'flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/[0.07] shrink-0'
              }
            >
              {primaryTools.map((t) => {
                const isActive = activeTool === t.id;
                return (
                  <ClinicalTooltip
                    key={t.id}
                    placement="top"
                    accent={t.accent ?? 'sky'}
                    rawTitle={t.title}
                    label={t.hint ? t.label : undefined}
                    shortcut={t.shortcut}
                    hint={t.hint}
                  >
                    <button
                      type="button"
                      data-testid={`hud-tool-${t.id}`}
                      onClick={() => onSelectTool(t.id)}
                      aria-label={t.label}
                      aria-pressed={isActive}
                      className={`relative ${
                        isMobile
                          ? 'min-h-[44px] px-1.5 min-w-0'
                          : isTablet
                          ? 'min-w-[48px] min-h-[38px] px-2 shrink-0'
                          : 'min-w-[52px] min-h-[38px] px-2 shrink-0'
                      } rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-all active:scale-[0.95] cursor-pointer ${
                        isActive
                          ? getToolActiveStyles(t.accent)
                          : 'border-transparent text-slate-700 hover:text-slate-950 hover:bg-white dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      <span className={isActive ? 'text-white dark:text-slate-950' : getToolRestingIconStyles(t.accent)}>
                        {t.icon}
                      </span>
                      <span className="text-[10.5px] font-semibold leading-none tracking-tight truncate max-w-full">
                        {t.shortLabel}
                      </span>
                    </button>
                  </ClinicalTooltip>
                );
              })}
            </div>

            {/* Quick Contextual Actions (Pro Mode wide desktop inline; Guided Mode & compact inside More Tools Drawer) */}
            {!isGuided && quickActions.length > 0 && (
              <>
                <div className="hidden xl:block w-px h-6 bg-slate-200 dark:bg-white/[0.12] shrink-0" />
                <div className="hidden xl:flex items-center gap-1 shrink-0">
                  {quickActions.map((act) => (
                    <ClinicalTooltip
                      key={act.id}
                      placement="top"
                      accent={act.accent ?? 'sky'}
                      rawTitle={act.title}
                      label={act.hint ? act.label : undefined}
                      shortcut={act.shortcut}
                      hint={act.hint}
                    >
                      <button
                        type="button"
                        data-testid={act.testId}
                        onClick={act.onClick}
                        aria-label={act.label}
                        aria-pressed={act.active}
                        className={`min-w-[36px] min-h-[38px] ${
                          act.showLabel ? 'px-2.5 gap-1.5' : 'px-2'
                        } rounded-xl border flex items-center justify-center whitespace-nowrap transition-all active:scale-[0.95] shrink-0 cursor-pointer ${
                          act.active
                            ? act.accent === 'violet'
                              ? 'bg-violet-600 text-white border-violet-600 dark:bg-violet-400 dark:text-slate-950 dark:border-violet-200 shadow-sm'
                              : act.accent === 'amber'
                              ? 'bg-amber-500 text-white border-amber-500 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-200'
                              : act.accent === 'emerald'
                              ? 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-400 dark:text-slate-950 dark:border-emerald-200'
                              : 'bg-sky-50 border-sky-400 text-sky-800 dark:bg-sky-400/20 dark:border-sky-400/60 dark:text-sky-200'
                            : 'bg-slate-100/80 border-slate-200 text-slate-700 hover:text-slate-950 hover:bg-slate-200 dark:bg-transparent dark:border-white/[0.08] dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        <span
                          className={
                            act.active && (act.accent === 'violet' || act.accent === 'amber' || act.accent === 'emerald')
                              ? 'text-white dark:text-slate-950'
                              : act.accent === 'violet'
                              ? 'text-violet-600 dark:text-violet-300'
                              : act.accent === 'amber'
                              ? 'text-amber-600 dark:text-amber-300'
                              : act.accent === 'emerald'
                              ? 'text-emerald-600 dark:text-emerald-300'
                              : act.active
                              ? 'text-sky-700 dark:text-sky-200'
                              : ''
                          }
                        >
                          {act.icon}
                        </span>
                        {act.showLabel && (
                          <span className="text-[12px] font-semibold">
                            {act.label}
                          </span>
                        )}
                      </button>
                    </ClinicalTooltip>
                  ))}
                </div>
              </>
            )}

            {/* ZONE 2: Undo / Redo */}
            <div className="hidden sm:block w-px h-5 bg-slate-200 dark:bg-white/[0.12] shrink-0" />
            <div className="flex items-center gap-0.5 shrink-0">
              <ClinicalTooltip
                placement="top"
                label="Undo"
                shortcut="Ctrl+Z"
                hint="Step back one edit"
              >
                <button
                  type="button"
                  onClick={onUndo}
                  disabled={!canUndo}
                  aria-label="Undo"
                  className={`min-w-[36px] min-h-[40px] sm:min-h-[38px] rounded-xl flex items-center justify-center transition-colors ${
                    canUndo
                      ? 'text-slate-800 hover:bg-slate-200/80 dark:text-slate-100 dark:hover:bg-white/[0.1] active:scale-[0.95] cursor-pointer'
                      : 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                  }`}
                >
                  <Undo2 className="w-4 h-4" />
                </button>
              </ClinicalTooltip>
              <ClinicalTooltip
                placement="top"
                label="Redo"
                shortcut="Ctrl+Shift+Z"
                hint="Re-apply undone edit"
              >
                <button
                  type="button"
                  onClick={onRedo}
                  disabled={!canRedo}
                  aria-label="Redo"
                  className={`hidden lg:flex min-w-[36px] min-h-[38px] rounded-xl items-center justify-center transition-colors ${
                    canRedo
                      ? 'text-slate-800 hover:bg-slate-200/80 dark:text-slate-100 dark:hover:bg-white/[0.1] active:scale-[0.95] cursor-pointer'
                      : 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                  }`}
                >
                  <Redo2 className="w-4 h-4" />
                </button>
              </ClinicalTooltip>
            </div>

            {/* ZONE 3: Multi-Visit & Plan Timeline Trigger */}
            <div className="hidden sm:block w-px h-5 bg-slate-200 dark:bg-white/[0.12] shrink-0" />
            <ClinicalTooltip
              placement="top"
              label="Visit History & Plans"
              hint="Switch saved visits or treatment plans, sync cloud history & settings"
            >
              <button
                type="button"
                data-testid="hud-scenarios-trigger"
                onClick={handleToggleScenarios}
                aria-expanded={hudState.panel === 'scenarios'}
                aria-label={`Visit History and Plans: ${activeScenarioName}`}
                className={`min-h-[40px] sm:min-h-[38px] px-2.5 rounded-xl border text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.96] cursor-pointer ${
                  hudState.panel === 'scenarios'
                    ? 'bg-sky-600 text-white border-sky-600 dark:bg-sky-400 dark:text-slate-950 dark:border-sky-200 shadow-sm'
                    : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200 dark:bg-white/[0.04] dark:border-white/[0.12] dark:text-slate-100 dark:hover:bg-white/[0.1]'
                }`}
              >
                <CalendarClock
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hudState.panel === 'scenarios'
                      ? 'text-white dark:text-slate-950'
                      : 'text-sky-600 dark:text-sky-300'
                  }`}
                />
                <span className="max-w-[84px] sm:max-w-[126px] xl:max-w-[152px] truncate">
                  {activeScenarioName}
                </span>
                <span
                  className={`hidden md:inline text-[11px] font-mono tabular-nums ${
                    hudState.panel === 'scenarios'
                      ? 'text-sky-100 dark:text-slate-800'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  ({timelineItems.length})
                </span>
                <ChevronUp
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                    hudState.panel === 'scenarios' ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </ClinicalTooltip>

            {/* ZONE 4: Studio Inspector Controls — Clean single "More Tools" in Guided Mode, direct tabs in Pro Mode */}
            <div className="hidden sm:block w-px h-5 bg-slate-200 dark:bg-white/[0.12] shrink-0" />
            <div className="hidden sm:flex items-center gap-1 shrink-0">
              {isGuided ? (
                <ClinicalTooltip
                  placement="top"
                  label="More Tools & Settings"
                  hint="Open all studio controls, fine sliders, and measurements without clutter"
                >
                  <button
                    type="button"
                    data-testid="hud-more-tools-btn"
                    onClick={handleToggleInspector}
                    aria-expanded={hudState.panel === 'inspector'}
                    className={`min-h-[38px] px-2.5 rounded-xl border text-[12px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.96] cursor-pointer ${
                      hudState.panel === 'inspector'
                        ? 'bg-sky-600 text-white border-sky-600 dark:bg-sky-400 dark:text-slate-950 dark:border-sky-200 shadow-sm'
                        : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200 dark:bg-white/[0.05] dark:border-white/[0.12] dark:text-slate-100 dark:hover:bg-white/[0.1]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span>More Tools</span>
                  </button>
                </ClinicalTooltip>
              ) : (
                visibleSections.map((sec) => {
                  const isOpenHere =
                    hudState.panel === 'inspector' &&
                    resolvedSection?.id === sec.id;
                  return (
                    <ClinicalTooltip
                      key={sec.id}
                      placement="top"
                      accent={sec.accent ?? 'sky'}
                      label={sec.title}
                      hint={
                        isOpenHere
                          ? 'Click to close this clinical inspector panel'
                          : `Open ${sec.label} controls & clinical parameters`
                      }
                    >
                      <button
                        type="button"
                        data-testid={`hud-drawer-tab-${sec.id}`}
                        aria-label={`Toggle ${sec.title} Drawer`}
                        onClick={() => handleSelectSectionTab(sec.id)}
                        aria-expanded={isOpenHere}
                        className={`min-w-[38px] min-h-[38px] px-2.5 rounded-xl border text-[12px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.96] cursor-pointer ${
                          isOpenHere
                            ? getSectionActiveStyles(sec.accent)
                            : getSectionRestingStyles(sec.accent)
                        }`}
                      >
                        <span
                          className={
                            isOpenHere
                              ? 'text-white dark:text-slate-950'
                              : getSectionIconColor(sec.accent)
                          }
                        >
                          {sec.icon}
                        </span>
                        <span className="hidden lg:inline">{sec.label}</span>
                      </button>
                    </ClinicalTooltip>
                  );
                })
              )}

              {/* Quick Toggle Alias for Desktop/Tablet Controls */}
              <button
                type="button"
                data-testid="desktop-controls-toggle"
                onClick={handleToggleInspector}
                aria-label={
                  hudState.panel === 'inspector'
                    ? 'Hide Controls Drawer'
                    : 'Show Controls Drawer'
                }
                aria-expanded={hudState.panel === 'inspector'}
                className="sr-only"
              >
                Controls
              </button>
            </div>

            {/* Mobile: Compact Single Controls Drawer Trigger */}
            <button
              type="button"
              data-testid="mobile-controls-button"
              onClick={handleToggleInspector}
              aria-label="Open Controls Sheet"
              aria-expanded={hudState.panel === 'inspector'}
              className={`sm:hidden min-h-[40px] px-2.5 rounded-xl text-[12px] font-semibold flex items-center gap-1 border whitespace-nowrap shrink-0 transition-all active:scale-[0.96] ${
                hudState.panel === 'inspector'
                  ? 'bg-sky-600 text-white border-sky-600 dark:bg-sky-400 dark:text-slate-950 dark:border-sky-200'
                  : 'bg-slate-100 border-slate-300 text-slate-900 dark:bg-white/[0.06] dark:border-white/[0.14] dark:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Tools</span>
            </button>

            {/* Primary Present CTA + Minimize */}
            <div className="hidden sm:block w-px h-5 bg-slate-200 dark:bg-white/[0.12] shrink-0" />
            <div className="hidden sm:flex items-center gap-1 shrink-0">
              <ClinicalTooltip
                placement="top"
                accent="emerald"
                label="Patient View"
                shortcut="P"
                hint="Clean presentation screen with Before/After wipe & GIF export"
              >
                <button
                  type="button"
                  data-testid="hud-patient-btn"
                  onClick={onTogglePatientMode}
                  aria-label="Patient Consultation Mode"
                  className="hidden md:flex min-h-[38px] px-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-400/18 dark:border-emerald-400/50 dark:text-emerald-200 dark:hover:bg-emerald-400/28 text-[12px] font-semibold items-center justify-center gap-1.5 whitespace-nowrap transition-all active:scale-[0.96] cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Patient View</span>
                </button>
              </ClinicalTooltip>

              <ClinicalTooltip
                placement="top"
                label="Hide Toolbar"
                hint="Collapse bottom dock for an unobstructed view"
              >
                <button
                  type="button"
                  data-testid="hud-zen-collapse"
                  onClick={handleToggleZen}
                  aria-label="Minimize HUD Toolbar"
                  className="min-w-[34px] min-h-[38px] rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </ClinicalTooltip>
            </div>
          </nav>
        )}
      </div>

      {/* Keyboard Shortcuts Modal */}
      {showShortcuts && shortcutsHelp.length > 0 && (
        <div
          onClick={() => setShowShortcuts(false)}
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl chairside-drawer-glass p-4 text-slate-900 dark:text-slate-100"
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[15px] font-bold text-slate-950 dark:text-white">
                Keyboard &amp; Stylus Shortcuts
              </h2>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                aria-label="Close Shortcuts"
                className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/[0.08] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-white/[0.08] text-[13px]">
              {shortcutsHelp.map((row) => (
                <div
                  key={row.keys}
                  className="py-2 flex items-center justify-between gap-4"
                >
                  <span className="text-slate-700 dark:text-slate-200">{row.desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 dark:bg-slate-950 dark:border-white/[0.14] font-mono text-[11.5px] text-sky-700 dark:text-sky-300 whitespace-nowrap">
                    {row.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
