import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Pencil,
  Move,
  RotateCcw,
  Upload,
  Eye,
  EyeOff,
  Hand,
  Sparkles,
  Crosshair,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Info,
  Compass,
  SlidersHorizontal,
  SplitSquareHorizontal,
  ShieldCheck,
  Undo2,
  Trash2,
  Magnet,
} from 'lucide-react';
import { ClinicalTooltip } from './ClinicalTooltip';
import { ClinicalEmptyCanvasOverlay } from './ClinicalEmptyCanvasOverlay';
import {
  Point2D,
  PX_PER_MM,
  smoothStylusStroke,
  mergeProfileOutlineStrokes,
  snapProfilePinsToSketch,
  signedDistanceToLineMm,
  angle3Points,
  autoPlotBasePinsFromProfileTrace,
  snapPointToCurve,
  deformTracedSilhouette,
  computeAnatomicalAnchorDeltas,
  computeMandibularAutorotationDeltas,
  computeMentalisRelaxationDeltas,
  MAX_MENTALIS_RELAX_MM,
  computeSoftTissueGrowthProjection,
  computeSurgicalSoftTissueDeltas,
  buildAnatomicalWarpEnvelope,
  stepLandmarkIndex,
  GrowthProjectionParams,
  BjorkRotationPattern,
  MorphClinicalMode,
  SurgicalPlanParams,
  ZERO_SURGICAL_PARAMS,
} from '../utils/orthoMath';
import {
  computeWarpedProfileCanvas,
  createProfileWarpScratchBuffer,
  ProfileWarpScratchBuffer,
  WarpPair,
  WeightedWarpPair,
} from '../utils/canvasEngines';
import { CANVAS_W, CANVAS_H } from '../utils/demoCaseGenerator';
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
import { resolveProfileGuidedSteps } from '../utils/uiPreferences';

export interface ProfilePinDef {
  id: string;
  label: string;
  short: string;
  fixed: boolean;
  group: 'silhouette' | 'limit' | 'lock';
  roleTag: string;
}

export const SILHOUETTE_PIN_DEFS: ProfilePinDef[] = [
  { id: 'G', label: "Glabella (G')", short: "G'", fixed: true, group: 'silhouette', roleTag: 'LOCK' },
  { id: 'Pn', label: 'Pronasale (Pn)', short: 'Pn', fixed: true, group: 'silhouette', roleTag: 'LOCK' },
  { id: 'Sn', label: 'Subnasale (Sn)', short: 'Sn', fixed: false, group: 'silhouette', roleTag: 'MORPH' },
  { id: 'Ls', label: 'Upper Lip (Ls)', short: 'Ls', fixed: false, group: 'silhouette', roleTag: 'MORPH' },
  { id: 'St', label: 'Stomion (St)', short: 'St', fixed: false, group: 'silhouette', roleTag: 'MORPH' },
  { id: 'Li', label: 'Lower Lip (Li)', short: 'Li', fixed: false, group: 'silhouette', roleTag: 'MORPH' },
  { id: 'Pg', label: "Soft Chin (Pg')", short: "Pg'", fixed: false, group: 'silhouette', roleTag: 'MORPH' },
  { id: 'Me', label: "Soft Menton (Me')", short: "Me'", fixed: false, group: 'silhouette', roleTag: 'MORPH' },
  { id: 'C', label: 'Cervical (C)', short: 'C', fixed: true, group: 'silhouette', roleTag: 'LOCK' },
];

export const ANCHOR_PIN_DEFS: ProfilePinDef[] = [
  { id: 'Or', label: "Soft-Tissue Orbit (Or')", short: "Or'", fixed: true, group: 'lock', roleTag: '0% LOCK' },
  { id: 'Al', label: 'Nose Alar Base (Al)', short: 'Al', fixed: true, group: 'limit', roleTag: '18% LIM' },
  { id: 'Ch', label: 'Mouth Corner / Chelion (Ch)', short: 'Ch', fixed: true, group: 'limit', roleTag: '40% LIM' },
  { id: 'Tr', label: 'Tragus / Hinge (Tr)', short: 'Tr', fixed: true, group: 'lock', roleTag: 'HINGE' },
  { id: 'Go', label: "Soft Gonion (Go')", short: "Go'", fixed: true, group: 'lock', roleTag: 'GONIAL' },
];

export const PROFILE_PIN_DEFS: ProfilePinDef[] = [
  ...SILHOUETTE_PIN_DEFS,
  ...ANCHOR_PIN_DEFS,
];

const SILHOUETTE_IDS = SILHOUETTE_PIN_DEFS.map((d) => d.id);

export interface ProfileDeltas {
  Sn: { dx: number; dy: number };
  Ls: { dx: number; dy: number };
  St: { dx: number; dy: number };
  Li: { dx: number; dy: number };
  Pg: { dx: number; dy: number };
  Me: { dx: number; dy: number };
}

export const ZERO_PROFILE_DELTAS: ProfileDeltas = {
  Sn: { dx: 0, dy: 0 },
  Ls: { dx: 0, dy: 0 },
  St: { dx: 0, dy: 0 },
  Li: { dx: 0, dy: 0 },
  Pg: { dx: 0, dy: 0 },
  Me: { dx: 0, dy: 0 },
};

const PROFILE_SHORTCUTS = [
  { keys: '1 / 2 / 3 / 4', desc: 'Outline · Plot Points · Bio-Curve Morph · Sculpt Pins' },
  { keys: 'H', desc: 'Pan zoomed profile photo' },
  { keys: 'Hold B', desc: 'Instant peek at Day-1 original profile' },
  { keys: 'S', desc: 'Toggle interactive Before/After split divider' },
  { keys: '0 / Double-Tap', desc: 'Fit profile photo to 100%' },
  { keys: 'P', desc: 'Toggle Patient Consultation Mode' },
  { keys: '2-Finger / 3-Finger Tap', desc: 'Undo / Redo on touch & tablet' },
];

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

interface ProfileSketchStudioProps {
  formFactor: DeviceFormFactor;
  sourceCanvas: HTMLCanvasElement | null;
  pins: Record<string, Point2D>;
  tracedSilhouette: Point2D[];
  deltas: ProfileDeltas;
  autorotateDeg: number;
  onUpdateState: (
    nextPins: Record<string, Point2D>,
    nextDeltas: ProfileDeltas,
    recordHistory?: boolean,
    nextAutorotateDeg?: number,
    nextTracedSilhouette?: Point2D[]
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
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  exportFrameRef?: React.MutableRefObject<
    ((targetCanvas: HTMLCanvasElement, progress01: number) => void) | null
  >;
  onExportGif?: () => void;
  exportingGifPct?: number | null;
  activeStudioMode?: 'occlusal' | 'profile' | 'freelab' | 'ceph';
  onSelectStudioMode?: (mode: 'occlusal' | 'profile' | 'freelab' | 'ceph') => void;
  requestedMorphMode?: { mode: MorphClinicalMode; nonce: number } | null;
}

export const ProfileSketchStudio: React.FC<ProfileSketchStudioProps> = ({
  formFactor,
  sourceCanvas,
  pins,
  tracedSilhouette,
  deltas,
  autorotateDeg,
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
  onUploadPhoto,
  onRemovePhoto,
  canvasRef,
  exportFrameRef,
  onExportGif,
  exportingGifPct = null,
  activeStudioMode = 'profile',
  onSelectStudioMode,
  requestedMorphMode = null,
}) => {
  const [tool, setTool] = useState<
    'trace_base' | 'plot_points' | 'sketch' | 'drag' | 'pan'
  >('sketch');
  const [activeDrawerSection, setActiveDrawerSection] = useState<string | null>(
    null
  );
  const [activePinId, setActivePinId] = useState<string>('Or');
  const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);
  const [hoverWorldPt, setHoverWorldPt] = useState<Point2D | null>(null);
  const [sketchStroke, setSketchStroke] = useState<Point2D[]>([]);
  const [sketchFadeOpacity, setSketchFadeOpacity] = useState<number>(0);
  const [autoFadeSketch, setAutoFadeSketch] = useState<boolean>(true);
  const [showPins, setShowPins] = useState<boolean>(true);
  const [showTracedOutline, setShowTracedOutline] = useState<boolean>(true);
  const [showClinicalGuides, setShowClinicalGuides] = useState<boolean>(true);
  const [snapToOutline, setSnapToOutline] = useState<boolean>(false);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [loupePt, setLoupePt] = useState<Point2D | null>(null);
  const [loupeLabel, setLoupeLabel] = useState<string>('');
  const [outlineHistory, setOutlineHistory] = useState<Point2D[][]>([]);
  const [morphMode, setMorphMode] = useState<MorphClinicalMode>(
    () => requestedMorphMode?.mode ?? 'orthodontic'
  );
  const [mentalisRelaxMm, setMentalisRelaxMm] = useState<number>(0);
  const [surgicalParams, setSurgicalParams] = useState<SurgicalPlanParams>(
    ZERO_SURGICAL_PARAMS
  );
  const [spacePanActive, setSpacePanActive] = useState<boolean>(false);

