import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Scissors,
  Move,
  Magnet,
  RotateCcw,
  Upload,
  Ghost,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Trash2,
  Spline,
  Hand,
  Maximize2,
  Eye,
  EyeOff,
  Copy,
  FlipHorizontal2,
  RotateCw,
  CheckCircle2,
  SlidersHorizontal,
  LayoutGrid,
  SplitSquareHorizontal,
  Pipette,
  Ruler,
  Scale,
  Crosshair,
  Compass,
  Lock,
  Unlock,
} from 'lucide-react';
import { ClinicalTooltip } from './ClinicalTooltip';
import { OcclusalSpacePanel } from './OcclusalSpacePanel';
import {
  OcclusalArchCalibration,
  OcclusalCalibrationMap,
  computeBoltonAnalysis,
  computeOcclusalSpaceAnalysis,
  createDefaultOcclusalArchCalibration,
  createDefaultOcclusalCalibrationMap,
} from '../utils/occlusalSpaceMath';
import {
  ARCH_CONTROL_HANDLE_ORDER,
  ArchControlHandleId,
  ArchFormPreset,
  OcclusalAnchorStrategy,
  OcclusalArchSplineState,
  OcclusalThreePointRef,
  ToothAnatomicalFrame,
  adaptStickersToArchSpline,
  alignThreePointRefToStickers,
  buildArchSplineFromThreePoints,
  computeArchPerimeterDeltaMm,
  computeOrientationFrame,
  evaluateArchSplineCurve,
  getThreePointPrompt,
  inferThreePointRefFromCurve,
  resolveToothAnatomicalFrame,
  updateSplineHandle,
} from '../utils/occlusalArchSpline';
import { ClinicalEmptyCanvasOverlay } from './ClinicalEmptyCanvasOverlay';
import {
  Point2D,
  PX_PER_MM,
  IntraoralArchView,
  FDI_UPPER_ORDER,
  FDI_LOWER_ORDER,
  getFdiToothLabel,
  getFdiListForView,
  getNextUnmarkedFdi,
  smoothStylusStroke,
  prepareClosedToothPolygon,
  snapStickersToArchCurve,
} from '../utils/orthoMath';
import {
  CANVAS_W,
  CANVAS_H,
  ToothStickerWithCanvas,
  extractStickerFromPolygon,
  duplicateToothSticker,
  rebuildHealedCanvas,
} from '../utils/demoCaseGenerator';
import {
  DEFAULT_GUM_FILL_HEX,
  CLINICAL_GUM_SWATCHES,
  normalizeHexColor,
  sampleCanvasColorHex,
} from '../utils/canvasEngines';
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
  computeLoupeCorner,
  computeClinicalArchSummary,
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
import { resolveOcclusalGuidedSteps } from '../utils/uiPreferences';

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

function getStickerWidthMm(s: ToothStickerWithCanvas): number {
  if (s.iprMm > 0.001) return Number((-s.iprMm).toFixed(1));
  if (s.scaleX > 1.001) {
    return Number(((s.scaleX - 1) / 0.14).toFixed(1));
  }
  return 0;
}

const OCCLUSAL_SHORTCUTS = [
  { keys: 'V / O / L / A / I / H', desc: 'Move · 3-Pt Orient · Mark FDI · Trace Arch · Gum · Pan' },
  { keys: 'Hold B', desc: 'Instant peek at Day-1 original photo' },
  { keys: 'S', desc: 'Toggle interactive Before/After split curtain' },
  { keys: 'Arrow Keys', desc: 'Nudge selected tooth by 0.5 mm' },
  { keys: 'Q / E', desc: 'Rotate selected tooth −3° / +3°' },
  { keys: '0 / Double-Tap', desc: 'Fit clinical photo to 100%' },
  { keys: 'P', desc: 'Toggle Patient Consultation Mode' },
  { keys: '2-Finger / 3-Finger Tap', desc: 'Undo / Redo on touch & tablet' },
];

interface Occlusal2DStudioProps {
  formFactor: DeviceFormFactor;
  intraView: IntraoralArchView;
  setIntraView: (v: IntraoralArchView) => void;
  origCanvas: HTMLCanvasElement | null;
  healedCanvas: HTMLCanvasElement | null;
  stickers: ToothStickerWithCanvas[];
  archCurve: Point2D[];
  upperStickers?: ToothStickerWithCanvas[];
  upperArchCurve?: Point2D[];
  lowerStickers?: ToothStickerWithCanvas[];
  lowerArchCurve?: Point2D[];
  occlusalCalibration?: OcclusalCalibrationMap;
  onUpdateOcclusalCalibration?: (
    view: IntraoralArchView,
    nextCal: OcclusalArchCalibration
  ) => void;
  onUpdateIntraState: (
    nextStickers: ToothStickerWithCanvas[],
    nextArch: Point2D[],
    recordHistory?: boolean
  ) => void;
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
  onUploadPhoto: (file: File) => void;
  onRemovePhoto?: () => void;
  onResetCaseView: () => void;
  gumFillColor?: string;
  onChangeGumFillColor?: (hex: string) => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  exportFrameRef?: React.MutableRefObject<
    ((targetCanvas: HTMLCanvasElement, progress01: number) => void) | null
  >;
  onExportGif?: () => void;
  exportingGifPct?: number | null;
  activeStudioMode?: 'occlusal' | 'profile' | 'freelab' | 'ceph';
  onSelectStudioMode?: (mode: 'occlusal' | 'profile' | 'freelab' | 'ceph') => void;
}

