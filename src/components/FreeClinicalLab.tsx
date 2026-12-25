import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Move,
  Scissors,
  Ruler,
  PenTool,
  Hand,
  Upload,
  RotateCcw,
  Trash2,
  Eye,
  EyeOff,
  Link2,
  Crosshair,
  SlidersHorizontal,
  Compass,
  SplitSquareHorizontal,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Layers,
  Sparkles,
} from 'lucide-react';
import { ClinicalTooltip } from './ClinicalTooltip';
import { ClinicalEmptyCanvasOverlay } from './ClinicalEmptyCanvasOverlay';
import {
  Point2D,
  PX_PER_MM,
  prepareClosedToothPolygon,
  smoothStylusStroke,
  pointInPolygon,
} from '../utils/orthoMath';
import { CANVAS_W, CANVAS_H } from '../utils/demoCaseGenerator';
import { fillGingivaSocket } from '../utils/canvasEngines';
import {
  FreeLabWorkspaceState,
  FreeRegionData,
  FreeRegionFillMode,
  ReferencePlaneLine,
  FreehandOutline,
  FREE_REGION_PRESETS,
  REFERENCE_PLANE_PRESETS,
  composeRegionWorldTransform,
  moveRegionPivotPreservingPosition,
  wouldCreateRegionCycle,
  applyAffineToPoint,
  invertAffine,
  computeCalibrationPxPerMm,
  computeLineLengthMm,
  computeAngleBetweenLinesDeg,
} from '../utils/freeLabMath';
import {
  Handedness,
  TapRecord,
  classifyMultiTouchTap,
  isDoubleTap,
} from '../utils/tabletGestures';
import {
  DeviceFormFactor,
  InputMode,
  computeZoomTowardPoint,
  clampPanForZoom,
  reconcilePanForZoom,
  resolveStylusPolicy,
} from '../utils/deviceErgonomics';
import {
  DrawerSectionItem,
  RadialQuickMenu,
  RailToolItem,
  RailActionItem,
  RadialMenuItem,
} from './TabletChrome';
import { StudioShell, ScenarioSummary } from './StudioShell';
import { StepperSlider } from './StepperSlider';
import { resolveFreeLabGuidedSteps } from '../utils/uiPreferences';

type FreeLabTool = 'move' | 'region' | 'plane' | 'outline' | 'calibrate' | 'pan';

function clientToCanvasScreenPt(
  clientX: number,
  clientY: number,
  rect: DOMRect
): { x: number; y: number } {
  const scale = Math.min(rect.width / CANVAS_W, rect.height / CANVAS_H);
  const renderedW = CANVAS_W * scale;
  const renderedH = CANVAS_H * scale;
  const offsetX = (rect.width - renderedW) / 2;
  const offsetY = (rect.height - renderedH) / 2;
  return {
    x: (clientX - rect.left - offsetX) / Math.max(0.0001, scale),
    y: (clientY - rect.top - offsetY) / Math.max(0.0001, scale),
  };
}

function buildRegionCutoutCanvas(
  sourceCanvas: HTMLCanvasElement,
  polyWorld: Point2D[]
): { canvas: HTMLCanvasElement; minX: number; minY: number; w: number; h: number } | null {
  if (polyWorld.length < 3) return null;
  let minX = CANVAS_W;
  let minY = CANVAS_H;
  let maxX = 0;
  let maxY = 0;
  for (const p of polyWorld) {
    if (p.x < minX) minX = Math.floor(p.x);
    if (p.y < minY) minY = Math.floor(p.y);
    if (p.x > maxX) maxX = Math.ceil(p.x);
    if (p.y > maxY) maxY = Math.ceil(p.y);
  }
  minX = Math.max(0, minX - 2);
  minY = Math.max(0, minY - 2);
  maxX = Math.min(CANVAS_W - 1, maxX + 2);
  maxY = Math.min(CANVAS_H - 1, maxY + 2);
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  if (w < 8 || h < 8) return null;

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const cx = off.getContext('2d');
  if (!cx) return null;
  cx.save();
  cx.beginPath();
  polyWorld.forEach((p, idx) => {
    if (idx === 0) cx.moveTo(p.x - minX, p.y - minY);
    else cx.lineTo(p.x - minX, p.y - minY);
  });
  cx.closePath();
  cx.clip();
  cx.drawImage(sourceCanvas, minX, minY, w, h, 0, 0, w, h);
  cx.restore();
  return { canvas: off, minX, minY, w, h };
}

export function createDemoFreeLabState(): FreeLabWorkspaceState {
  // Pre-outlined Mandible (Condyle pivot), L1 Lower Incisor (linked to Mandible!), and U1 Central Incisor (mid-root CRes pivot)
  const mandiblePoly: Point2D[] = [
    { x: 342, y: 260 },
    { x: 388, y: 278 },
    { x: 416, y: 392 },
    { x: 500, y: 398 },
    { x: 504, y: 492 },
    { x: 486, y: 512 },
    { x: 364, y: 462 },
  ];
  const l1Poly: Point2D[] = [
    { x: 478, y: 444 },
    { x: 495, y: 382 },
    { x: 522, y: 386 },
    { x: 502, y: 452 },
  ];
  const u1Poly: Point2D[] = [
    { x: 486, y: 308 },
    { x: 510, y: 306 },
    { x: 534, y: 380 },
    { x: 512, y: 384 },
  ];

  const computeCenter = (pts: Point2D[]) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { ox: (minX + maxX) / 2, oy: (minY + maxY) / 2 };
  };

  const mandC = computeCenter(mandiblePoly);
  const l1C = computeCenter(l1Poly);
  const u1C = computeCenter(u1Poly);

  return {
    regions: [
      {
        id: 'reg_mandible',
        name: 'Mandible',
        color: '#f59e0b',
        polyWorld: mandiblePoly,
        ox: mandC.ox,
        oy: mandC.oy,
        dx: 0,
        dy: 0,
        rotDeg: 0,
        // Condyle hinge pivot at (352, 268)
        pivotLocal: { x: 352 - mandC.ox, y: 268 - mandC.oy },
        scaleX: 1,
        scaleY: 1,
        opacity: 0.9,
        visible: true,
        fillMode: 'acetate_ghost',
        fillColor: '#0b1018',
        parentId: null,
      },
      {
        id: 'reg_l1',
        name: 'L1 Lower Incisor',
        color: '#34d399',
        polyWorld: l1Poly,
        ox: l1C.ox,
        oy: l1C.oy,
        dx: 0,
        dy: 0,
        rotDeg: 0,
        pivotLocal: { x: -4, y: 12 },
        scaleX: 1,
        scaleY: 1,
        opacity: 0.95,
        visible: true,
        fillMode: 'acetate_ghost',
        fillColor: '#0b1018',
        parentId: 'reg_mandible',
      },
      {
        id: 'reg_u1',
        name: 'U1 Central Incisor',
        color: '#38bdf8',
        polyWorld: u1Poly,
        ox: u1C.ox,
        oy: u1C.oy,
        dx: 0,
        dy: 0,
        rotDeg: 0,
        // Mid-root Center of Resistance (CRes)
        pivotLocal: { x: -8, y: -14 },
        scaleX: 1,
        scaleY: 1,
        opacity: 0.95,
        visible: true,
        fillMode: 'acetate_ghost',
        fillColor: '#0b1018',
        parentId: null,
      },
    ],
    planes: [
      {
        id: 'plane_sn',
        name: 'SN Plane',
        p1: { x: 365, y: 230 },
        p2: { x: 498, y: 210 },
        color: '#38bdf8',
      },
      {
        id: 'plane_u1',
        name: 'U1 Long Axis',
        p1: { x: 492, y: 314 },
        p2: { x: 526, y: 378 },
        color: '#22d3ee',
      },
    ],
    outlines: [],
    calibration: {
      p1: { x: 640, y: 120 },
      p2: { x: 640, y: 205 },
      knownMm: 10,
      pxPerMm: 8.5,
    },
    acetateGhostOpacity: 0.88,
    radiographFilter: 'original',
  };
}

const FREELAB_SHORTCUTS = [
  { keys: 'V / R / P / O / C', desc: 'Move · Outline Region · Plane · Extra Line · Calibrate' },
  { keys: 'Hold B', desc: 'Instant peek at original unedited image' },
  { keys: 'S', desc: 'Toggle synchronized Before/After split view' },
  { keys: 'Arrow Keys', desc: 'Nudge selected region by 0.5 mm' },
  { keys: 'Q / E', desc: 'Rotate selected region −2° / +2° around Pivot' },
  { keys: '0 / Double-Tap', desc: 'Fit image to 100%' },
];

interface FreeClinicalLabProps {
  formFactor: DeviceFormFactor;
  sourceCanvas: HTMLCanvasElement | null;
  state: FreeLabWorkspaceState;
  onUpdateState: (next: FreeLabWorkspaceState, recordHistory?: boolean) => void;
  patientMode: boolean;
  onTogglePatientMode: () => void;
  inputMode: InputMode;
  stylusDetected: boolean;
  onDetectStylus: () => void;
  onToggleInputMode: () => void;
  handedness: Handedness;
  onToggleHandedness: () => void;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  pan: { x: number; y: number };
  setPan: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
  onFitScreen: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  scenarios: ScenarioSummary[];
  activeScenarioId: string;
  onSelectScenario: (id: string) => void;
  onSaveScenario: (name: string) => void;
  onShowGestureToast: (msg: string) => void;
  onUploadImage: (file: File) => void;
  onRemoveImage?: () => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  exportFrameRef?: React.MutableRefObject<
    ((targetCanvas: HTMLCanvasElement, progress01: number) => void) | null
  >;
  onExportGif?: () => void;
  exportingGifPct?: number | null;
  activeStudioMode?: 'occlusal' | 'profile' | 'freelab' | 'ceph';
  onSelectStudioMode?: (mode: 'occlusal' | 'profile' | 'freelab' | 'ceph') => void;
}

