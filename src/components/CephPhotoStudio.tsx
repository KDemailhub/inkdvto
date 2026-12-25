import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Ruler,
  Layers,
  Hand,
  Upload,
  FileText,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Wand2,
  Camera,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Check,
  FileJson,
  FlipHorizontal,
  Sparkles,
  ChevronDown,
  ChevronUp,
  X,
  AlertTriangle,
  SplitSquareHorizontal,
} from 'lucide-react';
import { ClinicalTooltip } from './ClinicalTooltip';
import { ClinicalEmptyCanvasOverlay } from './ClinicalEmptyCanvasOverlay';
import { Point2D } from '../utils/orthoMath';
import { CANVAS_W, CANVAS_H } from '../utils/demoCaseGenerator';
import {
  computeWarpedProfileCanvas,
  createProfileWarpScratchBuffer,
  ProfileWarpScratchBuffer,
} from '../utils/canvasEngines';
import {
  VtoSpringState,
  createVtoSpringState,
  isVtoSpringAtTarget,
  stepVtoSpringState,
  toAnimatedVtoPlan,
} from '../utils/vtoSpringPhysics';
import {
  CEPH_LANDMARKS,
  CEPH_SECTIONS,
  PHOTO_SECTION,
  NORM_PACKS,
  PHOTO_ALIGN_CANDIDATE_IDS,
  CephLandmarkDef,
  CephLandmarkGroup,
  CephWorkspaceState,
  CephCanvasViewMode,
  CephVtoPlanData,
  NormPackId,
  PhotoOverlayTransform,
  DEFAULT_PHOTO_TRANSFORM,
  DEFAULT_CEPH_VTO_PLAN,
  computeCephMeasurements,
  computePhotoMeasurements,
  computeMmPerPx,
  evaluateMeasurement,
  generateClinicalSummary,
  autoRegisterPhotoToCeph,
  applyPhotoOverlayTransform,
  invertPhotoOverlayTransform,
  detectLandmarkAnomalies,
} from '../utils/cephMath';
import {
  CephVtoPreset,
  CephVtoResult,
  ProfileMorphBridgePayload,
  buildCephPhotoWarpInputs,
  clampVtoCalloutBox,
  computeCephVto,
  interpolateCephVtoPlan,
  isVtoPlanNonZero,
} from '../utils/cephVto';
import {
  CephPatientMeta,
  CephReportExportOptions,
  CephReportVisualPlates,
  CephScenarioExportEntry,
  CephScenarioSimPlate,
  describeVtoMovements,
  resolveChosenExportScenarios,
  serializeCephCaseJson,
  parseCephCaseJson,
} from '../utils/cephReportExporter';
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
import { StudioNavMode } from '../utils/hudLayout';
import { DrawerSectionItem, RailActionItem, RailToolItem } from './TabletChrome';
import { StudioShell, ScenarioSummary } from './StudioShell';
import { CephReportModal } from './CephReportModal';
import { CephVtoCompareModal } from './CephVtoCompareModal';
import { CephVtoMiniBar, VtoMiniBarTab } from './CephVtoMiniBar';
import { StepperSlider } from './StepperSlider';
import { resolveCephGuidedSteps } from '../utils/uiPreferences';
import {
  computeLandmarkHitRadiusWorld,
  computeLandmarkMarkerMetrics,
  hasExceededLandmarkDragDeadzone,
} from '../utils/cephPlottingPolicy';

type CephTool = 'place' | 'calibrate' | 'align' | 'pan';

const GROUP_COLORS: Record<CephLandmarkGroup, string> = {
  calib: '#fbbf24',
  skeletal: '#38bdf8',
  dental: '#22d3ee',
  soft: '#34d399',
  photo: '#f472b6',
};

const GROUP_LABELS: Record<CephLandmarkGroup, string> = {
  calib: 'Calibration',
  skeletal: 'Skeletal',
  dental: 'Dental',
  soft: 'Soft Tissue',
  photo: 'Photographic',
};

const CEPH_SHORTCUTS = [
  { keys: 'L / C / A', desc: 'Plot & Drag Landmarks · Scale Ruler · Align Overlay' },
  { keys: '[ / ]', desc: 'Previous / Next landmark in sequence' },
  { keys: 'Arrow Keys', desc: 'Micro-nudge selected landmark (1 px)' },
  { keys: 'Hold B', desc: 'Instant peek at bare unannotated radiograph' },
  { keys: 'S', desc: 'Toggle Before / Traced split curtain' },
  { keys: '0 / Double-Tap', desc: 'Fit canvas to 100%' },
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

function drawExtendedLine(
  ctx: CanvasRenderingContext2D,
  a: Point2D,
  b: Point2D,
  extendPx = 28
) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return;
  const ux = dx / d;
  const uy = dy / d;
  ctx.beginPath();
  ctx.moveTo(a.x - ux * extendPx, a.y - uy * extendPx);
  ctx.lineTo(b.x + ux * extendPx, b.y + uy * extendPx);
  ctx.stroke();
}

function drawSmoothProfileCurve(
  ctx: CanvasRenderingContext2D,
  pts: Point2D[]
) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
  } else {
    for (let i = 1; i < pts.length - 1; i++) {
      const xc = (pts[i].x + pts[i + 1].x) / 2;
      const yc = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }
  ctx.stroke();
}

function drawAngleBadge(
  ctx: CanvasRenderingContext2D,
  vertex: Point2D,
  p1: Point2D,
  p2: Point2D,
  label: string,
  color: string,
  radius = 34
) {
  const a1 = Math.atan2(p1.y - vertex.y, p1.x - vertex.x);
  const a2 = Math.atan2(p2.y - vertex.y, p2.x - vertex.x);
  let diff = a2 - a1;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(vertex.x, vertex.y, radius, a1, a1 + diff, diff < 0);
  ctx.stroke();

  const mid = a1 + diff / 2;
  const lx = vertex.x + Math.cos(mid) * (radius + 14);
  const ly = vertex.y + Math.sin(mid) * (radius + 14);

  ctx.font = '600 10.5px "JetBrains Mono", monospace';
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(5, 8, 15, 0.82)';
  ctx.beginPath();
  ctx.roundRect(lx - tw / 2 - 4, ly - 8, tw + 8, 16, 4);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, lx, ly);
  ctx.restore();
}

export interface CephPhotoStudioProps {
  formFactor: DeviceFormFactor;
  cephCanvas: HTMLCanvasElement | null;
  photoCanvas: HTMLCanvasElement | null;
  profileStudioCanvas: HTMLCanvasElement | null;
  state: CephWorkspaceState;
  onUpdateState: (next: CephWorkspaceState, recordHistory?: boolean) => void;
  patientMeta: CephPatientMeta;
  onUpdatePatientMeta: (next: CephPatientMeta) => void;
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
  onUploadCeph: (file: File) => void;
  onRemoveCeph?: () => void;
  onUploadPhoto: (file: File) => void;
  onRemovePhoto?: () => void;
  onUseProfileStudioPhoto: () => void;
  onSendVtoToProfileMorph?: (
    bridge: ProfileMorphBridgePayload,
    vtoPlan: CephVtoPlanData
  ) => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  exportFrameRef?: React.MutableRefObject<
    ((targetCanvas: HTMLCanvasElement, progress01: number) => void) | null
  >;
  onExportGif?: () => void;
  exportingGifPct?: number | null;
  activeStudioMode?: StudioNavMode;
  onSelectStudioMode?: (mode: StudioNavMode) => void;
  savedScenariosForExport?: CephScenarioExportEntry[];
}