  useEffect(() => {
    if (requestedMorphMode) {
      setMorphMode(requestedMorphMode.mode);
    }
  }, [requestedMorphMode]);
  const pinStripRef = useRef<HTMLDivElement | null>(null);
  const pinChipRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (tool !== 'plot_points') return;
    const strip = pinStripRef.current;
    const chip = pinChipRefs.current[activePinId];
    if (strip && chip) {
      const targetLeft =
        chip.offsetLeft - strip.clientWidth / 2 + chip.clientWidth / 2;
      strip.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: 'smooth',
      });
    }
  }, [activePinId, tool, formFactor]);

  const [growthParams, setGrowthParams] = useState<GrowthProjectionParams>({
    enabled: false,
    years: 3,
    age: 11,
    sex: 'female',
    bjorkPattern: 'neutral',
  });

  const [radialMenu, setRadialMenu] = useState<{
    open: boolean;
    x: number;
    y: number;
  }>({ open: false, x: 0, y: 0 });

  const [simOpacity, setSimOpacity] = useState<number>(100);
  const [peekingBefore, setPeekingBefore] = useState<boolean>(false);
  const [splitActive, setSplitActive] = useState<boolean>(false);
  const [splitPercent, setSplitPercent] = useState<number>(55);
  const [showELine, setShowELine] = useState<boolean>(false);

  const warpedCacheRef = useRef<HTMLCanvasElement | null>(null);
  const warpScratchRef = useRef<ProfileWarpScratchBuffer>(
    createProfileWarpScratchBuffer()
  );
  const fadeTimerRef = useRef<number | null>(null);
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
    mode:
      | 'sketch'
      | 'trace_base'
      | 'pin_morph'
      | 'pin_reposition'
      | 'pin_place'
      | 'pan';
    pinId?: string;
    startPt: Point2D;
    startScreenPt?: { x: number; y: number };
    origPan?: { x: number; y: number };
    origBase?: Point2D;
    origDelta?: { dx: number; dy: number };
    strokePts?: Point2D[];
    latestDeltas?: ProfileDeltas;
    latestPins?: Record<string, Point2D>;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveDrawerSection(null);
  }, [formFactor]);

  // Laptop Keyboard Shortcuts
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) =>
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 't' && !patientMode) {
        setTool('trace_base');
        setShowTracedOutline(true);
        onShowGestureToast('1. Trace Outline');
      } else if (key === 'k' && !patientMode) {
        setTool('plot_points');
        setShowPins(true);
        onShowGestureToast('2. Plot Points');
      } else if (key === 'm') {
        setTool('sketch');
        onShowGestureToast('3. Bio-Curve Morph');
      } else if (key === 'd') {
        setTool('drag');
        onShowGestureToast('4. Sculpt Pins');
      } else if (key === 'h') {
        setTool('pan');
        onShowGestureToast('Pan Canvas');
      } else if (key === 'b' && !e.repeat) {
        setPeekingBefore(true);
      } else if (key === 's') {
        setSplitActive((v) => !v);
      } else if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpacePanActive(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'b') {
        setPeekingBefore(false);
      } else if (e.code === 'Space') {
        setSpacePanActive(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [patientMode, onShowGestureToast]);

  const facingRight = useMemo(() => {
    const pairs: Array<[Point2D | undefined, Point2D | undefined]> = [
      [pins.Tr, pins.Pn],
      [pins.Go, pins.Pg],
      [pins.C, pins.Pg],
      [pins.Or, pins.Pn],
      [pins.G, pins.Pn],
      [pins.Sn, pins.Pn],
      [pins.Ch, pins.Ls],
    ];
    let score = 0;
    let votes = 0;
    for (const [post, ant] of pairs) {
      if (post && ant && Math.abs(ant.x - post.x) > 4) {
        score += ant.x > post.x ? 1 : -1;
        votes++;
      }
    }
    return votes === 0 ? true : score >= 0;
  }, [pins]);

  const autorotDeltas = useMemo(
    () => computeMandibularAutorotationDeltas(pins, autorotateDeg, facingRight),
    [pins, autorotateDeg, facingRight]
  );

  const growthResult = useMemo(
    () => computeSoftTissueGrowthProjection(pins, growthParams),
    [pins, growthParams]
  );

  const surgicalDeltas = useMemo(
    () =>
      morphMode === 'surgical'
        ? computeSurgicalSoftTissueDeltas(surgicalParams, facingRight)
        : {},
    [morphMode, surgicalParams, facingRight]
  );

  const mentalisDeltas = useMemo(
    () =>
      morphMode === 'orthodontic'
        ? computeMentalisRelaxationDeltas(mentalisRelaxMm, facingRight)
        : {},
    [morphMode, mentalisRelaxMm, facingRight]
  );

  const hasSurgicalMaxilla =
    morphMode === 'surgical' &&
    (Math.abs(surgicalParams.lefortMm) > 0.05 ||
      Math.abs(surgicalParams.lefortVertMm) > 0.05);

  const hasSurgicalMandible =
    morphMode === 'surgical' &&
    (Math.abs(surgicalParams.bssoMm) > 0.05 ||
      Math.abs(surgicalParams.genioMm) > 0.05 ||
      Math.abs(surgicalParams.genioVertMm) > 0.05 ||
      Math.hypot(deltas.Pg.dx, deltas.Pg.dy) > 0.4);

  const allowNoseTip =
    (growthParams.enabled && growthParams.years > 0) || hasSurgicalMaxilla;
  const allowMandible =
    Math.abs(autorotateDeg) > 0.05 ||
    (morphMode === 'orthodontic' && mentalisRelaxMm > 0.05) ||
    (growthParams.enabled && growthParams.years > 0) ||
    hasSurgicalMandible;

  const getSilhouetteDelta = useCallback(
    (id: string): { dx: number; dy: number } => {
      const rawManual = (
        deltas as unknown as Record<string, { dx: number; dy: number }>
      )[id] || { dx: 0, dy: 0 };

      // Enforce scientific orthodontic boundaries when Surgical Mode is off:
      // - Skeletal Chin (Pg', Me') does not translate freely without autorotation, growth, or surgery
      // - Subnasale (Sn) is biologically capped to <= ±1.8mm in non-surgical dental camouflage
      let manual = rawManual;
      if (morphMode === 'orthodontic') {
        if (id === 'Pg' || id === 'Me') {
          manual = { dx: 0, dy: 0 };
        } else if (id === 'Sn') {
          const maxSnPx = 1.8 * PX_PER_MM;
          manual = {
            dx: Math.max(-maxSnPx, Math.min(maxSnPx, rawManual.dx)),
            dy: 0,
          };
        }
      }

      const auto = autorotDeltas[id] || { dx: 0, dy: 0 };
      const mentalis = mentalisDeltas[id] || { dx: 0, dy: 0 };
      const grow = growthResult.deltas[id] || { dx: 0, dy: 0 };
      const surg = surgicalDeltas[id] || { dx: 0, dy: 0 };
      return {
        dx: manual.dx + auto.dx + mentalis.dx + grow.dx + surg.dx,
        dy: manual.dy + auto.dy + mentalis.dy + grow.dy + surg.dy,
      };
    },
    [deltas, morphMode, autorotDeltas, mentalisDeltas, growthResult, surgicalDeltas]
  );

  const anchorDeltas = useMemo(
    () =>
      computeAnatomicalAnchorDeltas(getSilhouetteDelta, {
        surgicalMaxilla: hasSurgicalMaxilla,
        allowMandible,
      }),
    [getSilhouetteDelta, hasSurgicalMaxilla, allowMandible]
  );

  const warpEnvelope = useMemo(
    () =>
      buildAnatomicalWarpEnvelope(pins, facingRight, {
        allowNoseTip,
        allowMandible,
      }),
    [pins, facingRight, allowNoseTip, allowMandible]
  );

  const getEffectiveDelta = useCallback(
    (id: string): { dx: number; dy: number } => {
      if (id in anchorDeltas) return anchorDeltas[id];
      return getSilhouetteDelta(id);
    },
    [anchorDeltas, getSilhouetteDelta]
  );

  const deformedSilhouette = useMemo(() => {
    if (tracedSilhouette.length < 6) return null;
    return deformTracedSilhouette(
      tracedSilhouette,
      pins,
      SILHOUETTE_IDS,
      getSilhouetteDelta
    );
  }, [tracedSilhouette, pins, getSilhouetteDelta]);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!sourceCanvas) {
      warpedCacheRef.current = null;
      return;
    }
    const pairs: WarpPair[] = [];
    for (const def of SILHOUETTE_PIN_DEFS) {
      const base = pins[def.id];
      if (!base) continue;
      const d = getSilhouetteDelta(def.id);
      pairs.push({
        sx: base.x,
        sy: base.y,
        tx: base.x + d.dx,
        ty: base.y + d.dy,
      });
    }

    const interiorAnchors: WeightedWarpPair[] = [];
    for (const def of ANCHOR_PIN_DEFS) {
      const base = pins[def.id];
      if (!base) continue;
      const d = anchorDeltas[def.id] || { dx: 0, dy: 0 };
      interiorAnchors.push({
        sx: base.x,
        sy: base.y,
        tx: base.x + d.dx,
        ty: base.y + d.dy,
        weight: def.group === 'lock' ? 4.8 : 3.6,
      });
    }

    warpedCacheRef.current = computeWarpedProfileCanvas(
      sourceCanvas,
      pairs,
      CANVAS_W,
      CANVAS_H,
      facingRight,
      pins.G,
      deformedSilhouette?.warpPairs,
      interiorAnchors,
      warpEnvelope,
      warpScratchRef.current
    );
  }, [
    sourceCanvas,
    pins,
    facingRight,
    getSilhouetteDelta,
    anchorDeltas,
    deformedSilhouette,
    warpEnvelope,
  ]);

  const triggerSketchFadeOut = useCallback(() => {
    if (fadeTimerRef.current) {
      window.clearInterval(fadeTimerRef.current);
    }
    if (!autoFadeSketch) {
      setSketchFadeOpacity(0.85);
      return;
    }
    setSketchFadeOpacity(0.95);
    let currentOp = 0.95;
    fadeTimerRef.current = window.setInterval(() => {
      currentOp -= 0.08;
      if (currentOp <= 0) {
        setSketchFadeOpacity(0);
        if (fadeTimerRef.current) window.clearInterval(fadeTimerRef.current);
      } else {
        setSketchFadeOpacity(currentOp);
      }
    }, 45);
  }, [autoFadeSketch]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) window.clearInterval(fadeTimerRef.current);
      clearLongPress();
    };
  }, []);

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
        'Upload a Lateral Profile Photo to trace the exact silhouette and morph',
        CANVAS_W / 2,
        CANVAS_H / 2
      );
      ctx.textAlign = 'left';
      return;
    }

    ctx.save();
    ctx.translate(CANVAS_W / 2 + pan.x, CANVAS_H / 2 + pan.y);
    ctx.scale(zoom, zoom);
    ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);

    ctx.drawImage(sourceCanvas, 0, 0);

    const isSetupMode =
      !patientMode && (tool === 'trace_base' || tool === 'plot_points');
    const effectiveOpacity = peekingBefore ? 0 : simOpacity;

    if (
      (splitActive || !isSetupMode) &&
      warpedCacheRef.current &&
      effectiveOpacity > 0
    ) {
      ctx.save();
      if (splitActive) {
        // Reset transform to screen-space identity so the split curtain clip is pixel-exact
        // and both Before & After share the exact same single zoom & pan scale!
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath();
        ctx.rect(0, 0, (splitPercent / 100) * CANVAS_W, CANVAS_H);
        ctx.clip();
        ctx.translate(CANVAS_W / 2 + pan.x, CANVAS_H / 2 + pan.y);
        ctx.scale(zoom, zoom);
        ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);
      }
      ctx.globalAlpha = effectiveOpacity / 100;
      ctx.drawImage(warpedCacheRef.current, 0, 0);
      ctx.restore();
    }

    const pnD = getSilhouetteDelta('Pn');
    const pgD = getSilhouetteDelta('Pg');
    const meD = getSilhouetteDelta('Me');

    // Ricketts Esthetic E-Line
    if (showELine && showClinicalGuides && pins.Pn && pins.Pg && !peekingBefore) {
      const pnSim = { x: pins.Pn.x + pnD.dx, y: pins.Pn.y + pnD.dy };
      const pgSim = { x: pins.Pg.x + pgD.dx, y: pins.Pg.y + pgD.dy };
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.75)';
      ctx.lineWidth = 1.2 / zoom;
      ctx.setLineDash([5 / zoom, 4 / zoom]);
      ctx.beginPath();
      ctx.moveTo(pnSim.x, pnSim.y);
      ctx.lineTo(pgSim.x, pgSim.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Mandibular Autorotation Condylar Hinge Arc
    if (
      !patientMode &&
      !peekingBefore &&
      showClinicalGuides &&
      Math.abs(autorotateDeg) > 0.1 &&
      pins.Pg
    ) {
      const dir = facingRight ? 1 : -1;
      const hinge: Point2D = pins.Tr
        ? { x: pins.Tr.x + dir * 12, y: pins.Tr.y + 4 }
        : { x: pins.Pg.x - dir * 155, y: pins.Pg.y - 175 };
      const pgSim = { x: pins.Pg.x + pgD.dx, y: pins.Pg.y + pgD.dy };

      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.52)';
      ctx.lineWidth = 1.1 / zoom;
      ctx.setLineDash([4 / zoom, 4 / zoom]);
      ctx.beginPath();
      ctx.moveTo(hinge.x, hinge.y);
      ctx.lineTo(pins.Pg.x, pins.Pg.y);
      ctx.moveTo(hinge.x, hinge.y);
      ctx.lineTo(pgSim.x, pgSim.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const r = Math.hypot(pins.Pg.x - hinge.x, pins.Pg.y - hinge.y);
      const a0 = Math.atan2(pins.Pg.y - hinge.y, pins.Pg.x - hinge.x);
      const a1 = a0 + ((autorotateDeg * Math.PI) / 180) * dir;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.8 / zoom;
      ctx.beginPath();
      ctx.arc(hinge.x, hinge.y, r, a0, a1, a1 < a0);
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(hinge.x, hinge.y, 4 / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `600 ${Math.round(10 / zoom)}px "JetBrains Mono", monospace`;
      ctx.fillText(
        `Hinge ${autorotateDeg > 0 ? '+' : ''}${autorotateDeg.toFixed(1)}°`,
        hinge.x - 24 / zoom,
        hinge.y - 10 / zoom
      );
      ctx.restore();
    }

    // Soft-Tissue Ricketts Facial Axis & Bjork Growth Vector Overlay
    if (
      !patientMode &&
      !peekingBefore &&
      showClinicalGuides &&
      growthParams.enabled &&
      growthParams.years > 0 &&
      pins.Pg
    ) {
      const pgGrow = growthResult.deltas.Pg || { dx: 0, dy: 0 };
      const gTarget = {
        x: pins.Pg.x + pgGrow.dx,
        y: pins.Pg.y + pgGrow.dy,
      };
      ctx.save();
      if (pins.Tr && pins.Go && (pins.Me || pins.Pg)) {
        const bot = pins.Me || pins.Pg;
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.42)';
        ctx.lineWidth = 1.1 / zoom;
        ctx.setLineDash([3 / zoom, 3 / zoom]);
        ctx.beginPath();
        ctx.moveTo(pins.Tr.x, pins.Tr.y);
        ctx.lineTo(pins.Go.x, pins.Go.y);
        ctx.lineTo(bot.x + meD.dx, bot.y + meD.dy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 2.0 / zoom;
      ctx.beginPath();
      ctx.moveTo(pins.Pg.x, pins.Pg.y);
      ctx.lineTo(gTarget.x, gTarget.y);
      ctx.stroke();

      ctx.fillStyle = '#a78bfa';
      ctx.beginPath();
      ctx.arc(gTarget.x, gTarget.y, 3.6 / zoom, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = `600 ${Math.round(10 / zoom)}px "JetBrains Mono", monospace`;
      ctx.fillText(
        `+${growthParams.years}y Est`,
        gTarget.x + 8 / zoom,
        gTarget.y + 4 / zoom
      );
      ctx.restore();
    }

    // Traced Silhouette Curve
    if (!patientMode && !peekingBefore && showTracedOutline && deformedSilhouette) {
      const hasAnyMovement =
        !isSetupMode &&
        SILHOUETTE_PIN_DEFS.some((d) => {
          const cd = getSilhouetteDelta(d.id);
          return Math.hypot(cd.dx, cd.dy) > 0.6;
        });

      if (hasAnyMovement && deformedSilhouette.baseCurve.length >= 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.55)';
        ctx.lineWidth = 2.0 / zoom;
        ctx.setLineDash([4 / zoom, 3 / zoom]);
        ctx.beginPath();
        deformedSilhouette.baseCurve.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();

        ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.lineWidth = 1.0 / zoom;
        ctx.beginPath();
        deformedSilhouette.baseCurve.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      const activeCurve = isSetupMode
        ? deformedSilhouette.baseCurve
        : deformedSilhouette.morphedCurve;

      if (activeCurve.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.72)';
        ctx.lineWidth = 2.6 / zoom;
        ctx.beginPath();
        activeCurve.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();

        ctx.strokeStyle = hasAnyMovement ? '#34d399' : '#fbbf24';
        ctx.lineWidth = 1.25 / zoom;
        ctx.beginPath();
        activeCurve.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }

    // Active Live Stylus Stroke
    if (sketchStroke.length > 1 && sketchFadeOpacity > 0.02) {
      ctx.save();
      ctx.globalAlpha = sketchFadeOpacity;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.strokeStyle = 'rgba(2, 6, 23, 0.65)';
      ctx.lineWidth = 2.6 / zoom;
      ctx.beginPath();
      sketchStroke.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();

      ctx.strokeStyle =
        dragRef.current?.mode === 'trace_base' || tool === 'trace_base'
          ? '#fbbf24'
          : '#38bdf8';
      ctx.lineWidth = 1.35 / zoom;
      ctx.beginPath();
      sketchStroke.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Clinical Micro-Dots
    if (!patientMode && !peekingBefore && showPins) {
      for (const def of PROFILE_PIN_DEFS) {
        const base = pins[def.id];
        if (!base) continue;

        const d = isSetupMode ? { dx: 0, dy: 0 } : getEffectiveDelta(def.id);
        const px = base.x + d.dx;
        const py = base.y + d.dy;
        const isSelected = activePinId === def.id;
        const isHovered = hoveredPinId === def.id;

        ctx.save();
        const r = (isSelected || isHovered ? 3.8 : 2.5) / zoom;

        if (isSelected && tool === 'plot_points') {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
          ctx.lineWidth = 1.4 / zoom;
          ctx.beginPath();
          ctx.arc(px, py, 8.5 / zoom, 0, Math.PI * 2);
          ctx.stroke();
        }

        const pinColor =
          def.group === 'lock'
            ? '#a78bfa'
            : def.group === 'limit'
            ? '#22d3ee'
            : def.fixed
            ? '#fbbf24'
            : '#34d399';

        ctx.fillStyle = isSelected ? '#38bdf8' : pinColor;
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.88)';
        ctx.lineWidth = 1.15 / zoom;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (
          isSelected ||
          isHovered ||
          tool === 'plot_points' ||
          zoom >= 1.5
        ) {
          ctx.font = `600 ${Math.round(9.5 / zoom)}px "JetBrains Mono", monospace`;
          ctx.fillStyle = isSelected ? '#38bdf8' : '#f8fafc';
          ctx.shadowColor = 'rgba(0,0,0,0.95)';
          ctx.shadowBlur = 4;
          ctx.fillText(def.short, px + 6.5 / zoom, py + 3 / zoom);
        }
        ctx.restore();
      }
    }

    // Precision Hover Aiming Reticle in Plot Points Mode
    if (
      !patientMode &&
      tool === 'plot_points' &&
      hoverWorldPt &&
      !dragRef.current
    ) {
      const activeDef =
        PROFILE_PIN_DEFS.find((d) => d.id === activePinId) ||
        PROFILE_PIN_DEFS[0];
      const aimPt =
        snapToOutline &&
        activeDef.group === 'silhouette' &&
        tracedSilhouette.length >= 4
          ? snapPointToCurve(hoverWorldPt, tracedSilhouette, 10 / zoom)
          : hoverWorldPt;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 1.1 / zoom;
      const arm = 10 / zoom;
      ctx.beginPath();
      ctx.moveTo(aimPt.x - arm, aimPt.y);
      ctx.lineTo(aimPt.x - 3 / zoom, aimPt.y);
      ctx.moveTo(aimPt.x + 3 / zoom, aimPt.y);
      ctx.lineTo(aimPt.x + arm, aimPt.y);
      ctx.moveTo(aimPt.x, aimPt.y - arm);
      ctx.lineTo(aimPt.x, aimPt.y - 3 / zoom);
      ctx.moveTo(aimPt.x, aimPt.y + 3 / zoom);
      ctx.lineTo(aimPt.x, aimPt.y + arm);
      ctx.stroke();

      ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
      const tagText = hoveredPinId ? `Drag ${hoveredPinId}` : `Plot ${activeDef.short}`;
      ctx.font = `600 ${Math.round(10 / zoom)}px "JetBrains Mono", monospace`;
      const tw = ctx.measureText(tagText).width;
      const padX = 5 / zoom;
      const padY = 3 / zoom;
      const bx = aimPt.x + 11 / zoom;
      const by = aimPt.y - 16 / zoom;
      ctx.fillRect(bx, by, tw + padX * 2, 14 / zoom);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.strokeRect(bx, by, tw + padX * 2, 14 / zoom);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(tagText, bx + padX, by + 10.5 / zoom - padY * 0.2);
      ctx.restore();
    }

    ctx.restore();

    // Auto-Dodging 2.6x Corner Precision Loupe (active for Mouse, Stylus, and Touch!)
    const loupeSource = isSetupMode ? sourceCanvas : warpedCacheRef.current;
    if (loupePt && loupeSource && !patientMode) {
      const loupeSize = 128;
      const corner = computeLoupeCorner(
        loupePt,
        CANVAS_W,
        CANVAS_H,
        loupeSize,
        handedness
      );
      const mag = 2.8;
      const cxL = corner.x + loupeSize / 2;
      const cyL = corner.y + loupeSize / 2;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cxL, cyL, loupeSize / 2, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = '#060911';
      ctx.fillRect(corner.x, corner.y, loupeSize, loupeSize);

      const srcW = loupeSize / mag;
      const srcH = loupeSize / mag;
      ctx.drawImage(
        loupeSource,
        loupePt.x - srcW / 2,
        loupePt.y - srcH / 2,
        srcW,
        srcH,
        corner.x,
        corner.y,
        loupeSize,
        loupeSize
      );

      // Draw traced outline inside the loupe for dead-center edge alignment
      if (showTracedOutline && tracedSilhouette.length >= 2) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        tracedSilhouette.forEach((p, idx) => {
          const lx = cxL + (p.x - loupePt.x) * mag;
          const ly = cyL + (p.y - loupePt.y) * mag;
          if (idx === 0) ctx.moveTo(lx, ly);
          else ctx.lineTo(lx, ly);
        });
        ctx.stroke();
      }

      // Surgical hairline crosshair with open 4px center gap so exact pixel stays unobstructed
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cxL - 18, cyL);
      ctx.lineTo(cxL - 4, cyL);
      ctx.moveTo(cxL + 4, cyL);
      ctx.lineTo(cxL + 18, cyL);
      ctx.moveTo(cxL, cyL - 18);
      ctx.lineTo(cxL, cyL - 4);
      ctx.moveTo(cxL, cyL + 4);
      ctx.lineTo(cxL, cyL + 18);
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(cxL - 18, cyL);
      ctx.lineTo(cxL - 4, cyL);
      ctx.moveTo(cxL + 4, cyL);
      ctx.lineTo(cxL + 18, cyL);
      ctx.moveTo(cxL, cyL - 18);
      ctx.lineTo(cxL, cyL - 4);
      ctx.moveTo(cxL, cyL + 4);
      ctx.lineTo(cxL, cyL + 18);
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(cxL, cyL, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Label badge at bottom of loupe
      if (loupeLabel) {
        ctx.fillStyle = 'rgba(6, 9, 17, 0.88)';
        ctx.fillRect(corner.x, corner.y + loupeSize - 22, loupeSize, 22);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(loupeLabel, cxL, corner.y + loupeSize - 8);
        ctx.textAlign = 'left';
      }
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cxL, cyL, loupeSize / 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }, [
    canvasRef,
    sourceCanvas,
    zoom,
    pan,
    pins,
    simOpacity,
    peekingBefore,
    splitActive,
    splitPercent,
    showELine,
    patientMode,
    showPins,
    showTracedOutline,
    showClinicalGuides,
    tracedSilhouette,
    snapToOutline,
    deformedSilhouette,
    sketchStroke,
    sketchFadeOpacity,
    activePinId,
    hoveredPinId,
    hoverWorldPt,
    loupePt,
    loupeLabel,
    tool,
    handedness,
    autorotateDeg,
    facingRight,
    growthParams,
    growthResult,
    getSilhouetteDelta,
    getEffectiveDelta,
    formFactor,
  ]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  // Register WYSIWYG canvas-only Before -> After GIF frame renderer
  const renderExportFrame = useCallback(
    (targetCanvas: HTMLCanvasElement, progress01: number) => {
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      const t = Math.max(0, Math.min(1, progress01));
      const scaleX = targetCanvas.width / CANVAS_W;
      const scaleY = targetCanvas.height / CANVAS_H;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#05080f';
      ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
      ctx.scale(scaleX, scaleY);

      if (!sourceCanvas) {
        ctx.restore();
        return;
      }

      ctx.translate(CANVAS_W / 2 + pan.x, CANVAS_H / 2 + pan.y);
      ctx.scale(zoom, zoom);
      ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);

      // Baseline Day-1 photo
      ctx.drawImage(sourceCanvas, 0, 0);

      // Smoothly blend simulated warp at exact screen opacity * progress01
      const mixAlpha = t * (simOpacity / 100);
      if (warpedCacheRef.current && mixAlpha > 0.005) {
        ctx.save();
        ctx.globalAlpha = mixAlpha;
        ctx.drawImage(warpedCacheRef.current, 0, 0);
        ctx.restore();
      }

      // Render strictly the currently visible overlays interpolated by t
      const pnD = getSilhouetteDelta('Pn');
      const pgD = getSilhouetteDelta('Pg');
      const meD = getSilhouetteDelta('Me');

      if (showELine && showClinicalGuides && pins.Pn && pins.Pg) {
        const pnSim = { x: pins.Pn.x + pnD.dx * t, y: pins.Pn.y + pnD.dy * t };
        const pgSim = { x: pins.Pg.x + pgD.dx * t, y: pins.Pg.y + pgD.dy * t };
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 114, 182, 0.78)';
        ctx.lineWidth = 1.2 / zoom;
        ctx.setLineDash([5 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.moveTo(pnSim.x, pnSim.y);
        ctx.lineTo(pgSim.x, pgSim.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (!patientMode && showClinicalGuides && Math.abs(autorotateDeg) > 0.1 && pins.Pg && t > 0.02) {
        const dir = facingRight ? 1 : -1;
        const hinge: Point2D = pins.Tr
          ? { x: pins.Tr.x + dir * 12, y: pins.Tr.y + 4 }
          : { x: pins.Pg.x - dir * 155, y: pins.Pg.y - 175 };
        const pgSim = { x: pins.Pg.x + pgD.dx * t, y: pins.Pg.y + pgD.dy * t };
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 1.1 / zoom;
        ctx.setLineDash([4 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.moveTo(hinge.x, hinge.y);
        ctx.lineTo(pins.Pg.x, pins.Pg.y);
        ctx.moveTo(hinge.x, hinge.y);
        ctx.lineTo(pgSim.x, pgSim.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (!patientMode && showClinicalGuides && growthParams.enabled && growthParams.years > 0 && pins.Pg && t > 0.02) {
        const pgGrow = growthResult.deltas.Pg || { dx: 0, dy: 0 };
        const gTarget = { x: pins.Pg.x + pgGrow.dx * t, y: pins.Pg.y + pgGrow.dy * t };
        ctx.save();
        if (pins.Tr && pins.Go && (pins.Me || pins.Pg)) {
          const bot = pins.Me || pins.Pg;
          ctx.strokeStyle = 'rgba(167, 139, 250, 0.45)';
          ctx.lineWidth = 1.1 / zoom;
          ctx.setLineDash([3 / zoom, 3 / zoom]);
          ctx.beginPath();
          ctx.moveTo(pins.Tr.x, pins.Tr.y);
          ctx.lineTo(pins.Go.x, pins.Go.y);
          ctx.lineTo(bot.x + meD.dx * t, bot.y + meD.dy * t);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.strokeStyle = '#a78bfa';
        ctx.lineWidth = 2.0 / zoom;
        ctx.beginPath();
        ctx.moveTo(pins.Pg.x, pins.Pg.y);
        ctx.lineTo(gTarget.x, gTarget.y);
        ctx.stroke();
        ctx.restore();
      }

      if (!patientMode && showTracedOutline && deformedSilhouette) {
        const base = deformedSilhouette.baseCurve;
        const morph = deformedSilhouette.morphedCurve;
        if (base.length >= 2 && morph.length === base.length) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = t > 0.05 ? '#34d399' : '#fbbf24';
          ctx.lineWidth = 1.4 / zoom;
          ctx.beginPath();
          for (let i = 0; i < base.length; i++) {
            const x = base[i].x + (morph[i].x - base[i].x) * t;
            const y = base[i].y + (morph[i].y - base[i].y) * t;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.restore();
        }
      }

      if (!patientMode && showPins) {
        for (const def of PROFILE_PIN_DEFS) {
          const base = pins[def.id];
          if (!base) continue;
          const d = getEffectiveDelta(def.id);
          const px = base.x + d.dx * t;
          const py = base.y + d.dy * t;
          const pinColor =
            def.group === 'lock'
              ? '#a78bfa'
              : def.group === 'limit'
              ? '#22d3ee'
              : def.fixed
              ? '#fbbf24'
              : '#34d399';
          ctx.save();
          ctx.fillStyle = pinColor;
          ctx.strokeStyle = 'rgba(2, 6, 23, 0.88)';
          ctx.lineWidth = 1.15 / zoom;
          ctx.beginPath();
          ctx.arc(px, py, 2.6 / zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();
    },
    [
      sourceCanvas,
      pan,
      zoom,
      simOpacity,
      getSilhouetteDelta,
      getEffectiveDelta,
      showELine,
      showClinicalGuides,
      pins,
      patientMode,
      autorotateDeg,
      facingRight,
      growthParams,
      growthResult,
      showTracedOutline,
      deformedSilhouette,
      showPins,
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

  const toWorldPt = (e: React.PointerEvent<HTMLCanvasElement>): Point2D => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x: sx, y: sy } = clientToCanvasScreenPt(
      e.clientX,
      e.clientY,
      rect
    );
    const wx = (sx - CANVAS_W / 2 - pan.x) / zoom + CANVAS_W / 2;
    const wy = (sy - CANVAS_H / 2 - pan.y) / zoom + CANVAS_H / 2;
    return {
      x: Math.max(8, Math.min(CANVAS_W - 8, wx)),
      y: Math.max(8, Math.min(CANVAS_H - 8, wy)),
      pressure: e.pressure || 0.5,
    };
  };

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

  // Pointer-Centered Wheel Zoom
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

  const advanceActivePin = (deltaStep: number) => {
    const idx = PROFILE_PIN_DEFS.findIndex((p) => p.id === activePinId);
    const nextIdx = stepLandmarkIndex(idx, deltaStep, PROFILE_PIN_DEFS.length);
    if (nextIdx !== idx) {
      setActivePinId(PROFILE_PIN_DEFS[nextIdx].id);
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
      setSketchStroke([]);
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

    const pt = toWorldPt(e);

    if (patientMode) {
      dragRef.current = {
        mode: 'pan',
        startPt: pt,
        startScreenPt: { x: screenX, y: screenY },
        origPan: { ...pan },
      };
      return;
    }

    clearLongPress();
    if (
      e.pointerType !== 'mouse' &&
      tool !== 'trace_base' &&
      tool !== 'plot_points'
    ) {
      const pressClientX = e.clientX;
      const pressClientY = e.clientY;
      longPressTimerRef.current = window.setTimeout(() => {
        if (
          activePointersRef.current.size === 1 &&
          gestureMetaRef.current.maxTravel <= 8
        ) {
          gestureMetaRef.current.longPressFired = true;
          dragRef.current = null;
          setSketchStroke([]);
          setLoupePt(null);
          setRadialMenu({ open: true, x: pressClientX, y: pressClientY });
        }
      }, 550);
    }

    const isDrawingTool = tool === 'trace_base' || tool === 'sketch';
    const policy = resolveStylusPolicy(
      e.pointerType,
      inputMode,
      stylusDetected,
      isDrawingTool
    );
    if (policy === 'ignore') return;
    if (policy === 'pan' || tool === 'pan' || spacePanActive) {
      dragRef.current = {
        mode: 'pan',
        startPt: pt,
        startScreenPt: { x: screenX, y: screenY },
        origPan: { ...pan },
      };
      return;
    }

    if (tool === 'trace_base') {
      if (fadeTimerRef.current) window.clearInterval(fadeTimerRef.current);
      setSketchFadeOpacity(0.95);
      const initialPts = [pt];
      setSketchStroke(initialPts);
      setLoupePt(pt);
      setLoupeLabel('Outline · 2.8×');
      dragRef.current = {
        mode: 'trace_base',
        startPt: pt,
        strokePts: initialPts,
      };
      return;
    }

    if (tool === 'plot_points') {
      const hitRadius = 16 / zoom;
      let hitExisting: ProfilePinDef | null = null;
      let bestHitDist = Infinity;
      for (const def of PROFILE_PIN_DEFS) {
        const base = pins[def.id];
        if (!base) continue;
        const dist = Math.hypot(pt.x - base.x, pt.y - base.y);
        if (dist < hitRadius && dist < bestHitDist) {
          bestHitDist = dist;
          hitExisting = def;
        }
      }

      if (hitExisting) {
        setActivePinId(hitExisting.id);
        setShowPins(true);
        setLoupePt({ x: pt.x, y: pt.y });
        setLoupeLabel(`${hitExisting.short} · 2.8×`);
        dragRef.current = {
          mode: 'pin_reposition',
          pinId: hitExisting.id,
          startPt: pt,
          origBase: { ...pins[hitExisting.id] },
          latestPins: pins,
        };
        return;
      }

      // Press-Aim-Release placement: engage 2.8x precision loupe immediately and commit on pointer release!
      const targetDef =
        PROFILE_PIN_DEFS.find((d) => d.id === activePinId) ||
        PROFILE_PIN_DEFS[0];
      const placedPt =
        snapToOutline &&
        targetDef.group === 'silhouette' &&
        tracedSilhouette.length >= 4
          ? snapPointToCurve(pt, tracedSilhouette, 10 / zoom)
          : { x: pt.x, y: pt.y };

      const nextPins = { ...pins, [targetDef.id]: placedPt };
      const nextDeltas =
        targetDef.id in deltas
          ? { ...deltas, [targetDef.id]: { dx: 0, dy: 0 } }
          : deltas;
      setShowPins(true);
      setLoupePt(placedPt);
      setLoupeLabel(`${targetDef.short} · 2.8×`);
      onUpdateState(nextPins, nextDeltas, false);
      dragRef.current = {
        mode: 'pin_place',
        pinId: targetDef.id,
        startPt: placedPt,
        latestPins: nextPins,
        latestDeltas: nextDeltas,
      };
      return;
    }

    if (tool === 'drag') {
      const hitRadius = 26 / zoom;
      let closestPin: {
        def: ProfilePinDef;
        dist: number;
        px: number;
        py: number;
      } | null = null;

      for (const def of SILHOUETTE_PIN_DEFS) {
        if (def.fixed) continue;
        // Scientifically lock skeletal chin (Pg', Me') in non-surgical Orthodontic mode
        if (morphMode === 'orthodontic' && (def.id === 'Pg' || def.id === 'Me')) {
          continue;
        }
        const base = pins[def.id];
        if (!base) continue;
        const d = getSilhouetteDelta(def.id);
        const px = base.x + d.dx;
        const py = base.y + d.dy;
        const dist = Math.hypot(pt.x - px, pt.y - py);
        if (dist < hitRadius && (!closestPin || dist < closestPin.dist)) {
          closestPin = { def, dist, px, py };
        }
      }

      if (closestPin) {
        const def = closestPin.def;
        setActivePinId(def.id);
        setLoupePt({ x: closestPin.px, y: closestPin.py });
        setLoupeLabel(`${def.short} · 2.8×`);
        const base = pins[def.id];
        const manualD =
          (deltas as unknown as Record<string, { dx: number; dy: number }>)[
            def.id
          ] || { dx: 0, dy: 0 };
        dragRef.current = {
          mode: 'pin_morph',
          pinId: def.id,
          startPt: pt,
          origBase: { ...base },
          origDelta: { ...manualD },
          latestDeltas: deltas,
        };
        return;
      }
    }

    if (tool === 'sketch') {
      if (fadeTimerRef.current) window.clearInterval(fadeTimerRef.current);
      setSketchFadeOpacity(0.95);
      const initialPts = [pt];
      setSketchStroke(initialPts);
      dragRef.current = {
        mode: 'sketch',
        startPt: pt,
        strokePts: initialPts,
      };
    }
  };

  const pointerMoveRafRef = useRef<number | null>(null);
  const pendingPointerMoveRef = useRef<{
    clientX: number;
    clientY: number;
    screenX: number;
    screenY: number;
    worldPt: { x: number; y: number };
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
    const { screenX, screenY, worldPt: pt } = pending;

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

    if (!dragRef.current) {
      if (tool === 'plot_points') {
        setHoverWorldPt(pt);
      } else if (hoverWorldPt !== null) {
        setHoverWorldPt(null);
      }
      const isSetup = tool === 'trace_base' || tool === 'plot_points';
      let foundHover: string | null = null;
      for (const def of PROFILE_PIN_DEFS) {
        const base = pins[def.id];
        if (!base) continue;
        const d = isSetup ? { dx: 0, dy: 0 } : getEffectiveDelta(def.id);
        if (
          Math.hypot(pt.x - (base.x + d.dx), pt.y - (base.y + d.dy)) <
          15 / zoom
        ) {
          foundHover = def.id;
          break;
        }
      }
      if (foundHover !== hoveredPinId) setHoveredPinId(foundHover);
      return;
    }

    if (
      dragRef.current.mode === 'pan' &&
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

    if (
      dragRef.current.mode === 'sketch' ||
      dragRef.current.mode === 'trace_base'
    ) {
      const nextPts = [...(dragRef.current.strokePts || []), pt];
      dragRef.current.strokePts = nextPts;
      setSketchStroke(nextPts);
      if (dragRef.current.mode === 'trace_base') {
        setLoupePt(pt);
      }
      return;
    }

    if (
      (dragRef.current.mode === 'pin_reposition' ||
        dragRef.current.mode === 'pin_place') &&
      dragRef.current.pinId
    ) {
      const id = dragRef.current.pinId;
      const targetDef = PROFILE_PIN_DEFS.find((d) => d.id === id);
      const placedPt =
        snapToOutline &&
        targetDef?.group === 'silhouette' &&
        tracedSilhouette.length >= 4
          ? snapPointToCurve(pt, tracedSilhouette, 10 / zoom)
          : { x: pt.x, y: pt.y };
      const nextPins = { ...pins, [id]: placedPt };
      dragRef.current.latestPins = nextPins;
      setLoupePt(placedPt);
      onUpdateState(nextPins, dragRef.current.latestDeltas || deltas, false);
      return;
    }

    if (dragRef.current.mode === 'pin_morph' && dragRef.current.pinId) {
      const id = dragRef.current.pinId;
      const dx = pt.x - dragRef.current.startPt.x;
      const dy = pt.y - dragRef.current.startPt.y;
      const od = dragRef.current.origDelta!;
      const maxX = morphMode === 'orthodontic' && id === 'Sn' ? 1.8 * PX_PER_MM : 60;
      const maxY = morphMode === 'orthodontic' && id === 'Sn' ? 0 : 45;
      const nextDelta = {
        dx: Math.max(-maxX, Math.min(maxX, od.dx + dx)),
        dy: Math.max(-maxY, Math.min(maxY, od.dy + dy)),
      };
      const nextDeltas: ProfileDeltas = {
        ...deltas,
        [id]: nextDelta,
      };
      if (id === 'Pg' && morphMode === 'surgical') {
        nextDeltas.Me = {
          dx: nextDelta.dx * 0.85,
          dy: nextDelta.dy * 1.05,
        };
      }
      dragRef.current.latestDeltas = nextDeltas;
      const base = pins[id];
      if (base) {
        setLoupePt({ x: base.x + nextDelta.dx, y: base.y + nextDelta.dy });
      }
      onUpdateState(pins, nextDeltas, false);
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

    pendingPointerMoveRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      screenX,
      screenY,
      worldPt: toWorldPt(e),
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
    setLoupeLabel('');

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
        tool !== 'plot_points' &&
        tool !== 'trace_base' &&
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
          setSketchStroke([]);
          return;
        }
        lastTapRef.current = nowTap;
      }
    }

    if (!dragRef.current) return;

    if (
      dragRef.current.mode === 'trace_base' &&
      dragRef.current.strokePts &&
      dragRef.current.strokePts.length >= 3
    ) {
      // Stay in Outline mode! Stitch this stroke smoothly into the continuous outline so
      // clinicians can lift stylus/finger mid-trace and finish comfortably before clicking Done.
      setOutlineHistory((prev) => [
        ...prev.slice(-14),
        tracedSilhouette.map((p) => ({ ...p })),
      ]);
      const mergedSilhouette = mergeProfileOutlineStrokes(
        tracedSilhouette,
        dragRef.current.strokePts
      );
      setSketchStroke([]);
      setSketchFadeOpacity(0);
      setShowTracedOutline(true);
      onUpdateState(pins, ZERO_PROFILE_DELTAS, true, 0, mergedSilhouette);
      onShowGestureToast('Outline Segment Added · Continue or Tap Done');
    } else if (
      dragRef.current.mode === 'sketch' &&
      dragRef.current.strokePts &&
      dragRef.current.strokePts.length >= 4
    ) {
      const smoothed = smoothStylusStroke(dragRef.current.strokePts, 2);
      setSketchStroke(smoothed);
      const snapped = snapProfilePinsToSketch(pins, smoothed, morphMode);
      const nextPg =
        morphMode === 'surgical' ? snapped.Pg || deltas.Pg : { dx: 0, dy: 0 };
      const nextDeltas: ProfileDeltas = {
        Sn: snapped.Sn || deltas.Sn,
        Ls: snapped.Ls || deltas.Ls,
        St: snapped.St || deltas.St,
        Li: snapped.Li || deltas.Li,
        Pg: nextPg,
        Me:
          morphMode === 'surgical'
            ? {
                dx: nextPg.dx * 0.85,
                dy: nextPg.dy * 1.05,
              }
            : { dx: 0, dy: 0 },
      };
      onUpdateState(pins, nextDeltas, true);
      triggerSketchFadeOut();
    } else if (dragRef.current.mode === 'pin_place') {
      const placedId = dragRef.current.pinId;
      const placedDef = PROFILE_PIN_DEFS.find((d) => d.id === placedId);
      const committedPins = dragRef.current.latestPins || pins;
      const committedDeltas = dragRef.current.latestDeltas || deltas;
      onUpdateState(committedPins, committedDeltas, true);
      if (placedDef) {
        const curIdx = PROFILE_PIN_DEFS.findIndex((d) => d.id === placedDef.id);
        if (curIdx >= 0 && curIdx < PROFILE_PIN_DEFS.length - 1) {
          const nextPin = PROFILE_PIN_DEFS[curIdx + 1];
          setActivePinId(nextPin.id);
          onShowGestureToast(`Plotted ${placedDef.short} · Next: ${nextPin.short}`);
        } else {
          onShowGestureToast(`Plotted ${placedDef.short} · Ready for Morph`);
        }
      }
    } else if (dragRef.current.mode === 'pin_reposition') {
      const movedId = dragRef.current.pinId;
      const movedDef = PROFILE_PIN_DEFS.find((d) => d.id === movedId);
      onUpdateState(dragRef.current.latestPins || pins, deltas, true);
      if (movedDef) {
        onShowGestureToast(`Refined ${movedDef.short}`);
      }
    } else if (dragRef.current.mode === 'pin_morph') {
      onUpdateState(pins, dragRef.current.latestDeltas || deltas, true);
    }

    dragRef.current = null;
  };

  const handleUndoOutlineStroke = useCallback(() => {
    setOutlineHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      onUpdateState(pins, ZERO_PROFILE_DELTAS, true, 0, last);
      onShowGestureToast('Undid Last Outline Stroke');
      return prev.slice(0, -1);
    });
  }, [pins, onUpdateState, onShowGestureToast]);

  const handleAutoPlotFromOutline = useCallback(() => {
    if (tracedSilhouette.length < 6) return;
    const plotted = autoPlotBasePinsFromProfileTrace(tracedSilhouette);
    if (!plotted) {
      onShowGestureToast('Trace Forehead → Throat first to auto-estimate');
      return;
    }
    onUpdateState(plotted, ZERO_PROFILE_DELTAS, true, 0, tracedSilhouette);
    setShowPins(true);
    setShowTracedOutline(true);
    setTool('plot_points');
    setActivePinId('G');
    onShowGestureToast('Estimated 14 Points · Aim & Drag Any Point to Refine');
  }, [tracedSilhouette, onUpdateState, onShowGestureToast]);

  const setSagittalSliderMm = (
    pinKey: 'Ls' | 'Li' | 'Pg',
    mmVal: number,
    commitHistory: boolean
  ) => {
    const dir = facingRight ? 1 : -1;
    const px = mmVal * dir * PX_PER_MM;
    const next: ProfileDeltas = {
      ...deltas,
      [pinKey]: { dx: px, dy: deltas[pinKey].dy },
    };
    if (pinKey === 'Ls') {
      next.St = { dx: px * 0.5 + deltas.Li.dx * 0.3, dy: deltas.St.dy };
      // Scientifically calibrated minor Subnasale follow (~16%, max ±1.8mm)
      const maxSnPx = 1.8 * PX_PER_MM;
      next.Sn = {
        dx: Math.max(-maxSnPx, Math.min(maxSnPx, px * 0.16)),
        dy: deltas.Sn.dy,
      };
    }
    if (pinKey === 'Pg') {
      next.Me = { dx: px * 0.85, dy: deltas.Me.dy };
    }
    onUpdateState(pins, next, commitHistory);
  };

  const setAutorotation = (deg: number, commitHistory: boolean) => {
    onUpdateState(pins, deltas, commitHistory, deg);
  };

  const clearTracedSilhouette = useCallback(() => {
    setSketchStroke([]);
    setSketchFadeOpacity(0);
    setOutlineHistory([]);
    onUpdateState(pins, ZERO_PROFILE_DELTAS, true, 0, []);
    onShowGestureToast('Outline Cleared');
  }, [pins, onUpdateState, onShowGestureToast]);

  const clearAllPins = useCallback(() => {
    setSketchStroke([]);
    setSketchFadeOpacity(0);
    onUpdateState({}, ZERO_PROFILE_DELTAS, true, 0, tracedSilhouette);
    setActivePinId('G');
    onShowGestureToast('Landmarks Cleared');
  }, [tracedSilhouette, onUpdateState, onShowGestureToast]);

  const applyClinicalPreset = (
    preset: 'retract' | 'autorotate_ccw' | 'bsso_genio' | 'lefort_adv' | 'reset'
  ) => {
    const dir = facingRight ? 1 : -1;
    setSketchStroke([]);
    setSketchFadeOpacity(0);
    if (preset === 'reset') {
      setGrowthParams((g) => ({ ...g, enabled: false }));
      setSurgicalParams(ZERO_SURGICAL_PARAMS);
      setMentalisRelaxMm(0);
      onUpdateState(pins, ZERO_PROFILE_DELTAS, true, 0);
      onShowGestureToast('Morph Reset to 0 mm');
    } else if (preset === 'retract') {
      setMorphMode('orthodontic');
      setSurgicalParams(ZERO_SURGICAL_PARAMS);
      onUpdateState(
        pins,
        {
          Sn: { dx: -0.6 * dir * PX_PER_MM, dy: 0 },
          Ls: { dx: -3.5 * dir * PX_PER_MM, dy: 0 },
          St: { dx: -2.6 * dir * PX_PER_MM, dy: 0 },
          Li: { dx: -3.2 * dir * PX_PER_MM, dy: 0 },
          Pg: { dx: 0, dy: 0 },
          Me: { dx: 0, dy: 0 },
        },
        true,
        0
      );
      onShowGestureToast('4-Premolar Ext (Lips Only · Chin Locked)');
    } else if (preset === 'autorotate_ccw') {
      setMorphMode('orthodontic');
      setSurgicalParams(ZERO_SURGICAL_PARAMS);
      onUpdateState(pins, ZERO_PROFILE_DELTAS, true, -2.5);
      onShowGestureToast('Molar Intrusion · −2.5° CCW Hinge');
    } else if (preset === 'bsso_genio') {
      setMorphMode('surgical');
      setSurgicalParams({
        lefortMm: 0,
        lefortVertMm: 0,
        bssoMm: 5.5,
        genioMm: 2.5,
        genioVertMm: 0,
      });
      onUpdateState(pins, ZERO_PROFILE_DELTAS, true, 0);
      onShowGestureToast('Surgical BSSO +5.5mm · Genio +2.5mm');
    } else if (preset === 'lefort_adv') {
      setMorphMode('surgical');
      setSurgicalParams({
        lefortMm: 4.5,
        lefortVertMm: 1.5,
        bssoMm: 0,
        genioMm: 0,
        genioVertMm: 0,
      });
      onUpdateState(pins, ZERO_PROFILE_DELTAS, true, 0);
      onShowGestureToast('Surgical Le Fort I +4.5mm Adv · ↑1.5mm Impact');
    }
  };

  // Live Esthetic Metrics
  const pnSim: Point2D | undefined = pins.Pn
    ? {
        x: pins.Pn.x + getSilhouetteDelta('Pn').dx,
        y: pins.Pn.y + getSilhouetteDelta('Pn').dy,
      }
    : undefined;
  const pgSim: Point2D | undefined = pins.Pg
    ? {
        x: pins.Pg.x + getSilhouetteDelta('Pg').dx,
        y: pins.Pg.y + getSilhouetteDelta('Pg').dy,
      }
    : undefined;
  const lsSim: Point2D | undefined = pins.Ls
    ? {
        x: pins.Ls.x + getSilhouetteDelta('Ls').dx,
        y: pins.Ls.y + getSilhouetteDelta('Ls').dy,
      }
    : undefined;
  const liSim: Point2D | undefined = pins.Li
    ? {
        x: pins.Li.x + getSilhouetteDelta('Li').dx,
        y: pins.Li.y + getSilhouetteDelta('Li').dy,
      }
    : undefined;
  const snSim: Point2D | undefined = pins.Sn
    ? {
        x: pins.Sn.x + getSilhouetteDelta('Sn').dx,
        y: pins.Sn.y + getSilhouetteDelta('Sn').dy,
      }
    : undefined;

  const uLipELine = signedDistanceToLineMm(
    lsSim,
    pnSim,
    pgSim,
    facingRight ? 1 : -1
  );
  const lLipELine = signedDistanceToLineMm(
    liSim,
    pnSim,
    pgSim,
    facingRight ? 1 : -1
  );
  const nasolabialAngle = angle3Points(pnSim, snSim, lsSim);

  const activePinDef =
    PROFILE_PIN_DEFS.find((d) => d.id === activePinId) || PROFILE_PIN_DEFS[0];

  const railTools: RailToolItem[] = [
    {
      id: 'trace_base',
      label: 'Trace Silhouette',
      shortLabel: 'Trace',
      title: 'Step 1: Trace Profile Outline',
      shortcut: '1',
      hint: 'Trace soft-tissue silhouette from Forehead to Throat in one or more strokes',
      icon: <Sparkles className="w-4 h-4" />,
      accent: 'amber',
      hidden: patientMode,
    },
    {
      id: 'plot_points',
      label: 'Place Landmarks',
      shortLabel: 'Landmarks',
      title: 'Step 2: Place Landmarks',
      shortcut: '2',
      hint: 'Tap or drag soft-tissue silhouette and anatomical reference pins',
      icon: <Crosshair className="w-4 h-4" />,
      accent: 'sky',
      hidden: patientMode,
    },
    {
      id: 'sketch',
      label: 'Draw Morph Curve',
      shortLabel: 'Adjust',
      title: 'Step 3: Draw Target Profile',
      shortcut: '3',
      hint: 'Sketch target lip & chin curve for realistic soft-tissue deformation',
      icon: <Pencil className="w-4 h-4" />,
      accent: 'emerald',
    },
    {
      id: 'drag',
      label: 'Drag Pins',
      shortLabel: 'Move',
      title: 'Drag Profile Pins',
      shortcut: '4',
      hint: 'Directly drag movable upper lip, lower lip, or chin pins in mm',
      icon: <Move className="w-4 h-4" />,
      accent: 'sky',
    },
    {
      id: 'pan',
      label: 'Pan Canvas',
      shortLabel: 'Pan',
      title: 'Pan Canvas',
      shortcut: 'H',
      hint: 'Reposition zoomed lateral profile photograph smoothly',
      icon: <Hand className="w-4 h-4" />,
      accent: 'sky',
    },
  ];

  const anyOverlayVisible = showPins || showTracedOutline || showClinicalGuides;

  const railActions: RailActionItem[] = [
    {
      id: 'pins',
      label: anyOverlayVisible ? 'Clean View' : 'Show Overlay',
      title: anyOverlayVisible ? 'Clean Photo View' : 'Show Clinical Overlays',
      hint: 'Toggle pins, traced silhouette, Ricketts E-line & mandibular hinge arc',
      icon: anyOverlayVisible ? (
        <Eye className="w-4 h-4 text-emerald-400" />
      ) : (
        <EyeOff className="w-4 h-4 text-slate-400" />
      ),
      active: anyOverlayVisible,
      onClick: () => {
        const next = !anyOverlayVisible;
        setShowPins(next);
        setShowTracedOutline(next);
        setShowClinicalGuides(next);
        onShowGestureToast(
          next ? 'Clinical Overlays & Guides Shown' : 'Clean Photo View (All Overlays Hidden)'
        );
      },
    },
    {
      id: 'reset',
      label: tool === 'trace_base' ? 'Clear Line' : 'Reset 0mm',
      title: tool === 'trace_base' ? 'Clear Traced Outline' : 'Reset Morph to 0 mm',
      hint:
        tool === 'trace_base'
          ? 'Erase the sketched profile outline to trace cleanly again'
          : 'Zero all lip/chin shifts, autorotation, and growth projection',
      icon: <RotateCcw className="w-4 h-4" />,
      onClick: () => {
        if (tool === 'trace_base' && tracedSilhouette.length > 0) {
          clearTracedSilhouette();
        } else {
          applyClinicalPreset('reset');
        }
      },
    },
  ];

  const radialItems: RadialMenuItem[] = [
    {
      id: 'trace_base',
      label: 'Outline',
      icon: <Sparkles className="w-4 h-4" />,
      active: tool === 'trace_base',
      onSelect: () => {
        setTool('trace_base');
        onShowGestureToast('1. Trace Outline');
      },
    },
    {
      id: 'plot_points',
      label: 'Points',
      icon: <Crosshair className="w-4 h-4" />,
      active: tool === 'plot_points',
      onSelect: () => {
        setTool('plot_points');
        setShowPins(true);
        onShowGestureToast('2. Plot Points');
      },
    },
    {
      id: 'sketch',
      label: 'Morph',
      icon: <Pencil className="w-4 h-4" />,
      active: tool === 'sketch',
      onSelect: () => {
        setTool('sketch');
        onShowGestureToast('3. Bio-Curve Morph');
      },
    },
    {
      id: 'drag',
      label: 'Sculpt',
      icon: <Move className="w-4 h-4" />,
      active: tool === 'drag',
      onSelect: () => {
        setTool('drag');
        onShowGestureToast('4. Sculpt Pins');
      },
    },
    {
      id: 'split',
      label: splitActive ? 'Hide Split' : 'Split View',
      icon: <SplitSquareHorizontal className="w-4 h-4" />,
      active: splitActive,
      onSelect: () => setSplitActive((v) => !v),
    },
    {
      id: 'fit',
      label: 'Fit 100%',
      icon: <Maximize2 className="w-4 h-4" />,
      onSelect: onFitScreen,
    },
  ];

  const handlePhotoUploadChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      onUploadPhoto(f);
      setTool('trace_base');
      setShowPins(true);
      setShowTracedOutline(true);
      onShowGestureToast('Photo Loaded · Step 1: Trace Outline');
      e.target.value = '';
    }
  };

  const drawerSections: DrawerSectionItem[] = [
    {
      id: 'sculpt',
      label: 'Sculpt',
      title: 'Biomechanics & VTO',
      icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
      accent: 'sky',
      hidden: patientMode,
      content: (
        <div className="flex flex-col gap-3">
          {/* Scientific Mode Gate: Orthodontic (Dental + Autorotation) vs Surgical (Orthognathic) */}
          <div
            data-testid="morph-mode-toggle"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-300/80 dark:border-white/[0.08]"
          >
            <button
              type="button"
              onClick={() => {
                setMorphMode('orthodontic');
                setSurgicalParams(ZERO_SURGICAL_PARAMS);
              }}
              className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
                morphMode === 'orthodontic'
                  ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Orthodontic
            </button>
            <button
              type="button"
              onClick={() => setMorphMode('surgical')}
              className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
                morphMode === 'surgical'
                  ? 'bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Surgical VTO
            </button>
          </div>

          {morphMode === 'orthodontic' ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => applyClinicalPreset('retract')}
                  className="min-h-[48px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] hover:border-sky-500 dark:hover:border-sky-400/60 text-left transition-colors"
                >
                  <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                    4-Premolar Ext
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                    Lips −3.5 mm
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => applyClinicalPreset('autorotate_ccw')}
                  className="min-h-[48px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] hover:border-amber-500 dark:hover:border-amber-400/60 text-left transition-colors"
                >
                  <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Molar Intrusion
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                    −2.5° CCW Hinge
                  </div>
                </button>
              </div>

              <div className="flex flex-col gap-3 pt-2 border-t border-slate-200 dark:border-white/[0.07]">
                {(() => {
                  const dir = facingRight ? 1 : -1;
                  const lsMm = (deltas.Ls.dx / PX_PER_MM) * dir;
                  const liMm = (deltas.Li.dx / PX_PER_MM) * dir;
                  return (
                    <>
                      <StepperSlider
                        label="Upper Lip AP (Ls)"
                        ariaLabel="Upper Lip Projection (Ls)"
                        value={Number(lsMm.toFixed(1))}
                        valueDisplay={`${lsMm > 0.05 ? '+' : ''}${lsMm.toFixed(1)} mm`}
                        min={-8}
                        max={8}
                        step={0.5}
                        accent="sky"
                        leftCue="−Retract"
                        rightCue="+Advance"
                        onChange={(val) => setSagittalSliderMm('Ls', val, false)}
                        onCommit={(val) => setSagittalSliderMm('Ls', val, true)}
                      />

                      <StepperSlider
                        label="Lower Lip AP (Li)"
                        ariaLabel="Lower Lip Projection (Li)"
                        value={Number(liMm.toFixed(1))}
                        valueDisplay={`${liMm > 0.05 ? '+' : ''}${liMm.toFixed(1)} mm`}
                        min={-8}
                        max={8}
                        step={0.5}
                        accent="sky"
                        leftCue="−Retract"
                        rightCue="+Advance"
                        onChange={(val) => setSagittalSliderMm('Li', val, false)}
                        onCommit={(val) => setSagittalSliderMm('Li', val, true)}
                      />
                    </>
                  );
                })()}

                <div className="pt-2.5 border-t border-slate-200 dark:border-white/[0.07] flex flex-col gap-1.5">
                  <StepperSlider
                    label="Mandibular Autorotation"
                    ariaLabel="Mandibular Autorotation Angle"
                    value={autorotateDeg}
                    valueDisplay={`${autorotateDeg > 0 ? '+' : ''}${autorotateDeg.toFixed(1)}°`}
                    min={-6}
                    max={6}
                    step={0.5}
                    accent="amber"
                    leftCue="−6° CCW Closing"
                    rightCue="+6° CW Opening"
                    onChange={(val) => setAutorotation(val, false)}
                    onCommit={(val) => setAutorotation(val, true)}
                  />
                  {Math.abs(autorotateDeg) > 0.05 && (
                    <button
                      type="button"
                      onClick={() => setAutorotation(0, true)}
                      className="self-end text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
                    >
                      Reset 0°
                    </button>
                  )}
                </div>

                {/* Optional Soft-Tissue Mentalis Relaxation (Strictly Capped at 1.5 mm) */}
                <div className="pt-2 border-t border-slate-200 dark:border-white/[0.07] flex flex-col gap-1.5">
                  <StepperSlider
                    label="Mentalis Relaxation"
                    ariaLabel="Soft-Tissue Mentalis Relaxation (mm)"
                    testId="mentalis-relax-slider"
                    value={mentalisRelaxMm}
                    valueDisplay={`+${mentalisRelaxMm.toFixed(1)} mm`}
                    min={0}
                    max={MAX_MENTALIS_RELAX_MM}
                    step={0.1}
                    accent="emerald"
                    leftCue="0 mm (Locked)"
                    rightCue={`+${MAX_MENTALIS_RELAX_MM.toFixed(1)} mm Release`}
                    onChange={(val) => setMentalisRelaxMm(val)}
                  />
                  {mentalisRelaxMm > 0.05 && (
                    <button
                      type="button"
                      onClick={() => setMentalisRelaxMm(0)}
                      className="self-end text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
                    >
                      Reset 0 mm
                    </button>
                  )}
                </div>

                <div className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-white/[0.07]">
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    Nose, eyes, cheeks, and bony chin stay locked in Orthodontic
                    mode. Use Mentalis Relaxation (≤1.5 mm), Autorotation,
                    Growth, or switch to{' '}
                    <strong className="text-emerald-700 dark:text-emerald-300">Surgical VTO</strong> for
                    jaw/chin surgery.
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => applyClinicalPreset('bsso_genio')}
                  className="min-h-[48px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] hover:border-emerald-500 dark:hover:border-emerald-400/60 text-left transition-colors"
                >
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    BSSO + Genio
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                    +5.5 / +2.5 mm
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => applyClinicalPreset('lefort_adv')}
                  className="min-h-[48px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.09] hover:border-sky-500 dark:hover:border-sky-400/60 text-left transition-colors"
                >
                  <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                    Le Fort I Adv
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                    +4.5 mm Maxilla
                  </div>
                </button>
              </div>

              <div className="flex flex-col gap-3 pt-2 border-t border-slate-200 dark:border-white/[0.07]">
                <StepperSlider
                  label="Le Fort I AP (Maxilla)"
                  ariaLabel="Le Fort I Maxillary AP"
                  value={surgicalParams.lefortMm}
                  valueDisplay={`${surgicalParams.lefortMm > 0 ? '+' : ''}${surgicalParams.lefortMm.toFixed(1)} mm`}
                  min={-6}
                  max={10}
                  step={0.5}
                  accent="sky"
                  leftCue="−Setback"
                  rightCue="+Advance"
                  onChange={(val) =>
                    setSurgicalParams((s) => ({ ...s, lefortMm: val }))
                  }
                />

                <StepperSlider
                  label="Le Fort I Vertical"
                  ariaLabel="Le Fort I Vertical"
                  value={surgicalParams.lefortVertMm}
                  valueDisplay={`${surgicalParams.lefortVertMm > 0 ? '+' : ''}${surgicalParams.lefortVertMm.toFixed(1)} mm`}
                  min={-6}
                  max={6}
                  step={0.5}
                  accent="sky"
                  leftCue="↓−Downgraft"
                  rightCue="↑+Impact"
                  onChange={(val) =>
                    setSurgicalParams((s) => ({ ...s, lefortVertMm: val }))
                  }
                />

                <StepperSlider
                  label="BSSO Mandible AP"
                  ariaLabel="BSSO Mandibular AP"
                  value={surgicalParams.bssoMm}
                  valueDisplay={`${surgicalParams.bssoMm > 0 ? '+' : ''}${surgicalParams.bssoMm.toFixed(1)} mm`}
                  min={-10}
                  max={12}
                  step={0.5}
                  accent="emerald"
                  leftCue="−Setback"
                  rightCue="+Advance"
                  onChange={(val) =>
                    setSurgicalParams((s) => ({ ...s, bssoMm: val }))
                  }
                />

                <StepperSlider
                  label="Genioplasty AP"
                  ariaLabel="Genioplasty AP"
                  value={surgicalParams.genioMm}
                  valueDisplay={`${surgicalParams.genioMm > 0 ? '+' : ''}${surgicalParams.genioMm.toFixed(1)} mm`}
                  min={-8}
                  max={10}
                  step={0.5}
                  accent="emerald"
                  leftCue="−Setback"
                  rightCue="+Advance"
                  onChange={(val) =>
                    setSurgicalParams((s) => ({ ...s, genioMm: val }))
                  }
                />

                <StepperSlider
                  label="Genioplasty Vertical"
                  ariaLabel="Genioplasty Vertical"
                  value={surgicalParams.genioVertMm}
                  valueDisplay={`${surgicalParams.genioVertMm > 0 ? '+' : ''}${surgicalParams.genioVertMm.toFixed(1)} mm`}
                  min={-6}
                  max={6}
                  step={0.5}
                  accent="emerald"
                  leftCue="↓−Elongate"
                  rightCue="↑+Reduce"
                  onChange={(val) =>
                    setSurgicalParams((s) => ({ ...s, genioVertMm: val }))
                  }
                />

                <div className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-white/[0.07]">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Uses calibrated soft-to-hard tissue surgical ratios (Le Fort
                    I, BSSO, Genioplasty). Forehead, orbit, ear, and neck stay
                    locked.
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      ),
    },
    {
      id: 'growth',
      label: 'Growth',
      title: 'Soft-Tissue Growth Forecast',
      icon: <TrendingUp className="w-3.5 h-3.5" />,
      accent: 'violet',
      hidden: patientMode,
      content: (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-white/[0.07]">
            <span className="text-xs font-semibold text-violet-700 dark:text-violet-300">
              Ricketts / Björk Estimate
            </span>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                aria-label="Enable Soft-Tissue Growth Projection"
                checked={growthParams.enabled}
                onChange={(e) =>
                  setGrowthParams((g) => ({
                    ...g,
                    enabled: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-violet-600 dark:accent-violet-400 rounded"
              />
              Active
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 text-center py-1.5 border-b border-slate-200 dark:border-white/[0.07]">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Soft LAFH%</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                {growthResult.estimatedLafhPct !== null
                  ? `${growthResult.estimatedLafhPct.toFixed(1)}%`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Tr-Go&apos;-Me&apos;</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                {growthResult.estimatedGonialDeg !== null
                  ? `${growthResult.estimatedGonialDeg.toFixed(0)}°`
                  : 'Plot Tr/Go'}
              </div>
            </div>
          </div>

          <StepperSlider
            label="Forecast Horizon"
            ariaLabel="Growth Projection Years"
            value={growthParams.years}
            valueDisplay={`+${growthParams.years} yrs`}
            min={0}
            max={6}
            step={0.5}
            accent="violet"
            onChange={(val) =>
              setGrowthParams((g) => ({
                ...g,
                enabled: true,
                years: val,
              }))
            }
          />

          <div className="flex flex-col gap-2">
            <StepperSlider
              label="Patient Starting Age"
              ariaLabel="Patient Starting Age"
              value={growthParams.age}
              valueDisplay={`${growthParams.age} yrs`}
              min={8}
              max={18}
              step={1}
              compact
              accent="violet"
              onChange={(val) =>
                setGrowthParams((g) => ({
                  ...g,
                  age: Math.round(val),
                }))
              }
            />
            <div className="flex bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-300 dark:border-white/[0.08]">
              {(['female', 'male'] as const).map((sex) => (
                <button
                  key={sex}
                  type="button"
                  onClick={() => setGrowthParams((g) => ({ ...g, sex }))}
                  className={`flex-1 min-h-[32px] rounded-md text-xs font-semibold transition-colors ${
                    growthParams.sex === sex
                      ? 'bg-violet-600 dark:bg-violet-500 text-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {sex === 'female' ? 'Female' : 'Male'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="text-slate-700 dark:text-slate-300 font-medium">Björk Rotation Pattern</span>
              {growthResult.suggestedPattern !== growthParams.bjorkPattern && (
                <button
                  type="button"
                  onClick={() =>
                    setGrowthParams((g) => ({
                      ...g,
                      bjorkPattern: growthResult.suggestedPattern,
                    }))
                  }
                  className="text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:underline"
                >
                  Use Est: {growthResult.suggestedPattern}
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'anterior', label: 'Ant CCW' },
                  { id: 'neutral', label: 'Neutral' },
                  { id: 'posterior', label: 'Post CW' },
                ] as Array<{ id: BjorkRotationPattern; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setGrowthParams((g) => ({
                      ...g,
                      enabled: true,
                      bjorkPattern: opt.id,
                    }))
                  }
                  className={`min-h-[34px] rounded-lg text-[11px] font-semibold border transition-colors ${
                    growthParams.bjorkPattern === opt.id
                      ? 'bg-violet-100 dark:bg-violet-500/20 border-violet-500 dark:border-violet-400 text-violet-900 dark:text-violet-200'
                      : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center py-2 border-y border-slate-200 dark:border-white/[0.07]">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Chin Fwd</div>
              <div className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                +{growthResult.projectedChinForwardMm.toFixed(1)}mm
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Chin Vert</div>
              <div className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400">
                +{growthResult.projectedChinVerticalMm.toFixed(1)}mm
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Nose</div>
              <div className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
                +{growthResult.projectedNoseGrowthMm.toFixed(1)}mm
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            <Info className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
            <span>
              Soft-tissue proportion estimate (Subtelny/Nanda/Bishara norms).
              Definitive VTO requires lateral cephalometrics.
            </span>
          </div>
        </div>
      ),
    },
    {
      id: 'compare',
      label: 'Display',
      title: 'Before / After & Metrics',
      icon: <SplitSquareHorizontal className="w-3.5 h-3.5" />,
      accent: 'emerald',
      content: (
        <div className="flex flex-col gap-3">
          <StepperSlider
            label="Simulated Blend"
            ariaLabel="Simulation Blend Opacity"
            value={simOpacity}
            valueDisplay={`${simOpacity}%`}
            min={0}
            max={100}
            step={5}
            accent="emerald"
            onChange={(val) => setSimOpacity(Math.round(val))}
          />

          <div className="flex flex-col divide-y divide-slate-200 dark:divide-white/[0.06] text-xs text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-white/[0.07]">
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Show Traced Silhouette</span>
              <input
                type="checkbox"
                checked={showTracedOutline}
                onChange={(e) => setShowTracedOutline(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 dark:accent-emerald-400 rounded"
              />
            </label>
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Show Ricketts E-Line</span>
              <input
                type="checkbox"
                checked={showELine}
                onChange={(e) => setShowELine(e.target.checked)}
                className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded"
              />
            </label>
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Show Landmark Pins</span>
              <input
                type="checkbox"
                checked={showPins}
                onChange={(e) => setShowPins(e.target.checked)}
                className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded"
              />
            </label>
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Show Growth Axis &amp; Hinge Guides</span>
              <input
                type="checkbox"
                checked={showClinicalGuides}
                onChange={(e) => setShowClinicalGuides(e.target.checked)}
                className="w-4 h-4 accent-violet-600 dark:accent-violet-400 rounded"
              />
            </label>
            <label className="min-h-[38px] flex items-center justify-between cursor-pointer">
              <span>Auto-Fade Morph Sketch</span>
              <input
                type="checkbox"
                checked={autoFadeSketch}
                onChange={(e) => setAutoFadeSketch(e.target.checked)}
                className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded"
              />
            </label>
          </div>

          <div className="pt-2.5 border-t border-slate-200 dark:border-white/[0.07]">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-200 mb-1.5">
              Esthetic Profile Metrics
            </h3>
            <div className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
              <div className="py-2 flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">U-Lip to E-Line</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {uLipELine !== null ? `${uLipELine.toFixed(1)} mm` : '—'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">L-Lip to E-Line</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {lLipELine !== null ? `${lLipELine.toFixed(1)} mm` : '—'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Nasolabial Angle</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {nasolabialAngle !== null
                    ? `${nasolabialAngle.toFixed(1)}°`
                    : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'points',
      label: 'Points',
      title: 'Landmarks & Morph Locks',
      icon: <Crosshair className="w-3.5 h-3.5" />,
      accent: 'amber',
      hidden: patientMode,
      content: (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={clearTracedSilhouette}
              disabled={tracedSilhouette.length === 0}
              className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                tracedSilhouette.length > 0
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40'
                  : 'bg-slate-100 dark:bg-slate-950/50 border-slate-200 dark:border-white/[0.05] text-slate-400 dark:text-slate-600 cursor-not-allowed'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Outline
            </button>
            <button
              type="button"
              onClick={clearAllPins}
              disabled={Object.keys(pins).length === 0}
              className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                Object.keys(pins).length > 0
                  ? 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:border-rose-400 hover:text-rose-700 dark:hover:text-rose-300'
                  : 'bg-slate-100 dark:bg-slate-950/50 border-slate-200 dark:border-white/[0.05] text-slate-400 dark:text-slate-600 cursor-not-allowed'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear Points
            </button>
          </div>

          <label className="min-h-[36px] flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer border-y border-slate-200 dark:border-white/[0.07] py-1">
            <span className="flex items-center gap-1.5">
              <Magnet className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              Snap Taps to Traced Outline
            </span>
            <input
              type="checkbox"
              checked={snapToOutline}
              onChange={(e) => setSnapToOutline(e.target.checked)}
              className="w-4 h-4 accent-amber-600 dark:accent-amber-400 rounded"
            />
          </label>

          {/* Lock & Limit Anchors */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-cyan-800 dark:text-cyan-300 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Lock &amp; Limit Anchors (5)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Tap to plot</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ANCHOR_PIN_DEFS.map((def) => {
                const isSelected = activePinId === def.id;
                return (
                  <button
                    key={def.id}
                    type="button"
                    onClick={() => {
                      setActivePinId(def.id);
                      setShowPins(true);
                      setTool('plot_points');
                      onShowGestureToast(`Tap photo to plot ${def.label}`);
                    }}
                    className={`min-h-[36px] px-2.5 rounded-lg text-left text-xs font-medium flex items-center justify-between border transition-colors ${
                      isSelected
                        ? 'bg-sky-50 dark:bg-sky-400/18 border-sky-500 dark:border-sky-400/70 text-sky-900 dark:text-sky-300'
                        : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.2]'
                    }`}
                  >
                    <span className="truncate font-semibold">{def.short}</span>
                    <span
                      className={`text-[10px] font-mono ${
                        def.group === 'limit'
                          ? 'text-cyan-700 dark:text-cyan-400'
                          : 'text-violet-700 dark:text-violet-400'
                      }`}
                    >
                      {def.roleTag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Silhouette Landmarks */}
          <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-200 dark:border-white/[0.07]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-200">
                Silhouette Points (9)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Tap or drag</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {SILHOUETTE_PIN_DEFS.map((def) => {
                const isSelected = activePinId === def.id;
                return (
                  <button
                    key={def.id}
                    type="button"
                    onClick={() => {
                      setActivePinId(def.id);
                      setShowPins(true);
                      setTool('plot_points');
                      onShowGestureToast(`Tap exact spot to plot ${def.short}`);
                    }}
                    className={`min-h-[34px] px-2.5 rounded-lg text-left text-xs font-mono font-semibold flex items-center justify-between border transition-colors ${
                      isSelected
                        ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 border-sky-500 dark:border-sky-300'
                        : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.08] text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.22]'
                    }`}
                  >
                    <span>{def.short}</span>
                    <span
                      className={`text-[9px] ${
                        isSelected
                          ? 'text-white/90 dark:text-slate-900'
                          : def.fixed
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {def.fixed ? 'FX' : 'MV'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ),
    },
  ];

  const handleDropFile = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f && f.type.startsWith('image/')) {
      onUploadPhoto(f);
      setTool('trace_base');
      setShowPins(true);
      setShowTracedOutline(true);
      onShowGestureToast('Profile Photo Loaded · Step 1: Trace Outline');
    }
  };

  const plottedCount = PROFILE_PIN_DEFS.filter((d) => Boolean(pins[d.id])).length;

  const hasProfileMorph =
    Math.abs(deltas.Ls.dx) > 0.5 ||
    Math.abs(deltas.Ls.dy) > 0.5 ||
    Math.abs(deltas.Li.dx) > 0.5 ||
    Math.abs(deltas.Li.dy) > 0.5 ||
    Math.abs(deltas.Pg.dx) > 0.5 ||
    Math.abs(deltas.Pg.dy) > 0.5 ||
    Math.abs(autorotateDeg) > 0.05 ||
    mentalisRelaxMm > 0.05 ||
    (growthParams.enabled && growthParams.years > 0) ||
    Math.abs(surgicalParams.lefortMm) > 0.05 ||
    Math.abs(surgicalParams.lefortVertMm) > 0.05 ||
    Math.abs(surgicalParams.bssoMm) > 0.05 ||
    Math.abs(surgicalParams.genioMm) > 0.05 ||
    Math.abs(surgicalParams.genioVertMm) > 0.05;

  const profileGuided = useMemo(
    () =>
      resolveProfileGuidedSteps({
        hasPhoto: Boolean(sourceCanvas),
        pinCount: plottedCount,
        hasSilhouette: tracedSilhouette.length >= 4,
        hasMorph: hasProfileMorph,
        activeTool: tool,
      }),
    [sourceCanvas, plottedCount, tracedSilhouette.length, hasProfileMorph, tool]
  );

  const handleSelectProfileGuidedStep = (stepId: string) => {
    if (stepId === 'upload') {
      fileInputRef.current?.click();
    } else if (stepId === 'landmarks') {
      setTool('plot_points');
      setShowPins(true);
      onShowGestureToast('Place or verify profile landmarks');
    } else if (stepId === 'morph') {
      setTool('sketch');
      setActiveDrawerSection('sculpt');
      onShowGestureToast('Use sliders or draw a target profile curve');
    } else if (stepId === 'share') {
      setSplitActive(true);
      onShowGestureToast('Before / After Comparison View');
    }
  };

  const stageTopBar = (
    <>
      <ClinicalTooltip
        placement="bottom"
        label="Upload Lateral Profile"
        hint="Load patient side-profile photo for silhouette morphing & consultation"
      >
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="h-7 px-2.5 rounded-lg bg-sky-50 dark:bg-sky-400/15 border border-sky-300 dark:border-sky-400/50 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-400/25 text-[11.5px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Upload Profile</span>
          <span className="sm:hidden">Photo</span>
        </button>
      </ClinicalTooltip>

      {sourceCanvas && onRemovePhoto && (
        <ClinicalTooltip
          placement="bottom"
          accent="rose"
          label="Remove Profile Photo"
          hint="Clear the shared lateral profile photo from Profile Morph, Ceph & Photo, and cloud"
        >
          <button
            type="button"
            data-testid="profile-remove-photo-btn"
            aria-label="Remove Lateral Profile Photo"
            onClick={onRemovePhoto}
            className="h-7 w-7 rounded-lg bg-rose-50 dark:bg-rose-500/12 border border-rose-300 dark:border-rose-400/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/22 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </ClinicalTooltip>
      )}

      <div
        data-testid="profile-workflow-bar"
        className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-300/80 dark:border-white/[0.08] shrink-0"
      >
        <ClinicalTooltip
          placement="bottom"
          accent="amber"
          label="Step 1: Outline Silhouette"
          shortcut="1"
          hint="Trace Forehead to Throat to anchor accurate soft-tissue morphing"
          enhanceIconMotion={false}
        >
          <button
            type="button"
            onClick={() => {
              setTool('trace_base');
              setShowTracedOutline(true);
            }}
            className={`h-6 px-2.5 rounded-md text-[11.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tool === 'trace_base'
                ? 'bg-amber-500 dark:bg-amber-400 text-white dark:text-slate-950 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
            }`}
          >
            1. Outline
          </button>
        </ClinicalTooltip>
        <ClinicalTooltip
          placement="bottom"
          label="Step 2: Verify Landmarks"
          shortcut="2"
          hint="Review or fine-tune anatomical pins (G, Pn, UL, LL, Pg, C)"
          enhanceIconMotion={false}
        >
          <button
            type="button"
            onClick={() => {
              setTool('plot_points');
              setShowPins(true);
            }}
            className={`h-6 px-2.5 rounded-md text-[11.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tool === 'plot_points'
                ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
            }`}
          >
            2. Points
          </button>
        </ClinicalTooltip>
        <ClinicalTooltip
          placement="bottom"
          accent="emerald"
          label="Step 3: Soft-Tissue Morph"
          shortcut="3"
          hint="Simulate orthodontic retraction, growth, or surgical jaw movements"
          enhanceIconMotion={false}
        >
          <button
            type="button"
            onClick={() => {
              setTool('sketch');
              onShowGestureToast('Step 3 · Morph Active');
            }}
            className={`h-6 px-2.5 rounded-md text-[11.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tool === 'sketch' || tool === 'drag'
                ? 'bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
            }`}
          >
            3. Morph
          </button>
        </ClinicalTooltip>
      </div>
    </>
  );

  const stageSubBar =
    tool === 'trace_base' ? (
      <div
        data-testid="quick-outline-banner"
        className="w-full flex items-center justify-between gap-2 text-[11.5px] text-slate-800 dark:text-slate-200 overflow-x-auto no-scrollbar"
      >
        <span className="text-amber-800 dark:text-amber-300 font-medium whitespace-nowrap">
          Trace Forehead → Throat in 1 or more strokes (lift anytime to zoom/pan)
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <ClinicalTooltip
            placement="bottom"
            label="Undo Last Stroke"
            hint="Remove the most recent traced outline segment"
          >
            <button
              type="button"
              onClick={handleUndoOutlineStroke}
              disabled={outlineHistory.length === 0}
              className={`h-6 px-2 rounded-md text-[11px] font-semibold border flex items-center gap-1 whitespace-nowrap ${
                outlineHistory.length > 0
                  ? 'bg-white dark:bg-slate-950 border-slate-300 dark:border-white/[0.12] text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white cursor-pointer'
                  : 'bg-slate-100 dark:bg-slate-950 border-slate-200 dark:border-white/[0.06] text-slate-400 dark:text-slate-600 cursor-not-allowed'
              }`}
            >
              <Undo2 className="w-3 h-3" />
              Undo Stroke
            </button>
          </ClinicalTooltip>
          <ClinicalTooltip
            placement="bottom"
            label="Clear Traced Outline"
            hint="Reset the silhouette path to trace fresh"
          >
            <button
              type="button"
              onClick={clearTracedSilhouette}
              disabled={tracedSilhouette.length === 0}
              className={`h-6 px-2 rounded-md text-[11px] font-semibold border whitespace-nowrap ${
                tracedSilhouette.length > 0
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 cursor-pointer'
                  : 'bg-slate-100 dark:bg-slate-950 border-slate-200 dark:border-white/[0.06] text-slate-400 dark:text-slate-600 cursor-not-allowed'
              }`}
            >
              Clear
            </button>
          </ClinicalTooltip>
          <ClinicalTooltip
            placement="bottom"
            accent="amber"
            label="Auto-Plot Landmarks"
            hint="Detect soft-tissue pins automatically along your completed outline"
          >
            <button
              type="button"
              onClick={handleAutoPlotFromOutline}
              disabled={tracedSilhouette.length < 6}
              className={`h-6 px-2.5 rounded-md text-[11px] font-semibold border whitespace-nowrap ${
                tracedSilhouette.length >= 6
                  ? 'bg-amber-50 dark:bg-amber-400/15 border-amber-300 dark:border-amber-400/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-400/25 cursor-pointer'
                  : 'bg-slate-100 dark:bg-slate-950 border-slate-200 dark:border-white/[0.06] text-slate-400 dark:text-slate-600 cursor-not-allowed'
              }`}
            >
              Auto-Plot
            </button>
          </ClinicalTooltip>
          <ClinicalTooltip
            placement="bottom"
            label="Proceed to Step 2"
            hint="Verify and fine-tune anatomical landmarks before morphing"
          >
            <button
              type="button"
              onClick={() => {
                setTool('plot_points');
                setShowPins(true);
              }}
              className="h-6 px-2.5 rounded-md bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
            >
              Done → Points
            </button>
          </ClinicalTooltip>
        </div>
      </div>
    ) : tool === 'plot_points' ? (
      (() => {
        const activePinIdx = Math.max(
          0,
          PROFILE_PIN_DEFS.findIndex((p) => p.id === activePinId)
        );
        const isFirstPin = activePinIdx <= 0;
        const isLastPin = activePinIdx >= PROFILE_PIN_DEFS.length - 1;
        return (
          <div
            data-testid="plot-points-hud"
            className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 text-[11.5px] min-w-0 w-full"
          >
            {/* Active Landmark Readout + Mobile-inline Stepper */}
            <div className="flex items-center justify-between sm:justify-start gap-1.5 shrink-0 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Crosshair className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                <span className="font-semibold text-sky-800 dark:text-sky-300 truncate">
                  {activePinDef.label}
                </span>
                <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  {activePinIdx + 1}/{PROFILE_PIN_DEFS.length}
                  <span className="hidden xl:inline">
                    {' '}
                    · {plottedCount} plotted · Hold &amp; slide
                  </span>
                </span>
              </div>

              {/* Mobile Compact Stepper */}
              <div className="flex sm:hidden items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="Previous Landmark"
                  disabled={isFirstPin}
                  onClick={() => advanceActivePin(-1)}
                  className={`w-6 h-6 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] flex items-center justify-center transition-colors ${
                    isFirstPin
                      ? 'text-slate-400 dark:text-slate-600 opacity-45 cursor-not-allowed'
                      : 'text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.25] cursor-pointer'
                  }`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Next Landmark"
                  disabled={isLastPin}
                  onClick={() => advanceActivePin(1)}
                  className={`w-6 h-6 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] flex items-center justify-center transition-colors ${
                    isLastPin
                      ? 'text-slate-400 dark:text-slate-600 opacity-45 cursor-not-allowed'
                      : 'text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.25] cursor-pointer'
                  }`}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTool('sketch');
                    onShowGestureToast('Ready to Morph');
                  }}
                  className={`h-6 px-2 rounded-md bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                    isLastPin ? 'ring-2 ring-emerald-400/70' : ''
                  }`}
                >
                  Morph →
                </button>
              </div>
            </div>

            <div
              ref={pinStripRef}
              data-testid="plot-points-strip"
              onWheel={(e) => {
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && pinStripRef.current) {
                  pinStripRef.current.scrollLeft += e.deltaY;
                }
              }}
              className="w-full sm:w-auto sm:flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth py-0.5 px-0.5"
            >
              {PROFILE_PIN_DEFS.map((def, idx) => {
                const isSel = def.id === activePinId;
                const isPlotted = Boolean(pins[def.id]);
                return (
                  <React.Fragment key={def.id}>
                    {idx === SILHOUETTE_PIN_DEFS.length && (
                      <div
                        className="w-px h-3.5 bg-slate-300 dark:bg-white/[0.16] mx-0.5 shrink-0"
                        title="Reference Anchors"
                      />
                    )}
                    <button
                      ref={(el) => {
                        pinChipRefs.current[def.id] = el;
                      }}
                      data-testid={`pin-chip-${def.id}`}
                      type="button"
                      onClick={() => setActivePinId(def.id)}
                      className={`h-6 px-2 rounded-md font-mono text-[11px] font-semibold border whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 border-sky-500 dark:border-sky-300 shadow-xs'
                          : isPlotted
                          ? 'bg-emerald-50 dark:bg-slate-950 text-emerald-900 dark:text-slate-200 border-emerald-400/60 dark:border-emerald-400/35 hover:border-emerald-500'
                          : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-white/[0.08] hover:border-slate-400 dark:hover:border-white/[0.22]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSel
                            ? 'bg-white dark:bg-slate-950'
                            : isPlotted
                            ? 'bg-emerald-500 dark:bg-emerald-400'
                            : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                      />
                      {def.short}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>

            <div className="hidden sm:flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Previous Landmark"
                disabled={isFirstPin}
                onClick={() => advanceActivePin(-1)}
                className={`w-6 h-6 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] flex items-center justify-center transition-colors ${
                  isFirstPin
                    ? 'text-slate-400 dark:text-slate-600 opacity-45 cursor-not-allowed'
                    : 'text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.25] cursor-pointer'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Next Landmark"
                disabled={isLastPin}
                onClick={() => advanceActivePin(1)}
                className={`w-6 h-6 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] flex items-center justify-center transition-colors ${
                  isLastPin
                    ? 'text-slate-400 dark:text-slate-600 opacity-45 cursor-not-allowed'
                    : 'text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.25] cursor-pointer'
                }`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setTool('sketch');
                  onShowGestureToast('Ready to Morph');
                }}
                className={`h-6 px-2.5 rounded-md bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 text-[11px] font-semibold whitespace-nowrap transition-shadow cursor-pointer ${
                  isLastPin ? 'ring-2 ring-emerald-400/70' : ''
                }`}
              >
                Morph →
              </button>
            </div>
          </div>
        );
      })()
    ) : undefined;

  const stageTelemetry = (
    <>
      <span>
        U-Lip{' '}
        <strong className="text-slate-900 dark:text-slate-100">
          {uLipELine !== null ? `${uLipELine.toFixed(1)}mm` : '—'}
        </strong>
      </span>
      <span aria-hidden="true">·</span>
      <span>
        L-Lip{' '}
        <strong className="text-slate-900 dark:text-slate-100">
          {lLipELine !== null ? `${lLipELine.toFixed(1)}mm` : '—'}
        </strong>
      </span>
      <span aria-hidden="true">·</span>
      <span>
        NLA{' '}
        <strong className="text-slate-900 dark:text-slate-100">
          {nasolabialAngle !== null ? `${nasolabialAngle.toFixed(0)}°` : '—'}
        </strong>
      </span>
    </>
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
        onChange={handlePhotoUploadChange}
      />

      {isDragOver && (
        <div className="absolute inset-3 z-50 rounded-2xl border-2 border-dashed border-sky-500 dark:border-sky-400 bg-white/92 dark:bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Upload className="w-8 h-8 text-sky-600 dark:text-sky-400" />
          <span className="text-sm font-semibold text-sky-900 dark:text-sky-200">
            Drop Lateral Profile Photo to Load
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
        onSelectTool={(id) =>
          setTool(
            id as 'trace_base' | 'plot_points' | 'sketch' | 'drag' | 'pan'
          )
        }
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
        guidedSteps={profileGuided.steps}
        nextStepHelper={profileGuided.nextStepHelper}
        onSelectGuidedStep={handleSelectProfileGuidedStep}
        shortcutsHelp={PROFILE_SHORTCUTS}
        onExportGif={onExportGif}
        exportingGifPct={exportingGifPct}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          data-testid="profile-canvas"
          onWheel={handleWheel}
          onContextMenu={handleContextMenu}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => setHoverWorldPt(null)}
          className={`aspect-[900/660] max-w-full max-h-full w-auto h-auto rounded-xl border border-slate-300/80 dark:border-white/[0.08] bg-[#060911] shadow-md dark:shadow-[0_20px_60px_rgba(0,0,0,0.75)] touch-none ${
            tool === 'pan' || spacePanActive ? 'cursor-grab' : 'cursor-crosshair'
          }`}
        />
        {!patientMode && !sourceCanvas && (
          <ClinicalEmptyCanvasOverlay
            testId="profile-empty-dropzone"
            accent="emerald"
            title="Upload Lateral Profile Photo"
            subtitle="Load a patient side-profile photo to trace the silhouette and simulate lip, chin, growth, or surgical changes. Shared with Ceph & Photo."
            buttonLabel="Upload Profile Photo"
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