export const FreeClinicalLab: React.FC<FreeClinicalLabProps> = ({
  formFactor,
  sourceCanvas,
  state,
  onUpdateState,
  patientMode,
  onTogglePatientMode,
  inputMode,
  stylusDetected,
  onDetectStylus,
  onToggleInputMode,
  handedness,
  onToggleHandedness,
  zoom,
  setZoom,
  pan,
  setPan,
  onFitScreen,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  scenarios,
  activeScenarioId,
  onSelectScenario,
  onSaveScenario,
  onShowGestureToast,
  onUploadImage,
  onRemoveImage,
  canvasRef,
  exportFrameRef,
  onExportGif,
  exportingGifPct,
  activeStudioMode = 'freelab',
  onSelectStudioMode,
}) => {
  const [tool, setTool] = useState<FreeLabTool>('move');
  const [activeDrawerSection, setActiveDrawerSection] = useState<string | null>(
    null
  );
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(
    state.regions[0]?.id ?? null
  );

  // Naming & creation defaults in sub-bar
  const [nextRegionName, setNextRegionName] = useState<string>('U1 Central Incisor');
  const [nextRegionColor, setNextRegionColor] = useState<string>('#38bdf8');
  const [nextRegionFillMode, setNextRegionFillMode] =
    useState<FreeRegionFillMode>('acetate_ghost');
  const [nextPlaneName, setNextPlaneName] = useState<string>('SN Plane');
  const [nextPlaneColor, setNextPlaneColor] = useState<string>('#38bdf8');
  const [nextOutlineName, setNextOutlineName] = useState<string>('Soft-Tissue Guide');
  const [nextOutlineColor, setNextOutlineColor] = useState<string>('#f472b6');
  const [nextOutlineDashed, setNextOutlineDashed] = useState<boolean>(true);
  const [calibrationKnownMm, setCalibrationKnownMm] = useState<number>(
    state.calibration?.knownMm ?? 10
  );

  // Inter-plane angle measurement pair
  const [anglePlaneAId, setAnglePlaneAId] = useState<string>(
    state.planes[0]?.id ?? ''
  );
  const [anglePlaneBId, setAnglePlaneBId] = useState<string>(
    state.planes[1]?.id ?? ''
  );

  // Live drawing states
  const [draftPolyPts, setDraftPolyPts] = useState<Point2D[]>([]);
  const [draftLine, setDraftLine] = useState<{ p1: Point2D; p2: Point2D } | null>(
    null
  );
  const [draftOutlinePts, setDraftOutlinePts] = useState<Point2D[]>([]);

  // Display options
  const [showRegionLabels, setShowRegionLabels] = useState<boolean>(true);
  const [showPivots, setShowPivots] = useState<boolean>(true);
  const [showStartGhosts, setShowStartGhosts] = useState<boolean>(true);
  const [showPlanesAndLines, setShowPlanesAndLines] = useState<boolean>(true);
  const [showCalibrationRuler, setShowCalibrationRuler] = useState<boolean>(true);
  const [blendMix, setBlendMix] = useState<number>(100);
  const [peekingBefore, setPeekingBefore] = useState<boolean>(false);
  const [splitActive, setSplitActive] = useState<boolean>(false);
  const [splitPercent, setSplitPercent] = useState<number>(52);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [radialMenu, setRadialMenu] = useState<{
    open: boolean;
    x: number;
    y: number;
  }>({ open: false, x: 0, y: 0 });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastTapRef = useRef<TapRecord | null>(null);
  const activePointersRef = useRef<
    Map<number, { x: number; y: number; startX: number; startY: number }>
  >(new Map());
  const gestureMetaRef = useRef({
    maxPointers: 0,
    startTime: 0,
    maxTravel: 0,
  });
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
    midX: number;
    midY: number;
    panX: number;
    panY: number;
  } | null>(null);

  const dragRef = useRef<{
    type:
      | 'moveRegion'
      | 'rotateRegion'
      | 'movePivot'
      | 'regionPoly'
      | 'planeLine'
      | 'outlineStroke'
      | 'calibrateLine'
      | 'pan';
    regionId?: string;
    startWorldPt?: Point2D;
    origDx?: number;
    origDy?: number;
    origRotDeg?: number;
    startAngleRad?: number;
    parentInvMatrix?: ReturnType<typeof invertAffine>;
    startScreenPt?: { x: number; y: number };
    origPan?: { x: number; y: number };
    pts?: Point2D[];
    latestState?: FreeLabWorkspaceState;
  } | null>(null);

  const pxPerMm = state.calibration?.pxPerMm ?? PX_PER_MM;

  useEffect(() => {
    if (state.regions.length === 0) {
      setSelectedRegionId(null);
    } else if (
      !selectedRegionId ||
      !state.regions.some((r) => r.id === selectedRegionId)
    ) {
      setSelectedRegionId(state.regions[0].id);
    }
  }, [state.regions, selectedRegionId]);

  useEffect(() => {
    if (state.planes.length >= 1 && !state.planes.some((p) => p.id === anglePlaneAId)) {
      setAnglePlaneAId(state.planes[0].id);
    }
    if (state.planes.length >= 2 && !state.planes.some((p) => p.id === anglePlaneBId)) {
      setAnglePlaneBId(state.planes[1].id);
    }
  }, [state.planes, anglePlaneAId, anglePlaneBId]);

  const selectedRegion =
    state.regions.find((r) => r.id === selectedRegionId) || null;

  const selectedTransform = useMemo(() => {
    if (!selectedRegion) return null;
    return composeRegionWorldTransform(selectedRegion.id, state.regions);
  }, [selectedRegion, state.regions]);

  // Cached per-region cutouts built deterministically from sourceCanvas + polyWorld
  const cutoutsSignature = useMemo(
    () =>
      state.regions
        .map((r) => `${r.id}:${r.polyWorld.length}:${Math.round(r.ox)}:${Math.round(r.oy)}`)
        .join('|'),
    [state.regions]
  );

  const regionsRef = useRef(state.regions);
  regionsRef.current = state.regions;

  const cutoutMap = useMemo(() => {
    const map = new Map<
      string,
      { canvas: HTMLCanvasElement; minX: number; minY: number; w: number; h: number }
    >();
    if (!sourceCanvas) return map;
    for (const r of regionsRef.current) {
      const built = buildRegionCutoutCanvas(sourceCanvas, r.polyWorld);
      if (built) map.set(r.id, built);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceCanvas, cutoutsSignature]);

  // Pre-rendered background with solid sockets for non-acetate regions
  const solidSocketSignature = useMemo(
    () =>
      state.regions
        .filter((r) => r.visible && r.fillMode !== 'acetate_ghost')
        .map((r) => `${r.id}:${r.fillMode}:${r.fillColor}:${r.polyWorld.length}`)
        .join('|'),
    [state.regions]
  );

  const healedBaseCanvas = useMemo(() => {
    if (!sourceCanvas) return null;
    const c = document.createElement('canvas');
    c.width = sourceCanvas.width;
    c.height = sourceCanvas.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return c;
    ctx.drawImage(sourceCanvas, 0, 0);
    for (const r of regionsRef.current) {
      if (!r.visible || r.fillMode === 'acetate_ghost') continue;
      const fillHex =
        r.fillMode === 'dark_radiograph' ? '#0b1018' : r.fillColor || '#b85c68';
      fillGingivaSocket(c, r.polyWorld, fillHex);
    }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceCanvas, solidSocketSignature]);

  const updateSelectedRegion = useCallback(
    (updater: (r: FreeRegionData) => FreeRegionData, commitHistory = true) => {
      if (!selectedRegionId) return;
      const nextRegions = state.regions.map((r) =>
        r.id === selectedRegionId ? updater(r) : r
      );
      onUpdateState({ ...state, regions: nextRegions }, commitHistory);
    },
    [selectedRegionId, state, onUpdateState]
  );

  const handleDeleteRegion = useCallback(
    (regionId: string) => {
      const target = state.regions.find((r) => r.id === regionId);
      // Detach any children linked to the deleted region so they aren't orphaned
      const nextRegions = state.regions
        .filter((r) => r.id !== regionId)
        .map((r) => (r.parentId === regionId ? { ...r, parentId: null } : r));
      onUpdateState({ ...state, regions: nextRegions }, true);
      if (target) {
        onShowGestureToast(`Deleted "${target.name}"`);
      }
    },
    [state, onUpdateState, onShowGestureToast]
  );

  const nudgeSelectedMm = useCallback(
    (dxMm: number, dyMm: number) => {
      updateSelectedRegion(
        (r) => ({
          ...r,
          dx: r.dx + dxMm * pxPerMm,
          dy: r.dy + dyMm * pxPerMm,
        }),
        true
      );
    },
    [updateSelectedRegion, pxPerMm]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) =>
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'v') {
        setTool('move');
        onShowGestureToast('Move & Pivot Rotate');
      } else if (k === 'r' && !patientMode) {
        setTool('region');
        onShowGestureToast('Outline Named Region');
      } else if (k === 'l' && !patientMode) {
        setTool('plane');
        onShowGestureToast('Draw Reference Plane');
      } else if (k === 'o' && !patientMode) {
        setTool('outline');
        onShowGestureToast('Sketch Extra Outline');
      } else if (k === 'c' && !patientMode) {
        setTool('calibrate');
        onShowGestureToast('Draw mm Calibration Ruler');
      } else if (k === 'h') {
        setTool('pan');
        onShowGestureToast('Pan Canvas');
      } else if (k === 'b' && !e.repeat) {
        setPeekingBefore(true);
      } else if (k === 's') {
        setSplitActive((v) => !v);
      } else if (k === 'q' && selectedRegionId && !patientMode) {
        updateSelectedRegion((r) => ({ ...r, rotDeg: Number((r.rotDeg - 2).toFixed(1)) }), true);
      } else if (k === 'e' && selectedRegionId && !patientMode) {
        updateSelectedRegion((r) => ({ ...r, rotDeg: Number((r.rotDeg + 2).toFixed(1)) }), true);
      } else if (selectedRegionId && !patientMode) {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          handleDeleteRegion(selectedRegionId);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          nudgeSelectedMm(-0.5, 0);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          nudgeSelectedMm(0.5, 0);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          nudgeSelectedMm(0, -0.5);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          nudgeSelectedMm(0, 0.5);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'b') setPeekingBefore(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    patientMode,
    selectedRegionId,
    handleDeleteRegion,
    nudgeSelectedMm,
    updateSelectedRegion,
    onShowGestureToast,
  ]);

  const applyZoomSafely = useCallback(
    (nextZoomRaw: number, anchor?: { x: number; y: number }) => {
      const nextZoom = Math.max(0.8, Math.min(4.0, Number(nextZoomRaw.toFixed(2))));
      setPan((prevPan) =>
        reconcilePanForZoom(zoom, nextZoom, prevPan, CANVAS_W, CANVAS_H, anchor)
      );
      setZoom(nextZoom);
    },
    [zoom, setPan, setZoom]
  );

  const toWorldPt = (e: React.PointerEvent<HTMLCanvasElement>): Point2D => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x: sx, y: sy } = clientToCanvasScreenPt(e.clientX, e.clientY, rect);
    return {
      x: (sx - CANVAS_W / 2 - pan.x) / zoom + CANVAS_W / 2,
      y: (sy - CANVAS_H / 2 - pan.y) / zoom + CANVAS_H / 2,
      pressure: e.pressure || 0.5,
    };
  };

  // --- Render Clinical Free-Form Canvas ---
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#060911';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    if (!sourceCanvas) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'Upload any Radiograph (Ceph / OPG) or Clinical Photo to outline & move custom regions',
        CANVAS_W / 2,
        CANVAS_H / 2
      );
      ctx.textAlign = 'left';
      return;
    }

    const filterCss =
      state.radiographFilter === 'radiograph_crisp'
        ? 'contrast(1.32) brightness(1.06) grayscale(0.6)'
        : state.radiographFilter === 'inverted_xray'
        ? 'invert(0.92) contrast(1.22)'
        : 'none';

    ctx.save();
    ctx.translate(CANVAS_W / 2 + pan.x, CANVAS_H / 2 + pan.y);
    ctx.scale(zoom, zoom);
    ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);

    // 1. Original image underneath (for Before peek / Split right side)
    ctx.save();
    ctx.filter = filterCss;
    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.restore();

    const effectiveMix = peekingBefore ? 0 : blendMix;

    if (effectiveMix > 0) {
      ctx.save();
      if (splitActive) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath();
        ctx.rect(0, 0, (splitPercent / 100) * CANVAS_W, CANVAS_H);
        ctx.clip();
        ctx.translate(CANVAS_W / 2 + pan.x, CANVAS_H / 2 + pan.y);
        ctx.scale(zoom, zoom);
        ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);
      }

      ctx.globalAlpha = effectiveMix / 100;

      // 2. Base image with non-acetate socket fills
      if (healedBaseCanvas) {
        ctx.save();
        ctx.filter = filterCss;
        ctx.drawImage(healedBaseCanvas, 0, 0);
        ctx.restore();
      }

      // 3. Original Day-1 ghost contours (Acetate tracing reference)
      if (!patientMode && showStartGhosts) {
        for (const r of state.regions) {
          if (!r.visible || r.polyWorld.length < 3) continue;
          ctx.save();
          ctx.strokeStyle = `${r.color}70`;
          ctx.lineWidth = 1.25 / zoom;
          ctx.setLineDash([4 / zoom, 3 / zoom]);
          ctx.beginPath();
          r.polyWorld.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // 4. Transformed Movable Regions (Parents + Linked Children)
      for (const r of state.regions) {
        if (!r.visible) continue;
        const cutout = cutoutMap.get(r.id);
        const composed = composeRegionWorldTransform(r.id, state.regions);
        if (!cutout || !composed) continue;

        const m = composed.matrix;
        const isSelected = r.id === selectedRegionId && !patientMode;

        ctx.save();
        ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);

        const regionAlpha =
          r.fillMode === 'acetate_ghost'
            ? r.opacity * state.acetateGhostOpacity
            : r.opacity;
        ctx.globalAlpha = (effectiveMix / 100) * Math.max(0.12, Math.min(1, regionAlpha));
        ctx.filter = filterCss;
        ctx.drawImage(cutout.canvas, cutout.minX, cutout.minY);
        ctx.filter = 'none';

        // Crisp anatomical outline tint
        if (!patientMode) {
          ctx.globalAlpha = isSelected ? 0.96 : 0.72;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = (isSelected ? 2.1 : 1.3) / zoom;
          ctx.beginPath();
          r.polyWorld.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();

        // Parent-child link connector line when selected
        if (!patientMode && r.parentId && (isSelected || r.parentId === selectedRegionId)) {
          const parentComp = composeRegionWorldTransform(r.parentId, state.regions);
          if (parentComp) {
            ctx.save();
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
            ctx.lineWidth = 1.3 / zoom;
            ctx.setLineDash([4 / zoom, 3 / zoom]);
            ctx.beginPath();
            ctx.moveTo(parentComp.worldCenter.x, parentComp.worldCenter.y);
            ctx.lineTo(composed.worldCenter.x, composed.worldCenter.y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }
        }

        // Label drawn in collision-aware top pass below so badges never overlap cutouts or each other

        // Selected region: Rotation handle + Draggable Center of Resistance / Condyle Pivot Crosshair
        if (isSelected && tool === 'move') {
          const rotHandleOffset = Math.max(42, cutout.h * 0.5 + 26);
          const rad = (composed.totalRotDeg * Math.PI) / 180;
          const hx = composed.worldPivot.x + Math.sin(rad) * rotHandleOffset;
          const hy = composed.worldPivot.y - Math.cos(rad) * rotHandleOffset;

          ctx.save();
          // Stem from pivot to rotation handle
          ctx.strokeStyle = r.color;
          ctx.lineWidth = 1.5 / zoom;
          ctx.beginPath();
          ctx.moveTo(composed.worldPivot.x, composed.worldPivot.y);
          ctx.lineTo(hx, hy);
          ctx.stroke();

          // Rotation knob
          ctx.fillStyle = r.color;
          ctx.beginPath();
          ctx.arc(hx, hy, 6.5 / zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#060911';
          ctx.lineWidth = 1.6 / zoom;
          ctx.stroke();

          // Draggable Pivot Crosshair (CRes / Condyle Hinge)
          if (showPivots) {
            const px = composed.worldPivot.x;
            const py = composed.worldPivot.y;
            const pr = 9 / zoom;
            ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 1.8 / zoom;
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(px - pr * 1.45, py);
            ctx.lineTo(px + pr * 1.45, py);
            ctx.moveTo(px, py - pr * 1.45);
            ctx.lineTo(px, py + pr * 1.45);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 4b. Collision-aware upright region name badges drawn cleanly above all cutouts
      if (!patientMode && showRegionLabels) {
        const placedRects: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
        const orderedRegions = [...state.regions].sort((a, b) =>
          a.id === selectedRegionId ? -1 : b.id === selectedRegionId ? 1 : 0
        );
        for (const r of orderedRegions) {
          if (!r.visible) continue;
          const composed = composeRegionWorldTransform(r.id, state.regions);
          if (!composed) continue;
          const isSelected = r.id === selectedRegionId;
          const dxMm = (composed.netDxPx / pxPerMm).toFixed(1);
          const dyMm = (-composed.netDyPx / pxPerMm).toFixed(1);
          const moved =
            Math.hypot(composed.netDxPx, composed.netDyPx) > 1.5 ||
            Math.abs(composed.totalRotDeg) > 0.4;
          const text =
            moved && isSelected
              ? `${r.name} (${dxMm}, ${dyMm}mm · ${composed.totalRotDeg.toFixed(0)}°)`
              : moved
              ? `${r.name} (${composed.totalRotDeg.toFixed(0)}°)`
              : r.name;

          ctx.save();
          const fontPx = Math.max(9, Math.min(11, 10.5 / Math.sqrt(zoom)));
          ctx.font = `700 ${fontPx}px "Plus Jakarta Sans", sans-serif`;
          const tw = ctx.measureText(text).width;
          const pw = tw + 12;
          const ph = fontPx + 7;

          const cxLabel = composed.worldCenter.x;
          let cyLabel = composed.worldCenter.y;

          const collides = (x: number, y: number) => {
            const x1 = x - pw / 2 - 4;
            const y1 = y - ph / 2 - 4;
            const x2 = x + pw / 2 + 4;
            const y2 = y + ph / 2 + 4;
            return placedRects.some(
              (b) => !(x2 < b.x1 || x1 > b.x2 || y2 < b.y1 || y1 > b.y2)
            );
          };

          if (collides(cxLabel, cyLabel)) {
            const step = ph + 6;
            for (let k = 1; k <= 6; k++) {
              if (!collides(cxLabel, composed.worldCenter.y + k * step)) {
                cyLabel = composed.worldCenter.y + k * step;
                break;
              }
              if (!collides(cxLabel, composed.worldCenter.y - k * step)) {
                cyLabel = composed.worldCenter.y - k * step;
                break;
              }
            }
          }

          placedRects.push({
            x1: cxLabel - pw / 2,
            y1: cyLabel - ph / 2,
            x2: cxLabel + pw / 2,
            y2: cyLabel + ph / 2,
          });

          if (Math.abs(cyLabel - composed.worldCenter.y) > 4) {
            ctx.strokeStyle = `${r.color}88`;
            ctx.lineWidth = 1 / zoom;
            ctx.beginPath();
            ctx.moveTo(composed.worldCenter.x, composed.worldCenter.y);
            ctx.lineTo(cxLabel, cyLabel);
            ctx.stroke();
          }

          ctx.fillStyle = isSelected
            ? 'rgba(10, 15, 25, 0.94)'
            : 'rgba(10, 15, 25, 0.78)';
          ctx.strokeStyle = isSelected ? r.color : `${r.color}88`;
          ctx.lineWidth = (isSelected ? 1.5 : 1) / zoom;
          ctx.beginPath();
          ctx.roundRect(cxLabel - pw / 2, cyLabel - ph / 2, pw, ph, 5);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isSelected ? '#f8fafc' : '#e2e8f0';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, cxLabel, cyLabel + 0.5);
          ctx.restore();
        }
      }

      // 5. Reference Lines / Planes + Additional Freehand Outlines
      if (showPlanesAndLines) {
        for (const pl of state.planes) {
          const lenMm = computeLineLengthMm(pl.p1, pl.p2, pxPerMm);
          ctx.save();
          ctx.strokeStyle = pl.color;
          ctx.lineWidth = 1.8 / zoom;
          ctx.beginPath();
          ctx.moveTo(pl.p1.x, pl.p1.y);
          ctx.lineTo(pl.p2.x, pl.p2.y);
          ctx.stroke();

          // Endpoints
          ctx.fillStyle = pl.color;
          for (const pt of [pl.p1, pl.p2]) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 3.6 / zoom, 0, Math.PI * 2);
            ctx.fill();
          }

          if (!patientMode) {
            const mx = (pl.p1.x + pl.p2.x) / 2;
            const my = (pl.p1.y + pl.p2.y) / 2 - 10 / zoom;
            const label = `${pl.name} · ${lenMm} mm`;
            ctx.font = `600 ${Math.max(9, 10 / Math.sqrt(zoom))}px "JetBrains Mono", monospace`;
            const tw = ctx.measureText(label).width;
            ctx.fillStyle = 'rgba(6, 9, 17, 0.85)';
            ctx.beginPath();
            ctx.roundRect(mx - tw / 2 - 4, my - 8, tw + 8, 16, 4);
            ctx.fill();
            ctx.fillStyle = pl.color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, mx, my);
          }
          ctx.restore();
        }

        for (const ol of state.outlines) {
          if (ol.points.length < 2) continue;
          ctx.save();
          ctx.strokeStyle = ol.color;
          ctx.lineWidth = 2.0 / zoom;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          if (ol.dashed) ctx.setLineDash([6 / zoom, 4 / zoom]);
          ctx.beginPath();
          ol.points.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // 6. Calibration Ruler overlay (stays visible across all tools when toggled on!)
      if (!patientMode && state.calibration && (showCalibrationRuler || tool === 'calibrate')) {
        const cal = state.calibration;
        const isEditingRuler = tool === 'calibrate';
        ctx.save();
        ctx.globalAlpha = isEditingRuler ? 1 : 0.78;
        ctx.strokeStyle = '#a3e635';
        ctx.lineWidth = (isEditingRuler ? 2.2 : 1.7) / zoom;
        if (!isEditingRuler) ctx.setLineDash([5 / zoom, 3 / zoom]);
        ctx.beginPath();
        ctx.moveTo(cal.p1.x, cal.p1.y);
        ctx.lineTo(cal.p2.x, cal.p2.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Crisp perpendicular end-ticks so it reads like a true radiographic ruler
        const rdx = cal.p2.x - cal.p1.x;
        const rdy = cal.p2.y - cal.p1.y;
        const rLen = Math.hypot(rdx, rdy) || 1;
        const nx = (-rdy / rLen) * (6 / zoom);
        const ny = (rdx / rLen) * (6 / zoom);
        for (const pt of [cal.p1, cal.p2]) {
          ctx.beginPath();
          ctx.moveTo(pt.x - nx, pt.y - ny);
          ctx.lineTo(pt.x + nx, pt.y + ny);
          ctx.stroke();
          ctx.fillStyle = '#a3e635';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, (isEditingRuler ? 4.5 : 3.2) / zoom, 0, Math.PI * 2);
          ctx.fill();
        }
        const mx = (cal.p1.x + cal.p2.x) / 2;
        const my = (cal.p1.y + cal.p2.y) / 2;
        const label = `Scale ${cal.knownMm} mm`;
        ctx.font = `700 ${Math.max(9, 10 / Math.sqrt(zoom))}px "JetBrains Mono", monospace`;
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(6, 9, 17, 0.88)';
        ctx.strokeStyle = 'rgba(163, 230, 53, 0.65)';
        ctx.lineWidth = 1 / zoom;
        ctx.beginPath();
        ctx.roundRect(mx + 6, my - 9, tw + 10, 18, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#bef264';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, mx + 11, my);
        ctx.restore();
      }

      ctx.restore();
    }

    // Active live drafts (Region trace, Plane drag, Calibration drag, Extra outline)
    if (draftPolyPts.length > 1) {
      ctx.save();
      if (draftPolyPts.length > 2) {
        ctx.fillStyle = `${nextRegionColor}26`;
        ctx.beginPath();
        draftPolyPts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = nextRegionColor;
      ctx.lineWidth = 2 / zoom;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      draftPolyPts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    if (draftLine) {
      ctx.save();
      ctx.strokeStyle = tool === 'calibrate' ? '#a3e635' : nextPlaneColor;
      ctx.lineWidth = 2 / zoom;
      ctx.setLineDash([5 / zoom, 3 / zoom]);
      ctx.beginPath();
      ctx.moveTo(draftLine.p1.x, draftLine.p1.y);
      ctx.lineTo(draftLine.p2.x, draftLine.p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (draftOutlinePts.length > 1) {
      ctx.save();
      ctx.strokeStyle = nextOutlineColor;
      ctx.lineWidth = 2.2 / zoom;
      if (nextOutlineDashed) ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.beginPath();
      draftOutlinePts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    ctx.restore();
  }, [
    canvasRef,
    sourceCanvas,
    healedBaseCanvas,
    cutoutMap,
    state,
    zoom,
    pan,
    tool,
    selectedRegionId,
    patientMode,
    showRegionLabels,
    showPivots,
    showStartGhosts,
    showPlanesAndLines,
    showCalibrationRuler,
    blendMix,
    peekingBefore,
    splitActive,
    splitPercent,
    pxPerMm,
    draftPolyPts,
    draftLine,
    draftOutlinePts,
    nextRegionColor,
    nextPlaneColor,
    nextOutlineColor,
    nextOutlineDashed,
  ]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas, formFactor]);

  // WYSIWYG Media-Only Before -> After GIF Frame Renderer (interpolates linked regions smoothly)
  const renderExportFrame = useCallback(
    (targetCanvas: HTMLCanvasElement, progress01: number) => {
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      const t = Math.max(0, Math.min(1, progress01));
      const w = targetCanvas.width;
      const h = targetCanvas.height;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#060911';
      ctx.fillRect(0, 0, w, h);

      if (!sourceCanvas) {
        ctx.restore();
        return;
      }

      ctx.scale(w / CANVAS_W, h / CANVAS_H);

      const filterCss =
        state.radiographFilter === 'radiograph_crisp'
          ? 'contrast(1.32) brightness(1.06) grayscale(0.6)'
          : state.radiographFilter === 'inverted_xray'
          ? 'invert(0.92) contrast(1.22)'
          : 'none';

      ctx.save();
      ctx.translate(CANVAS_W / 2 + pan.x, CANVAS_H / 2 + pan.y);
      ctx.scale(zoom, zoom);
      ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);

      // 1. Original image underneath
      ctx.save();
      ctx.filter = filterCss;
      ctx.drawImage(sourceCanvas, 0, 0);
      ctx.restore();

      // 2. Non-acetate healed socket base
      if (healedBaseCanvas && t > 0.001) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 2.5);
        ctx.filter = filterCss;
        ctx.drawImage(healedBaseCanvas, 0, 0);
        ctx.restore();
      }

      // Interpolate all regions (dx, dy, rotDeg, scale) by progress01 so parent->child links animate together
      const interpRegions: FreeRegionData[] = state.regions.map((r) => ({
        ...r,
        dx: r.dx * t,
        dy: r.dy * t,
        rotDeg: r.rotDeg * t,
        scaleX: 1 + (r.scaleX - 1) * t,
        scaleY: 1 + (r.scaleY - 1) * t,
      }));

      // 3. Day-1 Ghost Contours (respects current showStartGhosts + patientMode)
      if (!patientMode && showStartGhosts) {
        for (const r of interpRegions) {
          if (!r.visible || r.polyWorld.length < 3) continue;
          ctx.save();
          ctx.strokeStyle = `${r.color}70`;
          ctx.lineWidth = 1.25 / zoom;
          ctx.setLineDash([4 / zoom, 3 / zoom]);
          ctx.beginPath();
          r.polyWorld.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // 4. Transformed Movable Regions
      for (const r of interpRegions) {
        if (!r.visible) continue;
        const cutout = cutoutMap.get(r.id);
        const composed = composeRegionWorldTransform(r.id, interpRegions);
        if (!cutout || !composed) continue;

        const m = composed.matrix;
        ctx.save();
        ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);

        const regionAlpha =
          r.fillMode === 'acetate_ghost'
            ? r.opacity * state.acetateGhostOpacity
            : r.opacity;
        ctx.globalAlpha = Math.max(0.12, Math.min(1, regionAlpha));
        ctx.filter = filterCss;
        ctx.drawImage(cutout.canvas, cutout.minX, cutout.minY);
        ctx.filter = 'none';

        if (!patientMode) {
          ctx.globalAlpha = 0.78;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = 1.4 / zoom;
          ctx.beginPath();
          r.polyWorld.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();

        if (!patientMode && showPivots && r.id === selectedRegionId) {
          const px = composed.worldPivot.x;
          const py = composed.worldPivot.y;
          const pr = 8 / zoom;
          ctx.save();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.6 / zoom;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.moveTo(px - pr * 1.4, py);
          ctx.lineTo(px + pr * 1.4, py);
          ctx.moveTo(px, py - pr * 1.4);
          ctx.lineTo(px, py + pr * 1.4);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 4b. Region name labels (respects showRegionLabels + patientMode)
      if (!patientMode && showRegionLabels) {
        for (const r of interpRegions) {
          if (!r.visible) continue;
          const composed = composeRegionWorldTransform(r.id, interpRegions);
          if (!composed) continue;
          const text = r.name;
          ctx.save();
          const fontPx = Math.max(9, Math.min(11, 10.5 / Math.sqrt(zoom)));
          ctx.font = `700 ${fontPx}px "Plus Jakarta Sans", sans-serif`;
          const tw = ctx.measureText(text).width;
          const pw = tw + 12;
          const ph = fontPx + 7;
          ctx.fillStyle = 'rgba(10, 15, 25, 0.8)';
          ctx.strokeStyle = `${r.color}99`;
          ctx.lineWidth = 1 / zoom;
          ctx.beginPath();
          ctx.roundRect(
            composed.worldCenter.x - pw / 2,
            composed.worldCenter.y - ph / 2,
            pw,
            ph,
            5
          );
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#e2e8f0';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, composed.worldCenter.x, composed.worldCenter.y + 0.5);
          ctx.restore();
        }
      }

      // 5. Reference Planes & Extra Outlines (respects showPlanesAndLines)
      if (showPlanesAndLines) {
        for (const pl of state.planes) {
          const lenMm = computeLineLengthMm(pl.p1, pl.p2, pxPerMm);
          ctx.save();
          ctx.strokeStyle = pl.color;
          ctx.lineWidth = 1.8 / zoom;
          ctx.beginPath();
          ctx.moveTo(pl.p1.x, pl.p1.y);
          ctx.lineTo(pl.p2.x, pl.p2.y);
          ctx.stroke();
          for (const pt of [pl.p1, pl.p2]) {
            ctx.fillStyle = pl.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 3.6 / zoom, 0, Math.PI * 2);
            ctx.fill();
          }
          if (!patientMode) {
            const mx = (pl.p1.x + pl.p2.x) / 2;
            const my = (pl.p1.y + pl.p2.y) / 2 - 10 / zoom;
            const label = `${pl.name} · ${lenMm} mm`;
            ctx.font = `600 ${Math.max(9, 10 / Math.sqrt(zoom))}px "JetBrains Mono", monospace`;
            const tw = ctx.measureText(label).width;
            ctx.fillStyle = 'rgba(6, 9, 17, 0.85)';
            ctx.beginPath();
            ctx.roundRect(mx - tw / 2 - 4, my - 8, tw + 8, 16, 4);
            ctx.fill();
            ctx.fillStyle = pl.color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, mx, my);
          }
          ctx.restore();
        }

        for (const ol of state.outlines) {
          if (ol.points.length < 2) continue;
          ctx.save();
          ctx.strokeStyle = ol.color;
          ctx.lineWidth = 2.0 / zoom;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          if (ol.dashed) ctx.setLineDash([6 / zoom, 4 / zoom]);
          ctx.beginPath();
          ol.points.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // 6. Calibration Ruler overlay (WYSIWYG in exported GIF when visible)
      if (!patientMode && state.calibration && showCalibrationRuler) {
        const cal = state.calibration;
        ctx.save();
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = '#a3e635';
        ctx.lineWidth = 1.7 / zoom;
        ctx.setLineDash([5 / zoom, 3 / zoom]);
        ctx.beginPath();
        ctx.moveTo(cal.p1.x, cal.p1.y);
        ctx.lineTo(cal.p2.x, cal.p2.y);
        ctx.stroke();
        ctx.setLineDash([]);
        const mx = (cal.p1.x + cal.p2.x) / 2;
        const my = (cal.p1.y + cal.p2.y) / 2;
        const label = `Scale ${cal.knownMm} mm`;
        ctx.font = `700 ${Math.max(9, 10 / Math.sqrt(zoom))}px "JetBrains Mono", monospace`;
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(6, 9, 17, 0.88)';
        ctx.beginPath();
        ctx.roundRect(mx + 6, my - 9, tw + 10, 18, 4);
        ctx.fill();
        ctx.fillStyle = '#bef264';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, mx + 11, my);
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
    },
    [
      sourceCanvas,
      healedBaseCanvas,
      cutoutMap,
      state,
      zoom,
      pan,
      selectedRegionId,
      patientMode,
      showRegionLabels,
      showPivots,
      showStartGhosts,
      showPlanesAndLines,
      showCalibrationRuler,
      pxPerMm,
    ]
  );

  useEffect(() => {
    if (!exportFrameRef) return;
    exportFrameRef.current = renderExportFrame;
    return () => {
      if (exportFrameRef.current === renderExportFrame) {
        exportFrameRef.current = null;
      }
    };
  }, [exportFrameRef, renderExportFrame]);

  // --- Pointer Interactions ---
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const anchor = clientToCanvasScreenPt(e.clientX, e.clientY, rect);
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    applyZoomSafely(zoom * factor, anchor);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.pointerType === 'pen') onDetectStylus();

    const rect = e.currentTarget.getBoundingClientRect();
    const { x: screenX, y: screenY } = clientToCanvasScreenPt(
      e.clientX,
      e.clientY,
      rect
    );

    if (activePointersRef.current.size === 0) {
      gestureMetaRef.current = {
        maxPointers: 1,
        startTime: Date.now(),
        maxTravel: 0,
      };
    }
    activePointersRef.current.set(e.pointerId, {
      x: screenX,
      y: screenY,
      startX: screenX,
      startY: screenY,
    });
    gestureMetaRef.current.maxPointers = Math.max(
      gestureMetaRef.current.maxPointers,
      activePointersRef.current.size
    );

    if (activePointersRef.current.size >= 2) {
      dragRef.current = null;
      setDraftPolyPts([]);
      setDraftLine(null);
      setDraftOutlinePts([]);
      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        pinchStartRef.current = {
          dist: Math.max(20, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
          zoom,
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
          panX: pan.x,
          panY: pan.y,
        };
      }
      return;
    }

    if (patientMode) {
      dragRef.current = {
        type: 'pan',
        startScreenPt: { x: screenX, y: screenY },
        origPan: { ...pan },
      };
      return;
    }

    const isDrawTool =
      tool === 'region' ||
      tool === 'plane' ||
      tool === 'outline' ||
      tool === 'calibrate';
    const policy = resolveStylusPolicy(
      e.pointerType,
      inputMode,
      stylusDetected,
      isDrawTool
    );
    if (policy === 'ignore') return;
    if (policy === 'pan' || tool === 'pan') {
      dragRef.current = {
        type: 'pan',
        startScreenPt: { x: screenX, y: screenY },
        origPan: { ...pan },
      };
      return;
    }

    const pt = toWorldPt(e);

    if (tool === 'region') {
      setDraftPolyPts([pt]);
      dragRef.current = { type: 'regionPoly', pts: [pt] };
      return;
    }

    if (tool === 'plane') {
      setDraftLine({ p1: pt, p2: pt });
      dragRef.current = { type: 'planeLine', startWorldPt: pt };
      return;
    }

    if (tool === 'calibrate') {
      setDraftLine({ p1: pt, p2: pt });
      dragRef.current = { type: 'calibrateLine', startWorldPt: pt };
      return;
    }

    if (tool === 'outline') {
      setDraftOutlinePts([pt]);
      dragRef.current = { type: 'outlineStroke', pts: [pt] };
      return;
    }

    // Move / Pivot / Rotate hit testing
    if (selectedRegion && selectedTransform) {
      // 1. Pivot crosshair hit test
      if (
        showPivots &&
        Math.hypot(
          pt.x - selectedTransform.worldPivot.x,
          pt.y - selectedTransform.worldPivot.y
        ) <
          16 / zoom
      ) {
        dragRef.current = {
          type: 'movePivot',
          regionId: selectedRegion.id,
          parentInvMatrix: invertAffine(selectedTransform.parentMatrix),
          latestState: state,
        };
        return;
      }

      // 2. Rotation handle hit test
      const cutout = cutoutMap.get(selectedRegion.id);
      const rotHandleOffset = Math.max(42, (cutout?.h ?? 40) * 0.5 + 26);
      const rad = (selectedTransform.totalRotDeg * Math.PI) / 180;
      const hx = selectedTransform.worldPivot.x + Math.sin(rad) * rotHandleOffset;
      const hy = selectedTransform.worldPivot.y - Math.cos(rad) * rotHandleOffset;
      if (Math.hypot(pt.x - hx, pt.y - hy) < 20 / zoom) {
        const startAngle = Math.atan2(
          pt.x - selectedTransform.worldPivot.x,
          -(pt.y - selectedTransform.worldPivot.y)
        );
        dragRef.current = {
          type: 'rotateRegion',
          regionId: selectedRegion.id,
          origRotDeg: selectedRegion.rotDeg,
          startAngleRad: startAngle,
          latestState: state,
        };
        return;
      }
    }

    // 3. Hit test visible regions from topmost to bottommost using exact inverse transform + polygon hit
    for (let i = state.regions.length - 1; i >= 0; i--) {
      const r = state.regions[i];
      if (!r.visible) continue;
      const comp = composeRegionWorldTransform(r.id, state.regions);
      if (!comp) continue;
      const inv = invertAffine(comp.matrix);
      const localPt = applyAffineToPoint(inv, pt);
      if (pointInPolygon(localPt.x, localPt.y, r.polyWorld)) {
        setSelectedRegionId(r.id);
        dragRef.current = {
          type: 'moveRegion',
          regionId: r.id,
          startWorldPt: pt,
          origDx: r.dx,
          origDy: r.dy,
          parentInvMatrix: invertAffine(comp.parentMatrix),
          latestState: state,
        };
        return;
      }
    }

    if (zoom > 1.02) {
      dragRef.current = {
        type: 'pan',
        startScreenPt: { x: screenX, y: screenY },
        origPan: { ...pan },
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x: screenX, y: screenY } = clientToCanvasScreenPt(
      e.clientX,
      e.clientY,
      rect
    );
    const tracked = activePointersRef.current.get(e.pointerId);
    if (tracked) {
      tracked.x = screenX;
      tracked.y = screenY;
      const travel = Math.hypot(
        screenX - tracked.startX,
        screenY - tracked.startY
      );
      if (travel > gestureMetaRef.current.maxTravel) {
        gestureMetaRef.current.maxTravel = travel;
      }
    }

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const nextZoom = Math.max(
        0.8,
        Math.min(
          4.0,
          Number(
            (pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist)).toFixed(2)
          )
        )
      );
      const anchored = computeZoomTowardPoint(
        pinchStartRef.current.zoom,
        nextZoom,
        { x: pinchStartRef.current.panX, y: pinchStartRef.current.panY },
        { x: pinchStartRef.current.midX, y: pinchStartRef.current.midY },
        CANVAS_W,
        CANVAS_H
      );
      setZoom(nextZoom);
      setPan({
        x: anchored.x + (midX - pinchStartRef.current.midX),
        y: anchored.y + (midY - pinchStartRef.current.midY),
      });
      return;
    }

    if (!dragRef.current) return;
    e.preventDefault();
    const pt = toWorldPt(e);

    if (
      dragRef.current.type === 'pan' &&
      dragRef.current.startScreenPt &&
      dragRef.current.origPan
    ) {
      setPan({
        x: dragRef.current.origPan.x + (screenX - dragRef.current.startScreenPt.x),
        y: dragRef.current.origPan.y + (screenY - dragRef.current.startScreenPt.y),
      });
      return;
    }

    if (dragRef.current.type === 'regionPoly') {
      const next = [...(dragRef.current.pts || []), pt];
      dragRef.current.pts = next;
      setDraftPolyPts(next);
      return;
    }

    if (
      (dragRef.current.type === 'planeLine' ||
        dragRef.current.type === 'calibrateLine') &&
      dragRef.current.startWorldPt
    ) {
      setDraftLine({ p1: dragRef.current.startWorldPt, p2: pt });
      return;
    }

    if (dragRef.current.type === 'outlineStroke') {
      const next = [...(dragRef.current.pts || []), pt];
      dragRef.current.pts = next;
      setDraftOutlinePts(next);
      return;
    }

    if (
      dragRef.current.type === 'moveRegion' &&
      dragRef.current.regionId &&
      dragRef.current.startWorldPt &&
      dragRef.current.parentInvMatrix
    ) {
      const p0 = applyAffineToPoint(
        dragRef.current.parentInvMatrix,
        dragRef.current.startWorldPt
      );
      const p1 = applyAffineToPoint(dragRef.current.parentInvMatrix, pt);
      const nextDx = (dragRef.current.origDx ?? 0) + (p1.x - p0.x);
      const nextDy = (dragRef.current.origDy ?? 0) + (p1.y - p0.y);
      const nextRegions = state.regions.map((r) =>
        r.id === dragRef.current!.regionId ? { ...r, dx: nextDx, dy: nextDy } : r
      );
      const nextState = { ...state, regions: nextRegions };
      dragRef.current.latestState = nextState;
      onUpdateState(nextState, false);
      return;
    }

    if (dragRef.current.type === 'rotateRegion' && dragRef.current.regionId) {
      const comp = composeRegionWorldTransform(
        dragRef.current.regionId,
        state.regions
      );
      if (!comp) return;
      const curAngle = Math.atan2(
        pt.x - comp.worldPivot.x,
        -(pt.y - comp.worldPivot.y)
      );
      const deltaDeg =
        ((curAngle - (dragRef.current.startAngleRad ?? 0)) * 180) / Math.PI;
      const nextRot = Number(((dragRef.current.origRotDeg ?? 0) + deltaDeg).toFixed(1));
      const nextRegions = state.regions.map((r) =>
        r.id === dragRef.current!.regionId ? { ...r, rotDeg: nextRot } : r
      );
      const nextState = { ...state, regions: nextRegions };
      dragRef.current.latestState = nextState;
      onUpdateState(nextState, false);
      return;
    }

    if (dragRef.current.type === 'movePivot' && dragRef.current.regionId) {
      const target = state.regions.find((r) => r.id === dragRef.current!.regionId);
      const comp = composeRegionWorldTransform(
        dragRef.current.regionId,
        state.regions
      );
      if (!target || !comp) return;
      const localUnrotated = applyAffineToPoint(invertAffine(comp.matrix), pt);
      const nextPivotLocal = {
        x: localUnrotated.x - target.ox,
        y: localUnrotated.y - target.oy,
      };
      const updated = moveRegionPivotPreservingPosition(target, nextPivotLocal);
      const nextRegions = state.regions.map((r) =>
        r.id === target.id ? updated : r
      );
      const nextState = { ...state, regions: nextRegions };
      dragRef.current.latestState = nextState;
      onUpdateState(nextState, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) pinchStartRef.current = null;

    if (activePointersRef.current.size === 0) {
      const meta = gestureMetaRef.current;
      const dur = Date.now() - meta.startTime;
      if (meta.maxPointers >= 2) {
        const g = classifyMultiTouchTap(meta.maxPointers, dur, meta.maxTravel);
        if (g === 'undo' && canUndo) {
          onUndo();
          onShowGestureToast('2-Finger Undo');
        } else if (g === 'redo' && canRedo) {
          onRedo();
          onShowGestureToast('3-Finger Redo');
        }
        dragRef.current = null;
        return;
      }
      if (meta.maxPointers === 1 && meta.maxTravel <= 10) {
        const nowTap: TapRecord = { x: e.clientX, y: e.clientY, time: Date.now() };
        if (isDoubleTap(lastTapRef.current, nowTap)) {
          lastTapRef.current = null;
          onFitScreen();
          dragRef.current = null;
          setDraftPolyPts([]);
          setDraftLine(null);
          setDraftOutlinePts([]);
          return;
        }
        lastTapRef.current = nowTap;
      }
    }

    if (!dragRef.current) return;

    if (
      dragRef.current.type === 'regionPoly' &&
      dragRef.current.pts &&
      dragRef.current.pts.length >= 6
    ) {
      const polyWorld = prepareClosedToothPolygon(dragRef.current.pts, 1.5);
      let minX = CANVAS_W;
      let minY = CANVAS_H;
      let maxX = 0;
      let maxY = 0;
      for (const p of polyWorld) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      if (maxX - minX >= 10 && maxY - minY >= 10) {
        const cleanName =
          nextRegionName.trim() || `Region ${state.regions.length + 1}`;
        const newReg: FreeRegionData = {
          id: `reg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          color: nextRegionColor,
          polyWorld,
          ox: (minX + maxX) / 2,
          oy: (minY + maxY) / 2,
          dx: 0,
          dy: 0,
          rotDeg: 0,
          pivotLocal: { x: 0, y: 0 },
          scaleX: 1,
          scaleY: 1,
          opacity: 0.94,
          visible: true,
          fillMode: nextRegionFillMode,
          fillColor: '#0b1018',
          parentId: null,
        };
        onUpdateState(
          { ...state, regions: [...state.regions, newReg] },
          true
        );
        setSelectedRegionId(newReg.id);
        setTool('move');
        onShowGestureToast(`Created "${cleanName}" · Drag or Move Pivot`);
      }
      setDraftPolyPts([]);
    } else if (dragRef.current.type === 'regionPoly') {
      setDraftPolyPts([]);
    } else if (dragRef.current.type === 'planeLine' && draftLine) {
      if (Math.hypot(draftLine.p2.x - draftLine.p1.x, draftLine.p2.y - draftLine.p1.y) >= 12) {
        const cleanPlaneName =
          nextPlaneName.trim() || `Plane ${state.planes.length + 1}`;
        const newPlane: ReferencePlaneLine = {
          id: `plane_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          name: cleanPlaneName,
          p1: draftLine.p1,
          p2: draftLine.p2,
          color: nextPlaneColor,
        };
        const nextPlanes = [...state.planes, newPlane];
        onUpdateState({ ...state, planes: nextPlanes }, true);
        if (nextPlanes.length === 1) setAnglePlaneAId(newPlane.id);
        else setAnglePlaneBId(newPlane.id);
        onShowGestureToast(
          `Added ${cleanPlaneName} (${computeLineLengthMm(
            newPlane.p1,
            newPlane.p2,
            pxPerMm
          )} mm)`
        );
      }
      setDraftLine(null);
    } else if (dragRef.current.type === 'calibrateLine' && draftLine) {
      const newPxPerMm = computeCalibrationPxPerMm(
        draftLine.p1,
        draftLine.p2,
        calibrationKnownMm
      );
      onUpdateState(
        {
          ...state,
          calibration: {
            p1: draftLine.p1,
            p2: draftLine.p2,
            knownMm: calibrationKnownMm,
            pxPerMm: newPxPerMm,
          },
        },
        true
      );
      setTool('move');
      onShowGestureToast(
        `Calibrated: ${calibrationKnownMm} mm (${newPxPerMm.toFixed(1)} px/mm)`
      );
      setDraftLine(null);
    } else if (
      dragRef.current.type === 'outlineStroke' &&
      dragRef.current.pts &&
      dragRef.current.pts.length >= 4
    ) {
      const smoothed = smoothStylusStroke(dragRef.current.pts, 2);
      const newOutline: FreehandOutline = {
        id: `outline_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: nextOutlineName.trim() || `Trace ${state.outlines.length + 1}`,
        points: smoothed,
        color: nextOutlineColor,
        dashed: nextOutlineDashed,
      };
      onUpdateState(
        { ...state, outlines: [...state.outlines, newOutline] },
        true
      );
      onShowGestureToast(`Saved Outline "${newOutline.name}"`);
      setDraftOutlinePts([]);
    } else if (dragRef.current.type === 'outlineStroke') {
      setDraftOutlinePts([]);
    } else if (
      (dragRef.current.type === 'moveRegion' ||
        dragRef.current.type === 'rotateRegion' ||
        dragRef.current.type === 'movePivot') &&
      dragRef.current.latestState
    ) {
      onUpdateState(dragRef.current.latestState, true);
    }

    dragRef.current = null;
  };

  // Angle measurement between Plane A & Plane B
  const measuredAngleDeg = useMemo(() => {
    const a = state.planes.find((p) => p.id === anglePlaneAId);
    const b = state.planes.find((p) => p.id === anglePlaneBId);
    if (!a || !b || a.id === b.id) return null;
    return computeAngleBetweenLinesDeg(a.p1, a.p2, b.p1, b.p2);
  }, [state.planes, anglePlaneAId, anglePlaneBId]);

  // --- Rail Tools & Quick Actions ---
  const railTools: RailToolItem[] = [
    {
      id: 'move',
      label: 'Move & Pivot',
      shortLabel: 'Move',
      title: 'Move & Pivot Region',
      shortcut: 'V',
      hint: 'Translate anatomical cutouts, rotate around CRes/Condyle, or drag pivot crosshair',
      icon: <Move className="w-4 h-4" />,
      accent: 'sky',
    },
    {
      id: 'region',
      label: 'Cut Region',
      shortLabel: 'Cut Region',
      title: 'Outline Movable Region',
      shortcut: 'R',
      hint: 'Trace and label any jaw segment, tooth, or bony structure to mobilize',
      icon: <Scissors className="w-4 h-4" />,
      accent: 'amber',
      hidden: patientMode,
    },
    {
      id: 'plane',
      label: 'Reference Line',
      shortLabel: 'Ref Line',
      title: 'Reference Plane / Axis',
      shortcut: 'L',
      hint: 'Draw labeled clinical planes for live mm translation & angular readouts',
      icon: <Compass className="w-4 h-4" />,
      accent: 'emerald',
      hidden: patientMode,
    },
    {
      id: 'outline',
      label: 'Draw Note',
      shortLabel: 'Draw Note',
      title: 'Freehand Clinical Trace',
      shortcut: 'O',
      hint: 'Sketch auxiliary reference contours or soft-tissue prediction arcs',
      icon: <PenTool className="w-4 h-4" />,
      accent: 'sky',
      hidden: patientMode,
    },
    {
      id: 'calibrate',
      label: 'Measure Scale',
      shortLabel: 'Measure',
      title: 'Calibrate mm Scale',
      shortcut: 'C',
      hint: 'Set pixel-to-mm scale from a known radiograph ruler or crown length',
      icon: <Ruler className="w-4 h-4" />,
      accent: 'emerald',
      hidden: patientMode,
    },
    {
      id: 'pan',
      label: 'Pan Canvas',
      shortLabel: 'Pan',
      title: 'Pan Canvas',
      shortcut: 'H',
      hint: 'Navigate smoothly across magnified X-rays and clinical images',
      icon: <Hand className="w-4 h-4" />,
      accent: 'sky',
    },
  ];

  const railActions: RailActionItem[] = [
    {
      id: 'pivots',
      label: showPivots ? 'Hide Pivot' : 'Show Pivot',
      title: showPivots ? 'Hide Pivot Crosshairs' : 'Show Pivot Crosshairs',
      hint: 'Toggle Center of Resistance / Condyle rotation pivot markers',
      icon: <Crosshair className="w-4 h-4" />,
      active: showPivots,
      onClick: () => setShowPivots((v) => !v),
    },
    {
      id: 'reset_all',
      label: 'Reset Moves',
      title: 'Reset All Movements',
      hint: 'Return every anatomical region back to its Day-1 baseline position',
      icon: <RotateCcw className="w-4 h-4" />,
      onClick: () => {
        onUpdateState(
          {
            ...state,
            regions: state.regions.map((r) => ({
              ...r,
              dx: 0,
              dy: 0,
              rotDeg: 0,
              scaleX: 1,
              scaleY: 1,
            })),
          },
          true
        );
        onShowGestureToast('All Regions Reset to Day-1');
      },
    },
  ];

  const radialItems: RadialMenuItem[] = [
    {
      id: 'move',
      label: 'Move',
      icon: <Move className="w-4 h-4" />,
      active: tool === 'move',
      onSelect: () => setTool('move'),
    },
    {
      id: 'region',
      label: 'Region',
      icon: <Scissors className="w-4 h-4" />,
      active: tool === 'region',
      onSelect: () => setTool('region'),
    },
    {
      id: 'plane',
      label: 'Plane',
      icon: <Compass className="w-4 h-4" />,
      active: tool === 'plane',
      onSelect: () => setTool('plane'),
    },
    {
      id: 'outline',
      label: 'Trace',
      icon: <PenTool className="w-4 h-4" />,
      active: tool === 'outline',
      onSelect: () => setTool('outline'),
    },
    {
      id: 'split',
      label: splitActive ? 'Hide Split' : 'Split View',
      icon: <SplitSquareHorizontal className="w-4 h-4" />,
      active: splitActive,
      onSelect: () => setSplitActive((v) => !v),
    },
  ];

  // --- Controls Inspector Sections ---
  const drawerSections: DrawerSectionItem[] = [
    {
      id: 'region',
      label: 'Regions',
      title: 'Named Regions, Pivot & Linking',
      icon: <Layers className="w-3.5 h-3.5" />,
      accent: 'sky',
      hidden: patientMode,
      content: (
        <div className="flex flex-col gap-3">
          {/* Region List Selector */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-200">
                Regions ({state.regions.length})
              </span>
              <button
                type="button"
                data-testid="freelab-add-region-btn"
                onClick={() => {
                  setTool('region');
                  onShowGestureToast('Outline a new region on canvas');
                }}
                className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200"
              >
                + Outline New
              </button>
            </div>
            {state.regions.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Choose <strong className="text-slate-900 dark:text-slate-200">Cut Region</strong> to trace
                an incisor, mandible, maxilla, or soft-tissue structure.
              </p>
            ) : (
              <div className="flex flex-col gap-1 max-h-36 overflow-y-auto pr-0.5">
                {state.regions.map((r) => {
                  const isSel = r.id === selectedRegionId;
                  const parentObj = r.parentId
                    ? state.regions.find((p) => p.id === r.parentId)
                    : null;
                  return (
                    <div
                      key={r.id}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-xs transition-colors ${
                        isSel
                          ? 'bg-sky-50 dark:bg-sky-400/15 border-sky-500 dark:border-sky-400/70 text-slate-900 dark:text-slate-100'
                          : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-white/[0.2]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRegionId(r.id);
                          setTool('move');
                        }}
                        className="flex-1 flex items-center gap-1.5 text-left min-w-0"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: r.color }}
                        />
                        <span className="font-semibold truncate">{r.name}</span>
                        {parentObj && (
                          <span className="text-[10px] text-amber-700 dark:text-amber-300/90 font-mono truncate">
                            → {parentObj.name}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={`Toggle visibility for ${r.name}`}
                        onClick={() =>
                          onUpdateState(
                            {
                              ...state,
                              regions: state.regions.map((item) =>
                                item.id === r.id
                                  ? { ...item, visible: !item.visible }
                                  : item
                              ),
                            },
                            true
                          )
                        }
                        className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-0.5"
                      >
                        {r.visible ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {selectedRegion && selectedTransform && (
            <div className="flex flex-col gap-3 pt-2.5 border-t border-slate-200 dark:border-white/[0.07]">
              {/* Name & Color */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  data-testid="freelab-region-rename-input"
                  aria-label="Region custom name"
                  value={selectedRegion.name}
                  onChange={(e) =>
                    updateSelectedRegion(
                      (r) => ({ ...r, name: e.target.value.slice(0, 48) }),
                      false
                    )
                  }
                  onBlur={() => onUpdateState(state, true)}
                  className="flex-1 h-8 px-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                />
                <input
                  type="color"
                  aria-label="Region outline accent color"
                  value={selectedRegion.color}
                  onChange={(e) =>
                    updateSelectedRegion((r) => ({ ...r, color: e.target.value }), true)
                  }
                  className="w-8 h-8 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] p-0.5 cursor-pointer"
                />
              </div>

              {/* Live mm Telemetry + 0.5mm Nudge D-Pad */}
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-mono text-slate-700 dark:text-slate-300 leading-tight">
                  <div>
                    ΔX{' '}
                    <span className="text-sky-700 dark:text-sky-300 font-semibold">
                      {(selectedTransform.netDxPx / pxPerMm).toFixed(1)} mm
                    </span>{' '}
                    · ΔY{' '}
                    <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                      {(-selectedTransform.netDyPx / pxPerMm).toFixed(1)} mm
                    </span>
                  </div>
                  <div className="text-amber-700 dark:text-amber-300">
                    Rot {selectedTransform.totalRotDeg.toFixed(1)}°
                  </div>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label="Retract Left 0.5mm"
                    onClick={() => nudgeSelectedMm(-0.5, 0)}
                    className="w-7 h-7 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] hover:border-sky-500 dark:hover:border-sky-400/50 text-slate-700 dark:text-slate-200 flex items-center justify-center"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Intrude Up 0.5mm"
                    onClick={() => nudgeSelectedMm(0, -0.5)}
                    className="w-7 h-7 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] hover:border-sky-500 dark:hover:border-sky-400/50 text-slate-700 dark:text-slate-200 flex items-center justify-center"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Extrude Down 0.5mm"
                    onClick={() => nudgeSelectedMm(0, 0.5)}
                    className="w-7 h-7 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] hover:border-sky-500 dark:hover:border-sky-400/50 text-slate-700 dark:text-slate-200 flex items-center justify-center"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Protract Right 0.5mm"
                    onClick={() => nudgeSelectedMm(0.5, 0)}
                    className="w-7 h-7 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] hover:border-sky-500 dark:hover:border-sky-400/50 text-slate-700 dark:text-slate-200 flex items-center justify-center"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Parent-Child Region Link Selector */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="freelab-parent-link"
                  className="text-[11px] font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1"
                >
                  <Link2 className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  <span>Link to Parent Structure (e.g. Mandible)</span>
                </label>
                <select
                  id="freelab-parent-link"
                  data-testid="freelab-parent-link-select"
                  value={selectedRegion.parentId ?? ''}
                  onChange={(e) => {
                    const candidate = e.target.value || null;
                    if (
                      wouldCreateRegionCycle(
                        selectedRegion.id,
                        candidate,
                        state.regions
                      )
                    ) {
                      onShowGestureToast('Cannot create circular parent link');
                      return;
                    }
                    updateSelectedRegion(
                      (r) => ({ ...r, parentId: candidate }),
                      true
                    );
                    const pName =
                      state.regions.find((x) => x.id === candidate)?.name ||
                      'Independent';
                    onShowGestureToast(`Linked to ${pName}`);
                  }}
                  className="h-8 px-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                >
                  <option value="">Independent (No Parent)</option>
                  {state.regions
                    .filter(
                      (cand) =>
                        cand.id !== selectedRegion.id &&
                        !wouldCreateRegionCycle(
                          selectedRegion.id,
                          cand.id,
                          state.regions
                        )
                    )
                    .map((cand) => (
                      <option key={cand.id} value={cand.id}>
                        Follow "{cand.name}"
                      </option>
                    ))}
                </select>
              </div>

              {/* Rotation / Tipping Around Pivot */}
              <div className="flex flex-col gap-1">
                <StepperSlider
                  label="Rotate / Tip Around Pivot"
                  ariaLabel="Rotate region around pivot"
                  testId="freelab-rot-slider"
                  value={selectedRegion.rotDeg}
                  valueDisplay={`${selectedRegion.rotDeg.toFixed(1)}°`}
                  min={-60}
                  max={60}
                  step={0.5}
                  accent="amber"
                  onChange={(val) =>
                    updateSelectedRegion((r) => ({ ...r, rotDeg: val }), false)
                  }
                  onCommit={(val) =>
                    updateSelectedRegion((r) => ({ ...r, rotDeg: val }), true)
                  }
                />
                <div className="flex justify-between items-center text-[10.5px] text-slate-600 dark:text-slate-400 mt-0.5">
                  <span>Drag gold crosshair to move CRes / Condyle hinge</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedRegion(
                        (r) => moveRegionPivotPreservingPosition(r, { x: 0, y: 0 }),
                        true
                      )
                    }
                    className="text-sky-700 dark:text-sky-400 font-semibold hover:underline whitespace-nowrap ml-2"
                  >
                    Center Pivot
                  </button>
                </div>
              </div>

              {/* Background Fill Mode */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Vacated Region Background
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'acetate_ghost', label: 'Acetate' },
                      { id: 'dark_radiograph', label: 'X-Ray Dark' },
                      { id: 'custom_color', label: 'Color Fill' },
                    ] as Array<{ id: FreeRegionFillMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        updateSelectedRegion((r) => ({ ...r, fillMode: m.id }), true)
                      }
                      className={`h-7 rounded-md text-[11px] font-semibold border transition-colors ${
                        selectedRegion.fillMode === m.id
                          ? 'bg-sky-50 dark:bg-sky-400/20 border-sky-500 dark:border-sky-400/70 text-sky-800 dark:text-sky-300'
                          : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {selectedRegion.fillMode === 'custom_color' && (
                  <label className="flex items-center justify-between h-8 px-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-xs text-slate-700 dark:text-slate-300">
                    <span>Socket Fill Color</span>
                    <input
                      type="color"
                      value={selectedRegion.fillColor || '#b85c68'}
                      onChange={(e) =>
                        updateSelectedRegion(
                          (r) => ({ ...r, fillColor: e.target.value }),
                          true
                        )
                      }
                      className="w-6 h-6 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                )}
              </div>

              {/* Reset & Delete Actions */}
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    updateSelectedRegion(
                      (r) => ({ ...r, dx: 0, dy: 0, rotDeg: 0, scaleX: 1, scaleY: 1 }),
                      true
                    )
                  }
                  className="h-8 px-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.25] flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Move
                </button>
                <button
                  type="button"
                  data-testid="freelab-delete-region-btn"
                  onClick={() => handleDeleteRegion(selectedRegion.id)}
                  className="h-8 px-2 rounded-lg bg-rose-50 dark:bg-rose-950/55 border border-rose-300 dark:border-rose-500/40 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 flex items-center justify-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Region
                </button>
              </div>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'planes',
      label: 'Planes',
      title: 'Planes, Angles & mm Calibration',
      icon: <Compass className="w-3.5 h-3.5" />,
      accent: 'emerald',
      hidden: patientMode,
      content: (
        <div className="flex flex-col gap-3">
          {/* Millimeter Calibration */}
          <div className="flex flex-col gap-1.5 pb-2.5 border-b border-slate-200 dark:border-white/[0.07]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-200">
                mm Calibration Ruler
              </span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-lime-300">
                  {pxPerMm.toFixed(1)} px/mm
                </span>
                <button
                  type="button"
                  data-testid="freelab-ruler-visibility-btn"
                  onClick={() => setShowCalibrationRuler((v) => !v)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                    showCalibrationRuler
                      ? 'bg-emerald-50 dark:bg-lime-400/15 border-emerald-400/70 dark:border-lime-400/45 text-emerald-800 dark:text-lime-300'
                      : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-white/[0.08] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {showCalibrationRuler ? 'Shown' : 'Hidden'}
                </button>
              </div>
            </div>
            <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-400">
              Trace any known distance (e.g. a 10 mm ceph ruler or central incisor) so all movements (ΔX, ΔY) and plane lengths measure in real clinical millimeters.
            </p>
            <div className="flex items-center gap-1.5">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 shrink-0">Known mm:</label>
              <input
                type="number"
                min="1"
                max="200"
                step="1"
                value={calibrationKnownMm}
                onChange={(e) =>
                  setCalibrationKnownMm(Math.max(1, parseFloat(e.target.value) || 10))
                }
                className="w-16 h-7 px-2 rounded bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] font-mono text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                data-testid="freelab-calibrate-btn"
                onClick={() => {
                  setShowCalibrationRuler(true);
                  setTool('calibrate');
                  onShowGestureToast(`Drag a ${calibrationKnownMm} mm line on ruler`);
                }}
                className="flex-1 h-7 px-2 rounded bg-emerald-50 dark:bg-lime-400/15 border border-emerald-400/70 dark:border-lime-400/50 text-emerald-800 dark:text-lime-300 text-[11px] font-semibold hover:bg-emerald-100 dark:hover:bg-lime-400/25"
              >
                Draw Ruler
              </button>
            </div>
          </div>

          {/* Inter-Plane Angle Calculator */}
          <div className="flex flex-col gap-1.5 pb-2.5 border-b border-slate-200 dark:border-white/[0.07]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-200">
                Inter-Plane Angle
              </span>
              {measuredAngleDeg !== null && (
                <span
                  data-testid="freelab-angle-readout"
                  className="font-mono font-bold text-emerald-700 dark:text-emerald-300"
                >
                  {measuredAngleDeg.toFixed(1)}° / {(180 - measuredAngleDeg).toFixed(1)}°
                </span>
              )}
            </div>
            {state.planes.length >= 2 ? (
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  aria-label="First plane for angle"
                  value={anglePlaneAId}
                  onChange={(e) => setAnglePlaneAId(e.target.value)}
                  className="h-7 px-1.5 rounded bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-[11px] text-slate-800 dark:text-slate-200"
                >
                  {state.planes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Second plane for angle"
                  value={anglePlaneBId}
                  onChange={(e) => setAnglePlaneBId(e.target.value)}
                  className="h-7 px-1.5 rounded bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-[11px] text-slate-800 dark:text-slate-200"
                >
                  {state.planes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Draw at least 2 reference planes (e.g. SN Plane &amp; U1 Long Axis) to
                measure angles automatically.
              </p>
            )}
          </div>

          {/* Reference Planes List */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-200">
                Planes ({state.planes.length}) &amp; Traces ({state.outlines.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setTool('plane');
                  onShowGestureToast('Drag to draw Reference Plane');
                }}
                className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
              >
                + Plane
              </button>
            </div>
            <div className="flex flex-col gap-1 max-h-40 overflow-y-auto">
              {state.planes.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-2 py-1 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/[0.08] text-[11px]"
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="text-slate-800 dark:text-slate-200 truncate">{p.name}</span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {computeLineLengthMm(p.p1, p.p2, pxPerMm)}mm
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${p.name}`}
                    onClick={() =>
                      onUpdateState(
                        {
                          ...state,
                          planes: state.planes.filter((item) => item.id !== p.id),
                        },
                        true
                      )
                    }
                    className="text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 p-0.5"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {state.outlines.map((ol) => (
                <div
                  key={ol.id}
                  className="flex items-center justify-between px-2 py-1 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/[0.08] text-[11px]"
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: ol.color }}
                    />
                    <span className="text-slate-800 dark:text-slate-200 truncate">{ol.name}</span>
                    <span className="text-[10px] text-slate-500">Trace</span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${ol.name}`}
                    onClick={() =>
                      onUpdateState(
                        {
                          ...state,
                          outlines: state.outlines.filter((item) => item.id !== ol.id),
                        },
                        true
                      )
                    }
                    className="text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 p-0.5"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'display',
      label: 'Display',
      title: 'Acetate Mode & Image Clarity',
      icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
      accent: 'amber',
      content: (
        <div className="flex flex-col gap-3">
          {/* Radiograph Visual Filter */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-200">
              Image Enhancement
            </span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'original', label: 'Original' },
                  { id: 'radiograph_crisp', label: 'X-Ray Crisp' },
                  { id: 'inverted_xray', label: 'Invert X-Ray' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() =>
                    onUpdateState({ ...state, radiographFilter: f.id }, false)
                  }
                  className={`h-7 rounded-md text-[11px] font-semibold border ${
                    state.radiographFilter === f.id
                      ? 'bg-sky-50 dark:bg-sky-400/20 border-sky-500 dark:border-sky-400/70 text-sky-800 dark:text-sky-300'
                      : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <StepperSlider
            label="Acetate Region Opacity"
            ariaLabel="Acetate Region Opacity"
            value={Math.round(state.acetateGhostOpacity * 100)}
            valueDisplay={`${Math.round(state.acetateGhostOpacity * 100)}%`}
            min={30}
            max={100}
            step={5}
            accent="sky"
            onChange={(val) =>
              onUpdateState(
                {
                  ...state,
                  acetateGhostOpacity: val / 100,
                },
                false
              )
            }
          />

          <StepperSlider
            label="Before vs Simulated Mix"
            ariaLabel="Before vs Simulated Mix"
            value={blendMix}
            valueDisplay={`${blendMix}%`}
            min={0}
            max={100}
            step={5}
            accent="emerald"
            onChange={(val) => setBlendMix(Math.round(val))}
          />

          <div className="flex flex-col divide-y divide-slate-200 dark:divide-white/[0.06] text-xs text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-white/[0.07]">
            <label className="min-h-[36px] flex items-center justify-between cursor-pointer">
              <span>Show Region Names &amp; Δmm</span>
              <input
                type="checkbox"
                checked={showRegionLabels}
                onChange={(e) => setShowRegionLabels(e.target.checked)}
                className="w-4 h-4 accent-sky-600 dark:accent-sky-400"
              />
            </label>
            <label className="min-h-[36px] flex items-center justify-between cursor-pointer">
              <span>Show CRes / Hinge Pivot</span>
              <input
                type="checkbox"
                checked={showPivots}
                onChange={(e) => setShowPivots(e.target.checked)}
                className="w-4 h-4 accent-amber-600 dark:accent-amber-400"
              />
            </label>
            <label className="min-h-[36px] flex items-center justify-between cursor-pointer">
              <span>Show Day-1 Ghost Outlines</span>
              <input
                type="checkbox"
                checked={showStartGhosts}
                onChange={(e) => setShowStartGhosts(e.target.checked)}
                className="w-4 h-4 accent-sky-600 dark:accent-sky-400"
              />
            </label>
            <label className="min-h-[36px] flex items-center justify-between cursor-pointer">
              <span>Show Planes &amp; Extra Traces</span>
              <input
                type="checkbox"
                checked={showPlanesAndLines}
                onChange={(e) => setShowPlanesAndLines(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 dark:accent-emerald-400"
              />
            </label>
            <label className="min-h-[36px] flex items-center justify-between cursor-pointer">
              <span>Show mm Calibration Ruler</span>
              <input
                type="checkbox"
                data-testid="freelab-show-ruler-checkbox"
                checked={showCalibrationRuler}
                onChange={(e) => setShowCalibrationRuler(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 dark:accent-lime-400"
              />
            </label>
          </div>
        </div>
      ),
    },
  ];

  const hasMovedCutout = useMemo(
    () =>
      state.regions.some(
        (r) => Math.abs(r.dx) > 0.5 || Math.abs(r.dy) > 0.5 || Math.abs(r.rotDeg) > 0.2
      ),
    [state.regions]
  );

  const freeLabGuided = useMemo(
    () =>
      resolveFreeLabGuidedSteps({
        hasImage: Boolean(sourceCanvas),
        cutoutCount: state.regions.length,
        hasMovedCutout,
        activeTool: tool,
      }),
    [sourceCanvas, state.regions.length, hasMovedCutout, tool]
  );

  const handleSelectFreeLabGuidedStep = (stepId: string) => {
    if (stepId === 'upload') {
      fileInputRef.current?.click();
    } else if (stepId === 'cut') {
      setTool('region');
      onShowGestureToast(`Outline "${nextRegionName}" on Image`);
    } else if (stepId === 'move') {
      setTool('move');
      setActiveDrawerSection('region');
      onShowGestureToast('Drag or rotate your selected region');
    } else if (stepId === 'share') {
      setSplitActive(true);
      onShowGestureToast('Before / After Comparison View');
    }
  };

  // --- Top Stage Strip ---
  const stageTopBar = (
    <>
      <ClinicalTooltip
        placement="bottom"
        label="Upload Image or X-Ray"
        hint="Load any OPG, lateral ceph, CBCT slice, or intraoral photo"
      >
        <button
          type="button"
          data-testid="freelab-upload-btn"
          onClick={() => fileInputRef.current?.click()}
          className="h-7 px-2.5 rounded-lg bg-sky-50 dark:bg-sky-400/15 border border-sky-300 dark:border-sky-400/50 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-400/25 text-[11.5px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Upload className="w-3 h-3" />
          <span className="hidden sm:inline">Upload Image / X-Ray</span>
          <span className="sm:hidden">Upload</span>
        </button>
      </ClinicalTooltip>

      {sourceCanvas && onRemoveImage && (
        <ClinicalTooltip
          placement="bottom"
          accent="rose"
          label="Remove Image"
          hint="Clear this Free-Form Lab image & regions from the case and cloud"
        >
          <button
            type="button"
            data-testid="freelab-remove-image-btn"
            aria-label="Remove Free-Form Lab Image"
            onClick={onRemoveImage}
            className="h-7 w-7 rounded-lg bg-rose-50 dark:bg-rose-500/12 border border-rose-300 dark:border-rose-400/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/22 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </ClinicalTooltip>
      )}

      {!patientMode && (
        <ClinicalTooltip
          placement="bottom"
          accent="amber"
          label={tool === 'region' ? 'Finish Region Outline' : 'New Movable Region'}
          shortcut="R"
          hint="Trace an anatomical boundary to detach and simulate movement"
        >
          <button
            type="button"
            data-testid="freelab-quick-outline-btn"
            onClick={() => {
              const next = tool === 'region' ? 'move' : 'region';
              setTool(next);
              onShowGestureToast(
                next === 'region'
                  ? `Outline "${nextRegionName}" on Image`
                  : 'Move & Pivot Mode'
              );
            }}
            className={`h-7 px-2.5 rounded-lg text-[11.5px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tool === 'region'
                ? 'bg-amber-500 dark:bg-amber-400 text-white dark:text-slate-950'
                : 'bg-amber-50 dark:bg-amber-400/12 border border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-400/20'
            }`}
          >
            <Scissors className="w-3 h-3" />
            <span>{tool === 'region' ? 'Outlining…' : 'New Region'}</span>
          </button>
        </ClinicalTooltip>
      )}
    </>
  );

  // Contextual sub-bar for active creation tool
  const stageSubBar = !patientMode
    ? tool === 'region'
      ? (
          <div
            data-testid="freelab-region-subbar"
            className="w-full flex items-center gap-2 text-[11.5px] overflow-x-auto no-scrollbar"
          >
            <span className="font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0">
              Trace Region:
            </span>
            <input
              type="text"
              data-testid="freelab-new-region-name"
              value={nextRegionName}
              onChange={(e) => setNextRegionName(e.target.value.slice(0, 48))}
              placeholder="Custom region name..."
              className="h-6 px-2 rounded-md bg-white dark:bg-slate-950 border border-amber-400/70 dark:border-amber-400/50 text-xs text-slate-900 dark:text-slate-100 w-36 shrink-0 focus:outline-none"
            />
            <div className="flex items-center gap-1 shrink-0">
              {FREE_REGION_PRESETS.slice(0, 5).map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setNextRegionName(preset.name);
                    setNextRegionColor(preset.color);
                  }}
                  className={`h-6 px-2 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                    nextRegionName === preset.name
                      ? 'bg-amber-100 dark:bg-amber-400/20 border-amber-500 dark:border-amber-400 text-amber-900 dark:text-amber-200'
                      : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {preset.name.split(' ')[0]}
                </button>
              ))}
            </div>
            <select
              aria-label="New region fill style"
              value={nextRegionFillMode}
              onChange={(e) =>
                setNextRegionFillMode(e.target.value as FreeRegionFillMode)
              }
              className="h-6 px-1.5 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-[11px] text-slate-800 dark:text-slate-200 shrink-0 cursor-pointer"
            >
              <option value="acetate_ghost">Acetate Ghost</option>
              <option value="dark_radiograph">Dark X-Ray Fill</option>
              <option value="custom_color">Color Fill</option>
            </select>
          </div>
        )
      : tool === 'plane'
      ? (
          <div className="w-full flex items-center gap-2 text-[11.5px] overflow-x-auto no-scrollbar">
            <span className="font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap shrink-0">
              Drag Reference Plane:
            </span>
            <input
              type="text"
              value={nextPlaneName}
              onChange={(e) => setNextPlaneName(e.target.value.slice(0, 40))}
              className="h-6 px-2 rounded-md bg-white dark:bg-slate-950 border border-emerald-400/70 dark:border-emerald-400/50 text-xs text-slate-900 dark:text-slate-100 w-32 shrink-0"
            />
            {REFERENCE_PLANE_PRESETS.slice(0, 5).map((pr) => (
              <button
                key={pr.name}
                type="button"
                onClick={() => {
                  setNextPlaneName(pr.name);
                  setNextPlaneColor(pr.color);
                }}
                className="h-6 px-2 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] text-[11px] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                {pr.name}
              </button>
            ))}
          </div>
        )
      : tool === 'outline'
      ? (
          <div className="w-full flex items-center gap-2 text-[11.5px]">
            <span className="font-semibold text-sky-800 dark:text-sky-300 whitespace-nowrap">
              Sketch Extra Outline:
            </span>
            <input
              type="text"
              value={nextOutlineName}
              onChange={(e) => setNextOutlineName(e.target.value.slice(0, 40))}
              className="h-6 px-2 rounded-md bg-white dark:bg-slate-950 border border-sky-400/70 dark:border-sky-400/50 text-xs text-slate-900 dark:text-slate-100 w-36"
            />
            <input
              type="color"
              value={nextOutlineColor}
              onChange={(e) => setNextOutlineColor(e.target.value)}
              className="w-6 h-6 bg-transparent border-0 cursor-pointer"
            />
            <label className="flex items-center gap-1 text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={nextOutlineDashed}
                onChange={(e) => setNextOutlineDashed(e.target.checked)}
                className="accent-sky-600 dark:accent-sky-400"
              />
              Dashed
            </label>
          </div>
        )
      : tool === 'calibrate'
      ? (
          <div className="w-full flex items-center gap-2 text-[11.5px]">
            <span className="font-semibold text-emerald-800 dark:text-lime-300">
              Drag a line across a known distance on your radiograph:
            </span>
            <input
              type="number"
              min="1"
              max="200"
              value={calibrationKnownMm}
              onChange={(e) =>
                setCalibrationKnownMm(Math.max(1, parseFloat(e.target.value) || 10))
              }
              className="w-16 h-6 px-2 rounded-md bg-white dark:bg-slate-950 border border-emerald-400/70 dark:border-lime-400/50 font-mono text-xs text-slate-900 dark:text-slate-100"
            />
            <span className="text-slate-700 dark:text-slate-300">mm</span>
          </div>
        )
      : undefined
    : undefined;

  const stageTelemetry = selectedRegion && selectedTransform ? (
    <>
      <span className="text-slate-900 dark:text-slate-200 font-semibold">{selectedRegion.name}</span>
      <span aria-hidden="true">·</span>
      <span>
        ΔX {(selectedTransform.netDxPx / pxPerMm).toFixed(1)}mm
      </span>
      <span aria-hidden="true">·</span>
      <span>
        ΔY {(-selectedTransform.netDyPx / pxPerMm).toFixed(1)}mm
      </span>
      <span aria-hidden="true">·</span>
      <span className="text-amber-700 dark:text-amber-300">
        {selectedTransform.totalRotDeg.toFixed(1)}°
      </span>
      {measuredAngleDeg !== null && (
        <>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-700 dark:text-emerald-300">∠ {measuredAngleDeg.toFixed(1)}°</span>
        </>
      )}
    </>
  ) : (
    <span>{state.regions.length} regions · {pxPerMm.toFixed(1)} px/mm</span>
  );

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f && f.type.startsWith('image/')) {
          onUploadImage(f);
          setTool('region');
          onShowGestureToast('Image Loaded · Trace Any Custom Region');
        }
      }}
      className="flex-1 flex flex-col min-h-0 overflow-hidden relative"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            onUploadImage(f);
            setTool('region');
            onShowGestureToast('Image Loaded · Trace Any Custom Region');
            e.target.value = '';
          }
        }}
      />

      {isDragOver && (
        <div className="absolute inset-3 z-50 rounded-2xl border-2 border-dashed border-sky-500 dark:border-sky-400 bg-white/92 dark:bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Upload className="w-8 h-8 text-sky-600 dark:text-sky-400" />
          <span className="text-sm font-semibold text-sky-900 dark:text-sky-200">
            Drop Radiograph or Photo into Free-Form Clinical Lab
          </span>
        </div>
      )}

      <StudioShell
        formFactor={formFactor}
        handedness={handedness}
        onToggleHandedness={onToggleHandedness}
        patientMode={patientMode}
        onTogglePatientMode={onTogglePatientMode}
        inputMode={inputMode}
        stylusDetected={stylusDetected}
        onToggleInputMode={onToggleInputMode}
        activeStudioMode={activeStudioMode}
        onSelectStudioMode={onSelectStudioMode}
        tools={railTools}
        activeTool={tool}
        onSelectTool={(id) => setTool(id as FreeLabTool)}
        quickActions={railActions}
        sections={drawerSections}
        activeSectionId={activeDrawerSection}
        onSelectSection={setActiveDrawerSection}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={onUndo}
        onRedo={onRedo}
        zoom={zoom}
        onSetZoom={(nextZ) => applyZoomSafely(nextZ)}
        onPanDelta={(dx, dy) =>
          setPan((prev) =>
            clampPanForZoom(zoom, { x: prev.x + dx, y: prev.y + dy }, CANVAS_W, CANVAS_H)
          )
        }
        onZoomIn={() => applyZoomSafely(zoom + 0.25)}
        onZoomOut={() => applyZoomSafely(zoom - 0.25)}
        onFitScreen={onFitScreen}
        scenarios={scenarios}
        activeScenarioId={activeScenarioId}
        onSelectScenario={onSelectScenario}
        onSaveScenario={onSaveScenario}
        peekingBefore={peekingBefore}
        onPeekBeforeChange={setPeekingBefore}
        splitActive={splitActive}
        splitPercent={splitPercent}
        onToggleSplit={() => setSplitActive((v) => !v)}
        onSplitPercentChange={setSplitPercent}
        stageTopBar={stageTopBar}
        stageSubBar={stageSubBar}
        stageTelemetry={stageTelemetry}
        guidedSteps={freeLabGuided.steps}
        nextStepHelper={freeLabGuided.nextStepHelper}
        onSelectGuidedStep={handleSelectFreeLabGuidedStep}
        shortcutsHelp={FREELAB_SHORTCUTS}
        onExportGif={onExportGif}
        exportingGifPct={exportingGifPct}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          data-testid="freelab-canvas"
          onWheel={handleWheel}
          onContextMenu={(e) => {
            e.preventDefault();
            if (!patientMode) setRadialMenu({ open: true, x: e.clientX, y: e.clientY });
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`aspect-[900/660] max-w-full max-h-full w-auto h-auto rounded-xl border border-slate-300/80 dark:border-white/[0.08] bg-[#060911] shadow-md dark:shadow-[0_20px_60px_rgba(0,0,0,0.75)] touch-none ${
            tool === 'pan' ? 'cursor-grab' : 'cursor-crosshair'
          }`}
        />
        {!patientMode && !sourceCanvas && (
          <ClinicalEmptyCanvasOverlay
            testId="freelab-empty-dropzone"
            accent="amber"
            title="Upload Radiograph or Clinical Photo"
            subtitle="Load any OPG, lateral ceph, CBCT slice, or clinical photo to trace movable regions, reference planes, and VTO pivots."
            buttonLabel="Upload Image / X-Ray"
            onUploadClick={() => fileInputRef.current?.click()}
          />
        )}
      </StudioShell>

      <RadialQuickMenu
        open={radialMenu.open}
        x={radialMenu.x}
        y={radialMenu.y}
        items={radialItems}
        onClose={() => setRadialMenu((r) => ({ ...r, open: false }))}
      />
    </div>
  );
};