export const CephPhotoStudio: React.FC<CephPhotoStudioProps> = ({
  formFactor,
  cephCanvas,
  photoCanvas,
  profileStudioCanvas,
  state,
  onUpdateState,
  patientMeta,
  onUpdatePatientMeta,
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
  onUploadCeph,
  onRemoveCeph,
  onUploadPhoto,
  onRemovePhoto,
  onUseProfileStudioPhoto,
  onSendVtoToProfileMorph,
  canvasRef,
  exportFrameRef,
  onExportGif,
  exportingGifPct = null,
  activeStudioMode,
  onSelectStudioMode,
  savedScenariosForExport = [],
}) => {
  const [activeTool, setActiveTool] = useState<CephTool>('place');
  const [activeSectionId, setActiveSectionId] = useState<string | null>('points');
  const [openSectionRequest, setOpenSectionRequest] = useState<{
    sectionId: string;
    nonce: number;
  } | null>(null);
  const requestOpenDrawerSection = useCallback((sectionId: string) => {
    setActiveSectionId(sectionId);
    setOpenSectionRequest((prev) => ({
      sectionId,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);
  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string>('S');
  const [autoAdvance, setAutoAdvance] = useState<boolean>(true);
  const [reportOpen, setReportOpen] = useState<boolean>(false);
  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [peekingBefore, setPeekingBefore] = useState<boolean>(false);
  const [splitActive, setSplitActive] = useState<boolean>(false);
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [loupePoint, setLoupePoint] = useState<Point2D | null>(null);
  const [vtoDeckOpen, setVtoDeckOpen] = useState<boolean>(false);
  const [vtoDeckTab, setVtoDeckTab] = useState<VtoMiniBarTab>('dental');
  const [overlayFineTuneExpanded, setOverlayFineTuneExpanded] = useState<boolean>(false);
  const [patientPopover, setPatientPopover] = useState<'none' | 'layers'>('none');

  useEffect(() => {
    if (!patientMode) {
      setPatientPopover('none');
    } else {
      setVtoDeckOpen(false);
    }
  }, [patientMode]);

  const handleSelectDrawerSection = useCallback((id: string | null) => {
    if (id !== null) {
      setVtoDeckOpen(false);
    }
    setActiveSectionId(id);
  }, []);

  const handleToggleVtoDeck = useCallback(() => {
    setVtoDeckOpen((prev) => {
      const next = !prev;
      if (next) {
        setActiveSectionId(null);
      }
      return next;
    });
  }, []);

  const cephOpacity = state.cephOpacity ?? 1;
  const tracingOpacity = state.tracingOpacity ?? 1;
  const showTracings = state.showTracings ?? true;
  const showLandmarks = state.showLandmarks ?? true;

  const cephUploadRef = useRef<HTMLInputElement | null>(null);
  const photoUploadRef = useRef<HTMLInputElement | null>(null);
  const jsonImportRef = useRef<HTMLInputElement | null>(null);
  const lmStripRef = useRef<HTMLDivElement | null>(null);
  const lmChipRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const stateRef = useRef(state);
  stateRef.current = state;

  // Pointer & multitouch refs
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
    pan: { x: number; y: number };
    midX: number;
    midY: number;
  } | null>(null);
  const multiTouchTapRef = useRef<{
    maxFingers: number;
    moved: boolean;
    startTime: number;
  } | null>(null);
  const lastTapRef = useRef<TapRecord | null>(null);
  const dragRef = useRef<
    | {
        kind: 'landmark';
        id: string;
        isPhotoOnly: boolean;
        isExistingGrab: boolean;
        startClientX: number;
        startClientY: number;
        pointerType: string;
        movedBeyondDeadzone: boolean;
      }
    | { kind: 'pan'; startClientX: number; startClientY: number; startPan: { x: number; y: number } }
    | { kind: 'align'; startWorld: Point2D; startTx: number; startTy: number }
    | null
  >(null);

  const isPhotoEditingSpace = state.viewMode === 'photo';

  // Visible landmark list adapts cleanly to Quick vs Deep and View Mode
  // In Photo mode, prioritize the 4 Registration Anchors (Pn, Pog', G, Sn) first!
  const activeLandmarksList = useMemo<CephLandmarkDef[]>(() => {
    if (state.viewMode === 'photo') {
      const anchors: CephLandmarkDef[] = [];
      const softOther: CephLandmarkDef[] = [];
      const photoOnlyList: CephLandmarkDef[] = [];
      const calibList: CephLandmarkDef[] = [];
      const anchorOrder = ['Pn', "Pog'", 'G', 'Sn'];

      for (const id of anchorOrder) {
        const lm = CEPH_LANDMARKS.find((item) => item.id === id);
        if (lm) anchors.push(lm);
      }
      for (const lm of CEPH_LANDMARKS) {
        if (anchorOrder.includes(lm.id)) continue;
        if (lm.sharedWithPhoto) softOther.push(lm);
        else if (lm.photoOnly) photoOnlyList.push(lm);
        else if (lm.group === 'calib') calibList.push(lm);
      }
      return [...anchors, ...softOther, ...photoOnlyList, ...calibList];
    }

    return CEPH_LANDMARKS.filter((lm) => {
      if (lm.photoOnly) {
        return state.viewMode === 'blend' && state.depthMode === 'deep';
      }
      if (state.depthMode === 'quick') {
        return Boolean(lm.core);
      }
      return true;
    });
  }, [state.depthMode, state.viewMode]);

  // Keep selectedLandmarkId valid when switching between Ceph and Photo space
  useEffect(() => {
    if (
      activeLandmarksList.length > 0 &&
      !activeLandmarksList.some((l) => l.id === selectedLandmarkId)
    ) {
      setSelectedLandmarkId(activeLandmarksList[0].id);
    }
  }, [activeLandmarksList, selectedLandmarkId]);

  // Smoothly keep the active landmark chip visible in the horizontal guided strip
  useEffect(() => {
    const el = lmChipRefs.current[selectedLandmarkId];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [selectedLandmarkId, state.viewMode]);

  const selectedLandmarkDef = useMemo(
    () =>
      activeLandmarksList.find((l) => l.id === selectedLandmarkId) ||
      CEPH_LANDMARKS.find((l) => l.id === selectedLandmarkId) ||
      activeLandmarksList[0] ||
      CEPH_LANDMARKS[0],
    [selectedLandmarkId, activeLandmarksList]
  );

  // Live measurements (strictly separated Ceph Space vs Photo Space)
  const cephResult = useMemo(
    () => computeCephMeasurements(state.landmarks, state.calibrationMm),
    [state.landmarks, state.calibrationMm]
  );
  const cephResultRef = useRef(cephResult);
  cephResultRef.current = cephResult;

  // Local high-speed scrub buffer so dragging any VTO slider tracks 1:1 at 60fps
  // without re-rendering App.tsx on every pixel; commits once on release.
  const [scrubVtoPlan, setScrubVtoPlan] = useState<CephVtoPlanData | null>(null);
  const scrubVtoPlanRef = useRef<CephVtoPlanData | null>(null);
  const vtoScrubRafRef = useRef<number | null>(null);

  useEffect(() => {
    if (vtoScrubRafRef.current !== null) {
      window.cancelAnimationFrame(vtoScrubRafRef.current);
      vtoScrubRafRef.current = null;
    }
    scrubVtoPlanRef.current = null;
    setScrubVtoPlan(null);
  }, [activeScenarioId]);

  const propVtoPlan = useMemo<CephVtoPlanData>(
    () => ({ ...DEFAULT_CEPH_VTO_PLAN, ...(state.vto || {}) }),
    [state.vto]
  );

  const vtoPlan = scrubVtoPlan ?? propVtoPlan;

  // Target VTO evaluation for instant numeric T1 -> T2 clinical table feedback
  const vtoResult = useMemo(
    () => computeCephVto(state.landmarks, state.calibrationMm, vtoPlan, state.normPack),
    [state.landmarks, state.calibrationMm, vtoPlan, state.normPack]
  );

  // Live anatomically-gated facial profile photograph source + smooth spring physics refs
  const activePhotoSource = photoCanvas || profileStudioCanvas;
  const vtoPlanRef = useRef<CephVtoPlanData>(vtoPlan);
  vtoPlanRef.current = vtoPlan;
  const activePhotoSourceRef = useRef<HTMLCanvasElement | null>(activePhotoSource);
  activePhotoSourceRef.current = activePhotoSource;

  const vtoSpringRef = useRef<VtoSpringState>(createVtoSpringState(vtoPlan));
  const warpScratchRef = useRef<ProfileWarpScratchBuffer>(
    createProfileWarpScratchBuffer()
  );
  const vtoSpringRafRef = useRef<number | null>(null);
  const vtoSpringLastTsRef = useRef<number | null>(null);

  // Cached spring-frame outputs so pan/zoom/split/slider commits cost 0ms duplicate warp time
  const springRenderCacheRef = useRef<{
    key: string;
    animVto: CephVtoResult;
    animPhoto: HTMLCanvasElement | null;
  } | null>(null);

  const buildSpringGeomKey = useCallback(
    (
      sv: VtoSpringState['values'],
      targetPlan: CephVtoPlanData,
      curState: CephWorkspaceState,
      photoSrc: HTMLCanvasElement | null
    ): string => {
      const lmSig = Object.entries(curState.landmarks)
        .map(([k, p]) => `${k}:${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(';');
      return `${photoSrc ? '1' : '0'}|${curState.calibrationMm ?? ''}|${curState.normPack}|${
        curState.photoTransform.tx.toFixed(1)
      },${curState.photoTransform.ty.toFixed(1)},${curState.photoTransform.scale.toFixed(3)},${
        curState.photoTransform.rotRad.toFixed(3)
      },${curState.photoTransform.flipX ? 1 : 0}|${lmSig}|${sv.u1ApMm.toFixed(3)},${sv.u1VertMm.toFixed(
        3
      )},${sv.u1TorqueDeg.toFixed(3)},${sv.l1ApMm.toFixed(3)},${sv.l1VertMm.toFixed(
        3
      )},${sv.l1TorqueDeg.toFixed(
        3
      )},${sv.mandAutorotDeg.toFixed(3)},${sv.lefortApMm.toFixed(3)},${sv.lefortVertMm.toFixed(
        3
      )},${sv.bssoApMm.toFixed(3)},${sv.bssoVertMm.toFixed(3)},${sv.genioApMm.toFixed(
        3
      )},${sv.genioVertMm.toFixed(3)},${sv.growthYears.toFixed(3)}|${
        targetPlan.growthPattern || 'neutral'
      }|${targetPlan.growthVelocity || 'female'}|${targetPlan.enabled ? 1 : 0}`;
    },
    []
  );

  const computeAnimatedVtoFrame = useCallback(
    (
      springState: VtoSpringState,
      targetPlan: CephVtoPlanData,
      curState: CephWorkspaceState,
      photoSrc: HTMLCanvasElement | null
    ): { animVto: CephVtoResult; animPhoto: HTMLCanvasElement | null } => {
      const animPlan = toAnimatedVtoPlan(springState, targetPlan);
      const animVto = computeCephVto(
        curState.landmarks,
        curState.calibrationMm,
        animPlan,
        curState.normPack,
        {
          skipMetrics: true,
          lipStrainHint: cephResultRef.current?.values.ULstrain ?? null,
        }
      );

      let animPhoto: HTMLCanvasElement | null = photoSrc;
      if (photoSrc && animVto.active) {
        const warp = buildCephPhotoWarpInputs({
          cephLandmarks: curState.landmarks,
          photoLandmarks: curState.photoLandmarks,
          photoTransform: curState.photoTransform,
          vtoResult: animVto,
          vtoPlan: animPlan,
          canvasW: CANVAS_W,
        });
        if (warp.hasMovement) {
          animPhoto = computeWarpedProfileCanvas(
            photoSrc,
            warp.pairs,
            CANVAS_W,
            CANVAS_H,
            warp.facingRight,
            warp.craniumAnchor,
            undefined,
            warp.interiorAnchors,
            warp.envelope,
            warpScratchRef.current
          );
        }
      }
      return { animVto, animPhoto };
    },
    []
  );

  // Registration status between Ceph Space & Photo Space
  const alignStatus = useMemo(() => {
    const cephAnchors = PHOTO_ALIGN_CANDIDATE_IDS.filter((id) =>
      Boolean(state.landmarks[id])
    );
    const photoAnchors = PHOTO_ALIGN_CANDIDATE_IDS.filter((id) =>
      Boolean(state.photoLandmarks[id])
    );
    const matchedIds = PHOTO_ALIGN_CANDIDATE_IDS.filter((id) =>
      Boolean(state.landmarks[id] && state.photoLandmarks[id])
    );
    let rmsPx: number | null = null;
    if (matchedIds.length >= 2) {
      let sumSq = 0;
      for (const id of matchedIds) {
        const mapped = applyPhotoOverlayTransform(
          state.photoLandmarks[id],
          state.photoTransform,
          CANVAS_W
        );
        const c = state.landmarks[id];
        const err = Math.hypot(mapped.x - c.x, mapped.y - c.y);
        sumSq += err * err;
      }
      rmsPx = Math.sqrt(sumSq / matchedIds.length);
    }
    const rmsMm =
      rmsPx !== null && cephResult.mmPerPx !== null
        ? rmsPx * cephResult.mmPerPx
        : null;
    return {
      cephAnchors,
      photoAnchors,
      matchedIds,
      rmsPx,
      rmsMm,
      isWellAligned: rmsPx !== null && rmsPx < 10,
    };
  }, [state.landmarks, state.photoLandmarks, state.photoTransform, cephResult.mmPerPx]);

  const photoResult = useMemo(
    () =>
      computePhotoMeasurements(
        state.landmarks,
        state.photoLandmarks,
        state.calibrationMm,
        {
          photoCalibrationMm: state.photoCalibrationMm,
          photoTransform: state.photoTransform,
          isPhotoRegistered: alignStatus.matchedIds.length >= 2,
        }
      ),
    [
      state.landmarks,
      state.photoLandmarks,
      state.calibrationMm,
      state.photoCalibrationMm,
      state.photoTransform,
      alignStatus.matchedIds.length,
    ]
  );

  const landmarkAnomalies = useMemo(
    () => detectLandmarkAnomalies(state.landmarks),
    [state.landmarks]
  );

  const summaryLines = useMemo(
    () =>
      generateClinicalSummary(
        cephResult.values,
        photoResult.values,
        state.normPack,
        cephResult.calibrated
      ),
    [cephResult.values, photoResult.values, state.normPack, cephResult.calibrated]
  );

  const mmPerPx = useMemo(
    () =>
      isPhotoEditingSpace
        ? photoResult.mmPerPx
        : computeMmPerPx(state.landmarks, state.calibrationMm),
    [isPhotoEditingSpace, photoResult.mmPerPx, state.landmarks, state.calibrationMm]
  );

  // Strict Space-Aware Landmark Getters & Setters:
  // - In `photo` view, ALL landmarks read/write `state.photoLandmarks` ONLY (never mutate Ceph!).
  // - In `ceph`/`blend` view, `photoOnly` landmarks read/write `state.photoLandmarks` (projected in `blend`),
  //   while cephalometric landmarks read/write `state.landmarks`.
  const getPoint = useCallback(
    (id: string, st: CephWorkspaceState = state): Point2D | undefined => {
      const def = CEPH_LANDMARKS.find((l) => l.id === id);
      if (st.viewMode === 'photo' || def?.photoOnly) {
        return st.photoLandmarks[id];
      }
      return st.landmarks[id];
    },
    [state]
  );

  const getCanvasPoint = useCallback(
    (id: string, st: CephWorkspaceState = state): Point2D | undefined => {
      const def = CEPH_LANDMARKS.find((l) => l.id === id);
      if (st.viewMode === 'photo') {
        return st.photoLandmarks[id];
      }
      if (def?.photoOnly) {
        const raw = st.photoLandmarks[id];
        if (!raw) return undefined;
        return st.viewMode === 'blend'
          ? applyPhotoOverlayTransform(raw, st.photoTransform, CANVAS_W)
          : raw;
      }
      return st.landmarks[id];
    },
    [state]
  );

  const setPoint = useCallback(
    (id: string, worldPt: Point2D, recordHistory = true) => {
      const cur = stateRef.current;
      const def = CEPH_LANDMARKS.find((l) => l.id === id);

      if (cur.viewMode === 'photo') {
        const prevMatched = PHOTO_ALIGN_CANDIDATE_IDS.filter((k) =>
          Boolean(cur.landmarks[k] && cur.photoLandmarks[k])
        ).length;
        const nextPhotoLandmarks = { ...cur.photoLandmarks, [id]: worldPt };
        const nextMatched = PHOTO_ALIGN_CANDIDATE_IDS.filter((k) =>
          Boolean(cur.landmarks[k] && nextPhotoLandmarks[k])
        ).length;
        onUpdateState(
          {
            ...cur,
            photoLandmarks: nextPhotoLandmarks,
          },
          recordHistory
        );
        if (recordHistory && prevMatched < 2 && nextMatched >= 2) {
          onShowGestureToast('2 alignment anchors ready — click "Align to Ceph →"');
        }
        return;
      }

      if (def?.photoOnly) {
        const photoPt =
          cur.viewMode === 'blend'
            ? invertPhotoOverlayTransform(worldPt, cur.photoTransform, CANVAS_W)
            : worldPt;
        onUpdateState(
          {
            ...cur,
            photoLandmarks: { ...cur.photoLandmarks, [id]: photoPt },
          },
          recordHistory
        );
        return;
      }

      onUpdateState(
        {
          ...cur,
          landmarks: { ...cur.landmarks, [id]: worldPt },
        },
        recordHistory
      );
    },
    [onUpdateState, onShowGestureToast]
  );

  const clearPoint = useCallback(
    (id: string) => {
      const cur = stateRef.current;
      const def = CEPH_LANDMARKS.find((l) => l.id === id);
      if (cur.viewMode === 'photo' || def?.photoOnly) {
        const next = { ...cur.photoLandmarks };
        delete next[id];
        onUpdateState({ ...cur, photoLandmarks: next }, true);
      } else {
        const next = { ...cur.landmarks };
        delete next[id];
        onUpdateState({ ...cur, landmarks: next }, true);
      }
    },
    [onUpdateState]
  );

  const updateVtoPlan = useCallback(
    (patch: Partial<CephVtoPlanData>, recordHistory = false) => {
      if (vtoScrubRafRef.current !== null) {
        window.cancelAnimationFrame(vtoScrubRafRef.current);
        vtoScrubRafRef.current = null;
      }
      scrubVtoPlanRef.current = null;
      setScrubVtoPlan(null);

      const cur = stateRef.current;
      const nextVto: CephVtoPlanData = {
        ...DEFAULT_CEPH_VTO_PLAN,
        ...(cur.vto || {}),
        ...patch,
      };
      const hasAnyMovement = isVtoPlanNonZero(nextVto);

      const hasPhoto = Boolean(photoCanvas || profileStudioCanvas);
      const shouldRevealOverlay =
        hasAnyMovement && hasPhoto && (cur.viewMode === 'ceph' || cur.tracingOnly);

      onUpdateState(
        {
          ...cur,
          vto: nextVto,
          ...(shouldRevealOverlay
            ? {
                viewMode: 'blend' as CephCanvasViewMode,
                tracingOnly: false,
                photoTransform: {
                  ...cur.photoTransform,
                  opacity:
                    cur.photoTransform.opacity < 0.4
                      ? 0.65
                      : cur.photoTransform.opacity,
                },
              }
            : {}),
        },
        recordHistory
      );
    },
    [onUpdateState, photoCanvas, profileStudioCanvas]
  );

  const handleApplyVtoPreset = useCallback(
    (preset: CephVtoPreset) => {
      if (vtoScrubRafRef.current !== null) {
        window.cancelAnimationFrame(vtoScrubRafRef.current);
        vtoScrubRafRef.current = null;
      }
      scrubVtoPlanRef.current = null;
      setScrubVtoPlan(null);

      const cur = stateRef.current;
      const hasPhoto = Boolean(photoCanvas || profileStudioCanvas);
      // Every 1-click preset starts cleanly from neutral baseline so stale sliders
      // from another tab never silently combine with the chosen movement.
      const mergedVto: CephVtoPlanData = {
        ...DEFAULT_CEPH_VTO_PLAN,
        ...preset.plan,
        enabled: true,
      };
      onUpdateState(
        {
          ...cur,
          viewMode: hasPhoto ? 'blend' : cur.viewMode,
          tracingOnly: false,
          photoTransform: hasPhoto
            ? {
                ...cur.photoTransform,
                opacity:
                  cur.photoTransform.opacity < 0.4
                    ? 0.65
                    : cur.photoTransform.opacity,
              }
            : cur.photoTransform,
          vto: mergedVto,
        },
        true
      );
      onShowGestureToast(`Applied VTO: ${preset.label}`);
    },
    [onUpdateState, photoCanvas, profileStudioCanvas, onShowGestureToast]
  );

  const handleShowFaceOverlayForVto = useCallback(() => {
    const cur = stateRef.current;
    onUpdateState(
      {
        ...cur,
        viewMode: 'blend',
        tracingOnly: false,
        photoTransform: {
          ...cur.photoTransform,
          opacity: Math.max(0.65, cur.photoTransform.opacity),
        },
      },
      false
    );
  }, [onUpdateState]);

  const stepLandmark = useCallback(
    (delta: -1 | 1) => {
      if (activeLandmarksList.length === 0) return;
      const idx = activeLandmarksList.findIndex((l) => l.id === selectedLandmarkId);
      const curr = idx >= 0 ? idx : 0;
      const next =
        (curr + delta + activeLandmarksList.length) % activeLandmarksList.length;
      setSelectedLandmarkId(activeLandmarksList[next].id);
    },
    [activeLandmarksList, selectedLandmarkId]
  );

  const jumpToNextUnplaced = useCallback(() => {
    const missing = activeLandmarksList.find((lm) => !getPoint(lm.id, stateRef.current));
    if (!missing) {
      onShowGestureToast(
        stateRef.current.viewMode === 'photo'
          ? 'All photo landmarks placed'
          : 'All landmarks in this tier are placed'
      );
      return;
    }
    setSelectedLandmarkId(missing.id);
    setActiveTool('place');
    onShowGestureToast(`Next: ${missing.abbr} (${missing.name})`);
  }, [activeLandmarksList, getPoint, onShowGestureToast]);

  const nudgeSelectedLandmark = useCallback(
    (dx: number, dy: number) => {
      const pt = getCanvasPoint(selectedLandmarkId, stateRef.current);
      if (!pt) return;
      setPoint(
        selectedLandmarkId,
        {
          x: Math.max(0, Math.min(CANVAS_W, pt.x + dx)),
          y: Math.max(0, Math.min(CANVAS_H, pt.y + dy)),
        },
        true
      );
    },
    [getCanvasPoint, selectedLandmarkId, setPoint]
  );

  const startGuidedPhotoAnchorFlow = useCallback(() => {
    const st = stateRef.current;
    const priorityAnchors = ['Pn', "Pog'", 'G', 'Sn'];
    const cephAvailable = priorityAnchors.filter((id) => Boolean(st.landmarks[id]));
    if (cephAvailable.length < 2) {
      const firstMissingCeph =
        priorityAnchors.find((id) => !st.landmarks[id]) || 'Pn';
      onUpdateState({ ...st, viewMode: 'ceph' }, false);
      setSelectedLandmarkId(firstMissingCeph);
      setActiveTool('place');
      onShowGestureToast(
        `Place ${firstMissingCeph} (and Pog' or G) on Step 1 Ceph first, then plot matching anchors on Photo`
      );
      return;
    }

    const firstMissingPhoto =
      cephAvailable.find((id) => !st.photoLandmarks[id]) || cephAvailable[0];
    onUpdateState({ ...st, viewMode: 'photo' }, false);
    setSelectedLandmarkId(firstMissingPhoto);
    setActiveTool('place');
    setAutoAdvance(true);
    onShowGestureToast(
      `Step 2 Photo: Tap ${firstMissingPhoto} & ${cephAvailable.find((id) => id !== firstMissingPhoto) || "Pog'"}, then click Align to Ceph`
    );
  }, [onUpdateState, onShowGestureToast]);

  const handleAutoAlignPhoto = useCallback(() => {
    const st = stateRef.current;
    const reg = autoRegisterPhotoToCeph(st.landmarks, st.photoLandmarks, {
      opacity: st.photoTransform.opacity,
      canvasW: CANVAS_W,
    });
    if (!reg) {
      startGuidedPhotoAnchorFlow();
      return;
    }
    const cMm = computeMmPerPx(st.landmarks, st.calibrationMm);
    const rmsText = cMm
      ? `${(reg.rmsPx * cMm).toFixed(1)} mm`
      : `${reg.rmsPx.toFixed(1)} px`;
    onUpdateState(
      {
        ...st,
        viewMode: 'blend',
        photoTransform: reg.transform,
      },
      true
    );
    setActiveTool('align');
    onShowGestureToast(
      reg.warning
        ? reg.warning
        : `Aligned on ${reg.matchedCount} pts${reg.autoFlipped ? ' (Flipped H)' : ''} · RMS ${rmsText}`
    );
  }, [onUpdateState, onShowGestureToast, startGuidedPhotoAnchorFlow]);

  const selectStepMode = useCallback(
    (nextMode: CephCanvasViewMode) => {
      const st = stateRef.current;
      if (nextMode === 'ceph') {
        setActiveTool('place');
        onUpdateState({ ...st, viewMode: 'ceph' }, false);
        const firstMissing = CEPH_LANDMARKS.find(
          (l) => !l.photoOnly && (st.depthMode === 'deep' || l.core) && !st.landmarks[l.id]
        );
        if (firstMissing) setSelectedLandmarkId(firstMissing.id);
        return;
      }

      if (nextMode === 'photo') {
        setActiveTool('place');
        onUpdateState({ ...st, viewMode: 'photo' }, false);
        const alignPriority = ['Pn', "Pog'", 'G', 'Sn'];
        const nextAnchor =
          alignPriority.find((id) => !st.photoLandmarks[id]) || 'Pn';
        setSelectedLandmarkId(nextAnchor);
        return;
      }

      // Step 3: Overlay ('blend') — auto-register seamlessly if photo hasn't been aligned yet & >= 2 anchors match
      const isIdentityTransform =
        Math.abs(st.photoTransform.tx) < 0.5 &&
        Math.abs(st.photoTransform.ty) < 0.5 &&
        Math.abs(st.photoTransform.scale - 1) < 0.005 &&
        Math.abs(st.photoTransform.rotRad) < 0.005 &&
        !st.photoTransform.flipX;
      if (isIdentityTransform) {
        const reg = autoRegisterPhotoToCeph(st.landmarks, st.photoLandmarks, {
          opacity: st.photoTransform.opacity,
          canvasW: CANVAS_W,
        });
        if (reg) {
          onUpdateState(
            {
              ...st,
              viewMode: 'blend',
              photoTransform: reg.transform,
            },
            true
          );
          setActiveTool('align');
          const cMm = computeMmPerPx(st.landmarks, st.calibrationMm);
          const rmsText = cMm
            ? `${(reg.rmsPx * cMm).toFixed(1)} mm`
            : `${reg.rmsPx.toFixed(1)} px`;
          onShowGestureToast(
            reg.warning
              ? reg.warning
              : `Auto-aligned on ${reg.matchedCount} pts${reg.autoFlipped ? ' (Flipped H)' : ''} · RMS ${rmsText}`
          );
          return;
        }
      }
      setActiveTool('align');
      onUpdateState({ ...st, viewMode: 'blend' }, false);
    },
    [onUpdateState, onShowGestureToast]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        reportOpen
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'l' || k === 'v') setActiveTool('place');
      else if (k === 'c') {
        setActiveTool('calibrate');
        setSelectedLandmarkId('Cal1');
      } else if (k === 'a' && stateRef.current.viewMode === 'blend') {
        setActiveTool('align');
      } else if (k === 'b') setPeekingBefore(true);
      else if (k === 's') setSplitActive((v) => !v);
      else if (k === '[') stepLandmark(-1);
      else if (k === ']') stepLandmark(1);
      else if (k === '0') onFitScreen();
      else if (e.key === 'ArrowUp') {
        e.preventDefault();
        nudgeSelectedLandmark(0, -1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        nudgeSelectedLandmark(0, 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        nudgeSelectedLandmark(-1, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nudgeSelectedLandmark(1, 0);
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
  }, [nudgeSelectedLandmark, onFitScreen, reportOpen, stepLandmark]);

  // =========================================================================
  // HIGH-PRECISION CANVAS RENDERER
  // =========================================================================
  const drawClinicalScene = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      opts: {
        showTracing: boolean;
        showHandles: boolean;
        traceAlpha?: number;
        zoomLevel: number;
        panOffset: { x: number; y: number };
        loupe?: Point2D | null;
        useWarpedPhoto?: boolean;
        overridePhotoCanvas?: HTMLCanvasElement | null;
        overrideVtoResult?: CephVtoResult | null;
        overrideViewMode?: CephCanvasViewMode;
        overrideTracingOnly?: boolean;
        overridePhotoOpacity?: number;
        overridePhotoTransform?: PhotoOverlayTransform;
        overrideCephOpacity?: number;
        overrideShowSoftTissue?: boolean;
        forceShowTracing?: boolean;
      }
    ) => {
      const {
        showTracing,
        showHandles,
        traceAlpha = 1,
        zoomLevel,
        panOffset,
        loupe,
        useWarpedPhoto = true,
        overridePhotoCanvas,
        overrideVtoResult,
        overrideViewMode,
        overrideTracingOnly,
        overridePhotoOpacity,
        overridePhotoTransform,
        overrideCephOpacity,
        overrideShowSoftTissue,
        forceShowTracing = false,
      } = opts;
      const effectiveVto = overrideVtoResult ?? vtoResult;
      const effectiveViewMode = overrideViewMode ?? state.viewMode;
      const effectiveTracingOnly = overrideTracingOnly ?? state.tracingOnly;
      const effectivePhotoOpacity =
        overridePhotoOpacity ?? state.photoTransform.opacity;
      const effectiveCephOpacity = overrideCephOpacity ?? cephOpacity;
      const effectiveTraceAlpha = traceAlpha * tracingOpacity;
      const shouldRenderTracing =
        showTracing &&
        (forceShowTracing || overrideTracingOnly ? true : showTracings) &&
        effectiveTraceAlpha > 0.01;

      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.fillStyle = '#05080f';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      ctx.save();
      ctx.translate(CANVAS_W / 2 + panOffset.x, CANVAS_H / 2 + panOffset.y);
      ctx.scale(zoomLevel, zoomLevel);
      ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);

      // 1. Base Radiograph (Ceph or Blend)
      const photoLayerSource =
        overridePhotoCanvas !== undefined
          ? overridePhotoCanvas
          : activePhotoSource;
      const shouldDrawCeph =
        !effectiveTracingOnly &&
        effectiveCephOpacity > 0.01 &&
        (effectiveViewMode === 'ceph' || effectiveViewMode === 'blend');
      const shouldDrawPhoto =
        !effectiveTracingOnly &&
        Boolean(photoLayerSource) &&
        (effectiveViewMode === 'photo' ||
          (effectiveViewMode === 'blend' && effectivePhotoOpacity > 0.01));

      if (shouldDrawCeph && cephCanvas) {
        ctx.save();
        ctx.globalAlpha = effectiveCephOpacity;
        if (state.radiographFilter === 'radiograph_crisp') {
          ctx.filter = 'contrast(1.24) brightness(1.04)';
        } else if (state.radiographFilter === 'inverted_xray') {
          ctx.filter = 'invert(1) contrast(1.12)';
        }
        ctx.drawImage(cephCanvas, 0, 0, CANVAS_W, CANVAS_H);
        ctx.restore();
      } else if (effectiveTracingOnly) {
        // Clean acetate tracing paper dark grid
        ctx.save();
        ctx.fillStyle = '#080e1a';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        for (let gx = 40; gx < CANVAS_W; gx += 40) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, CANVAS_H);
          ctx.stroke();
        }
        for (let gy = 40; gy < CANVAS_H; gy += 40) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(CANVAS_W, gy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Profile Photograph Layer:
      // - In `photo` view, draw at identity (1:1 unwarped Photo Space) so anchor plotting is pixel-exact!
      // - In `blend` view, draw the live VTO-warped (or original Before) photo via the Procrustes transform.
      if (shouldDrawPhoto && photoLayerSource) {
        const t = overridePhotoTransform ?? state.photoTransform;
        ctx.save();
        if (effectiveViewMode === 'photo') {
          ctx.globalAlpha = 1;
          const src = useWarpedPhoto
            ? photoLayerSource
            : activePhotoSource || photoLayerSource;
          ctx.drawImage(src, 0, 0, CANVAS_W, CANVAS_H);
        } else {
          ctx.globalAlpha = effectivePhotoOpacity;
          ctx.translate(t.tx, t.ty);
          ctx.rotate(t.rotRad);
          ctx.scale(t.scale, t.scale);
          if (t.flipX) {
            ctx.translate(CANVAS_W, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(photoLayerSource, 0, 0, CANVAS_W, CANVAS_H);
        }
        ctx.restore();
      }

      // 3. Cephalometric & Photographic Tracing Overlay
      if (shouldRenderTracing) {
        const L = state.landmarks;
        const P = state.photoLandmarks;
        const layers = state.traceLayers;
        const inPhotoMode = effectiveViewMode === 'photo';
        const showCephPlanes = !inPhotoMode;

        ctx.save();
        ctx.globalAlpha = effectiveTraceAlpha;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Calibration bar (Ceph Space in Ceph/Blend, Photo Space in Photo view)
        const calA = inPhotoMode ? P.Cal1 : L.Cal1;
        const calB = inPhotoMode ? P.Cal2 : L.Cal2;
        const activeCalMm = inPhotoMode ? state.photoCalibrationMm ?? null : state.calibrationMm;
        if (calA && calB) {
          ctx.save();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(calA.x, calA.y);
          ctx.lineTo(calB.x, calB.y);
          ctx.stroke();

          // End caps
          const ang = Math.atan2(calB.y - calA.y, calB.x - calA.x) + Math.PI / 2;
          const cap = 7;
          for (const cp of [calA, calB]) {
            ctx.beginPath();
            ctx.moveTo(cp.x - Math.cos(ang) * cap, cp.y - Math.sin(ang) * cap);
            ctx.lineTo(cp.x + Math.cos(ang) * cap, cp.y + Math.sin(ang) * cap);
            ctx.stroke();
          }

          const mx = (calA.x + calB.x) / 2 + 12;
          const my = (calA.y + calB.y) / 2;
          const calText = activeCalMm ? `${activeCalMm} mm` : 'Uncalibrated';
          ctx.font = '600 10.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(calText).width;
          ctx.fillStyle = 'rgba(5, 8, 15, 0.86)';
          ctx.beginPath();
          ctx.roundRect(mx - 4, my - 9, tw + 8, 18, 4);
          ctx.fill();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.fillStyle = '#fbbf24';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(calText, mx, my);
          ctx.restore();
        }

        // Cranial Base (S-N, Po-Or FH)
        if (showCephPlanes && layers.cranialBase) {
          if (L.S && L.N) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            drawExtendedLine(ctx, L.S, L.N, 26);
          }
          if (L.Po && L.Or) {
            ctx.save();
            ctx.strokeStyle = '#60a5fa';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([6, 4]);
            drawExtendedLine(ctx, L.Po, L.Or, 36);
            ctx.restore();
          }
        }

        // Skeletal Sagittal (N-A, N-B, N-Pog)
        if (showCephPlanes && layers.skeletalAp) {
          if (L.N && L.A) {
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(L.N.x, L.N.y);
            ctx.lineTo(L.A.x, L.A.y);
            ctx.stroke();
          }
          if (L.N && L.B) {
            ctx.strokeStyle = '#a78bfa';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(L.N.x, L.N.y);
            ctx.lineTo(L.B.x, L.B.y);
            ctx.stroke();
          }
          if (L.N && L.Pog) {
            ctx.save();
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(L.N.x, L.N.y);
            ctx.lineTo(L.Pog.x, L.Pog.y);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Vertical Planes (Mandibular Go-Me / Go-Gn, Palatal ANS-PNS, Y-Axis S-Gn, Björk S-Ar-Go)
        if (showCephPlanes && layers.verticalPlanes) {
          const mandAnt = L.Me || L.Gn;
          if (L.Go && mandAnt) {
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 2;
            drawExtendedLine(ctx, L.Go, mandAnt, 26);
          }
          if (L.ANS && L.PNS) {
            ctx.save();
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 4]);
            drawExtendedLine(ctx, L.PNS, L.ANS, 18);
            ctx.restore();
          }
          if (L.S && L.Gn) {
            ctx.save();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([3, 4]);
            ctx.beginPath();
            ctx.moveTo(L.S.x, L.S.y);
            ctx.lineTo(L.Gn.x, L.Gn.y);
            ctx.stroke();
            ctx.restore();
          }
          if (L.S && L.Ar && L.Go) {
            ctx.save();
            ctx.strokeStyle = 'rgba(167, 139, 250, 0.5)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(L.S.x, L.S.y);
            ctx.lineTo(L.Ar.x, L.Ar.y);
            ctx.lineTo(L.Go.x, L.Go.y);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Dental Axes (U1, L1, Occlusal Plane)
        if (showCephPlanes && layers.dentalAxes) {
          if (L.U1a && L.U1i) {
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 2.1;
            drawExtendedLine(ctx, L.U1a, L.U1i, 16);
          }
          if (L.L1a && L.L1i) {
            ctx.strokeStyle = '#fb7185';
            ctx.lineWidth = 2.1;
            drawExtendedLine(ctx, L.L1a, L.L1i, 16);
          }
          if (L.OcA && L.OcP) {
            ctx.save();
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([4, 4]);
            drawExtendedLine(ctx, L.OcP, L.OcA, 16);
            ctx.restore();
          }
        }

        // Soft Tissue Profile & Ricketts E-Line (uses Photo Space in Photo view, Ceph Space in Ceph/Blend)
        const softSource = inPhotoMode ? P : L;
        const effectiveShowSoftTissue = overrideShowSoftTissue ?? layers.softTissue;
        if (effectiveShowSoftTissue) {
          const profileKeys = ['G', 'Pn', 'Cm', 'Sn', "A'", 'UL', 'Sto', 'LL', 'Si', "Pog'", "Me'", 'C'];
          const pts = profileKeys.map((k) => softSource[k]).filter((p): p is Point2D => Boolean(p));
          if (pts.length >= 2) {
            ctx.save();
            ctx.strokeStyle =
              effectiveVto.active && showCephPlanes && vtoPlan.showT1Ghost
                ? 'rgba(52, 211, 153, 0.36)'
                : 'rgba(52, 211, 153, 0.72)';
            ctx.lineWidth = 1.5;
            if (effectiveVto.active && showCephPlanes && vtoPlan.showT1Ghost) {
              ctx.setLineDash([4, 4]);
            }
            drawSmoothProfileCurve(ctx, pts);
            ctx.restore();
          }
          if (softSource.Pn && softSource["Pog'"]) {
            ctx.save();
            ctx.strokeStyle = '#f43f5e';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 4]);
            drawExtendedLine(ctx, softSource.Pn, softSource["Pog'"], 18);
            ctx.restore();
          }
        }

        // Arnett True Vertical Line (through Sn, perpendicular to FH or true vertical)
        if (layers.arnettTvl && showCephPlanes && L.Sn) {
          ctx.save();
          ctx.strokeStyle = '#e879f9';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([6, 4]);
          let ux = 0;
          let uy = 1;
          if (L.Po && L.Or) {
            const dx = L.Or.x - L.Po.x;
            const dy = L.Or.y - L.Po.y;
            const d = Math.hypot(dx, dy);
            if (d > 2) {
              ux = -dy / d;
              uy = dx / d;
              if (uy < 0) {
                ux = -ux;
                uy = -uy;
              }
            }
          }
          ctx.beginPath();
          ctx.moveTo(L.Sn.x - ux * 175, L.Sn.y - uy * 175);
          ctx.lineTo(L.Sn.x + ux * 225, L.Sn.y + uy * 225);
          ctx.stroke();

          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillStyle = '#e879f9';
          ctx.fillText('TVL', L.Sn.x - ux * 165 + 6, L.Sn.y - uy * 165);
          ctx.restore();
        }

        // Photographic Horizontal Thirds Guides (Tr, G, Sn, Me')
        if (layers.photoGuides && (state.viewMode !== 'ceph' || state.depthMode === 'deep')) {
          const mapPhotoPt = (id: string): Point2D | undefined => {
            if (inPhotoMode) return P[id];
            const raw = P[id] || L[id];
            if (!raw) return undefined;
            if (state.viewMode === 'blend' && P[id]) {
              return applyPhotoOverlayTransform(P[id], state.photoTransform, CANVAS_W);
            }
            return raw;
          };
          const ptTr = mapPhotoPt('Tr');
          const ptG = mapPhotoPt('G');
          const ptSn = mapPhotoPt('Sn');
          const ptMe = mapPhotoPt("Me'");
          const guideDefs: Array<{ pt?: Point2D; tag: string }> = [
            { pt: ptTr, tag: 'Tr' },
            { pt: ptG, tag: 'G' },
            { pt: ptSn, tag: 'Sn' },
            { pt: ptMe, tag: "Me'" },
          ];
          const present = guideDefs.filter((g) => Boolean(g.pt));
          if (present.length >= 2) {
            ctx.save();
            ctx.strokeStyle = 'rgba(244, 114, 182, 0.55)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 4]);
            for (const g of present) {
              const y = g.pt!.y;
              ctx.beginPath();
              ctx.moveTo(g.pt!.x - 110, y);
              ctx.lineTo(g.pt!.x + 95, y);
              ctx.stroke();
            }
            // Bracket on anterior side showing facial thirds %
            const tU = photoResult.values.thirdU;
            const tM = photoResult.values.thirdM;
            const tL = photoResult.values.thirdL;
            if (
              typeof tU === 'number' &&
              Number.isFinite(tU) &&
              typeof tM === 'number' &&
              Number.isFinite(tM) &&
              typeof tL === 'number' &&
              Number.isFinite(tL) &&
              ptTr &&
              ptG &&
              ptSn &&
              ptMe
            ) {
              const bx = Math.max(ptTr.x, ptG.x, ptSn.x, ptMe.x) + 64;
              ctx.setLineDash([]);
              ctx.font = '600 10.5px "JetBrains Mono", monospace';
              ctx.fillStyle = '#f9a8d4';
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(
                `${tU.toFixed(0)}%`,
                bx,
                (ptTr.y + ptG.y) / 2
              );
              ctx.fillText(
                `${tM.toFixed(0)}%`,
                bx,
                (ptG.y + ptSn.y) / 2
              );
              ctx.fillText(
                `${tL.toFixed(0)}%`,
                bx,
                (ptSn.y + ptMe.y) / 2
              );
            }
            ctx.restore();
          }
        }

        // Cephalometric VTO Predicted T2 Jaw Outline & mm Shift Tags (in Ceph & Blend modes)
        if (showCephPlanes && effectiveVto.active) {
          const T2 = effectiveVto.t2Landmarks;
          ctx.save();

          // Predicted T2 Maxillary Palatal Plane & Anterior Maxilla (ANS-PNS-A)
          if (T2.ANS && T2.PNS) {
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2.2;
            drawExtendedLine(ctx, T2.PNS, T2.ANS, 14);
          }
          if (T2.ANS && T2.A) {
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(T2.ANS.x, T2.ANS.y);
            ctx.lineTo(T2.A.x, T2.A.y);
            if (T2.U1i) ctx.lineTo(T2.U1i.x, T2.U1i.y);
            ctx.stroke();
          } else if (T2.N && T2.A) {
            ctx.save();
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(T2.N.x, T2.N.y);
            ctx.lineTo(T2.A.x, T2.A.y);
            ctx.stroke();
            ctx.restore();
          }

          // Predicted T2 U1 Axis
          if (T2.U1a && T2.U1i) {
            ctx.strokeStyle = '#67e8f9';
            ctx.lineWidth = 2.6;
            drawExtendedLine(ctx, T2.U1a, T2.U1i, 16);
          }
          // Predicted T2 L1 Axis
          if (T2.L1a && T2.L1i) {
            ctx.strokeStyle = '#fda4af';
            ctx.lineWidth = 2.6;
            drawExtendedLine(ctx, T2.L1a, T2.L1i, 16);
          }
          // Predicted T2 Mandibular Plane & Symphysis Jaw Outline
          const t2MandAnt = T2.Me || T2.Gn;
          if (T2.Go && t2MandAnt) {
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 2.3;
            drawExtendedLine(ctx, T2.Go, t2MandAnt, 20);
          }
          if (T2.B && T2.Pog && T2.Me) {
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(T2.B.x, T2.B.y);
            ctx.lineTo(T2.Pog.x, T2.Pog.y);
            ctx.lineTo(T2.Me.x, T2.Me.y);
            ctx.stroke();
          }

          // Predicted T2 Soft-Tissue Profile Curve (smooth anatomical curve, respects Soft Tissue layer toggle)
          if (effectiveShowSoftTissue) {
            const vtoProfileKeys = ['G', 'Pn', 'Cm', 'Sn', "A'", 'UL', 'Sto', 'LL', 'Si', "Pog'", "Me'"];
            const vtoPts = vtoProfileKeys
              .map((k) => T2[k])
              .filter((p): p is Point2D => Boolean(p));
            if (vtoPts.length >= 2) {
              const photoDominant =
                shouldDrawPhoto && effectiveViewMode === 'blend' && effectivePhotoOpacity >= 0.5;
              ctx.save();
              ctx.strokeStyle = photoDominant
                ? 'rgba(56, 189, 248, 0.42)'
                : 'rgba(56, 189, 248, 0.88)';
              ctx.lineWidth = photoDominant ? 1.5 : 2.0;
              drawSmoothProfileCurve(ctx, vtoPts);
              ctx.restore();
            }
          }

          // Compact Millimeter Shift Tags cleanly aligned & strictly clamped inside canvas bounds
          if (vtoPlan.showShiftTags !== false && effectiveVto.shiftCallouts.length > 0) {
            const placedYs: number[] = [];
            ctx.font = '600 10.5px "JetBrains Mono", monospace';
            const dir = effectiveVto.facing;
            const profileEdgeXs = ['Pn', 'Cm', 'Sn', 'UL', 'LL', "Pog'", "Me'"]
              .map((k) => T2[k]?.x ?? L[k]?.x)
              .filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
            const profileEdgeX =
              profileEdgeXs.length > 0
                ? dir > 0
                  ? Math.max(...profileEdgeXs)
                  : Math.min(...profileEdgeXs)
                : null;
            for (const tag of effectiveVto.shiftCallouts) {
              const tw = ctx.measureText(tag.label).width;
              const boxW = Math.ceil(tw) + 18;
              const boxH = 20;
              const { bx, by, leaderX, leaderY } = clampVtoCalloutBox({
                anchorX: tag.anchor.x,
                anchorY: tag.anchor.y,
                boxW,
                boxH,
                dir,
                profileEdgeX,
                canvasW: CANVAS_W,
                canvasH: CANVAS_H,
                placedYs,
                margin: 16,
              });
              placedYs.push(by);

              ctx.save();
              ctx.strokeStyle = tag.color;
              ctx.globalAlpha = 0.65;
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.moveTo(tag.anchor.x, tag.anchor.y);
              ctx.lineTo(leaderX, leaderY);
              ctx.stroke();

              ctx.globalAlpha = 0.94;
              ctx.fillStyle = 'rgba(5, 8, 15, 0.9)';
              ctx.beginPath();
              ctx.roundRect(bx, by, boxW, boxH, 5);
              ctx.fill();
              ctx.strokeStyle = tag.color;
              ctx.lineWidth = 1;
              ctx.stroke();

              ctx.fillStyle = tag.color;
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(tag.label, bx + 9, by + boxH / 2 + 0.5);
              ctx.restore();
            }
          }
          ctx.restore();
        }

        // In Blend + Align tool, show subtle emerald target rings for transformed Photo Anchors so registration accuracy is visible
        if (state.viewMode === 'blend' && activeTool === 'align') {
          ctx.save();
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([3, 3]);
          for (const id of ['Pn', "Pog'", 'G', 'Sn']) {
            const pRaw = P[id];
            if (!pRaw) continue;
            const mapped = applyPhotoOverlayTransform(pRaw, state.photoTransform, CANVAS_W);
            ctx.beginPath();
            ctx.arc(mapped.x, mapped.y, 10, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Angle Arcs (SNA, IMPA)
        if (showCephPlanes && layers.angleArcs) {
          const snaVal = cephResult.values.SNA;
          if (L.S && L.N && L.A && typeof snaVal === 'number' && Number.isFinite(snaVal)) {
            drawAngleBadge(
              ctx,
              L.N,
              L.S,
              L.A,
              `SNA ${snaVal.toFixed(1)}°`,
              '#fbbf24',
              24
            );
          }
          const impaVal = cephResult.values.IMPA;
          if (L.Go && L.Me && L.L1i && L.L1a && typeof impaVal === 'number' && Number.isFinite(impaVal)) {
            const lx = L.L1a.x - 46;
            const ly = L.L1a.y + 14;
            const txt = `IMPA ${impaVal.toFixed(1)}°`;
            ctx.save();
            ctx.font = '600 10.5px "JetBrains Mono", monospace';
            const tw = ctx.measureText(txt).width;
            ctx.fillStyle = 'rgba(5, 8, 15, 0.86)';
            ctx.beginPath();
            ctx.roundRect(lx - tw / 2 - 4, ly - 8, tw + 8, 16, 4);
            ctx.fill();
            ctx.strokeStyle = '#fb7185';
            ctx.lineWidth = 0.8;
            ctx.stroke();
            ctx.fillStyle = '#fb7185';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(txt, lx, ly);
            ctx.restore();
          }
        }

        // Landmarks & Labels (directional offsets prevent crowded overlaps in Deep mode)
        const LEFT_LABEL_IDS = new Set([
          'Po',
          'Ba',
          'Ar',
          'Co',
          'Go',
          'PNS',
          'OcP',
          'Or',
          'Ex',
          'Sa',
          'Sba',
          'U1a',
          'L1a',
          'B',
          'Me',
          'C',
        ]);
        if (showHandles && showLandmarks) {
          for (const lm of activeLandmarksList) {
            const pt = getCanvasPoint(lm.id, state);
            if (!pt) continue;
            const isSelected = lm.id === selectedLandmarkId;
            const col =
              inPhotoMode && lm.alignAnchor
                ? '#34d399'
                : GROUP_COLORS[lm.group];

            const marker = computeLandmarkMarkerMetrics(
              zoomLevel,
              isSelected
            );

            ctx.save();
            // Compact precision outer halo
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, marker.outerRadius, 0, Math.PI * 2);
            ctx.fillStyle = isSelected
              ? 'rgba(56, 189, 248, 0.24)'
              : 'rgba(5, 8, 15, 0.72)';
            ctx.fill();
            ctx.lineWidth = marker.strokeWidth;
            ctx.strokeStyle = isSelected ? '#ffffff' : col;
            ctx.stroke();

            // Pinpoint inner center dot
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, marker.innerRadius, 0, Math.PI * 2);
            ctx.fillStyle = col;
            ctx.fill();

            if (state.labelMode !== 'none') {
              const txt =
                state.labelMode === 'full' ? `${lm.abbr} · ${lm.name}` : lm.abbr;
              ctx.font = isSelected
                ? '700 10.5px "JetBrains Mono", monospace'
                : '600 9.4px "JetBrains Mono", monospace';
              const tw = ctx.measureText(txt).width;
              const alignLeft = LEFT_LABEL_IDS.has(lm.id);
              const ox = alignLeft ? pt.x - marker.labelOffset - tw : pt.x + marker.labelOffset;
              const oy = lm.id === 'Me' || lm.id === "Me'" ? pt.y + marker.labelOffset : pt.y - 5.5;
              ctx.fillStyle = 'rgba(5, 8, 15, 0.84)';
              ctx.fillRect(ox - 2, oy - 6, tw + 4, 12);
              ctx.fillStyle = isSelected ? '#ffffff' : col;
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(txt, ox, oy);
            }
            ctx.restore();
          }
        }

        ctx.restore();
      }

      ctx.restore();

      // 4. Precision 2.2x Magnifier Loupe during placement or drag
      if (loupe && showHandles) {
        const loupeR = 54;
        const mag = 2.2;
        const cx = loupe.x > CANVAS_W * 0.65 ? loupe.x - 95 : loupe.x + 95;
        const cy = Math.max(loupeR + 16, Math.min(CANVAS_H - loupeR - 16, loupe.y - 65));

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, loupeR, 0, Math.PI * 2);
        ctx.fillStyle = '#05080f';
        ctx.fill();
        ctx.clip();

        // Draw magnified radiograph & photo centered on loupe point
        const src = state.viewMode === 'photo' ? activePhotoSource : cephCanvas;
        if (src) {
          ctx.drawImage(
            src,
            loupe.x - loupeR / mag,
            loupe.y - loupeR / mag,
            (loupeR * 2) / mag,
            (loupeR * 2) / mag,
            cx - loupeR,
            cy - loupeR,
            loupeR * 2,
            loupeR * 2
          );
        }

        // Crosshair inside loupe
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - 18, cy);
        ctx.lineTo(cx + 18, cy);
        ctx.moveTo(cx, cy - 18);
        ctx.lineTo(cx, cy + 18);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, loupeR, 0, Math.PI * 2);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }
    },
    [
      cephCanvas,
      activePhotoSource,
      state,
      cephOpacity,
      tracingOpacity,
      showTracings,
      showLandmarks,
      activeLandmarksList,
      selectedLandmarkId,
      cephResult.values,
      photoResult.values,
      vtoResult,
      vtoPlan.showT1Ghost,
      vtoPlan.showShiftTags,
      activeTool,
      getCanvasPoint,
    ]
  );

  // Refs for zero-re-render 60fps spring animation painting
  const paintConfigRef = useRef({
    drawClinicalScene,
    peekingBefore,
    splitActive,
    splitPercent,
    patientMode,
    zoom,
    pan,
    loupePoint,
  });
  paintConfigRef.current = {
    drawClinicalScene,
    peekingBefore,
    splitActive,
    splitPercent,
    patientMode,
    zoom,
    pan,
    loupePoint,
  };

  const paintStageWithSpringOutputs = useCallback(
    (animVto: CephVtoResult, animPhoto: HTMLCanvasElement | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const cfg = paintConfigRef.current;
      canvas.dataset.vtoSpringState = vtoSpringRef.current.settled
        ? 'idle'
        : 'animating';
      canvas.dataset.vtoSpringU1 = vtoSpringRef.current.values.u1ApMm.toFixed(2);
      canvas.dataset.vtoSpringL1V = vtoSpringRef.current.values.l1VertMm.toFixed(2);
      canvas.dataset.vtoSpringBsso = vtoSpringRef.current.values.bssoApMm.toFixed(2);
      canvas.dataset.vtoSpringLefortV =
        vtoSpringRef.current.values.lefortVertMm.toFixed(2);
      canvas.dataset.vtoSpringGenio = vtoSpringRef.current.values.genioApMm.toFixed(2);

      if (cfg.peekingBefore) {
        cfg.drawClinicalScene(ctx, {
          showTracing: false,
          showHandles: false,
          useWarpedPhoto: false,
          overridePhotoCanvas: activePhotoSourceRef.current,
          overrideVtoResult: animVto,
          zoomLevel: cfg.zoom,
          panOffset: cfg.pan,
        });
        return;
      }

      if (cfg.splitActive) {
        const splitX = Math.round((cfg.splitPercent / 100) * CANVAS_W);
        // Left side: live spring-morphed After + tracing
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, splitX, CANVAS_H);
        ctx.clip();
        cfg.drawClinicalScene(ctx, {
          showTracing: true,
          showHandles: !cfg.patientMode,
          useWarpedPhoto: true,
          overridePhotoCanvas: animPhoto,
          overrideVtoResult: animVto,
          zoomLevel: cfg.zoom,
          panOffset: cfg.pan,
        });
        ctx.restore();

        // Right side: Day-1 unmorphed Before
        ctx.save();
        ctx.beginPath();
        ctx.rect(splitX, 0, CANVAS_W - splitX, CANVAS_H);
        ctx.clip();
        cfg.drawClinicalScene(ctx, {
          showTracing: false,
          showHandles: false,
          useWarpedPhoto: false,
          overridePhotoCanvas: activePhotoSourceRef.current,
          overrideVtoResult: animVto,
          zoomLevel: cfg.zoom,
          panOffset: cfg.pan,
        });
        ctx.restore();
        return;
      }

      cfg.drawClinicalScene(ctx, {
        showTracing: true,
        showHandles: !cfg.patientMode,
        useWarpedPhoto: true,
        overridePhotoCanvas: animPhoto,
        overrideVtoResult: animVto,
        zoomLevel: cfg.zoom,
        panOffset: cfg.pan,
        loupe: cfg.loupePoint,
      });
    },
    [canvasRef]
  );

  // Critically-damped 60fps requestAnimationFrame spring driver (runs only while VTO is gliding)
  const ensureVtoSpringLoop = useCallback(() => {
    if (vtoSpringRafRef.current !== null) return;
    vtoSpringLastTsRef.current = null;

    const tick = (now: number) => {
      const prevTs = vtoSpringLastTsRef.current;
      vtoSpringLastTsRef.current = now;
      const dtSec = prevTs !== null ? (now - prevTs) / 1000 : 1 / 60;

      const nextSpring = stepVtoSpringState(
        vtoSpringRef.current,
        vtoPlanRef.current,
        dtSec
      );
      vtoSpringRef.current = nextSpring;

      const { animVto, animPhoto } = computeAnimatedVtoFrame(
        nextSpring,
        vtoPlanRef.current,
        stateRef.current,
        activePhotoSourceRef.current
      );
      const nextKey = buildSpringGeomKey(
        nextSpring.values,
        vtoPlanRef.current,
        stateRef.current,
        activePhotoSourceRef.current
      );
      springRenderCacheRef.current = {
        key: nextKey,
        animVto,
        animPhoto,
      };
      paintStageWithSpringOutputs(animVto, animPhoto);

      if (!nextSpring.settled || !isVtoSpringAtTarget(nextSpring, vtoPlanRef.current)) {
        vtoSpringRafRef.current = window.requestAnimationFrame(tick);
      } else {
        vtoSpringRafRef.current = null;
        vtoSpringLastTsRef.current = null;
      }
    };

    vtoSpringRafRef.current = window.requestAnimationFrame(tick);
  }, [buildSpringGeomKey, computeAnimatedVtoFrame, paintStageWithSpringOutputs]);

  // Cancel any active spring or scrub animation on unmount
  useEffect(() => {
    return () => {
      if (vtoSpringRafRef.current !== null) {
        window.cancelAnimationFrame(vtoSpringRafRef.current);
        vtoSpringRafRef.current = null;
      }
      if (vtoScrubRafRef.current !== null) {
        window.cancelAnimationFrame(vtoScrubRafRef.current);
        vtoScrubRafRef.current = null;
      }
    };
  }, []);

  // Direct 1:1 zero-lag slider scrub handler (bypasses spring chase & root App.tsx re-renders)
  const handleScrubVtoPlan = useCallback(
    (patch: Partial<CephVtoPlanData>) => {
      const cur = stateRef.current;
      const baseVto = scrubVtoPlanRef.current || cur.vto || DEFAULT_CEPH_VTO_PLAN;
      const nextVto: CephVtoPlanData = {
        ...DEFAULT_CEPH_VTO_PLAN,
        ...baseVto,
        ...patch,
      };
      scrubVtoPlanRef.current = nextVto;
      vtoPlanRef.current = nextVto;

      // Cancel any in-flight preset spring glide and snap 1:1 to slider position immediately
      if (vtoSpringRafRef.current !== null) {
        window.cancelAnimationFrame(vtoSpringRafRef.current);
        vtoSpringRafRef.current = null;
        vtoSpringLastTsRef.current = null;
      }
      vtoSpringRef.current = createVtoSpringState(nextVto);

      // Reveal Overlay view automatically once on the first non-zero movement if photo exists
      const hasPhoto = Boolean(activePhotoSourceRef.current);
      if (
        isVtoPlanNonZero(nextVto) &&
        hasPhoto &&
        (cur.viewMode === 'ceph' || cur.tracingOnly)
      ) {
        onUpdateState(
          {
            ...cur,
            viewMode: 'blend' as CephCanvasViewMode,
            tracingOnly: false,
            photoTransform: {
              ...cur.photoTransform,
              opacity:
                cur.photoTransform.opacity < 0.4
                  ? 0.65
                  : cur.photoTransform.opacity,
            },
          },
          false
        );
      }

      // Coalesce high-frequency slider ticks to a single 60fps rAF paint + readout update
      if (vtoScrubRafRef.current === null) {
        vtoScrubRafRef.current = window.requestAnimationFrame(() => {
          vtoScrubRafRef.current = null;
          const latest = scrubVtoPlanRef.current;
          if (!latest) return;
          const snappedSpring = createVtoSpringState(latest);
          vtoSpringRef.current = snappedSpring;
          const curSt = stateRef.current;
          const photoSrc = activePhotoSourceRef.current;
          const { animVto, animPhoto } = computeAnimatedVtoFrame(
            snappedSpring,
            latest,
            curSt,
            photoSrc
          );
          const nextKey = buildSpringGeomKey(
            snappedSpring.values,
            latest,
            curSt,
            photoSrc
          );
          springRenderCacheRef.current = {
            key: nextKey,
            animVto,
            animPhoto,
          };
          paintStageWithSpringOutputs(animVto, animPhoto);
          setScrubVtoPlan(latest);
        });
      }
    },
    [
      onUpdateState,
      buildSpringGeomKey,
      computeAnimatedVtoFrame,
      paintStageWithSpringOutputs,
    ]
  );

  // Commit final scrubbed VTO plan once to history & cloud state on slider release
  const handleCommitVtoScrub = useCallback(() => {
    if (vtoScrubRafRef.current !== null) {
      window.cancelAnimationFrame(vtoScrubRafRef.current);
      vtoScrubRafRef.current = null;
    }
    const finalPlan = scrubVtoPlanRef.current;
    if (!finalPlan) return;
    scrubVtoPlanRef.current = null;
    setScrubVtoPlan(null);
    vtoSpringRef.current = createVtoSpringState(finalPlan);
    onUpdateState(
      {
        ...stateRef.current,
        vto: finalPlan,
      },
      true
    );
  }, [onUpdateState]);

  // Trigger smooth spring physics whenever presets, reset, or VTO ON/OFF toggle change
  // (manual slider scrubs snap vtoSpringRef 1:1 above so isVtoSpringAtTarget is already true)
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      vtoSpringRef.current = createVtoSpringState(vtoPlan);
      springRenderCacheRef.current = null;
      const { animVto, animPhoto } = computeAnimatedVtoFrame(
        vtoSpringRef.current,
        vtoPlan,
        stateRef.current,
        activePhotoSourceRef.current
      );
      const nextKey = buildSpringGeomKey(
        vtoSpringRef.current.values,
        vtoPlan,
        stateRef.current,
        activePhotoSourceRef.current
      );
      springRenderCacheRef.current = { key: nextKey, animVto, animPhoto };
      paintStageWithSpringOutputs(animVto, animPhoto);
      return;
    }

    if (!isVtoSpringAtTarget(vtoSpringRef.current, vtoPlan)) {
      vtoSpringRef.current = { ...vtoSpringRef.current, settled: false };
      ensureVtoSpringLoop();
    }
  }, [
    vtoPlan,
    buildSpringGeomKey,
    ensureVtoSpringLoop,
    computeAnimatedVtoFrame,
    paintStageWithSpringOutputs,
  ]);

  // Main reactive render pass (handles zoom, pan, opacity, landmark edits, split curtain, and settled paints)
  useEffect(() => {
    const geomKey = buildSpringGeomKey(
      vtoSpringRef.current.values,
      vtoPlan,
      state,
      activePhotoSource
    );

    let animVto: CephVtoResult;
    let animPhoto: HTMLCanvasElement | null;
    if (springRenderCacheRef.current && springRenderCacheRef.current.key === geomKey) {
      animVto = springRenderCacheRef.current.animVto;
      animPhoto = springRenderCacheRef.current.animPhoto;
    } else if (vtoSpringRafRef.current !== null && springRenderCacheRef.current) {
      // Spring rAF loop is actively stepping at 60fps — reuse last warped frame on this
      // React commit so dragging a VTO slider never runs a redundant synchronous warp!
      animVto = springRenderCacheRef.current.animVto;
      animPhoto = springRenderCacheRef.current.animPhoto;
    } else {
      const computed = computeAnimatedVtoFrame(
        vtoSpringRef.current,
        vtoPlan,
        state,
        activePhotoSource
      );
      animVto = computed.animVto;
      animPhoto = computed.animPhoto;
      springRenderCacheRef.current = { key: geomKey, animVto, animPhoto };
    }

    paintStageWithSpringOutputs(animVto, animPhoto);
  }, [
    canvasRef,
    drawClinicalScene,
    buildSpringGeomKey,
    computeAnimatedVtoFrame,
    paintStageWithSpringOutputs,
    activePhotoSource,
    state,
    vtoPlan,
    peekingBefore,
    splitActive,
    splitPercent,
    patientMode,
    zoom,
    pan,
    loupePoint,
  ]);

  // Register Before -> After GIF exporter callback (with smooth live T1 -> T2 facial profile morph!)
  useEffect(() => {
    if (!exportFrameRef) return;
    exportFrameRef.current = (targetCanvas: HTMLCanvasElement, progress01: number) => {
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      if (vtoResult.active) {
        const stepPlan = interpolateCephVtoPlan(vtoPlan, progress01);
        const stepVto = computeCephVto(
          state.landmarks,
          state.calibrationMm,
          stepPlan,
          state.normPack
        );
        let stepPhoto: HTMLCanvasElement | null = activePhotoSource;
        if (activePhotoSource && stepVto.active) {
          const warp = buildCephPhotoWarpInputs({
            cephLandmarks: state.landmarks,
            photoLandmarks: state.photoLandmarks,
            photoTransform: state.photoTransform,
            vtoResult: stepVto,
            vtoPlan: stepPlan,
            canvasW: CANVAS_W,
          });
          if (warp.hasMovement) {
            stepPhoto = computeWarpedProfileCanvas(
              activePhotoSource,
              warp.pairs,
              CANVAS_W,
              CANVAS_H,
              warp.facingRight,
              warp.craniumAnchor,
              undefined,
              warp.interiorAnchors,
              warp.envelope
            );
          }
        }
        drawClinicalScene(ctx, {
          showTracing: true,
          showHandles: false,
          traceAlpha: 1,
          zoomLevel: 1,
          panOffset: { x: 0, y: 0 },
          useWarpedPhoto: true,
          overridePhotoCanvas: stepPhoto,
          overrideVtoResult: stepVto,
        });
        return;
      }
      drawClinicalScene(ctx, {
        showTracing: progress01 > 0.02,
        showHandles: progress01 > 0.15,
        traceAlpha: progress01,
        zoomLevel: 1,
        panOffset: { x: 0, y: 0 },
        useWarpedPhoto: false,
      });
    };
    return () => {
      exportFrameRef.current = null;
    };
  }, [
    exportFrameRef,
    drawClinicalScene,
    vtoResult.active,
    vtoPlan,
    state.landmarks,
    state.calibrationMm,
    state.photoLandmarks,
    state.photoTransform,
    activePhotoSource,
  ]);

  const buildWarpedPhotoForPlan = useCallback(
    (
      targetPlan: CephVtoPlanData,
      targetCephLandmarks: Record<string, Point2D>,
      targetPhotoLandmarks: Record<string, Point2D>,
      targetPhotoTransform: PhotoOverlayTransform,
      targetVtoResult: CephVtoResult
    ): HTMLCanvasElement | null => {
      if (!activePhotoSource) return null;
      if (!targetVtoResult.active) return activePhotoSource;
      const warp = buildCephPhotoWarpInputs({
        cephLandmarks: targetCephLandmarks,
        photoLandmarks: targetPhotoLandmarks,
        photoTransform: targetPhotoTransform,
        vtoResult: targetVtoResult,
        vtoPlan: targetPlan,
        canvasW: CANVAS_W,
      });
      if (!warp.hasMovement) return activePhotoSource;
      return computeWarpedProfileCanvas(
        activePhotoSource,
        warp.pairs,
        CANVAS_W,
        CANVAS_H,
        warp.facingRight,
        warp.craniumAnchor,
        undefined,
        warp.interiorAnchors,
        warp.envelope
      );
    },
    [activePhotoSource]
  );

  const buildWarpedPhotoForReport = useCallback((): HTMLCanvasElement | null => {
    return buildWarpedPhotoForPlan(
      vtoPlan,
      state.landmarks,
      state.photoLandmarks,
      state.photoTransform,
      vtoResult
    );
  }, [
    buildWarpedPhotoForPlan,
    vtoPlan,
    state.landmarks,
    state.photoLandmarks,
    state.photoTransform,
    vtoResult,
  ]);

  const getTracedSnapshotDataUrl = useCallback((): string | null => {
    const off = document.createElement('canvas');
    off.width = CANVAS_W;
    off.height = CANVAS_H;
    const ctx = off.getContext('2d');
    if (!ctx) return null;
    const warpedPhoto = buildWarpedPhotoForReport();
    drawClinicalScene(ctx, {
      showTracing: true,
      showHandles: true,
      traceAlpha: 1,
      zoomLevel: 1,
      panOffset: { x: 0, y: 0 },
      useWarpedPhoto: true,
      overridePhotoCanvas: warpedPhoto,
      overrideViewMode: cephCanvas ? 'ceph' : 'photo',
      overrideTracingOnly: false,
      overrideCephOpacity: 1,
      forceShowTracing: true,
    });
    return off.toDataURL('image/png');
  }, [drawClinicalScene, buildWarpedPhotoForReport, cephCanvas]);

  const getReportVisualPlates = useCallback(
    (opts: CephReportExportOptions): CephReportVisualPlates => {
      const plates: CephReportVisualPlates = {};
      const off = document.createElement('canvas');
      off.width = CANVAS_W;
      off.height = CANVAS_H;
      const ctx = off.getContext('2d');
      if (!ctx) return plates;

      const warpedPhoto = buildWarpedPhotoForReport();
      const neutralVto = computeCephVto(
        state.landmarks,
        state.calibrationMm,
        { ...DEFAULT_CEPH_VTO_PLAN, enabled: false },
        state.normPack
      );

      if (opts.includeTracedCeph && (cephCanvas || activePhotoSource)) {
        drawClinicalScene(ctx, {
          showTracing: true,
          showHandles: true,
          traceAlpha: 1,
          zoomLevel: 1,
          panOffset: { x: 0, y: 0 },
          useWarpedPhoto: false,
          overridePhotoCanvas: activePhotoSource,
          overrideVtoResult: neutralVto,
          overrideViewMode: cephCanvas ? 'ceph' : 'photo',
          overrideTracingOnly: false,
          overrideCephOpacity: 1,
          forceShowTracing: true,
        });
        plates.tracedCephDataUrl = off.toDataURL('image/jpeg', 0.9);
      }

      if (opts.includeSimBeforeAfter && activePhotoSource) {
        const blendOpacity = Math.max(0.85, state.photoTransform.opacity);
        const simViewMode: CephCanvasViewMode = cephCanvas ? 'blend' : 'photo';
        // Before (T1 Day-1 unmorphed facial profile)
        drawClinicalScene(ctx, {
          showTracing: false,
          showHandles: false,
          traceAlpha: 0,
          zoomLevel: 1,
          panOffset: { x: 0, y: 0 },
          useWarpedPhoto: false,
          overridePhotoCanvas: activePhotoSource,
          overrideVtoResult: neutralVto,
          overrideViewMode: simViewMode,
          overrideTracingOnly: false,
          overrideCephOpacity: cephCanvas ? 0.45 : 0,
          overridePhotoOpacity: blendOpacity,
          overridePhotoTransform: state.photoTransform,
        });
        plates.simBeforeDataUrl = off.toDataURL('image/jpeg', 0.9);

        // After (T2 predicted morphed facial profile for active plan)
        drawClinicalScene(ctx, {
          showTracing: false,
          showHandles: false,
          traceAlpha: 0,
          zoomLevel: 1,
          panOffset: { x: 0, y: 0 },
          useWarpedPhoto: true,
          overridePhotoCanvas: warpedPhoto,
          overrideVtoResult: vtoResult,
          overrideViewMode: simViewMode,
          overrideTracingOnly: false,
          overrideCephOpacity: cephCanvas ? 0.45 : 0,
          overridePhotoOpacity: blendOpacity,
          overridePhotoTransform: state.photoTransform,
        });
        plates.simAfterDataUrl = off.toDataURL('image/jpeg', 0.9);

        // Multi-scenario facial profile morph simulation blends for EVERY selected saved scenario
        const chosenScenarios = resolveChosenExportScenarios(
          savedScenariosForExport,
          opts.selectedScenarioIds
        );
        if (
          chosenScenarios.length >= 2 ||
          (chosenScenarios.length === 1 && chosenScenarios[0].kind !== 'baseline')
        ) {
          const scenarioSimPlates: CephScenarioSimPlate[] = [];
          for (const sc of chosenScenarios) {
            const scLm =
              sc.landmarks && Object.keys(sc.landmarks).length > 0
                ? sc.landmarks
                : state.landmarks;
            const scPhotoLm =
              sc.photoLandmarks && Object.keys(sc.photoLandmarks).length > 0
                ? sc.photoLandmarks
                : state.photoLandmarks;
            const scPhotoTf = sc.photoTransform ?? state.photoTransform;
            const scCal =
              sc.calibrationMm !== undefined
                ? sc.calibrationMm
                : state.calibrationMm;
            const scPlan: CephVtoPlanData =
              sc.kind === 'baseline'
                ? { ...DEFAULT_CEPH_VTO_PLAN, enabled: false }
                : sc.vtoPlan
                ? { ...DEFAULT_CEPH_VTO_PLAN, ...sc.vtoPlan }
                : { ...DEFAULT_CEPH_VTO_PLAN, enabled: false };
            const scVto = computeCephVto(scLm, scCal, scPlan, state.normPack);
            const scWarped =
              sc.kind === 'baseline' || !scVto.active
                ? activePhotoSource
                : buildWarpedPhotoForPlan(
                    scPlan,
                    scLm,
                    scPhotoLm,
                    scPhotoTf,
                    scVto
                  );
            drawClinicalScene(ctx, {
              showTracing: false,
              showHandles: false,
              traceAlpha: 0,
              zoomLevel: 1,
              panOffset: { x: 0, y: 0 },
              useWarpedPhoto: sc.kind !== 'baseline' && scVto.active,
              overridePhotoCanvas: scWarped,
              overrideVtoResult: scVto,
              overrideViewMode: simViewMode,
              overrideTracingOnly: false,
              overrideCephOpacity: cephCanvas ? 0.45 : 0,
              overridePhotoOpacity: Math.max(0.85, scPhotoTf.opacity),
              overridePhotoTransform: scPhotoTf,
            });
            scenarioSimPlates.push({
              scenarioId: sc.id,
              name: sc.name,
              kind: sc.kind,
              visitDate: sc.visitDate,
              note: sc.note,
              movements: describeVtoMovements(scPlan),
              simDataUrl: off.toDataURL('image/jpeg', 0.9),
            });
          }
          plates.scenarioSimPlates = scenarioSimPlates;
        }
      }

      // Optional VTO Skeletal & Dental Overlay: ALWAYS rendered over the real lateral cephalogram
      // (never a bare dark-grid stick figure) and focused on skeletal/dental T1 vs T2 vectors.
      if (opts.includeVtoSuperimposition && vtoResult.active && cephCanvas) {
        drawClinicalScene(ctx, {
          showTracing: true,
          showHandles: false,
          traceAlpha: 1,
          zoomLevel: 1,
          panOffset: { x: 0, y: 0 },
          useWarpedPhoto: false,
          overrideVtoResult: vtoResult,
          overrideViewMode: 'ceph',
          overrideTracingOnly: false,
          overrideCephOpacity: 0.72,
          overrideShowSoftTissue: false,
          forceShowTracing: true,
        });
        plates.vtoSuperimpositionDataUrl = off.toDataURL('image/jpeg', 0.9);
      }

      return plates;
    },
    [
      activePhotoSource,
      buildWarpedPhotoForPlan,
      buildWarpedPhotoForReport,
      cephCanvas,
      drawClinicalScene,
      savedScenariosForExport,
      state.calibrationMm,
      state.landmarks,
      state.normPack,
      state.photoLandmarks,
      state.photoTransform,
      vtoResult,
    ]
  );

  // =========================================================================
  // POINTER & TOUCH INTERACTION (Stylus + Pinch Zoom + Loupe)
  // =========================================================================
  const screenToWorld = useCallback(
    (screenPt: { x: number; y: number }): Point2D => {
      return {
        x: (screenPt.x - CANVAS_W / 2 - pan.x) / zoom + CANVAS_W / 2,
        y: (screenPt.y - CANVAS_H / 2 - pan.y) / zoom + CANVAS_H / 2,
      };
    },
    [pan, zoom]
  );

  const findNearestLandmark = useCallback(
    (worldPt: Point2D, maxWorldRadius: number): CephLandmarkDef | null => {
      let best: CephLandmarkDef | null = null;
      let bestDist = maxWorldRadius;
      for (const lm of activeLandmarksList) {
        const pt = getCanvasPoint(lm.id, stateRef.current);
        if (!pt) continue;
        const d = Math.hypot(pt.x - worldPt.x, pt.y - worldPt.y);
        if (d <= bestDist) {
          bestDist = d;
          best = lm;
        }
      }
      return best;
    },
    [activeLandmarksList, getCanvasPoint]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (patientMode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    if (e.pointerType === 'pen') onDetectStylus();

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch pinch zoom / two-finger undo
    if (activePointersRef.current.size >= 2) {
      dragRef.current = null;
      setLoupePoint(null);
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      pinchStartRef.current = { dist, zoom, pan, midX, midY };
      multiTouchTapRef.current = {
        maxFingers: Math.max(
          multiTouchTapRef.current?.maxFingers || 0,
          activePointersRef.current.size
        ),
        moved: false,
        startTime: Date.now(),
      };
      return;
    }

    const stylusPolicy = resolveStylusPolicy(
      e.pointerType,
      inputMode,
      stylusDetected,
      activeTool === 'place' || activeTool === 'calibrate'
    );
    if (stylusPolicy === 'ignore') return;
    if (stylusPolicy === 'pan') {
      dragRef.current = {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPan: { ...pan },
      };
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const screenPt = clientToCanvasScreenPt(e.clientX, e.clientY, rect);
    const worldPt = screenToWorld(screenPt);

    // Double-tap to fit 100%
    if (e.pointerType === 'touch') {
      const now = Date.now();
      const rec: TapRecord = { time: now, x: e.clientX, y: e.clientY };
      if (lastTapRef.current && isDoubleTap(lastTapRef.current, rec)) {
        lastTapRef.current = null;
        onFitScreen();
        return;
      }
      lastTapRef.current = rec;
    }

    if (activeTool === 'pan') {
      dragRef.current = {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPan: { ...pan },
      };
      return;
    }

    if (activeTool === 'align') {
      dragRef.current = {
        kind: 'align',
        startWorld: worldPt,
        startTx: stateRef.current.photoTransform.tx,
        startTy: stateRef.current.photoTransform.ty,
      };
      return;
    }

    if (activeTool === 'calibrate') {
      const targetId =
        selectedLandmarkId === 'Cal2' ? 'Cal2' : 'Cal1';
      setPoint(targetId, worldPt, true);
      setLoupePoint(worldPt);
      dragRef.current = {
        kind: 'landmark',
        id: targetId,
        isPhotoOnly: false,
        isExistingGrab: false,
        startClientX: e.clientX,
        startClientY: e.clientY,
        pointerType: e.pointerType,
        movedBeyondDeadzone: true,
      };
      setSelectedLandmarkId(targetId === 'Cal1' ? 'Cal2' : 'Cal1');
      return;
    }

    // Precision Plot + Drag tool:
    // Tightens hit radius when the active landmark is UNPLACED so closely-spaced
    // neighboring points (e.g. Sn/Cm, A/ANS, Pog/Gn/Me) never steal taps from new points.
    if (activeTool === 'place') {
      const target = selectedLandmarkDef;
      const curState = stateRef.current;
      const activeLandmarkIsUnplaced = !(
        curState.viewMode === 'photo'
          ? curState.photoLandmarks[target.id]
          : curState.landmarks[target.id]
      );
      const hitRadiusWorld = computeLandmarkHitRadiusWorld({
        zoom,
        pointerType: e.pointerType,
        activeLandmarkIsUnplaced,
      });
      const existingHit = findNearestLandmark(worldPt, hitRadiusWorld);
      if (existingHit) {
        setSelectedLandmarkId(existingHit.id);
        dragRef.current = {
          kind: 'landmark',
          id: existingHit.id,
          isPhotoOnly: Boolean(existingHit.photoOnly),
          isExistingGrab: true,
          startClientX: e.clientX,
          startClientY: e.clientY,
          pointerType: e.pointerType,
          movedBeyondDeadzone: false,
        };
        return;
      }

      setPoint(target.id, worldPt, true);
      setLoupePoint(worldPt);
      dragRef.current = {
        kind: 'landmark',
        id: target.id,
        isPhotoOnly: Boolean(target.photoOnly),
        isExistingGrab: false,
        startClientX: e.clientX,
        startClientY: e.clientY,
        pointerType: e.pointerType,
        movedBeyondDeadzone: false,
      };
      if (autoAdvance) {
        const idx = activeLandmarksList.findIndex((l) => l.id === target.id);
        const curState = stateRef.current;
        const isPlacedAfter = (lmId: string) =>
          lmId === target.id ||
          Boolean(
            curState.viewMode === 'photo'
              ? curState.photoLandmarks[lmId]
              : curState.landmarks[lmId]
          );
        // Prefer the next UNPLACED landmark in sequence so we never accidentally jump onto an already-plotted point
        const nextUnplaced =
          activeLandmarksList.slice(idx + 1).find((l) => !isPlacedAfter(l.id)) ||
          activeLandmarksList.slice(0, Math.max(0, idx)).find((l) => !isPlacedAfter(l.id));
        if (nextUnplaced) {
          setSelectedLandmarkId(nextUnplaced.id);
        } else if (idx >= 0 && idx + 1 < activeLandmarksList.length) {
          setSelectedLandmarkId(activeLandmarksList[idx + 1].id);
        }
      }
      return;
    }
  };

  // Coalesce high-frequency pointermove events (120-240Hz mouse/stylus/touch) to 1 clean rAF per frame
  const pointerMoveRafRef = useRef<number | null>(null);
  const pendingPointerMoveRef = useRef<{
    clientX: number;
    clientY: number;
    pointerId: number;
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

    const canvas = canvasRef.current;
    if (!canvas) return;
    const { clientX, clientY } = pending;

    // Pinch zoom
    if (activePointersRef.current.size >= 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      if (
        Math.abs(dist - pinchStartRef.current.dist) > 10 ||
        Math.hypot(midX - pinchStartRef.current.midX, midY - pinchStartRef.current.midY) > 10
      ) {
        if (multiTouchTapRef.current) multiTouchTapRef.current.moved = true;
      }
      const nextZoom = Math.max(
        0.8,
        Math.min(4.0, pinchStartRef.current.zoom * (dist / Math.max(10, pinchStartRef.current.dist)))
      );
      const rect = canvas.getBoundingClientRect();
      const focal = clientToCanvasScreenPt(midX, midY, rect);
      const nextPan = computeZoomTowardPoint(
        pinchStartRef.current.zoom,
        nextZoom,
        {
          x: pinchStartRef.current.pan.x + (midX - pinchStartRef.current.midX),
          y: pinchStartRef.current.pan.y + (midY - pinchStartRef.current.midY),
        },
        focal,
        CANVAS_W,
        CANVAS_H
      );
      setZoom(nextZoom);
      setPan(clampPanForZoom(nextZoom, nextPan, CANVAS_W, CANVAS_H));
      return;
    }

    const drag = dragRef.current;
    if (!drag) return;

    if (drag.kind === 'pan') {
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / CANVAS_W, rect.height / CANVAS_H);
      const dx = (clientX - drag.startClientX) / Math.max(0.001, scale);
      const dy = (clientY - drag.startClientY) / Math.max(0.001, scale);
      setPan(
        clampPanForZoom(
          zoom,
          { x: drag.startPan.x + dx, y: drag.startPan.y + dy },
          CANVAS_W,
          CANVAS_H
        )
      );
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const screenPt = clientToCanvasScreenPt(clientX, clientY, rect);
    const worldPt = {
      x: Math.max(0, Math.min(CANVAS_W, screenToWorld(screenPt).x)),
      y: Math.max(0, Math.min(CANVAS_H, screenToWorld(screenPt).y)),
    };

    if (drag.kind === 'landmark') {
      if (!drag.movedBeyondDeadzone) {
        const exceeded = drag.isExistingGrab
          ? hasExceededLandmarkDragDeadzone(
              drag.startClientX,
              drag.startClientY,
              clientX,
              clientY,
              drag.pointerType
            )
          : Math.hypot(clientX - drag.startClientX, clientY - drag.startClientY) >= 4;
        if (!exceeded) {
          return;
        }
        drag.movedBeyondDeadzone = true;
      }
      setLoupePoint(worldPt);
      setPoint(drag.id, worldPt, false);
    } else if (drag.kind === 'align') {
      const st = stateRef.current;
      onUpdateState(
        {
          ...st,
          photoTransform: {
            ...st.photoTransform,
            tx: drag.startTx + (worldPt.x - drag.startWorld.x),
            ty: drag.startTy + (worldPt.y - drag.startWorld.y),
          },
        },
        false
      );
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (!dragRef.current && !(activePointersRef.current.size >= 2 && pinchStartRef.current)) {
      return;
    }
    pendingPointerMoveRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      pointerId: e.pointerId,
    };
    if (pointerMoveRafRef.current === null) {
      pointerMoveRafRef.current = window.requestAnimationFrame(() => {
        pointerMoveRafRef.current = null;
        applyPendingPointerMove();
      });
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointerMoveRafRef.current !== null) {
      window.cancelAnimationFrame(pointerMoveRafRef.current);
      pointerMoveRafRef.current = null;
    }
    if (pendingPointerMoveRef.current) {
      applyPendingPointerMove();
    }
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      if (multiTouchTapRef.current && activePointersRef.current.size === 0) {
        const gesture = classifyMultiTouchTap(
          multiTouchTapRef.current.maxFingers,
          Date.now() - multiTouchTapRef.current.startTime,
          multiTouchTapRef.current.moved ? 24 : 0
        );
        if (gesture === 'undo' && canUndo) {
          onUndo();
          onShowGestureToast('2-Finger Tap · Undo');
        } else if (gesture === 'redo' && canRedo) {
          onRedo();
          onShowGestureToast('3-Finger Tap · Redo');
        }
        multiTouchTapRef.current = null;
      }
      pinchStartRef.current = null;
    }

    if (
      (dragRef.current?.kind === 'landmark' && dragRef.current.movedBeyondDeadzone) ||
      dragRef.current?.kind === 'align'
    ) {
      // Commit final state to history stack cleanly
      onUpdateState({ ...stateRef.current }, true);
    }
    dragRef.current = null;
    setLoupePoint(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const focal = clientToCanvasScreenPt(e.clientX, e.clientY, rect);
    const factor = e.deltaY < 0 ? 1.12 : 0.9;
    const nextZoom = Math.max(0.8, Math.min(4.0, Number((zoom * factor).toFixed(2))));
    const nextPan = computeZoomTowardPoint(
      zoom,
      nextZoom,
      pan,
      focal,
      CANVAS_W,
      CANVAS_H
    );
    setZoom(nextZoom);
    setPan(clampPanForZoom(nextZoom, nextPan, CANVAS_W, CANVAS_H));
  };

  const handleSetZoom = (nextZoom: number) => {
    const clamped = Math.max(0.8, Math.min(4.0, nextZoom));
    setZoom(clamped);
    setPan((prev) => reconcilePanForZoom(zoom, clamped, prev, CANVAS_W, CANVAS_H));
  };

  // =========================================================================
  // STUDIO SHELL CONFIGURATION (3-Step Flow: 1. Ceph · 2. Photo · 3. Overlay)
  // =========================================================================
  const tools: RailToolItem[] = [
    {
      id: 'place',
      label: 'Place & Drag Points',
      shortLabel: 'Points',
      title: 'Place & Adjust Landmarks',
      shortcut: 'L',
      hint: 'Click empty anatomy to place & advance, or drag any existing point directly',
      icon: <Crosshair className="w-4 h-4" />,
      accent: 'sky',
    },
    {
      id: 'calibrate',
      label: 'Set Scale Ruler (mm)',
      shortLabel: 'Ruler',
      title: 'Set Scale Ruler (mm)',
      shortcut: 'C',
      hint: 'Place Cal1–Cal2 along a known radiograph ruler to unlock all linear mm values',
      icon: <Ruler className="w-4 h-4" />,
      accent: 'amber',
      hidden: state.viewMode === 'blend',
    },
    {
      id: 'align',
      label: 'Move Photo Overlay',
      shortLabel: 'Align',
      title: 'Move Photo Overlay',
      shortcut: 'A',
      hint: 'Drag the superimposed profile photo directly over the lateral cephalogram',
      icon: <Layers className="w-4 h-4" />,
      accent: 'emerald',
      hidden: state.viewMode !== 'blend',
    },
    {
      id: 'pan',
      label: 'Move View',
      shortLabel: 'Move',
      title: 'Move Canvas View',
      shortcut: 'H',
      hint: 'Pan smoothly across magnified radiograph and soft-tissue landmarks',
      icon: <Hand className="w-4 h-4" />,
      accent: 'sky',
    },
  ];

  // Calm, 3-group Top Stage Ribbon (Clinical Daylight + Studio Dark)
  const stageTopBar = (
    <div className="flex items-center gap-1.5 flex-nowrap">
      {/* Contextual Upload + Remove: Ceph in Step 1, Profile Photo in Step 2/3 */}
      {state.viewMode === 'ceph' ? (
        <>
          <ClinicalTooltip
            placement="bottom"
            label="Upload Lateral Ceph"
            hint="Load patient lateral cephalogram radiograph to trace landmarks"
          >
            <button
              type="button"
              data-testid="ceph-upload-xray-btn"
              onClick={() => cephUploadRef.current?.click()}
              className="h-7 px-2.5 rounded-lg text-[11.5px] font-semibold bg-sky-50 dark:bg-sky-400/15 border border-sky-300 dark:border-sky-400/45 text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-400/25 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">X-Ray</span>
              <span className="hidden sm:inline">Add X-Ray</span>
            </button>
          </ClinicalTooltip>
          {cephCanvas && onRemoveCeph && (
            <ClinicalTooltip
              placement="bottom"
              accent="rose"
              label="Remove X-Ray"
              hint="Clear this lateral cephalogram and remove it from the saved case"
            >
              <button
                type="button"
                data-testid="ceph-remove-xray-btn"
                aria-label="Remove Lateral Ceph X-Ray"
                onClick={onRemoveCeph}
                className="h-7 w-7 rounded-lg bg-rose-50 dark:bg-rose-500/12 border border-rose-300 dark:border-rose-400/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/22 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </ClinicalTooltip>
          )}
        </>
      ) : (
        <>
          <ClinicalTooltip
            placement="bottom"
            accent="emerald"
            label="Upload Profile Photo"
            hint="Load lateral portrait photo (shared with Profile Morph)"
          >
            <button
              type="button"
              data-testid="ceph-upload-photo-btn"
              onClick={() => photoUploadRef.current?.click()}
              className="h-7 px-2.5 rounded-lg text-[11.5px] font-semibold bg-emerald-50 dark:bg-emerald-400/15 border border-emerald-300 dark:border-emerald-400/45 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-400/25 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Photo</span>
              <span className="hidden sm:inline">Add Photo</span>
            </button>
          </ClinicalTooltip>
          {activePhotoSource && onRemovePhoto && (
            <ClinicalTooltip
              placement="bottom"
              accent="rose"
              label="Remove Profile Photo"
              hint="Remove shared lateral profile photo from this case & cloud"
            >
              <button
                type="button"
                data-testid="ceph-remove-photo-btn"
                aria-label="Remove Lateral Profile Photo"
                onClick={onRemovePhoto}
                className="h-7 w-7 rounded-lg bg-rose-50 dark:bg-rose-500/12 border border-rose-300 dark:border-rose-400/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/22 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </ClinicalTooltip>
          )}
        </>
      )}

      {/* Linear 3-Step Workflow Switcher: 1. Ceph -> 2. Photo -> 3. Overlay */}
      <div
        className="flex items-center rounded-lg bg-slate-200/80 dark:bg-slate-950/75 border border-slate-300/80 dark:border-white/[0.12] p-0.5 shrink-0"
        role="group"
        aria-label="Ceph and Photo workflow steps"
      >
        {(
          [
            {
              id: 'ceph',
              label: '1. X-Ray',
              accent: 'sky' as const,
              activeCls:
                'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 shadow-xs',
              idleCls:
                'text-slate-700 dark:text-sky-200/80 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-sky-400/10',
              hint: 'Trace skeletal, dental & soft-tissue landmarks on the radiograph',
            },
            {
              id: 'photo',
              label: '2. Photo',
              accent: 'emerald' as const,
              activeCls:
                'bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 shadow-xs',
              idleCls:
                'text-slate-700 dark:text-emerald-200/80 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-emerald-400/10',
              hint: "Plot 2 alignment anchors (Pn & Pog') in independent Photo Space",
            },
            {
              id: 'blend',
              label: '3. Overlay',
              accent: 'violet' as const,
              activeCls:
                'bg-violet-600 dark:bg-violet-400 text-white dark:text-slate-950 shadow-xs',
              idleCls:
                'text-slate-700 dark:text-violet-200/80 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-violet-400/10',
              hint: 'Superimpose upright profile photo over Ceph and preview live treatment simulation',
            },
          ] as Array<{
            id: CephCanvasViewMode;
            label: string;
            accent: 'sky' | 'emerald' | 'violet';
            activeCls: string;
            idleCls: string;
            hint: string;
          }>
        ).map((m) => (
          <ClinicalTooltip
            key={m.id}
            placement="bottom"
            accent={m.accent}
            label={m.label}
            hint={m.hint}
            enhanceIconMotion={false}
          >
            <button
              type="button"
              data-testid={`ceph-view-${m.id}`}
              onClick={() => selectStepMode(m.id)}
              className={`h-6 px-2.5 rounded-md text-[11.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                state.viewMode === m.id ? m.activeCls : m.idleCls
              }`}
            >
              {m.label}
            </button>
          </ClinicalTooltip>
        ))}
      </div>

      {/* 1-Tap Master Tracings Toggle */}
      <ClinicalTooltip
        placement="bottom"
        accent="amber"
        label={showTracings ? 'Hide Tracing Overlay' : 'Show Tracing Overlay'}
        hint="Toggle all cephalometric lines & labels on or off to inspect the clean facial profile"
      >
        <button
          type="button"
          data-testid="ceph-quick-tracings-btn"
          onClick={() =>
            onUpdateState({ ...state, showTracings: !showTracings }, false)
          }
          className={`h-7 px-2.5 rounded-lg text-[11.5px] font-semibold border flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            showTracings
              ? 'bg-amber-50 dark:bg-amber-400/15 border-amber-300 dark:border-amber-400/45 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-400/25'
              : 'bg-white dark:bg-white/[0.05] border-slate-300 dark:border-white/[0.12] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.1]'
          }`}
        >
          {showTracings ? (
            <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
          ) : (
            <EyeOff className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          )}
          <span className="hidden sm:inline">Tracings</span>
        </button>
      </ClinicalTooltip>

      {/* 1-Tap Floating Simulation (VTO) Trigger */}
      <ClinicalTooltip
        placement="bottom"
        accent="violet"
        label="Simulate Plan (VTO)"
        hint="Simulate Teeth, Jaws (Le Fort I, BSSO, Chin), and Growth right on the aligned face"
      >
        <button
          type="button"
          data-testid="ceph-top-vto-btn"
          onClick={handleToggleVtoDeck}
          className={`h-7 px-2.5 rounded-lg text-[11.5px] font-semibold border flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            vtoDeckOpen
              ? 'bg-violet-600 dark:bg-violet-400 text-white dark:text-slate-950 border-violet-500 dark:border-violet-200 shadow-xs'
              : vtoPlan.enabled
              ? 'bg-violet-50 dark:bg-violet-400/20 border-violet-300 dark:border-violet-400/55 text-violet-800 dark:text-violet-200 hover:bg-violet-100 dark:hover:bg-violet-400/30'
              : 'bg-white dark:bg-white/[0.06] border-slate-300 dark:border-white/[0.14] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.14]'
          }`}
        >
          <Sparkles
            className={`w-3.5 h-3.5 ${
              vtoDeckOpen
                ? 'text-white dark:text-slate-950'
                : 'text-violet-600 dark:text-violet-300'
            }`}
          />
          <span>{vtoPlan.enabled ? 'Simulate ON' : 'Simulate'}</span>
        </button>
      </ClinicalTooltip>

      {/* Side-by-Side Treatment Plan Comparison */}
      <ClinicalTooltip
        placement="bottom"
        accent="sky"
        label="Compare Two Treatment Plans"
        hint="Compare any two saved plans, visits, or presets side-by-side or superimposed"
      >
        <button
          type="button"
          data-testid="ceph-open-compare-btn"
          onClick={() => setCompareOpen(true)}
          className="h-7 px-2.5 rounded-lg text-[11.5px] font-semibold bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.14] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.14] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <SplitSquareHorizontal className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
          <span className="hidden sm:inline">Compare</span>
        </button>
      </ClinicalTooltip>

      {/* 1-Tap Full Clinical Report */}
      <ClinicalTooltip
        placement="bottom"
        accent="emerald"
        label="Clinical Ceph & Photo Report"
        hint="View printable diagnostic table, norms comparison & standalone HTML export"
      >
        <button
          type="button"
          data-testid="ceph-open-report-btn"
          onClick={() => setReportOpen(true)}
          className="h-7 px-2.5 rounded-lg text-[11.5px] font-semibold bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.14] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.14] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
          <span>Report</span>
        </button>
      </ClinicalTooltip>
    </div>
  );

  // Unboxed Tabular Live Telemetry
  const isNum = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v);
  const fmtDeg = (v: number | null | undefined) =>
    isNum(v) ? `${v.toFixed(1)}°` : '—';

  const photoThirdU = photoResult.values.thirdU;
  const photoThirdM = photoResult.values.thirdM;
  const photoThirdL = photoResult.values.thirdL;

  const stageTelemetry = isPhotoEditingSpace ? (
    <div data-testid="ceph-live-telemetry" className="flex items-center gap-2">
      <span className="text-emerald-700 dark:text-emerald-300 font-semibold">Photo Space</span>
      <span className="text-slate-400 dark:text-slate-600">·</span>
      <span>
        Align Anchors{' '}
        <strong
          className={
            alignStatus.matchedIds.length >= 2
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-amber-700 dark:text-amber-300'
          }
        >
          {alignStatus.matchedIds.length}/2
        </strong>
      </span>
      <span className="text-slate-400 dark:text-slate-600">·</span>
      <span>
        Thirds{' '}
        <strong className="text-pink-700 dark:text-pink-300">
          {isNum(photoThirdU) && isNum(photoThirdM) && isNum(photoThirdL)
            ? `${photoThirdU.toFixed(0)}/${photoThirdM.toFixed(0)}/${photoThirdL.toFixed(0)}%`
            : '—'}
        </strong>
      </span>
    </div>
  ) : (
    <div data-testid="ceph-live-telemetry" className="flex items-center gap-2">
      {vtoResult.active && (
        <>
          <span className="text-violet-700 dark:text-violet-300 font-bold">LIVE VTO</span>
          <span className="text-slate-400 dark:text-slate-600">·</span>
        </>
      )}
      <span>
        SNA{' '}
        <strong className="text-sky-700 dark:text-sky-300">
          {fmtDeg(vtoResult.active ? vtoResult.t2Values.SNA : cephResult.values.SNA)}
        </strong>
      </span>
      <span className="text-slate-400 dark:text-slate-600">·</span>
      <span>
        SNB{' '}
        <strong className="text-sky-700 dark:text-sky-300">
          {fmtDeg(vtoResult.active ? vtoResult.t2Values.SNB : cephResult.values.SNB)}
        </strong>
      </span>
      <span className="text-slate-400 dark:text-slate-600">·</span>
      <span>
        ANB{' '}
        <strong className="text-amber-700 dark:text-amber-300">
          {fmtDeg(vtoResult.active ? vtoResult.t2Values.ANB : cephResult.values.ANB)}
        </strong>
      </span>
      <span className="text-slate-400 dark:text-slate-600">·</span>
      <span>
        FMA{' '}
        <strong className="text-emerald-700 dark:text-emerald-300">
          {fmtDeg(vtoResult.active ? vtoResult.t2Values.FMA : cephResult.values.FMA)}
        </strong>
      </span>
      <span className="text-slate-400 dark:text-slate-600">·</span>
      <span>
        IMPA{' '}
        <strong className="text-rose-700 dark:text-rose-300">
          {fmtDeg(vtoResult.active ? vtoResult.t2Values.IMPA : cephResult.values.IMPA)}
        </strong>
      </span>
    </div>
  );

  // Contextual Guided Strip
  const stageSubBar = useMemo(() => {
    if (activeTool === 'calibrate') {
      const activeCalMm = isPhotoEditingSpace
        ? state.photoCalibrationMm ?? null
        : state.calibrationMm;
      return (
        <div className="flex items-center gap-2 text-xs whitespace-nowrap">
          <span className="text-amber-700 dark:text-amber-300 font-semibold">
            {isPhotoEditingSpace ? 'Photo Ruler (Cal1–Cal2)' : 'X-Ray Ruler (Cal1–Cal2)'}
          </span>
          <span className="text-slate-400 dark:text-slate-500">·</span>
          <span className="text-slate-700 dark:text-slate-300">Known mm:</span>
          {[10, 20, 40, 50].map((mm) => (
            <button
              key={mm}
              type="button"
              onClick={() =>
                onUpdateState(
                  isPhotoEditingSpace
                    ? { ...state, photoCalibrationMm: mm }
                    : { ...state, calibrationMm: mm },
                  true
                )
              }
              className={`h-7 px-2.5 rounded-lg font-mono text-xs font-semibold border transition-colors ${
                activeCalMm === mm
                  ? 'bg-amber-600 dark:bg-amber-400 text-white dark:text-slate-950 border-amber-500 dark:border-amber-200'
                  : 'bg-white dark:bg-white/[0.06] border-slate-300 dark:border-white/[0.12] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.12]'
              }`}
            >
              {mm}
            </button>
          ))}
          <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
            {mmPerPx ? `${(1 / mmPerPx).toFixed(2)} px/mm` : 'Click Cal1 & Cal2 on ruler'}
          </span>
        </div>
      );
    }

    // Step 3: Overlay Controls Bar
    if (state.viewMode === 'blend') {
      if (!activePhotoSource) {
        return (
          <div
            data-testid="ceph-overlay-bar"
            className="flex items-center justify-between gap-3 text-xs whitespace-nowrap w-full"
          >
            <span className="text-slate-700 dark:text-slate-300">
              No Lateral Profile photo uploaded yet for superimposition.
            </span>
            <button
              type="button"
              onClick={() => photoUploadRef.current?.click()}
              className="h-7 px-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-400/20 border border-emerald-300 dark:border-emerald-400/50 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-400/30 text-xs font-semibold flex items-center gap-1 shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Add Profile Photo</span>
            </button>
          </div>
        );
      }
      return (
        <div
          data-testid="ceph-overlay-bar"
          className="flex items-center gap-2 text-[11.5px] whitespace-nowrap w-full justify-between overflow-x-auto no-scrollbar"
        >
          <div className="flex items-center gap-2 shrink-0">
            <StepperSlider
              inline
              label="Photo"
              value={Math.round(state.photoTransform.opacity * 100)}
              valueDisplay={`${Math.round(state.photoTransform.opacity * 100)}%`}
              min={0}
              max={100}
              step={5}
              accent="emerald"
              testId="ceph-overlay-photo-opacity"
              onChange={(val) =>
                onUpdateState(
                  {
                    ...state,
                    tracingOnly: false,
                    photoTransform: {
                      ...state.photoTransform,
                      opacity: val / 100,
                    },
                  },
                  false
                )
              }
            />
            <div className="hidden md:block w-px h-4 bg-slate-300/80 dark:bg-white/[0.14] shrink-0" />
            <div className="hidden md:inline-flex items-center">
              <StepperSlider
                inline
                label="X-Ray"
                value={Math.round(cephOpacity * 100)}
                valueDisplay={`${Math.round(cephOpacity * 100)}%`}
                min={0}
                max={100}
                step={5}
                accent="sky"
                testId="ceph-overlay-xray-opacity"
                onChange={(val) =>
                  onUpdateState(
                    {
                      ...state,
                      tracingOnly: false,
                      cephOpacity: val / 100,
                    },
                    false
                  )
                }
              />
            </div>
            <div className="w-px h-4 bg-slate-300/80 dark:bg-white/[0.14] shrink-0" />
            <ClinicalTooltip
              placement="bottom"
              accent="emerald"
              label="Mirror Photo Horizontally"
              hint="Flip profile photograph left/right to match radiograph facing direction"
            >
              <button
                type="button"
                data-testid="ceph-photo-flipx-btn"
                onClick={() =>
                  onUpdateState(
                    {
                      ...state,
                      photoTransform: {
                        ...state.photoTransform,
                        flipX: !state.photoTransform.flipX,
                      },
                    },
                    true
                  )
                }
                className={`h-7 px-2 rounded-lg text-[11.5px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                  state.photoTransform.flipX
                    ? 'bg-emerald-50 dark:bg-emerald-400/20 border-emerald-400 dark:border-emerald-400/60 text-emerald-800 dark:text-emerald-200'
                    : 'bg-white dark:bg-white/[0.06] border-slate-300 dark:border-white/[0.12] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.12]'
                }`}
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
                <span>Flip</span>
              </button>
            </ClinicalTooltip>
            <ClinicalTooltip
              placement="bottom"
              accent="emerald"
              label="Auto-Align Photo to Ceph"
              hint="Register upright scale, rotation & flip from shared soft-tissue anchors"
            >
              <button
                type="button"
                data-testid="ceph-auto-align-btn"
                onClick={handleAutoAlignPhoto}
                className="h-7 px-2 rounded-lg bg-emerald-50 dark:bg-emerald-400/18 border border-emerald-300 dark:border-emerald-400/50 text-emerald-800 dark:text-emerald-200 text-[11.5px] font-semibold flex items-center gap-1 hover:bg-emerald-100 dark:hover:bg-emerald-400/28 transition-colors cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Auto-Align</span>
              </button>
            </ClinicalTooltip>
            <span
              data-testid="ceph-align-rms"
              className={`hidden xl:inline font-mono text-[11px] tabular-nums ${
                alignStatus.isWellAligned
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {alignStatus.matchedIds.length >= 2 &&
              (isNum(alignStatus.rmsMm) || isNum(alignStatus.rmsPx))
                ? `${alignStatus.matchedIds.length} pts · RMS ${
                    isNum(alignStatus.rmsMm)
                      ? `${alignStatus.rmsMm.toFixed(1)} mm`
                      : `${(alignStatus.rmsPx as number).toFixed(1)} px`
                  }`
                : `${alignStatus.matchedIds.length}/2 anchors`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {landmarkAnomalies.length > 0 && (
              <ClinicalTooltip
                placement="bottom"
                accent="amber"
                label={`Check Landmark: ${landmarkAnomalies.map((a) => a.id).join(', ')}`}
                hint={landmarkAnomalies[0].reason}
              >
                <button
                  type="button"
                  data-testid="ceph-landmark-anomaly-btn"
                  onClick={() => {
                    const target = landmarkAnomalies[0];
                    setSelectedLandmarkId(target.id);
                    setActiveTool('place');
                    onShowGestureToast(target.reason);
                  }}
                  className="h-7 px-2 rounded-lg text-[11.5px] font-semibold border bg-rose-50 dark:bg-rose-500/18 border-rose-300 dark:border-rose-400/55 text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-500/28 flex items-center gap-1 cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Check {landmarkAnomalies.map((a) => a.id).join(', ')}</span>
                </button>
              </ClinicalTooltip>
            )}
            <ClinicalTooltip
              placement="bottom"
              accent="amber"
              label="Layer Opacity & Visibility"
              hint="Open the Layers inspector to control Photo, X-Ray, and individual tracing layers"
            >
              <button
                type="button"
                data-testid="ceph-overlay-layers-btn"
                onClick={() => requestOpenDrawerSection('layers')}
                className={`h-7 px-2 rounded-lg text-[11.5px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                  activeSectionId === 'layers'
                    ? 'bg-amber-600 dark:bg-amber-400 text-white dark:text-slate-950 border-amber-500 dark:border-amber-200'
                    : 'bg-amber-50 dark:bg-amber-400/12 border-amber-300 dark:border-amber-400/35 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-400/22'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Layers</span>
              </button>
            </ClinicalTooltip>
            <ClinicalTooltip
              placement="bottom"
              accent="emerald"
              label="Edit Photo Anchors"
              hint="Return to Step 2 (Photo Space) to refine Pn, Pog', G, or Sn alignment pins"
            >
              <button
                type="button"
                onClick={() => selectStepMode('photo')}
                className="h-7 px-2 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.12] text-[11.5px] font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.12] cursor-pointer"
              >
                Anchors
              </button>
            </ClinicalTooltip>
          </div>
        </div>
      );
    }

    // Step 2: Photo Space
    if (state.viewMode === 'photo') {
      const anchorItems = activeLandmarksList.filter((l) => l.alignAnchor);
      const optionalItems = activeLandmarksList.filter(
        (l) => !l.alignAnchor && l.group !== 'calib'
      );
      const readyToAlign = alignStatus.matchedIds.length >= 2;
      const placed = Boolean(getPoint(selectedLandmarkDef.id));

      return (
        <div
          data-testid="ceph-step-strip"
          className="flex items-center gap-2 text-[11.5px] min-w-0 w-full"
        >
          {/* Active Point Label */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Crosshair className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
              {selectedLandmarkDef.abbr} · {selectedLandmarkDef.name.split(' (')[0]}
            </span>
          </div>

          {/* Scrollable Demarcated Chip Strip */}
          <div
            ref={lmStripRef}
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && lmStripRef.current) {
                lmStripRef.current.scrollLeft += e.deltaY;
              }
            }}
            className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth py-0.5"
          >
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300/90 whitespace-nowrap mr-0.5 shrink-0">
              2-Pt Align:
            </span>
            {anchorItems.map((lm) => {
              const isSel = lm.id === selectedLandmarkId;
              const isPlotted = Boolean(state.photoLandmarks[lm.id]);
              return (
                <button
                  key={lm.id}
                  ref={(el) => {
                    lmChipRefs.current[lm.id] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setSelectedLandmarkId(lm.id);
                    setActiveTool('place');
                  }}
                  title={`${lm.name} — Align anchor (plot on Photo to match Ceph)`}
                  className={`h-6 px-2 rounded-md font-mono text-[11px] font-semibold border whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors cursor-pointer ${
                    isSel
                      ? 'bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 border-emerald-500 dark:border-emerald-200 shadow-xs'
                      : isPlotted
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-400/50 hover:border-emerald-400'
                      : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 border-emerald-300/80 dark:border-emerald-400/30 hover:border-emerald-500'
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
                  {lm.abbr}
                </button>
              );
            })}

            <div className="w-px h-3.5 bg-slate-300 dark:bg-white/[0.16] mx-1 shrink-0" />
            <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap mr-0.5 shrink-0">
              Optional:
            </span>
            {optionalItems.map((lm) => {
              const isSel = lm.id === selectedLandmarkId;
              const isPlotted = Boolean(state.photoLandmarks[lm.id]);
              return (
                <button
                  key={lm.id}
                  ref={(el) => {
                    lmChipRefs.current[lm.id] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setSelectedLandmarkId(lm.id);
                    setActiveTool('place');
                  }}
                  title={`${lm.name} — ${lm.unlocks}`}
                  className={`h-6 px-2 rounded-md font-mono text-[11px] font-semibold border whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors cursor-pointer ${
                    isSel
                      ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 border-sky-500 dark:border-sky-200'
                      : isPlotted
                      ? 'bg-pink-50 dark:bg-slate-950 text-pink-900 dark:text-slate-200 border-pink-300 dark:border-pink-400/35 hover:border-pink-400'
                      : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-white/[0.08] hover:border-slate-400 dark:hover:border-white/[0.22]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isSel
                        ? 'bg-white dark:bg-slate-950'
                        : isPlotted
                        ? 'bg-pink-500 dark:bg-pink-400'
                        : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  />
                  {lm.abbr}
                </button>
              );
            })}
          </div>

          {/* Right Action: Clear + Align to Ceph CTA */}
          <div className="flex items-center gap-1 shrink-0">
            {placed && (
              <ClinicalTooltip
                placement="bottom"
                label={`Clear ${selectedLandmarkDef.abbr} on Photo`}
                hint="Remove only this photo anchor without altering your Ceph points"
              >
                <button
                  type="button"
                  aria-label="Clear selected photo point"
                  onClick={() => clearPoint(selectedLandmarkDef.id)}
                  className="w-6 h-6 rounded-md bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-400/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/25 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </ClinicalTooltip>
            )}
            <ClinicalTooltip
              placement="bottom"
              accent="emerald"
              label="Align Photo to Ceph"
              hint="Compute upright registration from plotted anchors and open Step 3 Overlay"
            >
              <button
                type="button"
                data-testid="photo-space-auto-align-btn"
                onClick={handleAutoAlignPhoto}
                className={`h-6 px-2.5 rounded-md font-semibold text-[11px] whitespace-nowrap flex items-center gap-1 transition-all cursor-pointer ${
                  readyToAlign
                    ? 'bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 ring-2 ring-emerald-400/50 dark:ring-emerald-300/60 shadow-xs'
                    : 'bg-white dark:bg-white/[0.08] border border-slate-300 dark:border-white/[0.14] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.14]'
                }`}
              >
                <Wand2 className="w-3 h-3" />
                <span>Align to X-Ray &rarr;</span>
              </button>
            </ClinicalTooltip>
          </div>
        </div>
      );
    }

    // Step 1: Ceph Space — Horizontal Landmark Strip
    const placed = Boolean(getPoint(selectedLandmarkDef.id));
    const cephsPlaced = activeLandmarksList.filter((l) => Boolean(state.landmarks[l.id])).length;
    return (
      <div
        data-testid="ceph-step-strip"
        className="flex items-center gap-2 text-[11.5px] min-w-0 w-full"
      >
        <div className="flex items-center gap-1.5 shrink-0">
          <Crosshair className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
          <span className="font-semibold text-sky-800 dark:text-sky-300 whitespace-nowrap">
            {selectedLandmarkDef.abbr} · {selectedLandmarkDef.name.split(' (')[0]}
          </span>
          <span className="hidden lg:inline font-mono text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {cephsPlaced}/{activeLandmarksList.length}
          </span>
        </div>

        <div
          ref={lmStripRef}
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && lmStripRef.current) {
              lmStripRef.current.scrollLeft += e.deltaY;
            }
          }}
          className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth py-0.5"
        >
          {activeLandmarksList.map((lm, idx) => {
            const isSel = lm.id === selectedLandmarkId;
            const isPlotted = Boolean(state.landmarks[lm.id]);
            const prevGroup = idx > 0 ? activeLandmarksList[idx - 1].group : lm.group;
            return (
              <React.Fragment key={lm.id}>
                {idx > 0 && lm.group !== prevGroup && (
                  <div className="w-px h-3.5 bg-slate-300 dark:bg-white/[0.16] mx-0.5 shrink-0" />
                )}
                <button
                  ref={(el) => {
                    lmChipRefs.current[lm.id] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setSelectedLandmarkId(lm.id);
                    setActiveTool('place');
                  }}
                  title={`${lm.name} — ${lm.unlocks}`}
                  className={`h-6 px-2 rounded-md font-mono text-[11px] font-semibold border whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors cursor-pointer ${
                    isSel
                      ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 border-sky-500 dark:border-sky-200 shadow-xs'
                      : isPlotted
                      ? 'bg-emerald-50 dark:bg-slate-950 text-emerald-900 dark:text-slate-200 border-emerald-300 dark:border-emerald-400/35 hover:border-emerald-400 dark:hover:border-white/[0.25]'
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
                  {lm.abbr}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <ClinicalTooltip
            placement="bottom"
            label="Previous Landmark"
            hint="Step backward through the cephalometric plotting sequence"
          >
            <button
              type="button"
              onClick={() => stepLandmark(-1)}
              aria-label="Previous Landmark"
              className="w-6 h-6 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.25] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </ClinicalTooltip>
          <ClinicalTooltip
            placement="bottom"
            label="Next Landmark"
            hint="Advance to the next cephalometric landmark to plot"
          >
            <button
              type="button"
              onClick={() => stepLandmark(1)}
              aria-label="Next Landmark"
              className="w-6 h-6 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/[0.25] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </ClinicalTooltip>
          {placed && (
            <ClinicalTooltip
              placement="bottom"
              label={`Clear ${selectedLandmarkDef.abbr}`}
              hint="Remove this cephalometric landmark so you can re-plot it cleanly"
            >
              <button
                type="button"
                aria-label="Clear selected landmark"
                onClick={() => clearPoint(selectedLandmarkDef.id)}
                className="w-6 h-6 rounded-md bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-400/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/25 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </ClinicalTooltip>
          )}
          <ClinicalTooltip
            placement="bottom"
            accent="emerald"
            label="Step 2: Plot Photo Anchors"
            hint="Switch to independent Photo Space to align the patient profile photo"
          >
            <button
              type="button"
              onClick={() => selectStepMode('photo')}
              className="h-6 px-2.5 rounded-md bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 font-semibold text-[11px] whitespace-nowrap hover:brightness-105 cursor-pointer"
            >
              Photo &rarr;
            </button>
          </ClinicalTooltip>
        </div>
      </div>
    );
  }, [
    activeTool,
    isPhotoEditingSpace,
    selectedLandmarkDef,
    selectedLandmarkId,
    activeLandmarksList,
    alignStatus,
    getPoint,
    stepLandmark,
    clearPoint,
    state,
    cephOpacity,
    activeSectionId,
    vtoPlan.enabled,
    onUpdateState,
    updateVtoPlan,
    mmPerPx,
    handleAutoAlignPhoto,
    selectStepMode,
    requestOpenDrawerSection,
    landmarkAnomalies,
    onShowGestureToast,
  ]);

  // Grouped landmarks for the Points Inspector tab (adapts cleanly to Photo Space vs Ceph Space)
  const groupedLandmarks = useMemo(() => {
    if (isPhotoEditingSpace) {
      const anchors = activeLandmarksList.filter((l) => l.alignAnchor);
      const softOther = activeLandmarksList.filter(
        (l) => l.sharedWithPhoto && !l.alignAnchor
      );
      const photoOnly = activeLandmarksList.filter((l) => l.photoOnly);
      const calib = activeLandmarksList.filter((l) => l.group === 'calib');
      return [
        { key: 'anchors', label: 'Alignment Anchors (Photo Space)', color: '#34d399', items: anchors },
        { key: 'soft', label: 'Soft Tissue Profile (Photo)', color: '#38bdf8', items: softOther },
        { key: 'photo', label: 'Photographic Proportions', color: '#f472b6', items: photoOnly },
        { key: 'calib', label: 'Photo Scale (Optional)', color: '#fbbf24', items: calib },
      ].filter((entry) => entry.items.length > 0);
    }

    const groups: CephLandmarkGroup[] = ['calib', 'skeletal', 'dental', 'soft', 'photo'];
    return groups
      .map((g) => ({
        key: g,
        label: GROUP_LABELS[g],
        color: GROUP_COLORS[g],
        items: activeLandmarksList.filter((l) => l.group === g),
      }))
      .filter((entry) => entry.items.length > 0);
  }, [activeLandmarksList, isPhotoEditingSpace]);

  const placedCount = useMemo(() => {
    return activeLandmarksList.filter((l) => Boolean(getPoint(l.id))).length;
  }, [activeLandmarksList, getPoint]);

  const handleQuickJsonImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseCephCaseJson(text);
      if (!parsed) {
        onShowGestureToast('Invalid .inkd.json tracing file');
        return;
      }
      onUpdateState(parsed.state, true);
      if (parsed.meta) {
        onUpdatePatientMeta({
          ...patientMeta,
          patientName: parsed.meta.patientName ?? patientMeta.patientName,
          age: parsed.meta.age ?? patientMeta.age,
          sex: parsed.meta.sex ?? patientMeta.sex,
          recordId: parsed.meta.recordId ?? patientMeta.recordId,
        });
      }
      onShowGestureToast('Imported .inkd.json tracing');
    };
    reader.readAsText(file);
  };

  // =========================================================================
  // DOCKED GLASS DRAWER SECTIONS (Points · Layers · Analysis) + FLOATING VTO
  // =========================================================================
  const activeTierLabel = isPhotoEditingSpace
    ? 'Photo Space'
    : state.depthMode === 'quick'
    ? 'Quick Core'
    : 'Deep Suite';

  const sections: DrawerSectionItem[] = [
    {
      id: 'points',
      label: 'Points',
      title: isPhotoEditingSpace ? 'Photo Space Landmarks' : 'Cephalometric Landmarks',
      icon: <Crosshair className="w-3.5 h-3.5" />,
      accent: 'sky',
      content: (
        <div className="space-y-3">
          {/* Depth Switch (Quick Core vs Deep Suite) in Ceph/Overlay, or Photo Space card in Photo step */}
          {!isPhotoEditingSpace ? (
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex items-center rounded-xl bg-slate-200/80 dark:bg-slate-950/75 border border-slate-300/80 dark:border-white/[0.12] p-0.5 flex-1"
                role="group"
                aria-label="Analysis depth mode"
              >
                <button
                  type="button"
                  data-testid="ceph-depth-quick"
                  onClick={() => onUpdateState({ ...state, depthMode: 'quick' }, false)}
                  className={`flex-1 min-h-[30px] px-2 rounded-lg text-xs font-semibold transition-colors ${
                    state.depthMode === 'quick'
                      ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  Quick Core
                </button>
                <button
                  type="button"
                  data-testid="ceph-depth-deep"
                  onClick={() => onUpdateState({ ...state, depthMode: 'deep' }, false)}
                  className={`flex-1 min-h-[30px] px-2 rounded-lg text-xs font-semibold transition-colors ${
                    state.depthMode === 'deep'
                      ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  Full Suite
                </button>
              </div>
            </div>
          ) : (
            <div
              data-testid="photo-space-banner"
              className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-400/35 text-xs text-emerald-950 dark:text-emerald-100 space-y-2"
            >
              <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                Step 2 · Independent Photo Space
              </div>
              <div className="text-slate-700 dark:text-slate-300 leading-snug">
                Ceph points stay locked. Place <strong>Pn</strong> (Nose Tip) and{' '}
                <strong>Pog&apos;</strong> (Chin) on the photo, then click Align to X-Ray.
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => photoUploadRef.current?.click()}
                  className="min-h-[32px] px-2 rounded-lg bg-white dark:bg-white/[0.08] border border-emerald-300/80 dark:border-white/[0.12] text-slate-900 dark:text-slate-100 font-semibold flex items-center justify-center gap-1 hover:bg-emerald-100/60 dark:hover:bg-white/[0.14]"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
                  <span>Add Photo</span>
                </button>
                <button
                  type="button"
                  onClick={onUseProfileStudioPhoto}
                  disabled={!profileStudioCanvas}
                  className="min-h-[32px] px-2 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-300 dark:border-white/[0.12] text-slate-900 dark:text-slate-100 font-semibold flex items-center justify-center gap-1 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-white/[0.14]"
                >
                  <Camera className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
                  <span>Use Profile</span>
                </button>
              </div>
            </div>
          )}

          {/* Active Space Counter */}
          <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
            <span data-testid="ceph-points-counter" className="font-mono tabular-nums">
              {placedCount} / {activeLandmarksList.length} placed · {activeTierLabel}
            </span>
            {placedCount < activeLandmarksList.length && (
              <button
                type="button"
                data-testid="ceph-next-unplaced-btn"
                onClick={jumpToNextUnplaced}
                className="text-emerald-700 dark:text-emerald-300 hover:underline font-semibold"
              >
                Next Missing
              </button>
            )}
          </div>

          {/* Selected Landmark Micro-Nudge D-Pad + Clinical Unlock Explanation */}
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  <span
                    className="font-mono mr-1.5"
                    style={{
                      color:
                        isPhotoEditingSpace && selectedLandmarkDef.alignAnchor
                          ? '#059669'
                          : GROUP_COLORS[selectedLandmarkDef.group],
                    }}
                  >
                    {selectedLandmarkDef.abbr}
                  </span>
                  {selectedLandmarkDef.name}
                </div>
                <div className="text-[11px] text-sky-700 dark:text-sky-300/90 truncate">
                  Unlocks: {selectedLandmarkDef.unlocks}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="Nudge Left"
                  onClick={() => nudgeSelectedLandmark(-1, 0)}
                  className="w-7 h-7 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.14] flex items-center justify-center"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    aria-label="Nudge Up"
                    onClick={() => nudgeSelectedLandmark(0, -1)}
                    className="w-7 h-6 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.14] flex items-center justify-center"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Nudge Down"
                    onClick={() => nudgeSelectedLandmark(0, 1)}
                    className="w-7 h-6 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.14] flex items-center justify-center"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Nudge Right"
                  onClick={() => nudgeSelectedLandmark(1, 0)}
                  className="w-7 h-7 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.14] flex items-center justify-center"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
              {selectedLandmarkDef.definition}
            </div>
          </div>

          {/* Calibration Quick Input (Space-Aware) */}
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                {isPhotoEditingSpace ? 'Photo Scale (mm)' : 'X-Ray Ruler Calibration'}
              </div>
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 truncate">
                {isPhotoEditingSpace
                  ? photoResult.scaleSource === 'photo' && mmPerPx
                    ? `${(1 / mmPerPx).toFixed(2)} px/mm (Photo ruler)`
                    : photoResult.scaleSource === 'ceph_registered' && mmPerPx
                    ? `${(1 / mmPerPx).toFixed(2)} px/mm (From Ceph)`
                    : 'Auto-synced once aligned to X-Ray'
                  : mmPerPx
                  ? `${(1 / mmPerPx).toFixed(2)} px/mm verified`
                  : 'Uncalibrated (angles only)'}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                type="number"
                min={1}
                max={300}
                value={
                  isPhotoEditingSpace
                    ? state.photoCalibrationMm ?? ''
                    : state.calibrationMm ?? ''
                }
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateState(
                    isPhotoEditingSpace
                      ? { ...state, photoCalibrationMm: val > 0 ? val : null }
                      : { ...state, calibrationMm: val > 0 ? val : null },
                    true
                  );
                }}
                placeholder="mm"
                className="w-16 h-8 px-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.14] text-xs font-mono text-slate-900 dark:text-white text-right"
              />
              <span className="text-xs text-slate-600 dark:text-slate-400">mm</span>
            </div>
          </div>

          {/* Grouped Landmark Checklist */}
          <div className="space-y-2.5">
            {groupedLandmarks.map(({ key, label, color, items }) => (
              <div key={key} className="space-y-1">
                <div
                  className="text-[11px] font-bold tracking-wide uppercase"
                  style={{ color }}
                >
                  {label}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {items.map((lm) => {
                    const isPlaced = Boolean(getPoint(lm.id));
                    const isSelected = lm.id === selectedLandmarkId;
                    return (
                      <button
                        key={lm.id}
                        type="button"
                        data-testid={`ceph-lm-btn-${lm.id}`}
                        title={`${lm.name} — ${lm.definition} · Unlocks: ${lm.unlocks}`}
                        onClick={() => {
                          setSelectedLandmarkId(lm.id);
                          if (!isPlaced) setActiveTool('place');
                        }}
                        className={`min-h-[34px] px-2 rounded-lg text-left text-xs border flex items-center justify-between gap-1 transition-colors ${
                          isSelected
                            ? 'bg-sky-50 dark:bg-sky-400/20 border-sky-500 dark:border-sky-400 text-sky-950 dark:text-white font-semibold'
                            : 'bg-white dark:bg-white/[0.03] border-slate-200 dark:border-white/[0.08] text-slate-800 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        <span className="truncate">
                          <strong className="font-mono mr-1">{lm.abbr}</strong>
                          <span className="text-slate-500 dark:text-slate-400">
                            {lm.name.split(' ')[0]}
                          </span>
                        </span>
                        {isPlaced && (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Portable .inkd.json Export/Import */}
          <div className="pt-2 border-t border-slate-200 dark:border-white/[0.1] flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const raw = serializeCephCaseJson(state, patientMeta);
                const blob = new Blob([raw], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'inKD_Ceph_Case.inkd.json';
                a.click();
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                onShowGestureToast('Saved .inkd.json tracing');
              }}
              className="flex-1 min-h-[36px] px-2.5 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-300 dark:border-white/[0.12] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.12] flex items-center justify-center gap-1.5"
            >
              <FileJson className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
              <span>Save JSON</span>
            </button>
            <button
              type="button"
              onClick={() => jsonImportRef.current?.click()}
              className="flex-1 min-h-[36px] px-2.5 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-300 dark:border-white/[0.12] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.12] flex items-center justify-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
              <span>Load JSON</span>
            </button>
          </div>
        </div>
      ),
    },
    {
      id: 'layers',
      label: 'Layers',
      title: 'Layer Opacity & Visibility',
      icon: <Layers className="w-3.5 h-3.5" />,
      accent: 'amber',
      content: (
        <div className="space-y-3">
          {/* 1-Tap Thematic View Mix Presets */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-amber-800 dark:text-amber-300/90">
              Quick View Mix
            </div>
            <div className="grid grid-cols-4 gap-1">
              <button
                type="button"
                data-testid="layers-mix-face"
                onClick={() =>
                  onUpdateState(
                    {
                      ...state,
                      viewMode: 'blend',
                      tracingOnly: false,
                      cephOpacity: 0,
                      photoTransform: { ...state.photoTransform, opacity: 1 },
                    },
                    false
                  )
                }
                className={`min-h-[32px] px-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  !state.tracingOnly &&
                  state.viewMode === 'blend' &&
                  cephOpacity <= 0.05 &&
                  state.photoTransform.opacity >= 0.9
                    ? 'bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 border-emerald-500 dark:border-emerald-200'
                    : 'bg-emerald-50 dark:bg-emerald-400/10 border-emerald-300 dark:border-emerald-400/30 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-400/20'
                }`}
              >
                Face
              </button>
              <button
                type="button"
                data-testid="layers-mix-blend"
                onClick={() =>
                  onUpdateState(
                    {
                      ...state,
                      viewMode: 'blend',
                      tracingOnly: false,
                      cephOpacity: 1,
                      photoTransform: { ...state.photoTransform, opacity: 0.62 },
                    },
                    false
                  )
                }
                className={`min-h-[32px] px-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  !state.tracingOnly &&
                  state.viewMode === 'blend' &&
                  cephOpacity > 0.2 &&
                  state.photoTransform.opacity > 0.15 &&
                  state.photoTransform.opacity < 0.9
                    ? 'bg-violet-600 dark:bg-violet-400 text-white dark:text-slate-950 border-violet-500 dark:border-violet-200'
                    : 'bg-violet-50 dark:bg-violet-400/10 border-violet-300 dark:border-violet-400/30 text-violet-800 dark:text-violet-200 hover:bg-violet-100 dark:hover:bg-violet-400/20'
                }`}
              >
                Blend
              </button>
              <button
                type="button"
                data-testid="layers-mix-xray"
                onClick={() =>
                  onUpdateState(
                    {
                      ...state,
                      viewMode: 'blend',
                      tracingOnly: false,
                      cephOpacity: 1,
                      photoTransform: { ...state.photoTransform, opacity: 0 },
                    },
                    false
                  )
                }
                className={`min-h-[32px] px-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  !state.tracingOnly &&
                  (state.viewMode === 'ceph' ||
                    (state.viewMode === 'blend' &&
                      cephOpacity > 0.5 &&
                      state.photoTransform.opacity <= 0.05))
                    ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 border-sky-500 dark:border-sky-200'
                    : 'bg-sky-50 dark:bg-sky-400/10 border-sky-300 dark:border-sky-400/30 text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-400/20'
                }`}
              >
                X-Ray
              </button>
              <button
                type="button"
                data-testid="layers-mix-acetate"
                onClick={() =>
                  onUpdateState({ ...state, tracingOnly: !state.tracingOnly }, false)
                }
                className={`min-h-[32px] px-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  state.tracingOnly
                    ? 'bg-amber-600 dark:bg-amber-400 text-white dark:text-slate-950 border-amber-500 dark:border-amber-200'
                    : 'bg-amber-50 dark:bg-amber-400/10 border-amber-300 dark:border-amber-400/30 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-400/20'
                }`}
              >
                Lines
              </button>
            </div>
          </div>

          {/* Thematic Master Opacity Sliders with − / + Steppers */}
          <div className="space-y-3 p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08]">
            {/* Facial Photo Layer */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateState(
                      {
                        ...state,
                        viewMode: state.viewMode === 'ceph' ? 'blend' : state.viewMode,
                        tracingOnly: false,
                        photoTransform: {
                          ...state.photoTransform,
                          opacity: state.photoTransform.opacity > 0.05 ? 0 : 0.65,
                        },
                      },
                      false
                    )
                  }
                  className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
                >
                  {state.photoTransform.opacity > 0.05 && !state.tracingOnly ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                  )}
                  <span>Facial Photo</span>
                </button>
              </div>
              <StepperSlider
                compact
                label="Opacity"
                testId="layers-photo-opacity"
                value={Math.round(state.photoTransform.opacity * 100)}
                valueDisplay={`${Math.round(state.photoTransform.opacity * 100)}%`}
                min={0}
                max={100}
                step={5}
                accent="emerald"
                onChange={(val) =>
                  onUpdateState(
                    {
                      ...state,
                      viewMode: state.viewMode === 'ceph' ? 'blend' : state.viewMode,
                      tracingOnly: false,
                      photoTransform: {
                        ...state.photoTransform,
                        opacity: val / 100,
                      },
                    },
                    false
                  )
                }
              />
            </div>

            {/* Ceph X-Ray Layer */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateState(
                      {
                        ...state,
                        tracingOnly: false,
                        cephOpacity: cephOpacity > 0.05 ? 0 : 1,
                      },
                      false
                    )
                  }
                  className="flex items-center gap-1.5 font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                >
                  {cephOpacity > 0.05 && !state.tracingOnly ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                  )}
                  <span>Ceph X-Ray</span>
                </button>
              </div>
              <StepperSlider
                compact
                label="Opacity"
                testId="layers-ceph-opacity"
                value={Math.round(cephOpacity * 100)}
                valueDisplay={`${Math.round(cephOpacity * 100)}%`}
                min={0}
                max={100}
                step={5}
                accent="sky"
                onChange={(val) =>
                  onUpdateState(
                    {
                      ...state,
                      tracingOnly: false,
                      cephOpacity: val / 100,
                    },
                    false
                  )
                }
              />
            </div>

            {/* Tracings Layer */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  data-testid="layers-tracings-toggle"
                  onClick={() =>
                    onUpdateState({ ...state, showTracings: !showTracings }, false)
                  }
                  className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300 hover:underline"
                >
                  {showTracings ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                  )}
                  <span>Tracings &amp; Lines</span>
                </button>
              </div>
              <StepperSlider
                compact
                label="Visibility"
                testId="layers-tracing-opacity"
                value={showTracings ? Math.round(tracingOpacity * 100) : 0}
                valueDisplay={showTracings ? `${Math.round(tracingOpacity * 100)}%` : 'OFF'}
                min={0}
                max={100}
                step={5}
                accent="amber"
                onChange={(pct) =>
                  onUpdateState(
                    {
                      ...state,
                      showTracings: pct > 0,
                      tracingOpacity: pct / 100,
                    },
                    false
                  )
                }
              />
            </div>
          </div>

          {/* Individual Tracing Sub-Layers */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-300">
                Tracing Sub-Layers
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateState({ ...state, showLandmarks: !showLandmarks }, false)
                }
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                  showLandmarks
                    ? 'bg-sky-50 dark:bg-sky-400/18 border-sky-300 dark:border-sky-400/50 text-sky-800 dark:text-sky-200'
                    : 'bg-white dark:bg-white/[0.04] border-slate-300 dark:border-white/[0.1] text-slate-600 dark:text-slate-400'
                }`}
              >
                Dots: {showLandmarks ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['cranialBase', 'Cranial Base'],
                  ['skeletalAp', 'Skeletal AP'],
                  ['verticalPlanes', 'Vertical / MP'],
                  ['dentalAxes', 'Dental Axes'],
                  ['softTissue', 'Soft Tissue'],
                  ['arnettTvl', 'Arnett TVL'],
                  ['photoGuides', 'Photo Thirds'],
                  ['angleArcs', 'Angle Labels'],
                ] as Array<[keyof CephWorkspaceState['traceLayers'], string]>
              ).map(([key, label]) => {
                const on = state.traceLayers[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      onUpdateState(
                        {
                          ...state,
                          showTracings: true,
                          traceLayers: { ...state.traceLayers, [key]: !on },
                        },
                        false
                      )
                    }
                    className={`min-h-[34px] px-2 rounded-lg text-xs font-semibold border flex items-center justify-between gap-1 transition-colors ${
                      on && showTracings
                        ? 'bg-amber-50 dark:bg-amber-400/15 border-amber-300 dark:border-amber-400/50 text-amber-900 dark:text-amber-100'
                        : 'bg-white dark:bg-white/[0.03] border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <span className="truncate">{label}</span>
                    {on && showTracings ? (
                      <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Label Style & Radiograph Optics */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-400">
              Landmark Labels
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['abbr', 'Short'],
                  ['full', 'Full'],
                  ['none', 'Hide'],
                ] as Array<[CephWorkspaceState['labelMode'], string]>
              ).map(([mode, lbl]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateState({ ...state, labelMode: mode }, false)}
                  className={`min-h-[32px] rounded-lg text-xs font-semibold border transition-colors ${
                    state.labelMode === mode
                      ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 border-sky-500 dark:border-sky-200'
                      : 'bg-white dark:bg-white/[0.04] border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-400">
              X-Ray Contrast
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['original', 'Original'],
                  ['radiograph_crisp', 'Crisp Bone'],
                  ['inverted_xray', 'Invert'],
                ] as Array<[CephWorkspaceState['radiographFilter'], string]>
              ).map(([flt, lbl]) => (
                <button
                  key={flt}
                  type="button"
                  onClick={() => onUpdateState({ ...state, radiographFilter: flt }, false)}
                  className={`min-h-[32px] rounded-lg text-xs font-semibold border transition-colors ${
                    state.radiographFilter === flt
                      ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 border-sky-500 dark:border-sky-200'
                      : 'bg-white dark:bg-white/[0.04] border-slate-300 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Collapsible Photo Alignment Fine-Tune */}
          <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] p-2.5 space-y-2">
            <button
              type="button"
              onClick={() => setOverlayFineTuneExpanded((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-300"
            >
              <span>Photo Alignment Fine-Tune</span>
              {overlayFineTuneExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            {overlayFineTuneExpanded && (
              <div className="space-y-2.5 pt-1">
                <StepperSlider
                  compact
                  label="Photo Scale"
                  value={Math.round(state.photoTransform.scale * 100)}
                  valueDisplay={`${Math.round(state.photoTransform.scale * 100)}%`}
                  min={40}
                  max={200}
                  step={2}
                  accent="emerald"
                  onChange={(val) =>
                    onUpdateState(
                      {
                        ...state,
                        photoTransform: {
                          ...state.photoTransform,
                          scale: val / 100,
                        },
                      },
                      false
                    )
                  }
                />

                <StepperSlider
                  compact
                  label="Photo Rotation"
                  value={Number(
                    Math.max(
                      -45,
                      Math.min(45, ((state.photoTransform?.rotRad ?? 0) * 180) / Math.PI)
                    ).toFixed(1)
                  )}
                  valueDisplay={`${Math.max(
                    -45,
                    Math.min(45, ((state.photoTransform?.rotRad ?? 0) * 180) / Math.PI)
                  ).toFixed(1)}°`}
                  min={-45}
                  max={45}
                  step={0.5}
                  accent="emerald"
                  onChange={(deg) =>
                    onUpdateState(
                      {
                        ...state,
                        photoTransform: {
                          ...state.photoTransform,
                          rotRad: (deg * Math.PI) / 180,
                        },
                      },
                      false
                    )
                  }
                />

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onUseProfileStudioPhoto}
                    disabled={!profileStudioCanvas}
                    className="flex-1 min-h-[32px] px-2 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.12] text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-white/[0.12]"
                  >
                    Use Profile Photo
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateState(
                        { ...state, photoTransform: { ...DEFAULT_PHOTO_TRANSFORM } },
                        true
                      )
                    }
                    className="min-h-[32px] px-2.5 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.12] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.12]"
                  >
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      id: 'summary',
      label: 'Analysis',
      title: 'Clinical Analysis & Reports',
      icon: <FileText className="w-3.5 h-3.5" />,
      accent: 'emerald',
      content: (
        <div className="space-y-3">
          {/* Norm Pack Selector */}
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-400">
              Population Norm Pack
            </span>
            <select
              value={state.normPack}
              onChange={(e) =>
                onUpdateState(
                  { ...state, normPack: e.target.value as NormPackId },
                  true
                )
              }
              className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.14] text-xs font-medium text-slate-900 dark:text-white"
            >
              {(Object.keys(NORM_PACKS) as NormPackId[]).map((id) => (
                <option key={id} value={id}>
                  {NORM_PACKS[id].label}
                </option>
              ))}
            </select>
          </label>

          {/* Automated Impression */}
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.08] border border-emerald-200 dark:border-emerald-400/25 space-y-1">
            <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              Diagnostic Impression
            </div>
            <ul className="space-y-1 text-xs text-slate-800 dark:text-slate-200 list-disc pl-4">
              {summaryLines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>

          {/* Core Screening Readout */}
          <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06] rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-950/60 text-xs">
            {['SNA', 'SNB', 'ANB', 'Wits', 'FMA', 'SNGoGn', 'U1SN', 'IMPA', 'ULE', 'LLE'].map(
              (key) => {
                const row = CEPH_SECTIONS.flatMap((s) => s.rows).find((r) => r.key === key);
                if (!row) return null;
                const ev = evaluateMeasurement(
                  row,
                  cephResult.values[key],
                  state.normPack,
                  cephResult.calibrated
                );
                return (
                  <div
                    key={key}
                    className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                  >
                    <span className="text-slate-700 dark:text-slate-300 truncate">
                      {row.label}
                    </span>
                    <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                      <span
                        className={
                          ev.status === 'high'
                            ? 'text-rose-700 dark:text-rose-300 font-semibold'
                            : ev.status === 'low'
                            ? 'text-sky-700 dark:text-sky-300 font-semibold'
                            : ev.status === 'borderline_high' || ev.status === 'borderline_low'
                            ? 'text-amber-700 dark:text-amber-300 font-semibold'
                            : ev.status === 'normal'
                            ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                            : 'text-slate-400 dark:text-slate-500'
                        }
                      >
                        {isNum(ev.value) ? `${ev.value.toFixed(1)}${row.unit}` : '—'}
                      </span>
                      {ev.status !== 'na' && (
                        <span
                          className={`text-[10px] uppercase font-bold ${
                            ev.status === 'borderline_high' || ev.status === 'borderline_low'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {ev.status === 'normal'
                            ? 'OK'
                            : ev.status === 'borderline_high' || ev.status === 'borderline_low'
                            ? 'BDR'
                            : ev.status}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }
            )}
          </div>

          {/* Photographic Proportions Readout */}
          {(['thirdU', 'thirdM', 'thirdL', 'nasolabialP', 'convexityP', 'goodeRatio'].some(
            (k) => isNum(photoResult.values[k])
          )) && (
            <div className="space-y-1">
              <div className="text-[11px] font-bold text-pink-700 dark:text-pink-300 uppercase tracking-wide">
                Photographic Proportions
              </div>
              <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06] rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-950/60 text-xs">
                {['thirdU', 'thirdM', 'thirdL', 'nasolabialP', 'convexityP', 'goodeRatio'].map(
                  (key) => {
                    const row = PHOTO_SECTION.rows.find((r) => r.key === key);
                    if (!row) return null;
                    const ev = evaluateMeasurement(
                      row,
                      photoResult.values[key],
                      state.normPack,
                      photoResult.calibrated
                    );
                    return (
                      <div
                        key={key}
                        className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-slate-700 dark:text-slate-300 truncate">
                          {row.label}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {isNum(ev.value) ? `${ev.value.toFixed(1)}${row.unit}` : '—'}
                        </span>
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="w-full min-h-[42px] px-3 rounded-xl bg-emerald-600 dark:bg-gradient-to-b dark:from-emerald-300 dark:to-emerald-400 text-white dark:text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 shadow-md hover:brightness-105"
          >
            <FileText className="w-4 h-4" />
            <span>Open Full Report &amp; Exports</span>
          </button>
        </div>
      ),
    },
  ];

  // Patient Consultation Mode Controls
  const patientBarControls = (
    <div className="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        data-testid="patient-toggle-tracings-btn"
        onClick={() => onUpdateState({ ...state, showTracings: !showTracings }, false)}
        className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 whitespace-nowrap transition-colors ${
          showTracings
            ? 'bg-amber-50 dark:bg-amber-400/20 border-amber-300 dark:border-amber-400/50 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-400/30'
            : 'bg-white dark:bg-white/[0.06] border-slate-300 dark:border-white/[0.12] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.12]'
        }`}
      >
        {showTracings ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        <span>{showTracings ? 'Tracings ON' : 'Tracings OFF'}</span>
      </button>

      <button
        type="button"
        data-testid="patient-layers-btn"
        onClick={() => setPatientPopover((p) => (p === 'layers' ? 'none' : 'layers'))}
        className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 whitespace-nowrap transition-colors ${
          patientPopover === 'layers'
            ? 'bg-amber-600 dark:bg-amber-400 text-white dark:text-slate-950 border-amber-500 dark:border-amber-200'
            : 'bg-white dark:bg-white/[0.06] border-slate-300 dark:border-white/[0.12] text-amber-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-400/15'
        }`}
      >
        <Layers className="w-3.5 h-3.5" />
        <span>Layers</span>
      </button>
    </div>
  );

  const patientFloatingPanel =
    patientPopover === 'layers' ? (
      <div
        data-testid="patient-layers-popover"
        className="w-[340px] max-w-[92vw] p-3.5 rounded-2xl bg-white/95 dark:bg-slate-950/92 backdrop-blur-xl border border-amber-300 dark:border-amber-400/35 shadow-xl dark:shadow-[0_18px_48px_rgba(0,0,0,0.72)] space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
            <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
            <span>Patient View Layers</span>
          </div>
          <button
            type="button"
            aria-label="Close Layers Panel"
            onClick={() => setPatientPopover('none')}
            className="w-7 h-7 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            data-testid="patient-mix-face"
            onClick={() =>
              onUpdateState(
                {
                  ...state,
                  viewMode: 'blend',
                  tracingOnly: false,
                  cephOpacity: 0,
                  photoTransform: { ...state.photoTransform, opacity: 1 },
                },
                false
              )
            }
            className="min-h-[34px] rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-400/18 border border-emerald-300 dark:border-emerald-400/45 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-400/28"
          >
            Face Only
          </button>
          <button
            type="button"
            data-testid="patient-mix-blend"
            onClick={() =>
              onUpdateState(
                {
                  ...state,
                  viewMode: 'blend',
                  tracingOnly: false,
                  cephOpacity: 1,
                  photoTransform: { ...state.photoTransform, opacity: 0.65 },
                },
                false
              )
            }
            className="min-h-[34px] rounded-xl text-xs font-semibold bg-violet-50 dark:bg-violet-400/18 border border-violet-300 dark:border-violet-400/45 text-violet-800 dark:text-violet-200 hover:bg-violet-100 dark:hover:bg-violet-400/28"
          >
            Blend
          </button>
          <button
            type="button"
            data-testid="patient-mix-xray"
            onClick={() =>
              onUpdateState(
                {
                  ...state,
                  viewMode: 'blend',
                  tracingOnly: false,
                  cephOpacity: 1,
                  photoTransform: { ...state.photoTransform, opacity: 0 },
                },
                false
              )
            }
            className="min-h-[34px] rounded-xl text-xs font-semibold bg-sky-50 dark:bg-sky-400/18 border border-sky-300 dark:border-sky-400/45 text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-400/28"
          >
            X-Ray Only
          </button>
        </div>

        <div className="space-y-2.5">
          <StepperSlider
            compact
            label="Facial Photo"
            value={Math.round(state.photoTransform.opacity * 100)}
            valueDisplay={`${Math.round(state.photoTransform.opacity * 100)}%`}
            min={0}
            max={100}
            step={5}
            accent="emerald"
            onChange={(val) =>
              onUpdateState(
                {
                  ...state,
                  viewMode: 'blend',
                  tracingOnly: false,
                  photoTransform: {
                    ...state.photoTransform,
                    opacity: val / 100,
                  },
                },
                false
              )
            }
          />
          <StepperSlider
            compact
            label="Ceph X-Ray"
            value={Math.round(cephOpacity * 100)}
            valueDisplay={`${Math.round(cephOpacity * 100)}%`}
            min={0}
            max={100}
            step={5}
            accent="sky"
            onChange={(val) =>
              onUpdateState(
                {
                  ...state,
                  tracingOnly: false,
                  cephOpacity: val / 100,
                },
                false
              )
            }
          />
          <StepperSlider
            compact
            label="Tracing Lines"
            value={showTracings ? Math.round(tracingOpacity * 100) : 0}
            valueDisplay={showTracings ? `${Math.round(tracingOpacity * 100)}%` : 'OFF'}
            min={0}
            max={100}
            step={5}
            accent="amber"
            onChange={(pct) =>
              onUpdateState(
                { ...state, showTracings: pct > 0, tracingOpacity: pct / 100 },
                false
              )
            }
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
          {(
            [
              ['softTissue', 'Soft Tissue'],
              ['dentalAxes', 'Dental Axes'],
              ['skeletalAp', 'Skeletal Lines'],
              ['angleArcs', 'Angle Values'],
            ] as Array<[keyof CephWorkspaceState['traceLayers'], string]>
          ).map(([key, label]) => {
            const on = state.traceLayers[key] && showTracings;
            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  onUpdateState(
                    {
                      ...state,
                      showTracings: true,
                      traceLayers: {
                        ...state.traceLayers,
                        [key]: !state.traceLayers[key],
                      },
                    },
                    false
                  )
                }
                className={`min-h-[32px] px-2 rounded-lg text-xs font-semibold border flex items-center justify-between ${
                  on
                    ? 'bg-amber-50 dark:bg-amber-400/15 border-amber-300 dark:border-amber-400/45 text-amber-900 dark:text-amber-100'
                    : 'bg-white dark:bg-white/[0.04] border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-400'
                }`}
              >
                <span>{label}</span>
                {on ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  const quickActions: RailActionItem[] = [
    {
      id: 'vto-minibar',
      label: 'Simulate',
      title: 'Simulate Treatment Plan (Teeth · Jaws · Growth)',
      hint: 'Open floating sliders with − / + controls for Dental, Surgical, and Growth simulation',
      icon: <Sparkles className="w-4 h-4" />,
      active: vtoDeckOpen,
      accent: 'violet',
      showLabel: true,
      testId: 'hud-vto-minibar-btn',
      onClick: handleToggleVtoDeck,
    },
  ];

  // Guided Mode Step Progression
  const cephGuided = useMemo(
    () =>
      resolveCephGuidedSteps({
        hasCeph: Boolean(cephCanvas),
        hasPhoto: Boolean(activePhotoSource),
        landmarkCount: Object.keys(state.landmarks).length,
        photoLandmarkCount: Object.keys(state.photoLandmarks).length,
        hasVto: Boolean(vtoPlan.enabled && isVtoPlanNonZero(vtoPlan)),
        viewMode: state.viewMode,
      }),
    [
      cephCanvas,
      activePhotoSource,
      state.landmarks,
      state.photoLandmarks,
      vtoPlan,
      state.viewMode,
    ]
  );

  const handleSelectCephGuidedStep = useCallback(
    (stepId: string) => {
      if (stepId === 'ceph') {
        selectStepMode('ceph');
        if (!cephCanvas) {
          cephUploadRef.current?.click();
        }
      } else if (stepId === 'photo') {
        selectStepMode('photo');
        if (!activePhotoSource) {
          photoUploadRef.current?.click();
        }
      } else if (stepId === 'trace') {
        selectStepMode(state.viewMode === 'photo' ? 'photo' : 'ceph');
        setActiveTool('place');
        setActiveSectionId('points');
      } else if (stepId === 'simulate') {
        if (activePhotoSource && state.viewMode !== 'blend') {
          selectStepMode('blend');
        }
        setVtoDeckOpen(true);
      } else if (stepId === 'report') {
        setReportOpen(true);
      }
    },
    [selectStepMode, cephCanvas, activePhotoSource, state.viewMode]
  );

  return (
    <>
      <input
        ref={cephUploadRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onUploadCeph(f);
        }}
        className="hidden"
      />
      <input
        ref={photoUploadRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) {
            onUploadPhoto(f);
          }
        }}
        className="hidden"
      />
      <input
        ref={jsonImportRef}
        type="file"
        accept=".json,.inkd.json,application/json"
        onChange={handleQuickJsonImport}
        className="hidden"
      />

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
        tools={tools}
        activeTool={activeTool}
        onSelectTool={(id) => setActiveTool(id as CephTool)}
        quickActions={quickActions}
        sections={sections}
        activeSectionId={activeSectionId}
        onSelectSection={handleSelectDrawerSection}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={onUndo}
        onRedo={onRedo}
        zoom={zoom}
        onSetZoom={handleSetZoom}
        onPanDelta={(dx, dy) =>
          setPan((prev) =>
            clampPanForZoom(zoom, { x: prev.x + dx, y: prev.y + dy }, CANVAS_W, CANVAS_H)
          )
        }
        onZoomIn={() => handleSetZoom(Number((zoom * 1.18).toFixed(2)))}
        onZoomOut={() => handleSetZoom(Number((zoom / 1.18).toFixed(2)))}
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
        guidedSteps={cephGuided.steps}
        nextStepHelper={cephGuided.nextStepHelper}
        onSelectGuidedStep={handleSelectCephGuidedStep}
        openSectionRequest={openSectionRequest}
        stageOverlay={
          !patientMode ? (
            <CephVtoMiniBar
              open={vtoDeckOpen}
              variant="floating"
              onClose={() => setVtoDeckOpen(false)}
              activeTab={vtoDeckTab}
              onSelectTab={setVtoDeckTab}
              vtoPlan={vtoPlan}
              vtoResult={vtoResult}
              normPack={state.normPack}
              onUpdatePlan={updateVtoPlan}
              onScrubPlan={handleScrubVtoPlan}
              onCommitScrub={handleCommitVtoScrub}
              onApplyPreset={handleApplyVtoPreset}
              onResetPlan={() => {
                updateVtoPlan({ ...DEFAULT_CEPH_VTO_PLAN }, true);
                onShowGestureToast('VTO movements reset');
              }}
              hasPhoto={Boolean(activePhotoSource)}
              isPhotoVisibleInOverlay={
                state.viewMode === 'blend' && state.photoTransform.opacity >= 0.15
              }
              onShowFaceOverlay={handleShowFaceOverlayForVto}
              handedness={handedness}
            />
          ) : undefined
        }
        patientBarControls={patientBarControls}
        patientFloatingPanel={patientFloatingPanel}
        shortcutsHelp={CEPH_SHORTCUTS}
        onExportGif={onExportGif}
        exportingGifPct={exportingGifPct}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          data-testid="ceph-studio-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onWheel={handleWheel}
          className={`max-w-full max-h-full rounded-xl bg-[#060911] shadow-md dark:shadow-[0_24px_64px_rgba(0,0,0,0.68)] border border-slate-300/80 dark:border-white/[0.1] touch-none select-none ${
            activeTool === 'pan'
              ? 'cursor-grab'
              : activeTool === 'place' || activeTool === 'calibrate'
              ? 'cursor-crosshair'
              : 'cursor-default'
          }`}
          style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
        />
        {!patientMode && state.viewMode === 'ceph' && !cephCanvas && (
          <ClinicalEmptyCanvasOverlay
            testId="ceph-empty-dropzone"
            accent="sky"
            title="Upload Lateral Cephalogram"
            subtitle="Load the patient's lateral cephalometric X-ray to calibrate the ruler, trace landmarks, and run VTO."
            buttonLabel="Upload Ceph X-Ray"
            onUploadClick={() => cephUploadRef.current?.click()}
            onDropFile={onUploadCeph}
          />
        )}
        {!patientMode && state.viewMode === 'photo' && !activePhotoSource && (
          <ClinicalEmptyCanvasOverlay
            testId="ceph-photo-empty-dropzone"
            accent="emerald"
            title="Upload Lateral Profile Photo"
            subtitle="Shared automatically with Profile Morph. Plot Pn & Pog' anchors to auto-align over the cephalogram."
            buttonLabel="Upload Profile Photo"
            onUploadClick={() => photoUploadRef.current?.click()}
            onDropFile={onUploadPhoto}
          />
        )}
        {!patientMode && state.viewMode === 'blend' && !cephCanvas && !activePhotoSource && (
          <ClinicalEmptyCanvasOverlay
            testId="ceph-blend-empty-dropzone"
            accent="violet"
            title="Upload Ceph X-Ray & Profile Photo"
            subtitle="Superimpose the patient's lateral portrait over their traced radiograph for live Dental, Surgical & Growth VTO."
            buttonLabel="Upload Ceph X-Ray"
            onUploadClick={() => cephUploadRef.current?.click()}
            onDropFile={onUploadCeph}
            secondaryAction={{
              label: 'Upload Profile Photo',
              onClick: () => photoUploadRef.current?.click(),
            }}
          />
        )}
      </StudioShell>

      <CephReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        state={state}
        onUpdateState={onUpdateState}
        patientMeta={patientMeta}
        onUpdatePatientMeta={onUpdatePatientMeta}
        getTracedSnapshotDataUrl={getTracedSnapshotDataUrl}
        getReportVisualPlates={getReportVisualPlates}
        savedScenarios={savedScenariosForExport}
        onNotify={onShowGestureToast}
      />

      <CephVtoCompareModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        state={state}
        cephCanvas={cephCanvas}
        photoCanvas={activePhotoSource}
        savedScenarios={savedScenariosForExport}
        onApplyPlanToActive={(plan, label) => {
          updateVtoPlan({ ...plan, enabled: isVtoPlanNonZero(plan) }, true);
          onShowGestureToast(`Loaded "${label}" into active VTO`);
        }}
        onNotify={onShowGestureToast}
      />
    </>
  );
};