export const Occlusal2DStudio: React.FC<Occlusal2DStudioProps> = ({
  formFactor,
  intraView,
  setIntraView,
  origCanvas,
  healedCanvas,
  stickers,
  archCurve,
  upperStickers,
  upperArchCurve,
  lowerStickers,
  lowerArchCurve,
  occlusalCalibration,
  onUpdateOcclusalCalibration,
  onUpdateIntraState,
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
  onUploadPhoto,
  onRemovePhoto,
  onResetCaseView,
  gumFillColor: gumFillColorProp,
  onChangeGumFillColor,
  canvasRef,
  exportFrameRef,
  onExportGif,
  exportingGifPct,
  activeStudioMode = 'occlusal',
  onSelectStudioMode,
}) => {
  const [tool, setTool] = useState<
    'move' | 'orient3pt' | 'lasso' | 'arch' | 'calibrate' | 'eyedropper' | 'setAxis' | 'pan'
  >('move');
  const [pending3Pt, setPending3Pt] = useState<Point2D[]>([]);
  const [axisPendingM, setAxisPendingM] = useState<Point2D | null>(null);
  const [splineByView, setSplineByView] = useState<
    Record<'upper' | 'lower', OcclusalArchSplineState | null>
  >({ upper: null, lower: null });
  const [showSymmetryGuides, setShowSymmetryGuides] = useState<boolean>(true);
  const [anchorStrategy, setAnchorStrategy] =
    useState<OcclusalAnchorStrategy>('balanced');
  const [liveFollowArch, setLiveFollowArch] = useState<boolean>(false);
  const [showArchWidthGuides, setShowArchWidthGuides] = useState<boolean>(false);
  const [rulerPendingP1, setRulerPendingP1] = useState<Point2D | null>(null);
  const [localCalibrationMap, setLocalCalibrationMap] =
    useState<OcclusalCalibrationMap>(() =>
      createDefaultOcclusalCalibrationMap()
    );
  const effectiveCalibrationMap = occlusalCalibration || localCalibrationMap;
  const activeCalibration =
    effectiveCalibrationMap[intraView] ||
    createDefaultOcclusalArchCalibration(intraView);
  const updateActiveCalibration = useCallback(
    (nextCal: OcclusalArchCalibration) => {
      setLocalCalibrationMap((prev) => ({ ...prev, [intraView]: nextCal }));
      onUpdateOcclusalCalibration?.(intraView, nextCal);
    },
    [intraView, onUpdateOcclusalCalibration]
  );
  const [localGumColor, setLocalGumColor] = useState<string>(DEFAULT_GUM_FILL_HEX);
  const gumFillColor = normalizeHexColor(
    gumFillColorProp ?? localGumColor,
    DEFAULT_GUM_FILL_HEX
  );
  const updateGumFillColor = useCallback(
    (nextHex: string) => {
      const norm = normalizeHexColor(nextHex, DEFAULT_GUM_FILL_HEX);
      setLocalGumColor(norm);
      onChangeGumFillColor?.(norm);
    },
    [onChangeGumFillColor]
  );
  const [eyedropperHover, setEyedropperHover] = useState<{
    pt: Point2D;
    hex: string;
  } | null>(null);
  // Start with Controls drawer closed so the clinical photo immediately occupies maximum screen area;
  // opening Controls smoothly push-reflows the stage side-by-side (desktop) or split-flex (mobile).
  const [activeDrawerSection, setActiveDrawerSection] = useState<string | null>(
    null
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    stickers[3]?.id || stickers[0]?.id || null
  );
  const [activeLassoPts, setActiveLassoPts] = useState<Point2D[]>([]);
  const [loupePt, setLoupePt] = useState<Point2D | null>(null);

  // Per-view photo & arch rotation degrees (-180..+180)
  const [viewRotationMap, setViewRotationMap] = useState<
    Record<IntraoralArchView, number>
  >({ upper: 0, lower: 0, frontal: 0 });
  const viewRotationDeg = viewRotationMap[intraView] ?? 0;

  const setViewRotationDeg = useCallback(
    (nextDeg: number) => {
      let normalized = ((nextDeg + 180) % 360 + 360) % 360 - 180;
      if (normalized === -180 && nextDeg > 0) normalized = 180;
      setViewRotationMap((prev) => ({ ...prev, [intraView]: normalized }));
    },
    [intraView]
  );

  // Batch Multi-Tooth Marking + FDI Annotation State
  const [frontalMarkArch, setFrontalMarkArch] = useState<'upper' | 'lower'>(
    'upper'
  );
  const [markingFdi, setMarkingFdi] = useState<string>(() =>
    getNextUnmarkedFdi(
      stickers.map((s) => s.fdi),
      intraView,
      'upper'
    )
  );

  // Clean visual overlay & comparison state
  const [showSelectionBox, setShowSelectionBox] = useState<boolean>(true);
  const [showFdiLabels, setShowFdiLabels] = useState<boolean>(true);
  const [showStartGhosts, setShowStartGhosts] = useState<boolean>(true);
  const [showArchCurve, setShowArchCurve] = useState<boolean>(true);
  const [showDisplacementVectors, setShowDisplacementVectors] =
    useState<boolean>(true);
  const [showSmileGuide, setShowSmileGuide] = useState<boolean>(false);
  const [blendMix, setBlendMix] = useState<number>(100);
  const [peekingBefore, setPeekingBefore] = useState<boolean>(false);
  const [splitActive, setSplitActive] = useState<boolean>(false);
  const [splitPercent, setSplitPercent] = useState<number>(55);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [radialMenu, setRadialMenu] = useState<{
    open: boolean;
    x: number;
    y: number;
  }>({ open: false, x: 0, y: 0 });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<TapRecord | null>(null);

  const activePointersRef = useRef<
    Map<number, { x: number; y: number; startX: number; startY: number }>
  >(new Map());

  const gestureMetaRef = useRef<{
    maxPointers: number;
    startTime: number;
    maxTravel: number;
    longPressFired: boolean;
  }>({
    maxPointers: 0,
    startTime: 0,
    maxTravel: 0,
    longPressFired: false,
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
    type: 'moveTooth' | 'rotateTooth' | 'lasso' | 'arch' | 'pan' | 'splineHandle';
    stickerId?: string;
    handleId?: ArchControlHandleId;
    offsetX?: number;
    offsetY?: number;
    startScreenPt?: { x: number; y: number };
    origPan?: { x: number; y: number };
    pts?: Point2D[];
    latestStickers?: ToothStickerWithCanvas[];
    latestCurve?: Point2D[];
    latestSpline?: OcclusalArchSplineState;
  } | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearLongPress();
  }, []);

  useEffect(() => {
    setActiveDrawerSection(null);
  }, [formFactor]);

  const activeMarkFdiList = useMemo<readonly string[]>(
    () =>
      intraView === 'frontal'
        ? frontalMarkArch === 'upper'
          ? FDI_UPPER_ORDER
          : FDI_LOWER_ORDER
        : getFdiListForView(intraView),
    [intraView, frontalMarkArch]
  );

  // Keep active marking FDI synced to the active arch (Upper vs Lower vs Frontal)
  useEffect(() => {
    if (!activeMarkFdiList.includes(markingFdi)) {
      setMarkingFdi(
        getNextUnmarkedFdi(
          stickers.map((s) => s.fdi),
          intraView,
          frontalMarkArch
        )
      );
    }
  }, [activeMarkFdiList, markingFdi, stickers, intraView, frontalMarkArch]);

  useEffect(() => {
    if (stickers.length === 0) {
      setSelectedId(null);
    } else if (!selectedId || !stickers.some((s) => s.id === selectedId)) {
      const defaultTooth =
        stickers.find((s) => s.fdi === '13' || s.fdi === '43') || stickers[0];
      setSelectedId(defaultTooth.id);
    }
  }, [stickers, selectedId]);

  // Auto-initialize a 3-point reference spline from an existing Upper/Lower curve if none has been placed yet
  useEffect(() => {
    if (intraView !== 'upper' && intraView !== 'lower') return;
    if (splineByView[intraView] || archCurve.length < 5) return;
    const inferred = inferThreePointRefFromCurve(intraView, archCurve);
    if (!inferred) return;
    const { ref: aligned } = alignThreePointRefToStickers(inferred, stickers);
    const built = buildArchSplineFromThreePoints(aligned, 'ovoid', true);
    setSplineByView((prev) =>
      prev[intraView] ? prev : { ...prev, [intraView]: built }
    );
  }, [intraView, archCurve, splineByView, stickers]);

  // Clear in-progress 3-point / M->D axis clicks if user switches arch view or selected tooth
  useEffect(() => {
    setPending3Pt([]);
    setAxisPendingM(null);
    if (tool === 'setAxis') setTool('move');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intraView]);

  useEffect(() => {
    setAxisPendingM(null);
  }, [selectedId]);

  const activeSpline: OcclusalArchSplineState | null =
    intraView === 'upper' || intraView === 'lower'
      ? splineByView[intraView]
      : null;

  const activeOrientationFrame = useMemo(
    () => (activeSpline ? computeOrientationFrame(activeSpline.refPoints) : null),
    [activeSpline]
  );

  // Per-tooth anatomical Mesio-Distal (MD) and outward Buccal-Lingual (BL) coordinate frames
  const toothFramesById = useMemo(() => {
    const map = new Map<string, ToothAnatomicalFrame>();
    for (const s of stickers) {
      map.set(
        s.id,
        resolveToothAnatomicalFrame(s, intraView, activeSpline, archCurve)
      );
    }
    return map;
  }, [stickers, intraView, activeSpline, archCurve]);

  const selectedSticker = stickers.find((s) => s.id === selectedId) || null;
  const selectedAtomFrame = selectedSticker
    ? toothFramesById.get(selectedSticker.id) || null
    : null;
  const archSummary = useMemo(
    () => computeClinicalArchSummary(stickers),
    [stickers]
  );
  const spaceAnalysis = useMemo(
    () =>
      computeOcclusalSpaceAnalysis(
        intraView,
        stickers,
        archCurve,
        activeCalibration
      ),
    [intraView, stickers, archCurve, activeCalibration]
  );
  const activePxPerMm = spaceAnalysis.scale.pxPerMm || PX_PER_MM;
  const resolvedUpperStickers =
    intraView === 'upper' ? stickers : upperStickers || [];
  const resolvedUpperCurve =
    intraView === 'upper' ? archCurve : upperArchCurve || [];
  const resolvedLowerStickers =
    intraView === 'lower' ? stickers : lowerStickers || [];
  const resolvedLowerCurve =
    intraView === 'lower' ? archCurve : lowerArchCurve || [];
  const boltonBaseline = useMemo(
    () =>
      computeBoltonAnalysis(
        resolvedUpperStickers,
        resolvedUpperCurve,
        effectiveCalibrationMap.upper,
        resolvedLowerStickers,
        resolvedLowerCurve,
        effectiveCalibrationMap.lower,
        false
      ),
    [
      resolvedUpperStickers,
      resolvedUpperCurve,
      effectiveCalibrationMap.upper,
      resolvedLowerStickers,
      resolvedLowerCurve,
      effectiveCalibrationMap.lower,
    ]
  );
  const boltonPostIpr = useMemo(
    () =>
      computeBoltonAnalysis(
        resolvedUpperStickers,
        resolvedUpperCurve,
        effectiveCalibrationMap.upper,
        resolvedLowerStickers,
        resolvedLowerCurve,
        effectiveCalibrationMap.lower,
        true
      ),
    [
      resolvedUpperStickers,
      resolvedUpperCurve,
      effectiveCalibrationMap.upper,
      resolvedLowerStickers,
      resolvedLowerCurve,
      effectiveCalibrationMap.lower,
    ]
  );

  // Deterministically rebuild healed gingival background whenever non-duplicate tooth outlines change
  // so deleting or re-marking any tooth immediately restores the crisp original photo underneath.
  const healedSignature = useMemo(
    () =>
      stickers
        .filter((s) => !s.isDuplicate)
        .map((s) => `${s.id}:${s.polyLocal.length}`)
        .join('|'),
    [stickers]
  );
  const stickersForHealRef = useRef(stickers);
  stickersForHealRef.current = stickers;

  const effectiveHealedCanvas = useMemo(() => {
    if (!origCanvas) return healedCanvas;
    return rebuildHealedCanvas(origCanvas, stickersForHealRef.current, gumFillColor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origCanvas, healedSignature, gumFillColor]);

  const handleDeleteToothById = useCallback(
    (toothId: string, remarkFdiAfter?: string) => {
      const target = stickers.find((s) => s.id === toothId);
      const nextStickers = stickers.filter((s) => s.id !== toothId);
      onUpdateIntraState(nextStickers, archCurve, true);
      if (remarkFdiAfter) {
        setMarkingFdi(remarkFdiAfter);
        onShowGestureToast(`Cleared #${remarkFdiAfter} · Ready to Re-mark`);
      } else if (target) {
        onShowGestureToast(`Deleted #${target.fdi} · Photo Restored`);
      }
    },
    [stickers, archCurve, onUpdateIntraState, onShowGestureToast]
  );

  const handleRemarkTooth = useCallback(
    (target: ToothStickerWithCanvas) => {
      const nextStickers = stickers.filter((s) => s.id !== target.id);
      onUpdateIntraState(nextStickers, archCurve, true);
      setMarkingFdi(target.fdi);
      setTool('lasso');
      setShowFdiLabels(true);
      setShowStartGhosts(true);
      onShowGestureToast(`Re-mark #${target.fdi} · Trace Tooth Outline`);
    },
    [stickers, archCurve, onUpdateIntraState, onShowGestureToast]
  );

  const updateSelectedSticker = useCallback(
    (
      updater: (s: ToothStickerWithCanvas) => ToothStickerWithCanvas,
      commitHistory = true
    ) => {
      if (!selectedId) return;
      const nextStickers = stickers.map((s) =>
        s.id === selectedId ? updater(s) : s
      );
      onUpdateIntraState(nextStickers, archCurve, commitHistory);
    },
    [selectedId, stickers, archCurve, onUpdateIntraState]
  );

  const nudgeSelected = useCallback(
    (dxMm: number, dyMm: number) => {
      updateSelectedSticker(
        (s) => ({
          ...s,
          x: s.x + dxMm * PX_PER_MM,
          y: s.y + dyMm * PX_PER_MM,
        }),
        true
      );
    },
    [updateSelectedSticker]
  );

  // Laptop Keyboard Shortcuts (Instant Chairside Speed)
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) =>
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'v') {
        setTool('move');
        onShowGestureToast('Move & Rotate');
      } else if (key === 'o' && !patientMode && intraView !== 'frontal') {
        setPending3Pt([]);
        setTool('orient3pt');
        onShowGestureToast(getThreePointPrompt(intraView, 0));
      } else if (key === 'l' && !patientMode) {
        setTool('lasso');
        onShowGestureToast('Lasso Tooth');
      } else if (key === 'a' && !patientMode) {
        setTool('arch');
        onShowGestureToast('Draw Target Arch');
      } else if (key === 'i' && !patientMode) {
        setTool('eyedropper');
        onShowGestureToast('Tap Gingiva to Pick Gum Shade');
      } else if (key === 'h') {
        setTool('pan');
        onShowGestureToast('Pan Canvas');
      } else if (key === 'b' && !e.repeat) {
        setPeekingBefore(true);
      } else if (key === 's') {
        setSplitActive((v) => !v);
      } else if (key === 'q' && selectedId && !patientMode) {
        updateSelectedSticker(
          (s) => ({ ...s, rot: s.rot - (3 * Math.PI) / 180 }),
          true
        );
      } else if (key === 'e' && selectedId && !patientMode) {
        updateSelectedSticker(
          (s) => ({ ...s, rot: s.rot + (3 * Math.PI) / 180 }),
          true
        );
      } else if (selectedId && !patientMode) {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          handleDeleteToothById(
            selectedId,
            tool === 'lasso' ? markingFdi : undefined
          );
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          nudgeSelected(-0.5, 0);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          nudgeSelected(0.5, 0);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          nudgeSelected(0, -0.5);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          nudgeSelected(0, 0.5);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'b') {
        setPeekingBefore(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    patientMode,
    selectedId,
    tool,
    markingFdi,
    handleDeleteToothById,
    nudgeSelected,
    updateSelectedSticker,
    onShowGestureToast,
  ]);

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#060911';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    if (!origCanvas) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'Upload an Occlusal or Frontal Intraoral Photo to segment and align teeth',
        CANVAS_W / 2,
        CANVAS_H / 2
      );
      ctx.textAlign = 'left';
      return;
    }

    const rotRad = (viewRotationDeg * Math.PI) / 180;

    ctx.save();
    ctx.translate(CANVAS_W / 2 + pan.x, CANVAS_H / 2 + pan.y);
    ctx.scale(zoom, zoom);
    ctx.rotate(rotRad);
    ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);

    // Always draw baseline original photo underneath
    ctx.drawImage(origCanvas, 0, 0);

    const effectiveMix = peekingBefore ? 0 : blendMix;

    if (effectiveMix > 0) {
      ctx.save();
      if (splitActive) {
        // Reset transform to exact screen-space identity so split clip is pixel-exact
        // and Before & After share the exact same single zoom/pan/rotation scale.
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath();
        ctx.rect(0, 0, (splitPercent / 100) * CANVAS_W, CANVAS_H);
        ctx.clip();
        ctx.translate(CANVAS_W / 2 + pan.x, CANVAS_H / 2 + pan.y);
        ctx.scale(zoom, zoom);
        ctx.rotate(rotRad);
        ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);
      }

      ctx.globalAlpha = effectiveMix / 100;
      if (effectiveHealedCanvas) {
        ctx.drawImage(effectiveHealedCanvas, 0, 0);
      }

      if (!patientMode && showArchCurve && archCurve.length > 1) {
        ctx.save();
        // Faint baseline Ovoid reference arch when handles have been sculpted away from initial curve
        if (activeSpline && activeSpline.baselineCurve.length > 2) {
          const deltaMm = computeArchPerimeterDeltaMm(
            archCurve,
            activeSpline.baselineArchLengthPx,
            activePxPerMm
          );
          if (Math.abs(deltaMm) >= 0.2) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
            ctx.lineWidth = 1.2 / zoom;
            ctx.setLineDash([4 / zoom, 4 / zoom]);
            ctx.beginPath();
            activeSpline.baselineCurve.forEach((p, idx) => {
              if (idx === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            });
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
        ctx.lineWidth = 2.0 / zoom;
        ctx.setLineDash([6 / zoom, 4 / zoom]);
        ctx.beginPath();
        archCurve.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 3-Point Orientation Symmetry Guides (Midline Axis, Posterior Molar Line, Q1-Q4 Badges)
      if (
        !patientMode &&
        showSymmetryGuides &&
        activeSpline &&
        activeOrientationFrame
      ) {
        const f = activeOrientationFrame;
        const { p1, p3 } = activeSpline.refPoints;
        ctx.save();

        // Posterior Molar Transverse Reference Line (Q1 <-> Q2 or Q3 <-> Q4)
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 1.3 / zoom;
        ctx.setLineDash([5 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.stroke();

        // Midline Symmetry Axis extending slightly past posterior line and anterior midline
        const midBack = {
          x: f.cPost.x - f.eAnt.x * Math.max(28, f.depthPx * 0.16),
          y: f.cPost.y - f.eAnt.y * Math.max(28, f.depthPx * 0.16),
        };
        const midFront = {
          x: f.cPost.x + f.eAnt.x * (f.depthPx + Math.max(32, f.depthPx * 0.18)),
          y: f.cPost.y + f.eAnt.y * (f.depthPx + Math.max(32, f.depthPx * 0.18)),
        };
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
        ctx.lineWidth = 1.4 / zoom;
        ctx.setLineDash([6 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.moveTo(midBack.x, midBack.y);
        ctx.lineTo(midFront.x, midFront.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Upright Quadrant Badges (Q1 / Q2 for Upper; Q3 / Q4 for Lower)
        const drawQuadBadge = (
          anchor: Point2D,
          dirSign: number,
          label: string,
          color: string
        ) => {
          const bx = anchor.x + f.eTrans.x * dirSign * (28 / zoom);
          const by = anchor.y + f.eTrans.y * dirSign * (28 / zoom);
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(-rotRad);
          const fontPx = Math.max(9.5, 10.5 / Math.sqrt(zoom));
          ctx.font = `700 ${fontPx}px "JetBrains Mono", monospace`;
          const tw = ctx.measureText(label).width;
          const pw = tw + 10;
          const ph = fontPx + 6;
          ctx.fillStyle = 'rgba(6, 9, 17, 0.88)';
          ctx.beginPath();
          ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 5);
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.2 / zoom;
          ctx.stroke();
          ctx.fillStyle = color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, 0, 0.5);
          ctx.restore();
        };
        drawQuadBadge(activeSpline.handles.molar1, -1, f.q1Label, '#38bdf8');
        drawQuadBadge(activeSpline.handles.molar2, 1, f.q2Label, '#a78bfa');

        // Live Arch Perimeter Δ pill above the anterior midline handle when sculpted
        const perimDeltaMm = computeArchPerimeterDeltaMm(
          archCurve,
          activeSpline.baselineArchLengthPx,
          activePxPerMm
        );
        if (Math.abs(perimDeltaMm) >= 0.1) {
          const mx = activeSpline.handles.midline.x + f.eAnt.x * (24 / zoom);
          const my = activeSpline.handles.midline.y + f.eAnt.y * (24 / zoom);
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(-rotRad);
          const tag = `Arch Δ ${perimDeltaMm > 0 ? '+' : ''}${perimDeltaMm.toFixed(1)} mm`;
          const fontPx = Math.max(9.5, 10.5 / Math.sqrt(zoom));
          ctx.font = `700 ${fontPx}px "JetBrains Mono", monospace`;
          const tw = ctx.measureText(tag).width;
          const pw = tw + 12;
          const ph = fontPx + 6;
          ctx.fillStyle = 'rgba(6, 9, 17, 0.92)';
          ctx.beginPath();
          ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 5);
          ctx.fill();
          ctx.strokeStyle = perimDeltaMm > 0 ? '#34d399' : '#fbbf24';
          ctx.lineWidth = 1.2 / zoom;
          ctx.stroke();
          ctx.fillStyle = perimDeltaMm > 0 ? '#6ee7b7' : '#fde68a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, 0, 0.5);
          ctx.restore();
        }
        ctx.restore();
      }

      if (!patientMode && showStartGhosts) {
        for (const s of stickers) {
          if (s.isDuplicate) continue;
          ctx.save();
          ctx.translate(s.ox, s.oy);
          ctx.strokeStyle = s.ghost
            ? 'rgba(239, 68, 68, 0.65)'
            : 'rgba(52, 211, 153, 0.65)';
          ctx.lineWidth = 1.2 / zoom;
          ctx.setLineDash([4 / zoom, 3 / zoom]);
          ctx.beginPath();
          s.polyLocal.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.stroke();
          ctx.restore();

          const moveDist = Math.hypot(s.x - s.ox, s.y - s.oy);
          if (showDisplacementVectors && moveDist > 4 && !s.ghost) {
            ctx.save();
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
            ctx.lineWidth = 1.4 / zoom;
            ctx.beginPath();
            ctx.moveTo(s.ox, s.oy);
            ctx.lineTo(s.x, s.y);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      for (const s of stickers) {
        const atom = toothFramesById.get(s.id) || null;
        const useAnatomicalAxes = Boolean(atom && intraView !== 'frontal');

        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        const baseAlpha = s.opacity !== undefined ? s.opacity : 1;
        if (s.ghost) {
          ctx.globalAlpha *= patientMode ? 0.04 : 0.16;
        } else {
          ctx.globalAlpha *= baseAlpha;
        }

        const iprScale = s.iprMm > 0 ? Math.max(0.74, 1 - s.iprMm * 0.22) : 1;
        const effectiveScaleX = s.scaleX * iprScale;

        // Draw tooth cutout scaled strictly along its true anatomical Mesio-Distal (MD) & Bucco-Lingual (BL) axes!
        ctx.save();
        if (useAnatomicalAxes && atom) {
          ctx.rotate(atom.mdAxisRad);
          ctx.scale(effectiveScaleX, s.scaleY);
          ctx.rotate(-atom.mdAxisRad);
        } else {
          ctx.scale(effectiveScaleX, s.scaleY);
        }
        ctx.drawImage(s.canvas, -s.w / 2, -s.h / 2);
        ctx.restore();

        // Draw crisp IPR stripping contact lines on the true Mesial & Distal proximal surfaces
        if (s.iprMm > 0 && !s.ghost && !patientMode) {
          ctx.save();
          if (useAnatomicalAxes && atom) {
            ctx.rotate(atom.mdAxisRad);
            const mdW = atom.mdSpanPx * effectiveScaleX;
            const blH = atom.blSpanPx * s.scaleY;
            const cxLocal = atom.mdCenterOffset * effectiveScaleX;
            const cyLocal = atom.blCenterOffset * s.scaleY * atom.buccalSign;
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.9 / zoom;
            ctx.beginPath();
            ctx.moveTo(cxLocal - mdW / 2 + 1.5, cyLocal - blH * 0.34);
            ctx.lineTo(cxLocal - mdW / 2 + 1.5, cyLocal + blH * 0.34);
            ctx.moveTo(cxLocal + mdW / 2 - 1.5, cyLocal - blH * 0.34);
            ctx.lineTo(cxLocal + mdW / 2 - 1.5, cyLocal + blH * 0.34);
            ctx.stroke();
          } else {
            const bw = s.w * effectiveScaleX;
            const bh = s.h * s.scaleY;
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.8 / zoom;
            ctx.beginPath();
            ctx.moveTo(-bw / 2 + 2, -bh * 0.32);
            ctx.lineTo(-bw / 2 + 2, bh * 0.32);
            ctx.moveTo(bw / 2 - 2, -bh * 0.32);
            ctx.lineTo(bw / 2 - 2, bh * 0.32);
            ctx.stroke();
          }
          ctx.restore();
        }

        if (!patientMode) {
          const isSelected = s.id === selectedId;
          const isMarkingMode = tool === 'lasso';

          // In Batch Mark mode, clearly trace each already-marked tooth outline so the doctor sees what is tagged
          if (isMarkingMode && s.polyLocal.length > 2) {
            ctx.save();
            if (useAnatomicalAxes && atom) {
              ctx.rotate(atom.mdAxisRad);
              ctx.scale(effectiveScaleX, s.scaleY);
              ctx.rotate(-atom.mdAxisRad);
            } else {
              ctx.scale(effectiveScaleX, s.scaleY);
            }
            ctx.strokeStyle = isSelected
              ? 'rgba(251, 191, 36, 0.95)'
              : 'rgba(52, 211, 153, 0.85)';
            ctx.lineWidth = (isSelected ? 2 : 1.4) / zoom;
            ctx.beginPath();
            s.polyLocal.forEach((p, idx) => {
              if (idx === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            });
            ctx.closePath();
            ctx.stroke();
            ctx.restore();
          }

          if (isSelected && showSelectionBox && !isMarkingMode) {
            ctx.save();
            if (useAnatomicalAxes && atom) {
              ctx.rotate(atom.mdAxisRad);
              const mdW = atom.mdSpanPx * effectiveScaleX;
              const blH = atom.blSpanPx * s.scaleY;
              const cxLocal = atom.mdCenterOffset * effectiveScaleX;
              const cyLocal = atom.blCenterOffset * s.scaleY * atom.buccalSign;

              // True anatomical oriented bounding box aligned to Mesio-Distal & Bucco-Lingual axes
              ctx.strokeStyle = '#38bdf8';
              ctx.lineWidth = 1.5 / zoom;
              ctx.strokeRect(
                cxLocal - mdW / 2 - 1,
                cyLocal - blH / 2 - 1,
                mdW + 2,
                blH + 2
              );

              // Subtle Mesio-Distal axis line (M -> D) inside box so clinician always sees tooth orientation
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
              ctx.lineWidth = 1.2 / zoom;
              ctx.setLineDash([3 / zoom, 3 / zoom]);
              ctx.beginPath();
              ctx.moveTo(cxLocal - mdW / 2 - 5 / zoom, cyLocal);
              ctx.lineTo(cxLocal + mdW / 2 + 5 / zoom, cyLocal);
              ctx.stroke();
              ctx.setLineDash([]);

              // Tiny upright M & D contact indicators at endpoints of the MD axis
              const drawAxisEndTag = (lx: number, ly: number, txt: string, col: string) => {
                ctx.save();
                ctx.translate(lx, ly);
                ctx.rotate(-(s.rot + atom.mdAxisRad + rotRad));
                const fpx = Math.max(7.5, 8.5 / Math.sqrt(zoom));
                ctx.font = `700 ${fpx}px "JetBrains Mono", monospace`;
                ctx.fillStyle = col;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(txt, 0, 0);
                ctx.restore();
              };
              drawAxisEndTag(cxLocal - mdW / 2 - 10 / zoom, cyLocal, 'M', '#67e8f9');
              drawAxisEndTag(cxLocal + mdW / 2 + 10 / zoom, cyLocal, 'D', '#67e8f9');

              // Rotation handle always projects outward on the TRUE Buccal / Labial side!
              const stemStartY = cyLocal + atom.buccalSign * (blH / 2 + 1);
              const knobY = cyLocal + atom.buccalSign * (blH / 2 + 24);
              ctx.strokeStyle = '#38bdf8';
              ctx.lineWidth = 1.5 / zoom;
              ctx.beginPath();
              ctx.moveTo(cxLocal, stemStartY);
              ctx.lineTo(cxLocal, knobY);
              ctx.stroke();

              ctx.fillStyle = '#38bdf8';
              ctx.beginPath();
              ctx.arc(cxLocal, knobY, 5.5 / zoom, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#060911';
              ctx.lineWidth = 1.3 / zoom;
              ctx.stroke();
              drawAxisEndTag(
                cxLocal,
                knobY + atom.buccalSign * (11 / zoom),
                'B',
                '#fbbf24'
              );
            } else {
              const bw = s.w * effectiveScaleX;
              const bh = s.h * s.scaleY;

              ctx.strokeStyle = '#38bdf8';
              ctx.lineWidth = 1.5 / zoom;
              ctx.strokeRect(-bw / 2 - 1, -bh / 2 - 1, bw + 2, bh + 2);

              ctx.beginPath();
              ctx.moveTo(0, -bh / 2 - 1);
              ctx.lineTo(0, -bh / 2 - 26);
              ctx.stroke();

              ctx.fillStyle = '#38bdf8';
              ctx.beginPath();
              ctx.arc(0, -bh / 2 - 26, 5.5 / zoom, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#060911';
              ctx.lineWidth = 1.3 / zoom;
              ctx.stroke();
            }
            ctx.restore();
          }

          // Upright high-contrast FDI annotation badge (always visible in Batch Mark mode or when FDI Labels enabled)
          if (showFdiLabels && (showSelectionBox || isMarkingMode)) {
            ctx.save();
            // Counter-rotate so FDI numbers remain crisp and readable at any arch rotation
            ctx.rotate(-(s.rot + rotRad));
            const fontPx = Math.max(8, Math.min(11, 10 / Math.sqrt(zoom)));
            ctx.font = `700 ${fontPx}px "JetBrains Mono", monospace`;
            const textW = ctx.measureText(s.fdi).width;
            const padX = 4;
            const pillW = textW + padX * 2;
            const pillH = fontPx + 5;
            ctx.fillStyle = isSelected
              ? 'rgba(56, 189, 248, 0.92)'
              : isMarkingMode
              ? 'rgba(16, 185, 129, 0.9)'
              : 'rgba(10, 15, 25, 0.78)';
            ctx.beginPath();
            ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 4);
            ctx.fill();
            ctx.fillStyle =
              isSelected || isMarkingMode ? '#060911' : '#e2e8f0';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(s.fdi, 0, 0.5);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.restore();
          }
        }
        ctx.restore();
      }

      ctx.restore();
    }

    // Optional Dental Midline & Horizontal Incisal Plane Guide
    if (!patientMode && showSmileGuide) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1.1 / zoom;
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.beginPath();
      ctx.moveTo(CANVAS_W / 2, 40);
      ctx.lineTo(CANVAS_W / 2, CANVAS_H - 40);
      ctx.moveTo(120, CANVAS_H / 2 + 12);
      ctx.lineTo(CANVAS_W - 120, CANVAS_H / 2 + 12);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (activeLassoPts.length > 1) {
      ctx.save();
      // Subtle translucent closed preview so clinician sees the exact cut contour live
      if (activeLassoPts.length > 2) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
        ctx.beginPath();
        activeLassoPts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fill();
      }

      // Crisp solid traced contour
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.9 / zoom;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      activeLassoPts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();

      // Faint closing guide segment back to start vertex
      if (activeLassoPts.length > 2) {
        const first = activeLassoPts[0];
        const last = activeLassoPts[activeLassoPts.length - 1];
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 1.2 / zoom;
        ctx.setLineDash([4 / zoom, 3 / zoom]);
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(first.x, first.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // Live Arch Width Dimension Calipers (Intercanine 3-3, Premolar 4-4, Intermolar 6-6)
    if (showArchWidthGuides && !patientMode) {
      ctx.save();
      for (const w of spaceAnalysis.archWidths) {
        if (
          !w.p1Current ||
          !w.p2Current ||
          w.currentMm === null ||
          w.baselineMm === null ||
          w.deltaMm === null
        ) {
          continue;
        }
        const accent =
          w.id === 'intercanine'
            ? '#38bdf8'
            : w.id === 'interpremolar'
            ? '#a78bfa'
            : '#34d399';
        // Subtle dashed T0 baseline width reference
        if (w.p1Baseline && w.p2Baseline && Math.abs(w.deltaMm) >= 0.1) {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
          ctx.lineWidth = 1.2 / zoom;
          ctx.setLineDash([4 / zoom, 3 / zoom]);
          ctx.beginPath();
          ctx.moveTo(w.p1Baseline.x, w.p1Baseline.y);
          ctx.lineTo(w.p2Baseline.x, w.p2Baseline.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        // Solid simulated current arch width caliper
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.8 / zoom;
        ctx.beginPath();
        ctx.moveTo(w.p1Current.x, w.p1Current.y);
        ctx.lineTo(w.p2Current.x, w.p2Current.y);
        ctx.stroke();

        for (const ep of [w.p1Current, w.p2Current]) {
          ctx.beginPath();
          ctx.arc(ep.x, ep.y, 3.6 / zoom, 0, Math.PI * 2);
          ctx.fillStyle = accent;
          ctx.fill();
        }

        const mx = (w.p1Current.x + w.p2Current.x) / 2;
        const my = (w.p1Current.y + w.p2Current.y) / 2;
        const deltaStr =
          Math.abs(w.deltaMm) >= 0.1
            ? ` (${w.deltaMm > 0 ? '+' : ''}${w.deltaMm.toFixed(1)})`
            : '';
        const tag = `${w.pairLabel} · ${w.currentMm.toFixed(1)}mm${deltaStr}`;
        ctx.font = `700 ${10 / zoom}px "JetBrains Mono", monospace`;
        const tw = ctx.measureText(tag).width;
        const padX = 5 / zoom;
        const boxH = 16 / zoom;
        ctx.fillStyle = 'rgba(6, 9, 17, 0.88)';
        ctx.beginPath();
        ctx.roundRect(
          mx - tw / 2 - padX,
          my - boxH / 2,
          tw + padX * 2,
          boxH,
          4 / zoom
        );
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1 / zoom;
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, mx, my);
      }
      ctx.restore();
    }

    // 2-Point Millimeter Calibration Ruler Overlay
    if (
      !patientMode &&
      (tool === 'calibrate' ||
        (activeCalibration.mode === 'ruler' &&
          activeDrawerSection === 'space'))
    ) {
      const p1 = rulerPendingP1 || activeCalibration.rulerP1 || null;
      const p2 = rulerPendingP1 ? null : activeCalibration.rulerP2 || null;
      if (p1) {
        ctx.save();
        const drawRulerHandle = (pt: Point2D, label: string) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 5 / zoom, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
          ctx.fill();
          ctx.lineWidth = 1.8 / zoom;
          ctx.strokeStyle = '#fbbf24';
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.8 / zoom, 0, Math.PI * 2);
          ctx.fillStyle = '#fbbf24';
          ctx.fill();
          ctx.font = `700 ${10 / zoom}px "JetBrains Mono", monospace`;
          ctx.fillStyle = '#fde68a';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText(label, pt.x + 7 / zoom, pt.y - 4 / zoom);
        };

        if (p2) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2.2 / zoom;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();

          const mx = (p1.x + p2.x) / 2;
          const my = (p1.y + p2.y) / 2;
          const label = `Ruler ${activeCalibration.rulerMm} mm`;
          ctx.font = `700 ${10.5 / zoom}px "JetBrains Mono", monospace`;
          const tw = ctx.measureText(label).width;
          const padX = 6 / zoom;
          const boxH = 18 / zoom;
          ctx.fillStyle = 'rgba(6, 9, 17, 0.9)';
          ctx.beginPath();
          ctx.roundRect(
            mx - tw / 2 - padX,
            my - boxH - 6 / zoom,
            tw + padX * 2,
            boxH,
            5 / zoom
          );
          ctx.fill();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1 / zoom;
          ctx.stroke();
          ctx.fillStyle = '#fde68a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, mx, my - boxH / 2 - 6 / zoom);
          drawRulerHandle(p2, 'R2');
        }
        drawRulerHandle(p1, p2 ? 'R1' : 'R1 · Click R2');
        ctx.restore();
      }
    }

    // 5 Draggable Biomechanical Arch Spline Control Handles (drawn on top of teeth for easy grabbing)
    if (
      !patientMode &&
      showArchCurve &&
      showSymmetryGuides &&
      activeSpline &&
      tool !== 'orient3pt' &&
      tool !== 'lasso'
    ) {
      ctx.save();
      const handleMeta: Record<
        ArchControlHandleId,
        { label: string; color: string; radius: number }
      > = {
        molar1: {
          label: `${activeOrientationFrame?.q1Label || 'Q1'} M`,
          color: '#38bdf8',
          radius: 7,
        },
        canine1: { label: 'C/PM', color: '#fbbf24', radius: 6.5 },
        midline: { label: 'Mid', color: '#34d399', radius: 7.5 },
        canine2: { label: 'C/PM', color: '#fbbf24', radius: 6.5 },
        molar2: {
          label: `${activeOrientationFrame?.q2Label || 'Q2'} M`,
          color: '#a78bfa',
          radius: 7,
        },
      };

      for (const hid of ARCH_CONTROL_HANDLE_ORDER) {
        const hp = activeSpline.handles[hid];
        const meta = handleMeta[hid];
        const r = meta.radius / zoom;
        const isDraggingThis =
          dragRef.current?.type === 'splineHandle' &&
          dragRef.current.handleId === hid;

        // Outer soft halo
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, r * (isDraggingThis ? 1.85 : 1.5), 0, Math.PI * 2);
        ctx.fillStyle = isDraggingThis
          ? 'rgba(56, 189, 248, 0.35)'
          : 'rgba(6, 9, 17, 0.65)';
        ctx.fill();

        // Crisp draggable control node
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, r, 0, Math.PI * 2);
        ctx.fillStyle = '#070b14';
        ctx.fill();
        ctx.lineWidth = (isDraggingThis ? 2.6 : 2.0) / zoom;
        ctx.strokeStyle = meta.color;
        ctx.stroke();

        // Center dot
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, 2.2 / zoom, 0, Math.PI * 2);
        ctx.fillStyle = meta.color;
        ctx.fill();
      }
      ctx.restore();
    }

    // 3-Point Orientation Placement Preview Markers (while user clicks Q1 -> Mid -> Q2 or Q3 -> Mid -> Q4)
    if (!patientMode && tool === 'orient3pt' && pending3Pt.length > 0) {
      ctx.save();
      const labels =
        intraView === 'lower'
          ? ['1 · Q3 Molar', '2 · Midline', '3 · Q4 Molar']
          : ['1 · Q1 Molar', '2 · Midline', '3 · Q2 Molar'];
      if (pending3Pt.length >= 2) {
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
        ctx.lineWidth = 1.8 / zoom;
        ctx.setLineDash([5 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.moveTo(pending3Pt[0].x, pending3Pt[0].y);
        ctx.lineTo(pending3Pt[1].x, pending3Pt[1].y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      pending3Pt.forEach((pt, idx) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 7 / zoom, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.fill();
        ctx.lineWidth = 2 / zoom;
        ctx.strokeStyle = idx === 1 ? '#34d399' : '#38bdf8';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.2 / zoom, 0, Math.PI * 2);
        ctx.fillStyle = idx === 1 ? '#34d399' : '#38bdf8';
        ctx.fill();

        ctx.save();
        ctx.translate(pt.x + 10 / zoom, pt.y - 8 / zoom);
        ctx.rotate(-rotRad);
        const fontPx = Math.max(9.5, 10.5 / Math.sqrt(zoom));
        ctx.font = `700 ${fontPx}px "JetBrains Mono", monospace`;
        ctx.fillStyle = idx === 1 ? '#6ee7b7' : '#bae6fd';
        ctx.fillText(labels[idx] || `${idx + 1}`, 0, 0);
        ctx.restore();
      });
      ctx.restore();
    }

    // Live Mesial contact marker while clinician uses the 2-click Set M->D Axis tool
    if (!patientMode && tool === 'setAxis' && axisPendingM) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(axisPendingM.x, axisPendingM.y, 6.5 / zoom, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.fill();
      ctx.lineWidth = 2 / zoom;
      ctx.strokeStyle = '#38bdf8';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(axisPendingM.x, axisPendingM.y, 2 / zoom, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.save();
      ctx.translate(axisPendingM.x + 9 / zoom, axisPendingM.y - 8 / zoom);
      ctx.rotate(-rotRad);
      const fontPx = Math.max(9.5, 10.5 / Math.sqrt(zoom));
      ctx.font = `700 ${fontPx}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#67e8f9';
      ctx.fillText('M · Click Distal (D)', 0, 0);
      ctx.restore();
      ctx.restore();
    }

    ctx.restore();

    // Precision 2.6x Corner Loupe while lassoing or positioning teeth on touch/stylus
    if (loupePt && origCanvas && !patientMode) {
      const loupeSize = 112;
      const corner = computeLoupeCorner(
        loupePt,
        CANVAS_W,
        CANVAS_H,
        loupeSize,
        handedness
      );
      const mag = 2.6;
      ctx.save();
      ctx.beginPath();
      ctx.arc(
        corner.x + loupeSize / 2,
        corner.y + loupeSize / 2,
        loupeSize / 2,
        0,
        Math.PI * 2
      );
      ctx.clip();
      ctx.fillStyle = '#060911';
      ctx.fillRect(corner.x, corner.y, loupeSize, loupeSize);

      const srcW = loupeSize / mag;
      const srcH = loupeSize / mag;
      ctx.drawImage(
        origCanvas,
        loupePt.x - srcW / 2,
        loupePt.y - srcH / 2,
        srcW,
        srcH,
        corner.x,
        corner.y,
        loupeSize,
        loupeSize
      );

      const cxL = corner.x + loupeSize / 2;
      const cyL = corner.y + loupeSize / 2;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cxL - 10, cyL);
      ctx.lineTo(cxL + 10, cyL);
      ctx.moveTo(cxL, cyL - 10);
      ctx.lineTo(cxL, cyL + 10);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(
        corner.x + loupeSize / 2,
        corner.y + loupeSize / 2,
        loupeSize / 2,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    }

    // Live Gingival Eyedropper Color Ring Preview
    if (tool === 'eyedropper' && eyedropperHover && !patientMode) {
      const { pt, hex } = eyedropperHover;
      const rotRad = (viewRotationDeg * Math.PI) / 180;
      const dx = pt.x - CANVAS_W / 2;
      const dy = pt.y - CANVAS_H / 2;
      const cos = Math.cos(rotRad);
      const sin = Math.sin(rotRad);
      const sx = (dx * cos - dy * sin) * zoom + CANVAS_W / 2 + pan.x;
      const sy = (dx * sin + dy * cos) * zoom + CANVAS_H / 2 + pan.y;

      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, 22, 0, Math.PI * 2);
      ctx.lineWidth = 7;
      ctx.strokeStyle = hex;
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = 'rgba(10, 15, 25, 0.9)';
      ctx.beginPath();
      ctx.roundRect(sx - 34, sy - 46, 68, 19, 6);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hex.toUpperCase(), sx, sy - 36);
      ctx.restore();
    }
  }, [
    canvasRef,
    origCanvas,
    effectiveHealedCanvas,
    zoom,
    pan,
    viewRotationDeg,
    tool,
    blendMix,
    peekingBefore,
    splitActive,
    splitPercent,
    showArchCurve,
    archCurve,
    showStartGhosts,
    showDisplacementVectors,
    showSelectionBox,
    showFdiLabels,
    showSmileGuide,
    stickers,
    patientMode,
    selectedId,
    activeLassoPts,
    loupePt,
    eyedropperHover,
    handedness,
    formFactor,
    showArchWidthGuides,
    spaceAnalysis.archWidths,
    activeCalibration,
    activeDrawerSection,
    rulerPendingP1,
    activeSpline,
    activeOrientationFrame,
    showSymmetryGuides,
    pending3Pt,
    axisPendingM,
    toothFramesById,
    activePxPerMm,
    intraView,
  ]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  // WYSIWYG Media-Only Before -> After GIF Frame Renderer (exact zoom, pan, rotation & visible overlays)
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

      if (!origCanvas) {
        ctx.restore();
        return;
      }

      ctx.scale(w / CANVAS_W, h / CANVAS_H);
      const rotRad = (viewRotationDeg * Math.PI) / 180;

      ctx.save();
      ctx.translate(CANVAS_W / 2 + pan.x, CANVAS_H / 2 + pan.y);
      ctx.scale(zoom, zoom);
      ctx.rotate(rotRad);
      ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);

      // Baseline Day-1 photo underneath
      ctx.drawImage(origCanvas, 0, 0);

      // Healed gingiva sockets & animated stickers
      if (t > 0.001) {
        ctx.save();
        if (effectiveHealedCanvas) {
          ctx.globalAlpha = Math.min(1, t * 2.5);
          ctx.drawImage(effectiveHealedCanvas, 0, 0);
          ctx.globalAlpha = 1;
        }

        if (!patientMode && showArchCurve && archCurve.length > 1) {
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
          ctx.lineWidth = 1.6 / zoom;
          ctx.setLineDash([6 / zoom, 4 / zoom]);
          ctx.beginPath();
          archCurve.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        if (!patientMode && showStartGhosts) {
          for (const s of stickers) {
            if (s.isDuplicate) continue;
            ctx.save();
            ctx.translate(s.ox, s.oy);
            ctx.strokeStyle = s.ghost
              ? 'rgba(239, 68, 68, 0.65)'
              : 'rgba(52, 211, 153, 0.65)';
            ctx.lineWidth = 1.2 / zoom;
            ctx.setLineDash([4 / zoom, 3 / zoom]);
            ctx.beginPath();
            s.polyLocal.forEach((p, idx) => {
              if (idx === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            });
            ctx.closePath();
            ctx.stroke();
            ctx.restore();

            const curX = s.ox + (s.x - s.ox) * t;
            const curY = s.oy + (s.y - s.oy) * t;
            const moveDist = Math.hypot(curX - s.ox, curY - s.oy);
            if (showDisplacementVectors && moveDist > 4 && !s.ghost) {
              ctx.save();
              ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
              ctx.lineWidth = 1.4 / zoom;
              ctx.beginPath();
              ctx.moveTo(s.ox, s.oy);
              ctx.lineTo(curX, curY);
              ctx.stroke();
              ctx.restore();
            }
          }
        }

        for (const s of stickers) {
          const curX = s.ox + (s.x - s.ox) * t;
          const curY = s.oy + (s.y - s.oy) * t;
          const curRot = s.rot * t;
          const targetIprScale =
            s.iprMm > 0 ? Math.max(0.74, 1 - s.iprMm * 0.22) : 1;
          const curScaleX = 1 + (s.scaleX * targetIprScale - 1) * t;
          const curScaleY = 1 + (s.scaleY - 1) * t;
          const targetAlpha = s.ghost
            ? patientMode
              ? 0.04
              : 0.16
            : s.opacity !== undefined
            ? s.opacity
            : 1;
          const curAlpha = s.isDuplicate
            ? targetAlpha * t
            : 1 + (targetAlpha - 1) * t;

          const atom = toothFramesById.get(s.id) || null;
          ctx.save();
          ctx.translate(curX, curY);
          ctx.rotate(curRot);
          ctx.globalAlpha = Math.max(0, Math.min(1, curAlpha));
          ctx.save();
          if (atom && intraView !== 'frontal') {
            ctx.rotate(atom.mdAxisRad);
            ctx.scale(curScaleX, curScaleY);
            ctx.rotate(-atom.mdAxisRad);
          } else {
            ctx.scale(curScaleX, curScaleY);
          }
          ctx.drawImage(s.canvas, -s.w / 2, -s.h / 2);
          ctx.restore();

          if (!patientMode && showFdiLabels && showSelectionBox) {
            ctx.save();
            ctx.rotate(-(curRot + rotRad));
            const fontPx = Math.max(8, Math.min(11, 10 / Math.sqrt(zoom)));
            ctx.font = `700 ${fontPx}px "JetBrains Mono", monospace`;
            const textW = ctx.measureText(s.fdi).width;
            const pillW = textW + 8;
            const pillH = fontPx + 5;
            ctx.fillStyle = 'rgba(10, 15, 25, 0.78)';
            ctx.beginPath();
            ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 4);
            ctx.fill();
            ctx.fillStyle = '#e2e8f0';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(s.fdi, 0, 0.5);
            ctx.restore();
          }
          ctx.restore();
        }
        ctx.restore();
      } else if (!patientMode) {
        // Frame 0 (Day-1) still respects currently visible overlays (WYSIWYG)
        if (showArchCurve && archCurve.length > 1) {
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
          ctx.lineWidth = 1.6 / zoom;
          ctx.setLineDash([6 / zoom, 4 / zoom]);
          ctx.beginPath();
          archCurve.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        if (showFdiLabels && showSelectionBox) {
          for (const s of stickers) {
            if (s.isDuplicate) continue;
            ctx.save();
            ctx.translate(s.ox, s.oy);
            ctx.rotate(-rotRad);
            const fontPx = Math.max(8, Math.min(11, 10 / Math.sqrt(zoom)));
            ctx.font = `700 ${fontPx}px "JetBrains Mono", monospace`;
            const textW = ctx.measureText(s.fdi).width;
            const pillW = textW + 8;
            const pillH = fontPx + 5;
            ctx.fillStyle = 'rgba(10, 15, 25, 0.78)';
            ctx.beginPath();
            ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 4);
            ctx.fill();
            ctx.fillStyle = '#e2e8f0';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(s.fdi, 0, 0.5);
            ctx.restore();
          }
        }
      }

      if (!patientMode && showSmileGuide) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.1 / zoom;
        ctx.setLineDash([6 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.moveTo(CANVAS_W / 2, 40);
        ctx.lineTo(CANVAS_W / 2, CANVAS_H - 40);
        ctx.moveTo(120, CANVAS_H / 2 + 12);
        ctx.lineTo(CANVAS_W - 120, CANVAS_H / 2 + 12);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
    },
    [
      origCanvas,
      effectiveHealedCanvas,
      zoom,
      pan,
      viewRotationDeg,
      stickers,
      archCurve,
      patientMode,
      showArchCurve,
      showStartGhosts,
      showDisplacementVectors,
      showSelectionBox,
      showFdiLabels,
      showSmileGuide,
      toothFramesById,
      intraView,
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

  const applyZoomSafely = useCallback(
    (nextZoomRaw: number, anchor?: { x: number; y: number }) => {
      const nextZoom = Math.max(
        0.8,
        Math.min(4.0, Number(nextZoomRaw.toFixed(2)))
      );
      setPan((prevPan) =>
        reconcilePanForZoom(zoom, nextZoom, prevPan, CANVAS_W, CANVAS_H, anchor)
      );
      setZoom(nextZoom);
    },
    [zoom, setPan, setZoom]
  );

  const toWorldPt = (e: React.PointerEvent<HTMLCanvasElement>): Point2D => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x: sx, y: sy } = clientToCanvasScreenPt(
      e.clientX,
      e.clientY,
      rect
    );
    const dx = (sx - CANVAS_W / 2 - pan.x) / zoom;
    const dy = (sy - CANVAS_H / 2 - pan.y) / zoom;
    const rotRad = (-viewRotationDeg * Math.PI) / 180;
    const cos = Math.cos(rotRad);
    const sin = Math.sin(rotRad);
    const wx = dx * cos - dy * sin + CANVAS_W / 2;
    const wy = dx * sin + dy * cos + CANVAS_H / 2;
    return {
      x: wx,
      y: wy,
      pressure: e.pressure || 0.5,
    };
  };

  // Pointer-Centered Wheel Zoom (Laptop Trackpad & Mouse)
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const anchor = clientToCanvasScreenPt(e.clientX, e.clientY, rect);
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    applyZoomSafely(zoom * factor, anchor);
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!patientMode) {
      setRadialMenu({ open: true, x: e.clientX, y: e.clientY });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    if (e.pointerType === 'pen') {
      onDetectStylus();
    }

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
        longPressFired: false,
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
      clearLongPress();
      dragRef.current = null;
      setActiveLassoPts([]);
      setLoupePt(null);
      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        pinchStartRef.current = {
          dist: Math.max(20, dist),
          zoom,
          midX,
          midY,
          panX: pan.x,
          panY: pan.y,
        };
      }
      return;
    }

    if (patientMode) {
      // In Patient View, single-finger drag smoothly pans zoomed image without editing teeth
      dragRef.current = {
        type: 'pan',
        startScreenPt: { x: screenX, y: screenY },
        origPan: { ...pan },
      };
      return;
    }

    clearLongPress();
    if (e.pointerType !== 'mouse' && tool !== 'lasso' && tool !== 'arch') {
      const pressClientX = e.clientX;
      const pressClientY = e.clientY;
      longPressTimerRef.current = window.setTimeout(() => {
        if (
          activePointersRef.current.size === 1 &&
          gestureMetaRef.current.maxTravel <= 8
        ) {
          gestureMetaRef.current.longPressFired = true;
          dragRef.current = null;
          setActiveLassoPts([]);
          setLoupePt(null);
          setRadialMenu({ open: true, x: pressClientX, y: pressClientY });
        }
      }, 550);
    }

    const isDrawingTool = tool === 'lasso' || tool === 'arch';
    const policy = resolveStylusPolicy(
      e.pointerType,
      inputMode,
      stylusDetected,
      isDrawingTool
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

    if (tool === 'setAxis' && selectedSticker) {
      if (!axisPendingM) {
        setAxisPendingM(pt);
        onShowGestureToast(
          `Mesial point set · Click Distal contact of #${selectedSticker.fdi}`
        );
      } else {
        const dx = pt.x - axisPendingM.x;
        const dy = pt.y - axisPendingM.y;
        if (Math.hypot(dx, dy) < 6) {
          onShowGestureToast('Click farther apart from Mesial to Distal contact');
          return;
        }
        const worldMdAngle = Math.atan2(dy, dx);
        let nativeMdAxisRad = worldMdAngle - selectedSticker.rot;
        while (nativeMdAxisRad > Math.PI) nativeMdAxisRad -= Math.PI * 2;
        while (nativeMdAxisRad < -Math.PI) nativeMdAxisRad += Math.PI * 2;
        updateSelectedSticker(
          (s) => ({
            ...s,
            mdAxisRad: nativeMdAxisRad,
            mdAxisManual: true,
          }),
          true
        );
        setAxisPendingM(null);
        setTool('move');
        onShowGestureToast(`#${selectedSticker.fdi} M→D Axis Locked`);
      }
      return;
    }

    if (tool === 'orient3pt' && (intraView === 'upper' || intraView === 'lower')) {
      const nextPts = [...pending3Pt, pt];
      if (nextPts.length < 3) {
        setPending3Pt(nextPts);
        onShowGestureToast(getThreePointPrompt(intraView, nextPts.length));
      } else {
        const rawRef: OcclusalThreePointRef = {
          view: intraView,
          p1: nextPts[0],
          midline: nextPts[1],
          p3: nextPts[2],
        };
        const { ref, swapped } = alignThreePointRefToStickers(rawRef, stickers);
        const preset: ArchFormPreset = activeSpline?.preset || 'ovoid';
        const mirror = activeSpline ? activeSpline.mirrorSymmetry : true;
        const built = buildArchSplineFromThreePoints(ref, preset, mirror);
        const fittedCurve = evaluateArchSplineCurve(built.handles);
        setSplineByView((prev) => ({ ...prev, [intraView]: built }));
        setPending3Pt([]);
        setShowArchCurve(true);
        setShowSymmetryGuides(true);
        setTool('move');
        setActiveDrawerSection('arch');
        onUpdateIntraState(stickers, fittedCurve, true);
        const frame = computeOrientationFrame(ref);
        onShowGestureToast(
          `${intraView === 'upper' ? 'Upper Q1–Q2' : 'Lower Q3–Q4'} ${preset.toUpperCase()} Fitted${
            swapped ? ' · Matched FDI Sides' : ''
          }${
            Math.abs(frame.straightenDeg) >= 3
              ? ` · Tilt ${Math.round(frame.straightenDeg)}°`
              : ''
          }`
        );
      }
      return;
    }

    if (tool === 'calibrate') {
      if (!rulerPendingP1) {
        setRulerPendingP1(pt);
        onShowGestureToast('Ruler R1 placed · Click R2 endpoint');
      } else {
        const pxDist = Math.hypot(
          pt.x - rulerPendingP1.x,
          pt.y - rulerPendingP1.y
        );
        if (pxDist < 8) {
          onShowGestureToast('Pick a second point farther from R1');
          return;
        }
        const nextCal: OcclusalArchCalibration = {
          ...activeCalibration,
          mode: 'ruler',
          rulerP1: rulerPendingP1,
          rulerP2: pt,
        };
        updateActiveCalibration(nextCal);
        setRulerPendingP1(null);
        setTool('move');
        setActiveDrawerSection('space');
        const nextScale = pxDist / Math.max(0.5, nextCal.rulerMm);
        onShowGestureToast(
          `Calibrated · ${nextScale.toFixed(1)} px/mm (${nextCal.rulerMm} mm)`
        );
      }
      return;
    }

    if (tool === 'eyedropper' && origCanvas) {
      const picked = sampleCanvasColorHex(origCanvas, pt.x, pt.y, 2);
      updateGumFillColor(picked);
      setEyedropperHover(null);
      setTool('move');
      onShowGestureToast(`Gum Fill ${picked.toUpperCase()}`);
      return;
    }

    if (tool === 'lasso') {
      const initPts = [pt];
      setActiveLassoPts(initPts);
      if (e.pointerType !== 'mouse') setLoupePt(pt);
      dragRef.current = { type: 'lasso', pts: initPts };
      return;
    }

    if (tool === 'arch') {
      const initPts = [pt];
      onUpdateIntraState(stickers, initPts, false);
      dragRef.current = { type: 'arch', pts: initPts };
      return;
    }

    // Hit-test the 5 draggable biomechanical arch spline handles before teeth so sculpting is effortless
    if (
      showArchCurve &&
      showSymmetryGuides &&
      activeSpline &&
      (intraView === 'upper' || intraView === 'lower')
    ) {
      const handleHitRadius = 15 / zoom;
      for (const hid of ARCH_CONTROL_HANDLE_ORDER) {
        const hp = activeSpline.handles[hid];
        if (Math.hypot(pt.x - hp.x, pt.y - hp.y) <= handleHitRadius) {
          dragRef.current = {
            type: 'splineHandle',
            handleId: hid,
            latestSpline: activeSpline,
            latestCurve: archCurve,
            latestStickers: stickers,
          };
          return;
        }
      }
    }

    if (selectedSticker && showSelectionBox) {
      const atom = toothFramesById.get(selectedSticker.id) || null;
      let hx: number;
      let hy: number;
      if (atom && intraView !== 'frontal') {
        const iprScale =
          selectedSticker.iprMm > 0
            ? Math.max(0.74, 1 - selectedSticker.iprMm * 0.22)
            : 1;
        const effScaleX = selectedSticker.scaleX * iprScale;
        const blH = atom.blSpanPx * selectedSticker.scaleY;
        const cxLocal = atom.mdCenterOffset * effScaleX;
        const knobYLocal =
          atom.blCenterOffset * selectedSticker.scaleY * atom.buccalSign +
          atom.buccalSign * (blH / 2 + 24);
        const totalAngle = selectedSticker.rot + atom.mdAxisRad;
        const cA = Math.cos(totalAngle);
        const sA = Math.sin(totalAngle);
        hx = selectedSticker.x + cxLocal * cA - knobYLocal * sA;
        hy = selectedSticker.y + cxLocal * sA + knobYLocal * cA;
      } else {
        const handleDist = (selectedSticker.h * selectedSticker.scaleY) / 2 + 26;
        hx = selectedSticker.x + Math.sin(selectedSticker.rot) * handleDist;
        hy = selectedSticker.y - Math.cos(selectedSticker.rot) * handleDist;
      }
      if (Math.hypot(pt.x - hx, pt.y - hy) < 22 / zoom) {
        dragRef.current = {
          type: 'rotateTooth',
          stickerId: selectedSticker.id,
          latestStickers: stickers,
        };
        return;
      }
    }

    for (let i = stickers.length - 1; i >= 0; i--) {
      const s = stickers[i];
      const hitRadius = Math.max(s.w * s.scaleX, s.h * s.scaleY) * 0.56;
      if (Math.hypot(pt.x - s.x, pt.y - s.y) < hitRadius) {
        setSelectedId(s.id);
        if (e.pointerType === 'touch') setLoupePt({ x: s.x, y: s.y });
        dragRef.current = {
          type: 'moveTooth',
          stickerId: s.id,
          offsetX: pt.x - s.x,
          offsetY: pt.y - s.y,
          latestStickers: stickers,
        };
        return;
      }
    }

    // Dragging on empty background smoothly pans the zoomed canvas!
    if (zoom > 1.02) {
      dragRef.current = {
        type: 'pan',
        startScreenPt: { x: screenX, y: screenY },
        origPan: { ...pan },
      };
    }
  };

  const pointerMoveRafRef = useRef<number | null>(null);
  const pendingPointerMoveRef = useRef<{
    screenX: number;
    screenY: number;
    worldPt: { x: number; y: number };
    pointerType: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (pointerMoveRafRef.current !== null) {
        window.cancelAnimationFrame(pointerMoveRafRef.current);
        pointerMoveRafRef.current = null;
      }
    };
  }, []);

  const applyPendingPointerMove = () => {
    const pending = pendingPointerMoveRef.current;
    pendingPointerMoveRef.current = null;
    if (!pending) return;
    const { screenX, screenY, worldPt: pt, pointerType } = pending;

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const scaleRatio = dist / pinchStartRef.current.dist;
      const nextZoom = Math.max(
        0.8,
        Math.min(4.0, Number((pinchStartRef.current.zoom * scaleRatio).toFixed(2)))
      );
      const anchoredPan = computeZoomTowardPoint(
        pinchStartRef.current.zoom,
        nextZoom,
        { x: pinchStartRef.current.panX, y: pinchStartRef.current.panY },
        { x: pinchStartRef.current.midX, y: pinchStartRef.current.midY },
        CANVAS_W,
        CANVAS_H
      );
      setZoom(nextZoom);
      setPan({
        x: anchoredPan.x + (midX - pinchStartRef.current.midX),
        y: anchoredPan.y + (midY - pinchStartRef.current.midY),
      });
      return;
    }

    if (tool === 'eyedropper' && origCanvas && !patientMode && !dragRef.current) {
      const hoverHex = sampleCanvasColorHex(origCanvas, pt.x, pt.y, 2);
      setEyedropperHover({ pt, hex: hoverHex });
      return;
    }

    if (!dragRef.current) return;

    if (
      dragRef.current.type === 'pan' &&
      dragRef.current.startScreenPt &&
      dragRef.current.origPan
    ) {
      setPan({
        x:
          dragRef.current.origPan.x +
          (screenX - dragRef.current.startScreenPt.x),
        y:
          dragRef.current.origPan.y +
          (screenY - dragRef.current.startScreenPt.y),
      });
      return;
    }

    if (dragRef.current.type === 'lasso') {
      const next = [...(dragRef.current.pts || []), pt];
      dragRef.current.pts = next;
      setActiveLassoPts(next);
      if (pointerType !== 'mouse') setLoupePt(pt);
      return;
    }

    if (dragRef.current.type === 'arch') {
      const next = [...(dragRef.current.pts || []), pt];
      dragRef.current.pts = next;
      onUpdateIntraState(stickers, next, false);
      return;
    }

    if (dragRef.current.type === 'moveTooth' && dragRef.current.stickerId) {
      const id = dragRef.current.stickerId;
      const ox = dragRef.current.offsetX || 0;
      const oy = dragRef.current.offsetY || 0;
      const nx = pt.x - ox;
      const ny = pt.y - oy;
      const nextStickers = stickers.map((s) =>
        s.id === id ? { ...s, x: nx, y: ny } : s
      );
      dragRef.current.latestStickers = nextStickers;
      if (pointerType === 'touch') setLoupePt({ x: nx, y: ny });
      onUpdateIntraState(nextStickers, archCurve, false);
      return;
    }

    if (
      dragRef.current.type === 'splineHandle' &&
      dragRef.current.handleId &&
      dragRef.current.latestSpline &&
      (intraView === 'upper' || intraView === 'lower')
    ) {
      const { nextState, curve } = updateSplineHandle(
        dragRef.current.latestSpline,
        dragRef.current.handleId,
        pt
      );
      dragRef.current.latestSpline = nextState;
      dragRef.current.latestCurve = curve;
      setSplineByView((prev) => ({ ...prev, [intraView]: nextState }));

      if (liveFollowArch && stickers.length > 0) {
        const adapted = adaptStickersToArchSpline(
          stickers,
          nextState,
          curve,
          anchorStrategy
        );
        const map = new Map(adapted.map((item) => [item.id, item]));
        const nextStickers = stickers.map((s) => {
          const hit = map.get(s.id);
          return hit ? { ...s, x: hit.x, y: hit.y, rot: hit.rot } : s;
        });
        dragRef.current.latestStickers = nextStickers;
        onUpdateIntraState(nextStickers, curve, false);
      } else {
        onUpdateIntraState(stickers, curve, false);
      }
      return;
    }

    if (dragRef.current.type === 'rotateTooth' && dragRef.current.stickerId) {
      const id = dragRef.current.stickerId;
      const nextStickers = stickers.map((s) => {
        if (s.id !== id) return s;
        const atom = toothFramesById.get(s.id) || null;
        if (atom && intraView !== 'frontal') {
          const pointerAngle = Math.atan2(pt.y - s.y, pt.x - s.x);
          let nextRot = pointerAngle - atom.blAxisRad;
          while (nextRot > Math.PI) nextRot -= Math.PI * 2;
          while (nextRot < -Math.PI) nextRot += Math.PI * 2;
          return { ...s, rot: nextRot };
        }
        const newRot = Math.atan2(pt.x - s.x, -(pt.y - s.y));
        return { ...s, rot: newRot };
      });
      dragRef.current.latestStickers = nextStickers;
      onUpdateIntraState(nextStickers, archCurve, false);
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
      if (travel > 8) {
        clearLongPress();
      }
    }

    if (dragRef.current) {
      e.preventDefault();
    }

    if (
      !dragRef.current &&
      !(activePointersRef.current.size === 2 && pinchStartRef.current) &&
      !(tool === 'eyedropper' && origCanvas && !patientMode)
    ) {
      return;
    }

    pendingPointerMoveRef.current = {
      screenX,
      screenY,
      worldPt: toWorldPt(e),
      pointerType: e.pointerType,
    };
    if (pointerMoveRafRef.current === null) {
      pointerMoveRafRef.current = window.requestAnimationFrame(() => {
        pointerMoveRafRef.current = null;
        applyPendingPointerMove();
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointerMoveRafRef.current !== null) {
      window.cancelAnimationFrame(pointerMoveRafRef.current);
      pointerMoveRafRef.current = null;
    }
    if (pendingPointerMoveRef.current) {
      applyPendingPointerMove();
    }
    clearLongPress();
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    setLoupePt(null);

    if (activePointersRef.current.size === 0) {
      const meta = gestureMetaRef.current;
      const duration = Date.now() - meta.startTime;
      if (meta.maxPointers >= 2) {
        const gesture = classifyMultiTouchTap(
          meta.maxPointers,
          duration,
          meta.maxTravel
        );
        if (gesture === 'undo' && canUndo) {
          onUndo();
          onShowGestureToast('2-Finger Undo');
        } else if (gesture === 'redo' && canRedo) {
          onRedo();
          onShowGestureToast('3-Finger Redo');
        }
        dragRef.current = null;
        return;
      }

      if (
        meta.maxPointers === 1 &&
        !meta.longPressFired &&
        meta.maxTravel <= 12
      ) {
        const nowTap: TapRecord = {
          x: e.clientX,
          y: e.clientY,
          time: Date.now(),
        };
        if (isDoubleTap(lastTapRef.current, nowTap)) {
          lastTapRef.current = null;
          onFitScreen();
          dragRef.current = null;
          setActiveLassoPts([]);
          return;
        }
        lastTapRef.current = nowTap;
      }
    }

    if (!dragRef.current) return;

    if (
      dragRef.current.type === 'lasso' &&
      dragRef.current.pts &&
      dragRef.current.pts.length >= 6 &&
      origCanvas
    ) {
      // High-fidelity closed tooth contour (never drops slow careful tracing points!)
      const exactPoly = prepareClosedToothPolygon(dragRef.current.pts, 1.5);
      const targetFdi =
        markingFdi ||
        getNextUnmarkedFdi(
          stickers.map((s) => s.fdi),
          intraView,
          frontalMarkArch
        );
      const targetLabel = getFdiToothLabel(targetFdi);
      const newSticker = extractStickerFromPolygon(
        origCanvas,
        null,
        exactPoly,
        targetFdi,
        targetLabel
      );
      if (newSticker) {
        // Replace an existing non-duplicate sticker with the same FDI if re-marking, otherwise append
        const existingIdx = stickers.findIndex(
          (s) => s.fdi === targetFdi && !s.isDuplicate
        );
        const nextStickers =
          existingIdx >= 0
            ? stickers.map((s, i) => (i === existingIdx ? newSticker : s))
            : [...stickers, newSticker];
        onUpdateIntraState(nextStickers, archCurve, true);
        setSelectedId(newSticker.id);
        setShowFdiLabels(true);
        setShowStartGhosts(true);
        // Stay in continuous multi-tooth marking mode & auto-advance to next unmarked FDI!
        const nextFdi = getNextUnmarkedFdi(
          nextStickers.map((s) => s.fdi),
          intraView,
          frontalMarkArch
        );
        setMarkingFdi(nextFdi);
        onShowGestureToast(`Marked #${targetFdi} · Next #${nextFdi}`);
      }
      setActiveLassoPts([]);
    } else if (dragRef.current.type === 'lasso') {
      setActiveLassoPts([]);
    } else if (
      dragRef.current.type === 'arch' &&
      dragRef.current.pts &&
      dragRef.current.pts.length >= 4
    ) {
      const smoothedArch = smoothStylusStroke(dragRef.current.pts, 2);
      onUpdateIntraState(stickers, smoothedArch, true);
      setTool('move');
      onShowGestureToast('Arch Curve Updated');
    } else if (dragRef.current.type === 'splineHandle') {
      const finalCurve = dragRef.current.latestCurve || archCurve;
      const finalStickers =
        liveFollowArch && dragRef.current.latestStickers
          ? dragRef.current.latestStickers
          : stickers;
      onUpdateIntraState(finalStickers, finalCurve, true);
    } else if (
      dragRef.current.type === 'moveTooth' ||
      dragRef.current.type === 'rotateTooth'
    ) {
      onUpdateIntraState(
        dragRef.current.latestStickers || stickers,
        archCurve,
        true
      );
    }

    dragRef.current = null;
  };

  const handleSnapAllToArch = () => {
    if (
      activeSpline &&
      (intraView === 'upper' || intraView === 'lower') &&
      archCurve.length >= 5
    ) {
      const adapted = adaptStickersToArchSpline(
        stickers,
        activeSpline,
        archCurve,
        anchorStrategy
      );
      const map = new Map(adapted.map((item) => [item.id, item]));
      const nextStickers = stickers.map((s) => {
        const hit = map.get(s.id);
        return hit ? { ...s, x: hit.x, y: hit.y, rot: hit.rot } : s;
      });
      onUpdateIntraState(nextStickers, archCurve, true);
      const stratLabel =
        anchorStrategy === 'max_anchor'
          ? 'Max Anchor'
          : anchorStrategy === 'min_anchor'
          ? 'Min Anchor'
          : 'Balanced';
      onShowGestureToast(
        `${intraView === 'lower' ? 'Lower' : 'Upper'} Teeth Adapted (${stratLabel})`
      );
      return;
    }

    const snapped = snapStickersToArchCurve(stickers, archCurve, intraView);
    const map = new Map(snapped.map((item) => [item.id, item]));
    const nextStickers = stickers.map((s) => {
      const hit = map.get(s.id);
      return hit ? { ...s, x: hit.x, y: hit.y, rot: hit.rot } : s;
    });
    onUpdateIntraState(nextStickers, archCurve, true);
    onShowGestureToast(
      intraView === 'lower'
        ? 'Lower Arch Aligned'
        : intraView === 'frontal'
        ? 'Upper & Lower Smile Aligned'
        : 'Upper Arch Aligned'
    );
  };

  const handleSelectArchPreset = (preset: ArchFormPreset) => {
    if (intraView !== 'upper' && intraView !== 'lower') return;
    const ref =
      activeSpline?.refPoints ||
      inferThreePointRefFromCurve(intraView, archCurve);
    if (!ref) {
      setPending3Pt([]);
      setTool('orient3pt');
      onShowGestureToast(
        `Place 3 points first · ${getThreePointPrompt(intraView, 0)}`
      );
      return;
    }
    const nextSpline = buildArchSplineFromThreePoints(
      ref,
      preset,
      activeSpline ? activeSpline.mirrorSymmetry : true,
      activeSpline?.baselineArchLengthPx,
      activeSpline?.baselineCurve
    );
    const nextCurve = evaluateArchSplineCurve(nextSpline.handles);
    setSplineByView((prev) => ({ ...prev, [intraView]: nextSpline }));
    setShowArchCurve(true);
    setShowSymmetryGuides(true);
    if (liveFollowArch && stickers.length > 0) {
      const adapted = adaptStickersToArchSpline(
        stickers,
        nextSpline,
        nextCurve,
        anchorStrategy
      );
      const map = new Map(adapted.map((item) => [item.id, item]));
      const nextStickers = stickers.map((s) => {
        const hit = map.get(s.id);
        return hit ? { ...s, x: hit.x, y: hit.y, rot: hit.rot } : s;
      });
      onUpdateIntraState(nextStickers, nextCurve, true);
    } else {
      onUpdateIntraState(stickers, nextCurve, true);
    }
    onShowGestureToast(
      `${preset.charAt(0).toUpperCase() + preset.slice(1)} Arch Form Applied`
    );
  };

  const handleResetSplineToReference = () => {
    if (!activeSpline || (intraView !== 'upper' && intraView !== 'lower')) {
      return;
    }
    const rebuilt = buildArchSplineFromThreePoints(
      activeSpline.refPoints,
      activeSpline.preset,
      activeSpline.mirrorSymmetry
    );
    const curve = evaluateArchSplineCurve(rebuilt.handles);
    setSplineByView((prev) => ({ ...prev, [intraView]: rebuilt }));
    onUpdateIntraState(stickers, curve, true);
    onShowGestureToast('Arch Spline Reset to 3-Point Baseline');
  };

  const handleToggleMirrorSymmetry = () => {
    if (!activeSpline || (intraView !== 'upper' && intraView !== 'lower')) {
      return;
    }
    const nextMirror = !activeSpline.mirrorSymmetry;
    setSplineByView((prev) =>
      prev[intraView]
        ? { ...prev, [intraView]: { ...prev[intraView]!, mirrorSymmetry: nextMirror } }
        : prev
    );
    onShowGestureToast(
      nextMirror
        ? 'Mirror L↔R Symmetry ON'
        : 'Asymmetric Handle Control ON'
    );
  };

  const handleToggleStraightenPhoto = () => {
    if (!activeOrientationFrame) return;
    const targetDeg = Math.round(activeOrientationFrame.straightenDeg);
    if (Math.abs(viewRotationDeg - targetDeg) <= 1 && viewRotationDeg !== 0) {
      setViewRotationDeg(0);
      onShowGestureToast('Restored Original Photo Orientation (0°)');
    } else {
      setViewRotationDeg(targetDeg);
      onShowGestureToast(`Straightened Photo (${targetDeg > 0 ? '+' : ''}${targetDeg}°)`);
    }
  };

  const handleDuplicateSelected = (mirrorHorizontal: boolean) => {
    if (!selectedSticker) return;
    const copy = duplicateToothSticker(selectedSticker, mirrorHorizontal);
    const nextStickers = [...stickers, copy];
    onUpdateIntraState(nextStickers, archCurve, true);
    setSelectedId(copy.id);
    setTool('move');
    onShowGestureToast(
      mirrorHorizontal
        ? `Mirror Copy #${selectedSticker.fdi} Added`
        : `Tooth Copy #${selectedSticker.fdi} Added`
    );
  };

  const applyWidthMm = (valMm: number, commitHistory: boolean) => {
    if (valMm < 0) {
      updateSelectedSticker(
        (s) => ({
          ...s,
          iprMm: Math.abs(valMm),
          scaleX: 1,
        }),
        commitHistory
      );
    } else {
      updateSelectedSticker(
        (s) => ({
          ...s,
          iprMm: 0,
          scaleX: Number((1 + valMm * 0.14).toFixed(3)),
        }),
        commitHistory
      );
    }
  };

  const moveLayerOrder = (dir: -1 | 1) => {
    if (!selectedId) return;
    const idx = stickers.findIndex((s) => s.id === selectedId);
    if (idx < 0) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= stickers.length) return;
    const copy = [...stickers];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    onUpdateIntraState(copy, archCurve, true);
  };

  const railTools: RailToolItem[] = [
    {
      id: 'move',
      label: 'Move & Rotate',
      shortLabel: 'Move',
      title: 'Move & Rotate',
      shortcut: 'V',
      hint: 'Drag segmented teeth or rotate crown angulation along the arch',
      icon: <Move className="w-4 h-4" />,
      accent: 'sky',
    },
    {
      id: 'orient3pt',
      label: '3-Point Orientation',
      shortLabel: 'Orient',
      title: '3-Point Arch Orientation',
      shortcut: 'O',
      hint:
        intraView === 'lower'
          ? 'Mark Q3 Molar → Midline → Q4 Molar to fit Ovoid arch & quadrant guides'
          : 'Mark Q1 Molar → Midline → Q2 Molar to fit Ovoid arch & quadrant guides',
      icon: <Crosshair className="w-4 h-4" />,
      accent: 'emerald',
      hidden: patientMode || intraView === 'frontal',
    },
    {
      id: 'lasso',
      label: 'Mark Teeth (FDI)',
      shortLabel: 'Mark Teeth',
      title: 'Mark Teeth (FDI)',
      shortcut: 'L',
      hint: 'Continuously outline individual teeth with automatic FDI numbering',
      icon: <Scissors className="w-4 h-4" />,
      accent: 'amber',
      hidden: patientMode,
    },
    {
      id: 'arch',
      label: 'Freehand Arch',
      shortLabel: 'Arch Curve',
      title: 'Freehand Target Archform',
      shortcut: 'A',
      hint: 'Optionally sketch a custom arch curve freehand',
      icon: <Spline className="w-4 h-4" />,
      accent: 'sky',
      hidden: patientMode,
    },
    {
      id: 'calibrate',
      label: 'Calibrate Ruler (mm)',
      shortLabel: 'Measure',
      title: '2-Point mm Calibration Ruler',
      shortcut: 'C',
      hint: 'Click two points of a known millimeter distance to calibrate crowding, arch widths, and IPR',
      icon: <Ruler className="w-4 h-4" />,
      accent: 'amber',
      hidden: patientMode,
    },
    {
      id: 'eyedropper',
      label: 'Gum Eyedropper',
      shortLabel: 'Match Gum',
      title: 'Gum Eyedropper',
      shortcut: 'I',
      hint: 'Sample natural gingival tone directly from patient intraoral photo',
      icon: <Pipette className="w-4 h-4" />,
      accent: 'emerald',
      hidden: patientMode,
    },
    {
      id: 'pan',
      label: 'Pan Canvas',
      shortLabel: 'Pan',
      title: 'Pan Canvas',
      shortcut: 'H',
      hint: 'Glide around zoomed occlusal or frontal photographs',
      icon: <Hand className="w-4 h-4" />,
      accent: 'sky',
    },
  ];

  const railActions: RailActionItem[] = [
    {
      id: 'box',
      label: showSelectionBox ? 'Hide Box' : 'Show Box',
      title: showSelectionBox ? 'Hide Tooth Guides' : 'Show Tooth Guides',
      hint: 'Toggle tooth bounding boxes and FDI notation overlays',
      icon: showSelectionBox ? (
        <Eye className="w-4 h-4 text-emerald-400" />
      ) : (
        <EyeOff className="w-4 h-4 text-slate-400" />
      ),
      active: showSelectionBox,
      onClick: () => {
        setShowSelectionBox((v) => {
          const next = !v;
          onShowGestureToast(next ? 'Tooth Box Shown' : 'Tooth Box Hidden');
          return next;
        });
      },
    },
    {
      id: 'snap',
      label: 'Snap Arch',
      title: 'Snap All Teeth to Arch',
      hint: 'Smoothly align every segmented tooth onto the target archform',
      icon: <Magnet className="w-4 h-4" />,
      accent: 'emerald',
      onClick: handleSnapAllToArch,
    },
    {
      id: 'reset',
      label: 'Reset',
      title: 'Reset Arch to Day-1',
      hint: 'Restore all segmented teeth back to baseline pre-treatment positions',
      icon: <RotateCcw className="w-4 h-4" />,
      onClick: () => {
        onResetCaseView();
        onShowGestureToast('Arch Reset');
      },
    },
  ];

  const radialItems: RadialMenuItem[] = [
    {
      id: 'move',
      label: 'Move',
      icon: <Move className="w-4 h-4" />,
      active: tool === 'move',
      onSelect: () => {
        setTool('move');
        onShowGestureToast('Move & Rotate');
      },
    },
    {
      id: 'lasso',
      label: 'Lasso',
      icon: <Scissors className="w-4 h-4" />,
      active: tool === 'lasso',
      onSelect: () => {
        setTool('lasso');
        onShowGestureToast('Lasso Tooth');
      },
    },
    {
      id: 'copy',
      label: 'Copy Tooth',
      icon: <Copy className="w-4 h-4" />,
      onSelect: () => handleDuplicateSelected(false),
    },
    {
      id: 'split',
      label: splitActive ? 'Hide Split' : 'Split View',
      icon: <SplitSquareHorizontal className="w-4 h-4" />,
      active: splitActive,
      onSelect: () => setSplitActive((v) => !v),
    },
    {
      id: 'snap',
      label: 'Snap Arch',
      icon: <Magnet className="w-4 h-4" />,
      onSelect: handleSnapAllToArch,
    },
    {
      id: 'fit',
      label: 'Fit 100%',
      icon: <Maximize2 className="w-4 h-4" />,
      onSelect: onFitScreen,
    },
  ];

  const widthMm = selectedSticker ? getStickerWidthMm(selectedSticker) : 0;

  const drawerSections: DrawerSectionItem[] = [
    {
      id: 'tooth',
      label: 'Tooth',
      title: 'Selected Tooth Biomechanics',
      icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
      accent: 'sky',
      hidden: patientMode,
      content: selectedSticker ? (
        <div className="flex flex-col gap-3">
          {/* Selected Tooth Header + Fine 0.5mm Nudge D-Pad */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-white/[0.07]">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                #{selectedSticker.fdi} · {selectedSticker.label}
              </div>
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                Δ{' '}
                {(
                  Math.hypot(
                    selectedSticker.x - selectedSticker.ox,
                    selectedSticker.y - selectedSticker.oy
                  ) / PX_PER_MM
                ).toFixed(1)}{' '}
                mm · {Math.round((selectedSticker.rot * 180) / Math.PI)}°
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                aria-label="Nudge Left 0.5mm"
                title="Nudge Left 0.5mm"
                onClick={() => nudgeSelected(-0.5, 0)}
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] hover:border-sky-500/60 dark:hover:border-sky-400/50 text-slate-700 dark:text-slate-200 flex items-center justify-center"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Nudge Up 0.5mm"
                title="Nudge Up 0.5mm"
                onClick={() => nudgeSelected(0, -0.5)}
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] hover:border-sky-500/60 dark:hover:border-sky-400/50 text-slate-700 dark:text-slate-200 flex items-center justify-center"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Nudge Down 0.5mm"
                title="Nudge Down 0.5mm"
                onClick={() => nudgeSelected(0, 0.5)}
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] hover:border-sky-500/60 dark:hover:border-sky-400/50 text-slate-700 dark:text-slate-200 flex items-center justify-center"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Nudge Right 0.5mm"
                title="Nudge Right 0.5mm"
                onClick={() => nudgeSelected(0.5, 0)}
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] hover:border-sky-500/60 dark:hover:border-sky-400/50 text-slate-700 dark:text-slate-200 flex items-center justify-center"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* FDI Tooth Number Re-Annotation */}
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="fdi-tooth-select"
              className="text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0"
            >
              FDI Tooth #
            </label>
            <select
              id="fdi-tooth-select"
              aria-label="Assign FDI Tooth Number"
              value={selectedSticker.fdi}
              onChange={(e) => {
                const nextFdi = e.target.value;
                updateSelectedSticker(
                  (s) => ({
                    ...s,
                    fdi: nextFdi,
                    label: getFdiToothLabel(nextFdi),
                  }),
                  true
                );
                onShowGestureToast(`Labeled #${nextFdi}`);
              }}
              className="flex-1 h-8 px-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
            >
              {getFdiListForView(intraView).map((code) => (
                <option key={code} value={code}>
                  #{code} · {getFdiToothLabel(code)}
                </option>
              ))}
              {!getFdiListForView(intraView).includes(selectedSticker.fdi) && (
                <option value={selectedSticker.fdi}>
                  #{selectedSticker.fdi} · {selectedSticker.label}
                </option>
              )}
            </select>
          </div>

          {/* Biomechanical Sliders */}
          <div className="flex flex-col gap-3">
            <StepperSlider
              label="Rotation / Tip"
              ariaLabel="Mesio-Distal Rotation"
              value={Math.round((selectedSticker.rot * 180) / Math.PI)}
              valueDisplay={`${Math.round((selectedSticker.rot * 180) / Math.PI)}°`}
              min={-90}
              max={90}
              step={1}
              accent="sky"
              onChange={(deg) =>
                updateSelectedSticker(
                  (s) => ({ ...s, rot: (deg * Math.PI) / 180 }),
                  false
                )
              }
              onCommit={(deg) =>
                updateSelectedSticker(
                  (s) => ({ ...s, rot: (deg * Math.PI) / 180 }),
                  true
                )
              }
            />

            {/* Anatomical Mesio-Distal (M->D) & Bucco-Lingual (B-L) Axis Control */}
            {intraView !== 'frontal' && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-white/[0.08] p-2.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    Crown Axis (M→D / B–L)
                  </span>
                  <span
                    data-testid="tooth-axis-source-badge"
                    className={`font-mono text-[10px] font-semibold ${
                      selectedAtomFrame?.source === 'manual'
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : selectedAtomFrame?.source === 'pca'
                        ? 'text-sky-700 dark:text-sky-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {selectedAtomFrame?.source === 'manual'
                      ? 'Manual M→D'
                      : selectedAtomFrame?.source === 'pca'
                      ? 'Auto Shape'
                      : 'Arch Tangent'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="set-tooth-axis-btn"
                    onClick={() => {
                      if (tool === 'setAxis') {
                        setAxisPendingM(null);
                        setTool('move');
                      } else {
                        setAxisPendingM(null);
                        setTool('setAxis');
                        setShowSelectionBox(true);
                        onShowGestureToast(
                          `Click Mesial contact of #${selectedSticker.fdi} → then Distal contact`
                        );
                      }
                    }}
                    className={`flex-1 min-h-[30px] px-2 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      tool === 'setAxis'
                        ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 border-sky-500 dark:border-sky-300'
                        : 'bg-sky-50 dark:bg-sky-500/12 border-sky-300 dark:border-sky-400/40 text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-500/20'
                    }`}
                  >
                    <Crosshair className="w-3 h-3 shrink-0" />
                    <span>
                      {tool === 'setAxis'
                        ? axisPendingM
                          ? 'Click Distal (D)'
                          : 'Click Mesial (M)'
                        : 'Set M→D Axis'}
                    </span>
                  </button>
                  {selectedSticker.mdAxisManual && (
                    <button
                      type="button"
                      data-testid="reset-tooth-axis-btn"
                      onClick={() => {
                        updateSelectedSticker(
                          (s) => ({
                            ...s,
                            mdAxisRad: undefined,
                            mdAxisManual: false,
                          }),
                          true
                        );
                        onShowGestureToast(`#${selectedSticker.fdi} Axis Reset to Auto`);
                      }}
                      className="min-h-[30px] px-2.5 rounded-md border border-slate-300 dark:border-white/[0.09] bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>
            )}

            <StepperSlider
              label="Width · IPR ↔ Derotate"
              ariaLabel="Width IPR Narrowing or Derotation Widening"
              value={widthMm}
              valueDisplay={
                widthMm < 0
                  ? `IPR ${widthMm.toFixed(1)} mm`
                  : widthMm > 0
                  ? `+${widthMm.toFixed(1)} mm`
                  : '0.0 mm'
              }
              min={-1.0}
              max={2.5}
              step={0.1}
              accent={widthMm > 0 ? 'emerald' : 'sky'}
              leftCue="− IPR Narrow"
              rightCue="+ Derotate Widen"
              onChange={(val) => applyWidthMm(val, false)}
              onCommit={(val) => applyWidthMm(val, true)}
            />

            <div className="flex flex-col gap-2.5">
              <StepperSlider
                label="Crown Height"
                ariaLabel="Crown Vertical Height Scale"
                value={Math.round(selectedSticker.scaleY * 100)}
                valueDisplay={`${Math.round(selectedSticker.scaleY * 100)}%`}
                min={80}
                max={125}
                step={1}
                compact
                accent="sky"
                onChange={(val) =>
                  updateSelectedSticker(
                    (s) => ({ ...s, scaleY: val / 100 }),
                    false
                  )
                }
                onCommit={(val) =>
                  updateSelectedSticker(
                    (s) => ({ ...s, scaleY: val / 100 }),
                    true
                  )
                }
              />

              <StepperSlider
                label="Opacity"
                ariaLabel="Tooth Eruption Preview Opacity"
                value={Math.round((selectedSticker.opacity ?? 1) * 100)}
                valueDisplay={`${Math.round((selectedSticker.opacity ?? 1) * 100)}%`}
                min={25}
                max={100}
                step={5}
                compact
                accent="sky"
                onChange={(val) =>
                  updateSelectedSticker(
                    (s) => ({ ...s, opacity: val / 100 }),
                    false
                  )
                }
                onCommit={(val) =>
                  updateSelectedSticker(
                    (s) => ({ ...s, opacity: val / 100 }),
                    true
                  )
                }
              />
            </div>
          </div>

          {/* Direct Actions */}
          <div className="pt-2.5 border-t border-slate-200 dark:border-white/[0.07] flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleDuplicateSelected(false)}
                className="min-h-[38px] px-2.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-slate-950 border border-emerald-300/70 dark:border-white/[0.09] text-emerald-800 dark:text-emerald-300 hover:border-emerald-500 dark:hover:border-emerald-400/50 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Tooth
              </button>
              <button
                type="button"
                onClick={() => handleDuplicateSelected(true)}
                className="min-h-[38px] px-2.5 rounded-lg text-xs font-semibold bg-sky-50 dark:bg-slate-950 border border-sky-300/70 dark:border-white/[0.09] text-sky-800 dark:text-sky-300 hover:border-sky-500 dark:hover:border-sky-400/50 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                Mirror L↔R
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  updateSelectedSticker(
                    (s) => ({ ...s, ghost: !s.ghost }),
                    true
                  )
                }
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  selectedSticker.ghost
                    ? 'bg-amber-500 dark:bg-amber-400 text-white dark:text-slate-950'
                    : 'bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] text-slate-800 dark:text-slate-200 hover:border-amber-500 dark:hover:border-amber-400/60'
                }`}
              >
                <Ghost className="w-3.5 h-3.5" />
                {selectedSticker.ghost ? 'Restore' : 'Extract'}
              </button>
              <button
                type="button"
                onClick={() =>
                  updateSelectedSticker(
                    (s) => ({
                      ...s,
                      x: s.ox,
                      y: s.oy,
                      rot: 0,
                      scaleX: 1,
                      scaleY: 1,
                      opacity: 1,
                      ghost: false,
                      iprMm: 0,
                    }),
                    true
                  )
                }
                className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.2] flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Tooth
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="tooth-remark-btn"
                onClick={() => handleRemarkTooth(selectedSticker)}
                className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-400/15 border border-amber-300 dark:border-amber-400/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-400/25 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Scissors className="w-3.5 h-3.5" />
                Re-mark #{selectedSticker.fdi}
              </button>
              <button
                type="button"
                data-testid="tooth-delete-btn"
                aria-label="Delete Selected Tooth Cutout"
                onClick={() => handleDeleteToothById(selectedSticker.id)}
                className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold bg-rose-50 dark:bg-rose-950/55 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Tooth
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => moveLayerOrder(1)}
                className="flex-1 min-h-[32px] px-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center gap-1"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                Front
              </button>
              <button
                type="button"
                onClick={() => moveLayerOrder(-1)}
                className="flex-1 min-h-[32px] px-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center gap-1"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                Back
              </button>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-600 dark:text-slate-400 py-2 leading-relaxed">
          Tap any tooth on the photo to adjust its position or rotation, or choose{' '}
          <strong className="text-slate-900 dark:text-slate-200">Mark Teeth</strong> to trace a tooth
          from a newly uploaded photo.
        </p>
      ),
    },
    {
      id: 'arch',
      label: 'Arch',
      title: 'Arch Presets & FDI Teeth',
      icon: <LayoutGrid className="w-3.5 h-3.5" />,
      accent: 'amber',
      hidden: patientMode,
      content: (
        <div className="flex flex-col gap-3">
          {/* 3-Point Anatomical Orientation & Arch Form Spline */}
          {intraView !== 'frontal' && (
            <div className="flex flex-col gap-2 pb-2.5 border-b border-slate-200 dark:border-white/[0.07]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-200">
                  3-Point Arch Setup
                </span>
                {activeOrientationFrame && (
                  <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                    {activeOrientationFrame.q1Label}–Mid–{activeOrientationFrame.q2Label}
                    {activeOrientationFrame.isMirrored ? ' · Mirror' : ''}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="start-3pt-orient-btn"
                  onClick={() => {
                    setPending3Pt([]);
                    setTool(tool === 'orient3pt' ? 'move' : 'orient3pt');
                    if (tool !== 'orient3pt') {
                      onShowGestureToast(getThreePointPrompt(intraView, 0));
                    }
                  }}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    tool === 'orient3pt'
                      ? 'bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 border-emerald-500 dark:border-emerald-300'
                      : 'bg-emerald-50 dark:bg-emerald-500/12 border-emerald-300 dark:border-emerald-400/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-500/20'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {tool === 'orient3pt'
                      ? `Placing (${pending3Pt.length}/3)`
                      : intraView === 'lower'
                      ? 'Set Q3-Mid-Q4'
                      : 'Set Q1-Mid-Q2'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="straighten-photo-btn"
                  disabled={!activeOrientationFrame}
                  onClick={handleToggleStraightenPhoto}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 ${
                    activeOrientationFrame &&
                    Math.abs(
                      viewRotationDeg -
                        Math.round(activeOrientationFrame.straightenDeg)
                    ) <= 1 &&
                    viewRotationDeg !== 0
                      ? 'bg-sky-100 dark:bg-sky-400/20 border-sky-400 dark:border-sky-400/55 text-sky-800 dark:text-sky-200'
                      : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.09] text-slate-800 dark:text-slate-200 hover:border-sky-500 dark:hover:border-sky-400/45'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {activeOrientationFrame
                      ? Math.abs(
                          viewRotationDeg -
                            Math.round(activeOrientationFrame.straightenDeg)
                        ) <= 1 && viewRotationDeg !== 0
                        ? 'Reset Tilt'
                        : `Straighten${
                            Math.abs(activeOrientationFrame.straightenDeg) >= 2
                              ? ` (${Math.round(activeOrientationFrame.straightenDeg)}°)`
                              : ''
                          }`
                      : 'Straighten'}
                  </span>
                </button>
              </div>

              {/* Arch Form Presets: Ovoid / Tapered / Square */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">Arch Form Preset</span>
                  {activeSpline && (
                    <span className="font-mono text-[10.5px] font-semibold text-sky-700 dark:text-sky-300">
                      Δ{' '}
                      {(() => {
                        const d = computeArchPerimeterDeltaMm(
                          archCurve,
                          activeSpline.baselineArchLengthPx,
                          activePxPerMm
                        );
                        return `${d > 0 ? '+' : ''}${d.toFixed(1)} mm`;
                      })()}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['ovoid', 'tapered', 'square'] as ArchFormPreset[]).map(
                    (preset) => {
                      const active = activeSpline?.preset === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          data-testid={`arch-preset-${preset}`}
                          onClick={() => handleSelectArchPreset(preset)}
                          className={`h-8 rounded-lg text-[11px] font-semibold capitalize border transition-colors ${
                            active
                              ? 'bg-sky-100 dark:bg-sky-400/20 border-sky-400 dark:border-sky-400/60 text-sky-900 dark:text-sky-200'
                              : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-white/[0.22]'
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Spline Handle Behavior Toggles */}
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  data-testid="toggle-mirror-symmetry-btn"
                  onClick={handleToggleMirrorSymmetry}
                  className={`h-8 px-1.5 rounded-lg text-[10.5px] font-semibold border flex items-center justify-center gap-1 transition-colors ${
                    activeSpline?.mirrorSymmetry !== false
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400/70 dark:border-emerald-400/45 text-emerald-800 dark:text-emerald-200'
                      : 'bg-amber-50 dark:bg-amber-500/15 border-amber-400/70 dark:border-amber-400/45 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  {activeSpline?.mirrorSymmetry !== false ? (
                    <Lock className="w-3 h-3 shrink-0" />
                  ) : (
                    <Unlock className="w-3 h-3 shrink-0" />
                  )}
                  <span>
                    {activeSpline?.mirrorSymmetry !== false ? 'Mirror L↔R' : 'Asym'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="toggle-symmetry-guides-btn"
                  onClick={() => setShowSymmetryGuides((v) => !v)}
                  className={`h-8 px-1.5 rounded-lg text-[10.5px] font-semibold border transition-colors ${
                    showSymmetryGuides
                      ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-400/70 dark:border-sky-400/45 text-sky-800 dark:text-sky-200'
                      : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {showSymmetryGuides ? 'Guides ON' : 'Guides OFF'}
                </button>

                <button
                  type="button"
                  data-testid="toggle-live-follow-btn"
                  onClick={() => setLiveFollowArch((v) => !v)}
                  className={`h-8 px-1.5 rounded-lg text-[10.5px] font-semibold border transition-colors ${
                    liveFollowArch
                      ? 'bg-violet-50 dark:bg-violet-500/20 border-violet-400/70 dark:border-violet-400/55 text-violet-800 dark:text-violet-200'
                      : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {liveFollowArch ? 'Live Follow' : 'Manual Fit'}
                </button>
              </div>

              {/* Dynamic Anchorage Strategy + Adapt Teeth */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">Anchor Strategy</span>
                  {activeSpline && (
                    <button
                      type="button"
                      onClick={handleResetSplineToReference}
                      className="text-[11px] font-medium text-sky-700 dark:text-slate-400 hover:text-sky-800 dark:hover:text-sky-300 underline underline-offset-2"
                    >
                      Reset Spline
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'balanced', label: 'Balanced' },
                      { id: 'max_anchor', label: 'Max Anchor' },
                      { id: 'min_anchor', label: 'Min Anchor' },
                    ] as Array<{ id: OcclusalAnchorStrategy; label: string }>
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      data-testid={`anchor-strategy-${st.id}`}
                      onClick={() => setAnchorStrategy(st.id)}
                      className={`h-7 rounded-md text-[10.5px] font-semibold border transition-colors ${
                        anchorStrategy === st.id
                          ? 'bg-amber-100 dark:bg-amber-400/20 border-amber-400 dark:border-amber-400/55 text-amber-900 dark:text-amber-200'
                          : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                data-testid="adapt-teeth-to-arch-btn"
                onClick={handleSnapAllToArch}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-md"
              >
                <Magnet className="w-3.5 h-3.5" />
                <span>Adapt Teeth to Sculpted Arch</span>
              </button>

              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                Drag the 5 arch handles (Molar, Canine/PM, Midline) to plan expansion, proclination, retraction, or molar mesialisation. Mark extracted teeth individually in Tooth or Space panel, then click Adapt.
              </p>
            </div>
          )}

          {intraView === 'frontal' && (
            <button
              type="button"
              onClick={handleSnapAllToArch}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-400/70 dark:border-emerald-400/50 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
            >
              <Magnet className="w-3.5 h-3.5" />
              <span>Align Frontal Smile to Arch</span>
            </button>
          )}

          {/* Arch & Photo Manual Fine Rotation Controls */}
          <div className="flex flex-col gap-2 pb-2.5 border-b border-slate-200 dark:border-white/[0.07]">
            <StepperSlider
              label="Fine Rotate Photo"
              ariaLabel="Rotate Arch and Photo"
              testId="arch-rotation-slider"
              value={viewRotationDeg}
              valueDisplay={viewRotationDeg > 0 ? `+${viewRotationDeg}°` : `${viewRotationDeg}°`}
              min={-180}
              max={180}
              step={1}
              accent="sky"
              onChange={(val) => setViewRotationDeg(Math.round(val))}
            />
            <div className="grid grid-cols-5 gap-1">
              {[
                { label: '-90°', delta: -90 },
                { label: '-15°', delta: -15 },
                { label: '0°', reset: true },
                { label: '+15°', delta: 15 },
                { label: '+90°', delta: 90 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() =>
                    btn.reset
                      ? setViewRotationDeg(0)
                      : setViewRotationDeg(viewRotationDeg + (btn.delta ?? 0))
                  }
                  className="h-7 rounded-md text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-300 hover:border-sky-400/60"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {/* Arch Summary Metrics (Clean unboxed tabular layout) */}
          <div className="grid grid-cols-3 gap-2 py-2 border-y border-slate-200 dark:border-white/[0.07] text-center">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Moved</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                {archSummary.movedCount}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Total IPR</div>
              <div className="font-mono text-sm font-semibold text-sky-700 dark:text-sky-400">
                {archSummary.totalIprMm.toFixed(1)} mm
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Extracted</div>
              <div className="font-mono text-sm font-semibold text-amber-700 dark:text-amber-400">
                {archSummary.extractedFdis.length > 0
                  ? archSummary.extractedFdis.join(',')
                  : '0'}
              </div>
            </div>
          </div>

          {stickers.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-200">
                  FDI Tooth Selector ({stickers.length})
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Tap to edit</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {stickers.map((s) => {
                  const isSel = s.id === selectedId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(s.id);
                        setTool('move');
                        setActiveDrawerSection('tooth');
                      }}
                      className={`min-h-[36px] rounded-lg font-mono text-xs font-semibold border transition-colors ${
                        isSel
                          ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 border-sky-500 dark:border-sky-300'
                          : s.ghost
                          ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-400 border-amber-400/60 dark:border-amber-500/40 line-through'
                          : s.isDuplicate
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-400/60 dark:border-emerald-500/40'
                          : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-white/[0.08] hover:border-slate-400 dark:hover:border-white/[0.22]'
                      }`}
                    >
                      {s.fdi}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'view',
      label: 'Display',
      title: 'Display & Clinical Guides',
      icon: <SplitSquareHorizontal className="w-3.5 h-3.5" />,
      accent: 'emerald',
      content: (
        <div className="flex flex-col gap-3">
          <StepperSlider
            label="Before vs Aligned Blend"
            ariaLabel="Original Crowded vs Aligned Mix"
            value={blendMix}
            valueDisplay={`${blendMix}%`}
            min={0}
            max={100}
            step={5}
            accent="emerald"
            onChange={(val) => setBlendMix(Math.round(val))}
          />

          {/* Neutral Gingival Socket Fill + Color Picker + On-Photo Eyedropper */}
          <div className="flex flex-col gap-2 pb-3 border-b border-slate-200 dark:border-white/[0.07]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-200">
                Cut Socket Gum Fill
              </span>
              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 uppercase">
                {gumFillColor}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label className="relative flex items-center gap-2 flex-1 h-8 px-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] cursor-pointer hover:border-sky-500 dark:hover:border-sky-400/50">
                <input
                  type="color"
                  data-testid="gum-color-picker"
                  aria-label="Pick gingival socket fill color"
                  value={gumFillColor}
                  onChange={(e) => updateGumFillColor(e.target.value)}
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                />
                <span className="text-[11px] text-slate-800 dark:text-slate-200 font-medium">
                  Custom Shade
                </span>
              </label>
              <button
                type="button"
                data-testid="gum-eyedropper-btn"
                onClick={() => {
                  setTool(tool === 'eyedropper' ? 'move' : 'eyedropper');
                  onShowGestureToast(
                    tool === 'eyedropper'
                      ? 'Move Mode'
                      : 'Tap Healthy Gingiva on Photo'
                  );
                }}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  tool === 'eyedropper'
                    ? 'bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 border-emerald-500 dark:border-emerald-300'
                    : 'bg-emerald-50 dark:bg-slate-950 border-emerald-300 dark:border-white/[0.1] text-emerald-800 dark:text-emerald-300 hover:border-emerald-500 dark:hover:border-emerald-400/60'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
                <span>Pick Photo</span>
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {CLINICAL_GUM_SWATCHES.map((sw) => {
                const active = gumFillColor === sw.hex;
                return (
                  <button
                    key={sw.id}
                    type="button"
                    data-testid={`gum-swatch-${sw.id}`}
                    title={`${sw.label} (${sw.hex})`}
                    onClick={() => {
                      updateGumFillColor(sw.hex);
                      onShowGestureToast(`Gum Fill: ${sw.label}`);
                    }}
                    className={`h-7 rounded-lg border flex items-center justify-center transition-all ${
                      active
                        ? 'border-sky-500 dark:border-sky-300 ring-2 ring-sky-400/40 scale-105'
                        : 'border-slate-300 dark:border-white/[0.15] hover:border-slate-500 dark:hover:border-white/[0.4]'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  >
                    <span className="sr-only">{sw.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col divide-y divide-slate-200 dark:divide-white/[0.06] text-xs text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-white/[0.07]">
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Show Tooth Selection Box</span>
              <input
                type="checkbox"
                checked={showSelectionBox}
                onChange={(e) => setShowSelectionBox(e.target.checked)}
                className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded"
              />
            </label>
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Show FDI Tooth Labels</span>
              <input
                type="checkbox"
                checked={showFdiLabels}
                onChange={(e) => setShowFdiLabels(e.target.checked)}
                className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded"
              />
            </label>
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Midline &amp; Incisal Plane Guide</span>
              <input
                type="checkbox"
                checked={showSmileGuide}
                onChange={(e) => setShowSmileGuide(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 dark:accent-emerald-400 rounded"
              />
            </label>
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Day-1 Start Outlines</span>
              <input
                type="checkbox"
                checked={showStartGhosts}
                onChange={(e) => setShowStartGhosts(e.target.checked)}
                className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded"
              />
            </label>
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Target Arch Curve</span>
              <input
                type="checkbox"
                checked={showArchCurve}
                onChange={(e) => setShowArchCurve(e.target.checked)}
                className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded"
              />
            </label>
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Trajectory Vectors</span>
              <input
                type="checkbox"
                checked={showDisplacementVectors}
                onChange={(e) => setShowDisplacementVectors(e.target.checked)}
                className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded"
              />
            </label>
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Arch Width Calipers (3–3 / 6–6)</span>
              <input
                type="checkbox"
                checked={showArchWidthGuides}
                onChange={(e) => setShowArchWidthGuides(e.target.checked)}
                className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded"
              />
            </label>
          </div>
        </div>
      ),
    },
    {
      id: 'space',
      label: 'Space',
      title: 'Space Analysis, Bolton & IPR',
      icon: <Scale className="w-3.5 h-3.5" />,
      accent: 'emerald',
      hidden: patientMode,
      content: (
        <OcclusalSpacePanel
          archView={intraView}
          hasPhoto={Boolean(origCanvas)}
          calibration={activeCalibration}
          onUpdateCalibration={updateActiveCalibration}
          isCalibratingRuler={tool === 'calibrate'}
          onStartRulerCalibrate={() => {
            setRulerPendingP1(null);
            setTool('calibrate');
            onShowGestureToast('Click 2 points on photo for mm ruler');
          }}
          onCancelRulerCalibrate={() => {
            setRulerPendingP1(null);
            setTool('move');
          }}
          analysis={spaceAnalysis}
          boltonBaseline={boltonBaseline}
          boltonPostIpr={boltonPostIpr}
          showArchWidthGuides={showArchWidthGuides}
          onToggleArchWidthGuides={() => setShowArchWidthGuides((v) => !v)}
          onSetToothIpr={(toothId, nextIprMm) => {
            const clamped = Math.max(0, Math.min(0.8, Number(nextIprMm.toFixed(1))));
            const nextStickers = stickers.map((s) =>
              s.id === toothId
                ? {
                    ...s,
                    iprMm: clamped,
                    scaleX: Math.max(0.7, Number((1 - clamped * 0.14).toFixed(3))),
                  }
                : s
            );
            onUpdateIntraState(nextStickers, archCurve, true);
          }}
          onToggleToothExtract={(toothId) => {
            const nextStickers = stickers.map((s) =>
              s.id === toothId
                ? { ...s, ghost: !s.ghost, iprMm: !s.ghost ? 0 : s.iprMm }
                : s
            );
            onUpdateIntraState(nextStickers, archCurve, true);
          }}
          onApplyAnteriorIprPreset={(iprPerToothMm) => {
            const antSet = new Set([
              '13',
              '12',
              '11',
              '21',
              '22',
              '23',
              '33',
              '32',
              '31',
              '41',
              '42',
              '43',
            ]);
            const nextStickers = stickers.map((s) =>
              !s.isDuplicate && !s.ghost && antSet.has(s.fdi)
                ? {
                    ...s,
                    iprMm: iprPerToothMm,
                    scaleX: Math.max(
                      0.7,
                      Number((1 - iprPerToothMm * 0.14).toFixed(3))
                    ),
                  }
                : s
            );
            onUpdateIntraState(nextStickers, archCurve, true);
            onShowGestureToast(`Applied ${iprPerToothMm.toFixed(1)} mm IPR across anterior 3–3`);
          }}
          onClearAllIpr={() => {
            const nextStickers = stickers.map((s) => ({
              ...s,
              iprMm: 0,
              scaleX: s.scaleX < 1 ? 1 : s.scaleX,
            }));
            onUpdateIntraState(nextStickers, archCurve, true);
            onShowGestureToast('Cleared planned IPR');
          }}
        />
      ),
    },
  ];

  const handleDropFile = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f && f.type.startsWith('image/')) {
      onUploadPhoto(f);
      if (intraView === 'upper' || intraView === 'lower') {
        setSplineByView((prev) => ({ ...prev, [intraView]: null }));
        setPending3Pt([]);
        setTool('orient3pt');
        onShowGestureToast(getThreePointPrompt(intraView, 0));
      } else {
        setTool('lasso');
        onShowGestureToast('Frontal Smile Loaded · Mark Teeth with FDI');
      }
    }
  };

  const viewLabel =
    intraView === 'upper'
      ? 'Upper'
      : intraView === 'lower'
      ? 'Lower'
      : 'Frontal';

  const occlusalGuided = useMemo(
    () =>
      resolveOcclusalGuidedSteps({
        hasPhoto: Boolean(origCanvas),
        hasOrientation: Boolean(activeOrientationFrame) || intraView === 'frontal',
        toothCount: stickers.length,
        hasArch: archCurve.length >= 2 || Boolean(activeSpline),
        hasMovedTeeth: archSummary.movedCount > 0,
        activeTool: tool,
      }),
    [
      origCanvas,
      activeOrientationFrame,
      intraView,
      stickers.length,
      archCurve.length,
      activeSpline,
      archSummary.movedCount,
      tool,
    ]
  );

  const handleSelectGuidedStep = (stepId: string) => {
    if (stepId === 'upload') {
      fileInputRef.current?.click();
    } else if (stepId === 'orient') {
      if (intraView !== 'frontal') {
        setPending3Pt([]);
        setTool('orient3pt');
        onShowGestureToast(getThreePointPrompt(intraView, 0));
      } else {
        setTool('lasso');
      }
    } else if (stepId === 'mark') {
      setTool('lasso');
      setShowFdiLabels(true);
      setShowStartGhosts(true);
      onShowGestureToast(`Mark Teeth · Outline #${markingFdi}`);
    } else if (stepId === 'simulate') {
      setTool('move');
      setActiveDrawerSection('arch');
      onShowGestureToast('Sculpt arch handles or drag teeth');
    } else if (stepId === 'share') {
      setSplitActive(true);
      onShowGestureToast('Before / After Comparison View');
    }
  };

  const stageTopBar = (
    <>
      <ClinicalTooltip
        placement="bottom"
        label={`Upload ${viewLabel} Photo`}
        hint="Load patient intraoral photograph for tooth segmentation & alignment"
      >
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="h-7 px-2.5 rounded-lg bg-sky-50 dark:bg-sky-400/15 border border-sky-300 dark:border-sky-400/50 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-400/25 text-[11.5px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-3 h-3" />
          <span className="hidden sm:inline">Upload {viewLabel}</span>
          <span className="sm:hidden">Photo</span>
        </button>
      </ClinicalTooltip>

      {origCanvas && onRemovePhoto && (
        <ClinicalTooltip
          placement="bottom"
          accent="rose"
          label={`Remove ${viewLabel} Photo`}
          hint="Clear this intraoral photo & tooth cutouts from the case and cloud"
        >
          <button
            type="button"
            data-testid="occlusal-remove-photo-btn"
            aria-label={`Remove ${viewLabel} Photo`}
            onClick={onRemovePhoto}
            className="h-7 w-7 rounded-lg bg-rose-50 dark:bg-rose-500/12 border border-rose-300 dark:border-rose-400/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/22 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </ClinicalTooltip>
      )}

      {/* Upper / Lower / Frontal Arch Switcher */}
      <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-300/80 dark:border-white/[0.08] shrink-0">
        {(
          [
            { id: 'upper', label: 'Upper', hint: 'Maxillary occlusal arch view (FDI 17–27)' },
            { id: 'lower', label: 'Lower', hint: 'Mandibular occlusal arch view (FDI 37–47)' },
            { id: 'frontal', label: 'Frontal', hint: 'Frontal smile & overbite / midline view' },
          ] as Array<{ id: IntraoralArchView; label: string; hint: string }>
        ).map((v) => (
          <ClinicalTooltip
            key={v.id}
            placement="bottom"
            label={`${v.label} Arch View`}
            hint={v.hint}
            enhanceIconMotion={false}
          >
            <button
              type="button"
              data-testid={`intra-view-${v.id}`}
              onClick={() => {
                setIntraView(v.id);
                onShowGestureToast(
                  v.id === 'upper'
                    ? 'Upper Arch (Q1–Q2)'
                    : v.id === 'lower'
                    ? 'Lower Arch (Q3–Q4)'
                    : 'Frontal Smile (Upper + Lower)'
                );
              }}
              className={`h-6 px-2.5 rounded-md text-[11.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                intraView === v.id
                  ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-xs dark:shadow-none'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {v.label}
            </button>
          </ClinicalTooltip>
        ))}
      </div>

      {/* Quick 3-Point Orientation Trigger (Upper: Q1-Mid-Q2, Lower: Q3-Mid-Q4) */}
      {!patientMode && intraView !== 'frontal' && (
        <ClinicalTooltip
          placement="bottom"
          accent="emerald"
          label="3-Point Arch Orientation"
          shortcut="O"
          hint={
            intraView === 'lower'
              ? 'Click Q3 Molar → Midline → Q4 Molar to orient photo & fit Ovoid arch'
              : 'Click Q1 Molar → Midline → Q2 Molar to orient photo & fit Ovoid arch'
          }
        >
          <button
            type="button"
            data-testid="topbar-3pt-orient-btn"
            onClick={() => {
              if (tool === 'orient3pt') {
                setPending3Pt([]);
                setTool('move');
                onShowGestureToast('Cancelled 3-Point Orientation');
              } else {
                setPending3Pt([]);
                setTool('orient3pt');
                onShowGestureToast(getThreePointPrompt(intraView, 0));
              }
            }}
            className={`h-7 px-2.5 rounded-lg text-[11.5px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tool === 'orient3pt'
                ? 'bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950'
                : 'bg-emerald-50 dark:bg-emerald-500/12 border border-emerald-300 dark:border-emerald-400/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20'
            }`}
          >
            <Crosshair className="w-3 h-3" />
            <span>
              {tool === 'orient3pt' ? `Orient (${pending3Pt.length}/3)` : '3-Pt Orient'}
            </span>
          </button>
        </ClinicalTooltip>
      )}

      {/* Quick 90° Arch / Mirror Photo Rotation */}
      <ClinicalTooltip
        placement="bottom"
        label="Rotate Photo 90°"
        hint="Correct intraoral mirror orientation clockwise in 90° steps"
      >
        <button
          type="button"
          data-testid="quick-rotate-90"
          onClick={() => {
            const next = viewRotationDeg + 90;
            setViewRotationDeg(next);
            const norm = ((next + 180) % 360 + 360) % 360 - 180;
            onShowGestureToast(`Rotated ${norm}°`);
          }}
          className={`h-7 px-2 rounded-lg border text-[11.5px] font-mono font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            viewRotationDeg !== 0
              ? 'bg-sky-50 dark:bg-sky-400/15 border-sky-400 dark:border-sky-400/50 text-sky-800 dark:text-sky-300'
              : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          <RotateCw className="w-3 h-3" />
          <span>{viewRotationDeg !== 0 ? `${viewRotationDeg}°` : '90°'}</span>
        </button>
      </ClinicalTooltip>

      {/* Direct 1-Tap Continuous Multi-Tooth Batch Marking Trigger */}
      {!patientMode && (
        <ClinicalTooltip
          placement="bottom"
          accent="amber"
          label={tool === 'lasso' ? 'Finish Marking Teeth' : 'Mark Teeth (FDI)'}
          shortcut="L"
          hint="Trace teeth consecutively; each closed contour auto-advances to the next FDI tooth"
        >
          <button
            type="button"
            data-testid="quick-mark-teeth"
            onClick={() => {
              if (tool === 'lasso') {
                setTool('move');
                onShowGestureToast('Align Mode');
              } else {
                setTool('lasso');
                setShowFdiLabels(true);
                setShowStartGhosts(true);
                onShowGestureToast(`Batch Mark Mode · Outline #${markingFdi}`);
              }
            }}
            className={`h-7 px-2.5 rounded-lg text-[11.5px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tool === 'lasso'
                ? 'bg-amber-500 dark:bg-amber-400 text-white dark:text-slate-950'
                : 'bg-amber-50 dark:bg-amber-400/12 border border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-400/20'
            }`}
          >
            <Scissors className="w-3 h-3" />
            <span>{tool === 'lasso' ? 'Marking…' : 'Mark Teeth'}</span>
          </button>
        </ClinicalTooltip>
      )}

      {/* Quick Gingival Socket Color Picker + On-Photo Eyedropper */}
      {!patientMode && (
        <div
          data-testid="topbar-gum-fill-control"
          className="flex items-center gap-1 px-1.5 h-7 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] shrink-0"
        >
          <ClinicalTooltip
            placement="bottom"
            label="Gingival Socket Fill"
            hint="Choose neutral mucosal tone used to heal cut tooth sockets"
            enhanceIconMotion={false}
          >
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="color"
                data-testid="topbar-gum-color-input"
                aria-label="Socket Gum Fill Color"
                value={gumFillColor}
                onChange={(e) => updateGumFillColor(e.target.value)}
                className="w-4 h-4 rounded cursor-pointer bg-transparent border-0 p-0"
              />
              <span className="hidden md:inline text-[11px] font-medium text-slate-700 dark:text-slate-300">
                Gum
              </span>
            </label>
          </ClinicalTooltip>
          <ClinicalTooltip
            placement="bottom"
            accent="emerald"
            label="Sample Gum Color"
            shortcut="I"
            hint="Tap attached gingiva on photo to match patient's exact tissue shade"
          >
            <button
              type="button"
              data-testid="topbar-gum-eyedropper"
              aria-label="Sample Gum Color"
              onClick={() => {
                const next = tool === 'eyedropper' ? 'move' : 'eyedropper';
                setTool(next);
                onShowGestureToast(
                  next === 'eyedropper'
                    ? 'Tap Gingiva on Photo to Sample Color'
                    : 'Move Mode'
                );
              }}
              className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                tool === 'eyedropper'
                  ? 'bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
              }`}
            >
              <Pipette className="w-3 h-3" />
            </button>
          </ClinicalTooltip>
        </div>
      )}
    </>
  );

  // Continuous Multi-Tooth Batch Marking & FDI Annotation Strip
  const markedFdiSet = useMemo(
    () => new Set(stickers.map((s) => s.fdi)),
    [stickers]
  );

  const stageSubBar =
    tool === 'setAxis' && selectedSticker && !patientMode ? (
      <div
        data-testid="occlusal-set-axis-hud"
        className="w-full flex items-center justify-between gap-2 text-[11.5px]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-sky-500 dark:bg-sky-400 shrink-0" />
          <span className="font-semibold text-sky-800 dark:text-sky-200 truncate">
            {axisPendingM
              ? `Step 2/2 · Click Distal (D) contact of #${selectedSticker.fdi}`
              : `Step 1/2 · Click Mesial (M) contact of #${selectedSticker.fdi}`}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setAxisPendingM(null);
              setTool('move');
            }}
            className="h-6 px-2.5 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white text-[11px] font-semibold cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    ) : tool === 'orient3pt' && !patientMode ? (
      <div
        data-testid="occlusal-3pt-hud"
        className="w-full flex items-center justify-between gap-2 text-[11.5px]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 shrink-0" />
          <span className="font-semibold text-emerald-800 dark:text-emerald-200 truncate">
            {getThreePointPrompt(intraView, pending3Pt.length)}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {pending3Pt.length > 0 && (
            <button
              type="button"
              onClick={() => setPending3Pt((prev) => prev.slice(0, -1))}
              className="h-6 px-2 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white text-[11px] font-semibold cursor-pointer"
            >
              Undo Pt
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPending3Pt([]);
              setTool('lasso');
              onShowGestureToast(`Batch Mark Mode · Outline #${markingFdi}`);
            }}
            className="h-6 px-2 rounded-md bg-amber-50 dark:bg-amber-400/15 border border-amber-300 dark:border-amber-400/45 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-400/25 text-[11px] font-semibold cursor-pointer"
          >
            Skip → Mark Teeth
          </button>
          <button
            type="button"
            onClick={() => {
              setPending3Pt([]);
              setTool('move');
            }}
            className="h-6 px-2 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white text-[11px] font-semibold cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    ) : tool === 'lasso' && !patientMode ? (
      <div
        data-testid="occlusal-mark-hud"
        className="w-full flex items-center gap-2 text-[11.5px]"
      >
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400" />
          <span className="font-mono font-bold text-amber-800 dark:text-amber-300 whitespace-nowrap">
            Mark #{markingFdi}
          </span>
          <span className="hidden md:inline text-slate-600 dark:text-slate-400 whitespace-nowrap">
            {getFdiToothLabel(markingFdi)}
          </span>
        </div>

        {intraView === 'frontal' && (
          <div className="flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] shrink-0">
            <button
              type="button"
              data-testid="frontal-mark-upper"
              onClick={() => setFrontalMarkArch('upper')}
              className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold cursor-pointer ${
                frontalMarkArch === 'upper'
                  ? 'bg-sky-100 dark:bg-sky-400/25 text-sky-800 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              U
            </button>
            <button
              type="button"
              data-testid="frontal-mark-lower"
              onClick={() => setFrontalMarkArch('lower')}
              className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold cursor-pointer ${
                frontalMarkArch === 'lower'
                  ? 'bg-emerald-100 dark:bg-emerald-400/25 text-emerald-800 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              L
            </button>
          </div>
        )}

        {/* Scrollable FDI Tooth Number Chips */}
        <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
          {activeMarkFdiList.map((fdi) => {
            const isTarget = fdi === markingFdi;
            const isMarked = markedFdiSet.has(fdi);
            return (
              <button
                key={fdi}
                type="button"
                data-testid={`fdi-mark-chip-${fdi}`}
                onClick={() => setMarkingFdi(fdi)}
                title={`Select FDI #${fdi} (${getFdiToothLabel(fdi)}) to outline next`}
                className={`h-6 px-1.5 rounded-md font-mono text-[10.5px] font-semibold border shrink-0 flex items-center gap-0.5 transition-colors cursor-pointer ${
                  isTarget
                    ? 'bg-amber-500 dark:bg-amber-400 text-white dark:text-slate-950 border-amber-500 dark:border-amber-300'
                    : isMarked
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-400/60 dark:border-emerald-400/35 hover:border-emerald-500'
                    : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/[0.09] hover:border-amber-500'
                }`}
              >
                <span>{fdi}</span>
                {isMarked && !isTarget && (
                  <span className="w-1 h-1 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(() => {
            const existingForFdi = stickers.find(
              (s) => s.fdi === markingFdi && !s.isDuplicate
            );
            if (!existingForFdi) return null;
            return (
              <button
                type="button"
                data-testid="mark-delete-tooth"
                title={`Delete #${markingFdi} cutout and restore photo to re-mark`}
                onClick={() =>
                  handleDeleteToothById(existingForFdi.id, markingFdi)
                }
                className="h-6 px-2 rounded-md bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-500/45 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/80 text-[10.5px] font-semibold whitespace-nowrap flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete #{markingFdi}</span>
              </button>
            );
          })()}
          <button
            type="button"
            onClick={() => {
              setTool('arch');
              onShowGestureToast('Trace Target Arch Curve');
            }}
            className="h-6 px-2 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-sky-700 dark:text-sky-300 hover:border-sky-500 text-[10.5px] font-semibold whitespace-nowrap hidden sm:flex items-center gap-1 cursor-pointer"
          >
            <Spline className="w-3 h-3" />
            <span>Trace Arch</span>
          </button>
          <button
            type="button"
            data-testid="mark-done-align"
            onClick={() => {
              setTool('move');
              onShowGestureToast('Done Marking · Align or Snap Arch');
            }}
            className="h-6 px-2 rounded-md bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 hover:bg-emerald-500 dark:hover:bg-emerald-400 text-[10.5px] font-bold whitespace-nowrap flex items-center gap-1 cursor-pointer"
          >
            <CheckCircle2 className="w-3 h-3" />
            <span>Done → Align</span>
          </button>
        </div>
      </div>
    ) : undefined;

  const stageTelemetry = selectedSticker ? (
    <>
      <span className="text-slate-900 dark:text-slate-200 font-semibold">
        #{selectedSticker.fdi}
      </span>
      <span aria-hidden="true">·</span>
      <span>
        Δ{' '}
        {(
          Math.hypot(
            selectedSticker.x - selectedSticker.ox,
            selectedSticker.y - selectedSticker.oy
          ) / activePxPerMm
        ).toFixed(1)}{' '}
        mm
      </span>
      {spaceAnalysis.teeth.length >= 2 && (
        <>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setActiveDrawerSection('space')}
            className={`font-semibold underline-offset-2 hover:underline ${
              spaceAnalysis.status === 'balanced'
                ? 'text-emerald-700 dark:text-emerald-300'
                : spaceAnalysis.status === 'crowding'
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-sky-700 dark:text-sky-300'
            }`}
          >
            Net {spaceAnalysis.netSpaceBalanceMm > 0 ? '+' : ''}
            {spaceAnalysis.netSpaceBalanceMm.toFixed(1)} mm
          </button>
        </>
      )}
      <span aria-hidden="true">·</span>
      <span>IPR {archSummary.totalIprMm.toFixed(1)} mm</span>
      {archSummary.extractedFdis.length > 0 && (
        <>
          <span aria-hidden="true">·</span>
          <span className="text-amber-700 dark:text-amber-400">
            Ext {archSummary.extractedFdis.join('/')}
          </span>
        </>
      )}
    </>
  ) : (
    <div className="flex items-center gap-2">
      <span>{stickers.length} teeth segmented</span>
      <button
        type="button"
        onClick={() => setActiveDrawerSection('space')}
        className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 font-semibold"
      >
        Space &amp; IPR
      </button>
    </div>
  );

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDropFile}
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
            onUploadPhoto(f);
            if (intraView === 'upper' || intraView === 'lower') {
              setSplineByView((prev) => ({ ...prev, [intraView]: null }));
              setPending3Pt([]);
              setTool('orient3pt');
              onShowGestureToast(getThreePointPrompt(intraView, 0));
            } else {
              setTool('lasso');
              onShowGestureToast(`${viewLabel} Photo Loaded · Mark Teeth with FDI`);
            }
            e.target.value = '';
          }
        }}
      />

      {isDragOver && (
        <div className="absolute inset-3 z-50 rounded-2xl border-2 border-dashed border-sky-500 dark:border-sky-400 bg-white/92 dark:bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Upload className="w-8 h-8 text-sky-600 dark:text-sky-400" />
          <span className="text-sm font-semibold text-sky-900 dark:text-sky-200">
            Drop {viewLabel} Photo to Load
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
        onSelectTool={(id) => {
          setRulerPendingP1(null);
          if (id === 'orient3pt') {
            setPending3Pt([]);
            onShowGestureToast(getThreePointPrompt(intraView, 0));
          }
          setTool(
            id as
              | 'move'
              | 'orient3pt'
              | 'lasso'
              | 'arch'
              | 'calibrate'
              | 'eyedropper'
              | 'pan'
          );
        }}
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
        guidedSteps={occlusalGuided.steps}
        nextStepHelper={occlusalGuided.nextStepHelper}
        onSelectGuidedStep={handleSelectGuidedStep}
        shortcutsHelp={OCCLUSAL_SHORTCUTS}
        onExportGif={onExportGif}
        exportingGifPct={exportingGifPct}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          data-testid="occlusal-canvas"
          onWheel={handleWheel}
          onContextMenu={handleContextMenu}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`aspect-[900/660] max-w-full max-h-full w-auto h-auto rounded-xl border border-slate-300/80 dark:border-white/[0.08] bg-[#060911] shadow-md dark:shadow-[0_20px_60px_rgba(0,0,0,0.75)] touch-none ${
            tool === 'pan' ? 'cursor-grab' : 'cursor-crosshair'
          }`}
        />
        {!patientMode && !origCanvas && (
          <ClinicalEmptyCanvasOverlay
            testId="occlusal-empty-dropzone"
            accent="sky"
            title={
              intraView === 'upper'
                ? 'Upload Upper Arch Photo'
                : intraView === 'lower'
                ? 'Upload Lower Arch Photo'
                : 'Upload Frontal Smile Photo'
            }
            subtitle={
              intraView === 'frontal'
                ? 'Load a retracted frontal smile photograph to simulate overbite, midline, and anterior alignment.'
                : intraView === 'upper'
                ? 'Load an upper occlusal photograph to outline teeth, align along an arch form, and test IPR or extractions.'
                : 'Load a lower occlusal photograph to outline teeth, align along an arch form, and test IPR or extractions.'
            }
            buttonLabel={`Upload ${viewLabel} Photo`}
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
