import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Download,
  Film,
  FolderOpen,
  CloudUpload,
  ShieldCheck,
  Check,
  MoreVertical,
  X,
  UserCheck,
  Scan,
  User as UserIcon,
  Compass,
  Crosshair,
  Sun,
  Moon,
  Type,
  ShieldOff,
} from 'lucide-react';
import { useUiPreferences } from './components/UiPreferencesContext';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  Point2D,
  IntraoralArchView,
  MorphClinicalMode,
} from './utils/orthoMath';
import {
  CANVAS_W,
  CANVAS_H,
  ToothStickerWithCanvas,
  extractStickerFromPolygon,
  rebuildHealedCanvas,
} from './utils/demoCaseGenerator';
import { DEFAULT_GUM_FILL_HEX } from './utils/canvasEngines';
import { FreeLabWorkspaceState } from './utils/freeLabMath';
import {
  OcclusalArchCalibration,
  OcclusalCalibrationMap,
  createDefaultOcclusalCalibrationMap,
} from './utils/occlusalSpaceMath';
import {
  ProfileSketchStudio,
  ProfileDeltas,
} from './components/ProfileSketchStudio';
import { Occlusal2DStudio } from './components/Occlusal2DStudio';
import { FreeClinicalLab } from './components/FreeClinicalLab';
import { CephPhotoStudio } from './components/CephPhotoStudio';
import {
  CephVtoPlanData,
  CephWorkspaceState,
  DEFAULT_CEPH_VTO_PLAN,
  DEFAULT_PHOTO_TRANSFORM,
  autoRegisterPhotoToCeph,
} from './utils/cephMath';
import {
  createBlankCephWorkspaceState,
  resolvePreferredStudioForAssets,
  shouldPromptUnsavedCaseSwitch,
} from './utils/workspaceLifecycle';
import {
  CephPatientMeta,
  CephScenarioExportEntry,
} from './utils/cephReportExporter';
import { ClinicPortalOverlay } from './components/ClinicPortalOverlay';
import { GestureToast } from './components/TabletChrome';
import { InkdLogo } from './components/InkdLogo';
import {
  ClinicalTooltip,
  ClinicalTooltipProvider,
} from './components/ClinicalTooltip';
import { Handedness } from './utils/tabletGestures';
import {
  DeviceFormFactor,
  InputMode,
  getFormFactor,
} from './utils/deviceErgonomics';
import {
  CaseAssetType,
  CaseScenarioPayload,
  ClinicalCaseRecord,
  ClinicianSession,
  SerializedSticker,
  compressCanvasToDataUrl,
  dataUrlToCanvas,
  deleteCaseAsset,
  deleteCaseScenario,
  loadCaseAssets,
  loadCaseScenarios,
  resolveClinicianSession,
  saveCaseAssetCanvas,
  saveCaseScenario,
  updateClinicalCaseMeta,
} from './services/clinicDb';
import {
  canAccessAdminModule,
  canDeleteClinicalRecord,
  canReplaceApprovedPhoto,
  isGoogleSignInAllowedForUser,
  resolveCaseOwnerScope,
} from './utils/clinicAccessPolicy';
import {
  ChairsideVisitContext,
  ChairsideVisitContextValue,
} from './components/StudioShell';
import { GifExportModal } from './components/GifExportModal';
import { ExportStudioModal } from './components/ExportStudioModal';
import { PhotoPrepModal } from './components/PhotoPrepModal';
import { PhoneQrCaptureModal } from './components/PhoneQrCaptureModal';
import { MobileCapturePage } from './components/MobileCapturePage';
import { derivePlainLanguageGoalCards } from './utils/chairsideShowUtils';
import { PhotoSlotPreset } from './utils/photoPrepMath';
import { SaveVisitEntryInput } from './components/VisitHistoryPanel';
import {
  VisitRecordKind,
  VisitTimelineSummary,
  inferVisitKindFromName,
  toIsoDateString,
} from './utils/visitHistory';
import { shouldRunCloudAutoSave } from './utils/autoSavePolicy';

type StudioMode = 'occlusal' | 'profile' | 'freelab' | 'ceph';

interface WorkspaceSnapshot {
  gumFillColor: string;
  profilePins: Record<string, Point2D>;
  profileTracedSilhouette: Point2D[];
  profileDeltas: ProfileDeltas;
  profileAutorotateDeg: number;
  occlusalStickers: ToothStickerWithCanvas[];
  occlusalArch: Point2D[];
  lowerStickers: ToothStickerWithCanvas[];
  lowerArch: Point2D[];
  frontalStickers: ToothStickerWithCanvas[];
  frontalArch: Point2D[];
  occlusalCalibration?: OcclusalCalibrationMap;
  freeLabState: FreeLabWorkspaceState;
  cephState: CephWorkspaceState;
}

interface SavedScenario {
  id: string;
  name: string;
  kind: VisitRecordKind;
  visitDate: string;
  visitNumber?: number;
  note?: string;
  syncedToCloud?: boolean;
  profileDeltas: ProfileDeltas;
  profileAutorotateDeg: number;
  gumFillColor?: string;
  occlusalPositions: Array<{
    fdi: string;
    x: number;
    y: number;
    rot: number;
    ghost: boolean;
    iprMm: number;
  }>;
  cephVto?: CephVtoPlanData;
  fullPayload?: CaseScenarioPayload;
}

const INITIAL_DELTAS: ProfileDeltas = {
  Sn: { dx: 0, dy: 0 },
  Ls: { dx: 0, dy: 0 },
  St: { dx: 0, dy: 0 },
  Li: { dx: 0, dy: 0 },
  Pg: { dx: 0, dy: 0 },
  Me: { dx: 0, dy: 0 },
};

const EMPTY_FREELAB_STATE: FreeLabWorkspaceState = {
  regions: [],
  planes: [],
  outlines: [],
  calibration: null,
  acetateGhostOpacity: 0.88,
  radiographFilter: 'original',
};

const STORAGE_HAND_KEY = 'orthosketch_handedness';

function loadSavedHandedness(): Handedness {
  try {
    const val = window.localStorage.getItem(STORAGE_HAND_KEY);
    if (val === 'left' || val === 'right') return val;
  } catch {
    // Ignore storage access errors in private iframes
  }
  return 'right';
}

function cloneSnapshot(snap: WorkspaceSnapshot): WorkspaceSnapshot {
  return {
    gumFillColor: snap.gumFillColor,
    profilePins: JSON.parse(JSON.stringify(snap.profilePins)),
    profileTracedSilhouette: snap.profileTracedSilhouette.map((p) => ({
      ...p,
    })),
    profileDeltas: JSON.parse(JSON.stringify(snap.profileDeltas)),
    profileAutorotateDeg: snap.profileAutorotateDeg,
    occlusalStickers: snap.occlusalStickers.map((s) => ({
      ...s,
      polyLocal: s.polyLocal.map((p) => ({ ...p })),
    })),
    occlusalArch: snap.occlusalArch.map((p) => ({ ...p })),
    lowerStickers: snap.lowerStickers.map((s) => ({
      ...s,
      polyLocal: s.polyLocal.map((p) => ({ ...p })),
    })),
    lowerArch: snap.lowerArch.map((p) => ({ ...p })),
    frontalStickers: snap.frontalStickers.map((s) => ({
      ...s,
      polyLocal: s.polyLocal.map((p) => ({ ...p })),
    })),
    frontalArch: snap.frontalArch.map((p) => ({ ...p })),
    occlusalCalibration: snap.occlusalCalibration
      ? JSON.parse(JSON.stringify(snap.occlusalCalibration))
      : createDefaultOcclusalCalibrationMap(),
    freeLabState: JSON.parse(JSON.stringify(snap.freeLabState)),
    cephState: JSON.parse(JSON.stringify(snap.cephState)),
  };
}

function serializeStickers(
  list: ToothStickerWithCanvas[]
): SerializedSticker[] {
  return list.map((s) => ({
    id: s.id,
    fdi: s.fdi,
    label: s.label,
    ox: s.ox,
    oy: s.oy,
    x: s.x,
    y: s.y,
    rot: s.rot,
    scaleX: s.scaleX,
    scaleY: s.scaleY,
    opacity: s.opacity ?? 1,
    ghost: s.ghost,
    iprMm: s.iprMm,
    isDuplicate: Boolean(s.isDuplicate),
    ...(typeof s.mdAxisRad === 'number' ? { mdAxisRad: s.mdAxisRad } : {}),
    ...(s.mdAxisManual ? { mdAxisManual: true } : {}),
    polyLocal: s.polyLocal.map((p) => ({ x: p.x, y: p.y })),
  }));
}

function hydrateStickersFromCanvas(
  sourceCanvas: HTMLCanvasElement | null,
  serialized: SerializedSticker[] | undefined,
  gumFillHex: string
): ToothStickerWithCanvas[] {
  if (!sourceCanvas || !serialized || serialized.length === 0) return [];
  const out: ToothStickerWithCanvas[] = [];
  for (const s of serialized) {
    if (!s.polyLocal || s.polyLocal.length < 3) continue;
    const worldPoly = s.polyLocal.map((p) => ({ x: p.x + s.ox, y: p.y + s.oy }));
    const built = extractStickerFromPolygon(
      sourceCanvas,
      null,
      worldPoly,
      s.fdi,
      s.label,
      gumFillHex
    );
    if (built) {
      out.push({
        ...built,
        id: s.id,
        ox: s.ox,
        oy: s.oy,
        x: s.x,
        y: s.y,
        rot: s.rot,
        scaleX: s.scaleX,
        scaleY: s.scaleY,
        opacity: s.opacity,
        ghost: s.ghost,
        iprMm: s.iprMm,
        isDuplicate: s.isDuplicate,
        mdAxisRad: s.mdAxisRad,
        mdAxisManual: s.mdAxisManual,
        polyLocal: s.polyLocal.map((p) => ({ x: p.x, y: p.y })),
      });
    }
  }
  return out;
}

function serializeWorkspacePayload(snap: WorkspaceSnapshot): CaseScenarioPayload {
  return {
    gumFillColor: snap.gumFillColor,
    profilePins: JSON.parse(JSON.stringify(snap.profilePins)),
    profileTracedSilhouette: snap.profileTracedSilhouette.map((p) => ({
      x: p.x,
      y: p.y,
    })),
    profileDeltas: JSON.parse(JSON.stringify(snap.profileDeltas)),
    profileAutorotateDeg: snap.profileAutorotateDeg,
    occlusalStickers: serializeStickers(snap.occlusalStickers),
    occlusalArch: snap.occlusalArch.map((p) => ({ x: p.x, y: p.y })),
    lowerStickers: serializeStickers(snap.lowerStickers),
    lowerArch: snap.lowerArch.map((p) => ({ x: p.x, y: p.y })),
    frontalStickers: serializeStickers(snap.frontalStickers),
    frontalArch: snap.frontalArch.map((p) => ({ x: p.x, y: p.y })),
    occlusalCalibration: snap.occlusalCalibration
      ? JSON.parse(JSON.stringify(snap.occlusalCalibration))
      : createDefaultOcclusalCalibrationMap(),
    freeLabState: JSON.parse(JSON.stringify(snap.freeLabState)),
    cephState: JSON.parse(JSON.stringify(snap.cephState)),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const res = ev.target?.result;
      if (typeof res === 'string') resolve(res);
      else reject(new Error('Could not read image file'));
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getSlotPrepMeta(slot: CaseAssetType): {
  label: string;
  preset: PhotoSlotPreset;
} {
  switch (slot) {
    case 'occlusal_upper':
      return { label: 'Upper Arch Photo', preset: 'occlusal' };
    case 'occlusal_lower':
      return { label: 'Lower Arch Photo', preset: 'occlusal' };
    case 'frontal_smile':
      return { label: 'Frontal Smile Photo', preset: 'frontal' };
    case 'profile_photo':
      return { label: 'Lateral Profile Photo', preset: 'profile' };
    case 'ceph_xray':
      return { label: 'Lateral Cephalogram', preset: 'radiograph' };
    default:
      return { label: 'Clinical Image / X-Ray', preset: 'general' };
  }
}

export default function App() {
  const {
    theme,
    isDark,
    experienceMode,
    isGuided,
    isLargeText,
    toggleTheme,
    setExperienceMode,
    toggleTextScale,
  } = useUiPreferences();
  const [activeMode, setActiveMode] = useState<StudioMode>('occlusal');
  const [intraView, setIntraView] = useState<IntraoralArchView>('upper');
  const [patientMode, setPatientMode] = useState<boolean>(false);
  const [inputMode, setInputMode] = useState<InputMode>('auto');
  const [stylusDetected, setStylusDetected] = useState<boolean>(false);

  // Dedicated Phone QR Capture route (?capture=<token>) renders mobile camera capture screen
  const mobileCaptureToken = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('capture');
    if (!raw || !/^[A-Za-z0-9_-]{24,96}$/.test(raw)) return null;
    return raw;
  }, []);

  // Local demo preview mode (?autostart=1) allows offline inspection of local demo canvases only
  // without ever bypassing real Firebase Auth, Cloud Save, Cases Library, or Master Admin gates.
  const isLocalDemoPreview = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  // Zero-Cloud Local-Only Mode (HIPAA / GDPR / DISHA / DPDP zero-upload mode)
  const [localOnlyMode, setLocalOnlyMode] = useState<boolean>(false);

  // Firebase Auth, Clinic Access Gate & Cloud Cases State
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [session, setSession] = useState<ClinicianSession | null>(null);
  const [externalAuthError, setExternalAuthError] = useState<string | null>(null);
  const [portalOpen, setPortalOpen] = useState<boolean>(() => !isLocalDemoPreview);
  const [portalTab, setPortalTab] = useState<'cases' | 'admin'>('cases');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [activeCase, setActiveCase] = useState<ClinicalCaseRecord | null>(null);
  const [savingCloud, setSavingCloud] = useState<boolean>(false);
  const [justSavedCloud, setJustSavedCloud] = useState<boolean>(false);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState<boolean>(() => {
    try {
      const stored = window.localStorage.getItem('inkd_cloud_autosave');
      return stored === null ? true : stored === '1';
    } catch {
      return true;
    }
  });
  const [lastCloudSavedAt, setLastCloudSavedAt] = useState<number | null>(null);
  const [workspaceRevision, setWorkspaceRevision] = useState<number>(0);
  const [lastSavedRevision, setLastSavedRevision] = useState<number>(0);
  const workspaceRevisionRef = useRef<number>(0);
  const lastSavedRevisionRef = useRef<number>(0);
  const lastAutoSaveAttemptMsRef = useRef<number>(Date.now());
  const savingCloudRef = useRef<boolean>(false);
  const dirtyAssetsRef = useRef<Set<CaseAssetType>>(new Set());
  const removedAssetsRef = useRef<Set<CaseAssetType>>(new Set());
  const approvedCloudAssetsRef = useRef<Set<CaseAssetType>>(new Set());
  const [pendingCaseAction, setPendingCaseAction] = useState<
    | { kind: 'open_case'; caseRecord: ClinicalCaseRecord }
    | { kind: 'sign_out' }
    | null
  >(null);
  const isAdminAuthorized = canAccessAdminModule(session);
  const isAssociateLockedSeat = Boolean(
    !localOnlyMode &&
      session?.status === 'authorized' &&
      !session.isAdmin &&
      session.seatPolicy?.lockApprovedPhotos !== false
  );

  const markAssetDirty = useCallback((assetType: CaseAssetType) => {
    removedAssetsRef.current.delete(assetType);
    dirtyAssetsRef.current.add(assetType);
    workspaceRevisionRef.current += 1;
    setWorkspaceRevision(workspaceRevisionRef.current);
  }, []);

  const handleToggleAutoSave = useCallback(() => {
    setAutoSaveEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('inkd_cloud_autosave', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      showGestureToast(next ? 'Auto-Save (5 min) Enabled' : 'Auto-Save Paused');
      return next;
    });
  }, []);

  // Responsive Multi-Device Form Factor (Mobile / Tablet / Desktop)
  const [formFactor, setFormFactor] = useState<DeviceFormFactor>(() =>
    typeof window !== 'undefined' ? getFormFactor(window.innerWidth) : 'desktop'
  );

  useEffect(() => {
    const onResize = () => {
      setFormFactor(getFormFactor(window.innerWidth));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Tablet Ergonomics State (persisted per device)
  const [handedness, setHandedness] = useState<Handedness>(loadSavedHandedness);

  // Shared Viewport Camera (Zoom & Pan)
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Ephemeral Feedback Toast
  const [gestureToast, setGestureToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showGestureToast = useCallback((msg: string) => {
    setGestureToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setGestureToast(null);
    }, 1250);
  }, []);

  // Photo Prep (Auto-Crop & Orientation Assist) + QR Phone Capture + Export Studio state
  const [pendingPhotoPrep, setPendingPhotoPrep] = useState<{
    slot: CaseAssetType;
    imageSrc: string;
    sourceOrigin: 'file' | 'qr';
    cephTargetView?: 'ceph' | 'photo';
  } | null>(null);
  const [qrCaptureSlot, setQrCaptureSlot] = useState<CaseAssetType | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);

  const localOnlyModeRef = useRef<boolean>(localOnlyMode);
  useEffect(() => {
    localOnlyModeRef.current = localOnlyMode;
  }, [localOnlyMode]);

  const handleToggleLocalOnlyMode = useCallback(
    (enabled: boolean) => {
      localOnlyModeRef.current = enabled;
      setLocalOnlyMode(enabled);
      if (enabled) {
        setActiveCase(null);
        setPortalOpen(false);
        showGestureToast('Zero-Cloud Local-Only Mode enabled — no data leaves this device');
      } else {
        if (!session || session.status !== 'authorized') {
          setPortalOpen(true);
        }
        showGestureToast('Cloud sync mode restored');
      }
    },
    [session, showGestureToast]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Resolve Firebase Auth & Clinic Access Gate
  const refreshSessionForUser = useCallback(async (user: User | null) => {
    if (!user) {
      setSession(null);
      setActiveCase(null);
      setAuthReady(true);
      return;
    }
    try {
      const resolved = await resolveClinicianSession(user);
      if (resolved.status === 'unauthorized_google') {
        await signOut(auth);
        setSession(null);
        setActiveCase(null);
        setExternalAuthError(
          'This Google account is not authorized. Return to Step 1 and sign in using your Clinic Access Code.'
        );
        if (!localOnlyModeRef.current) {
          setPortalOpen(true);
        }
        return;
      }
      setSession(resolved);
      if (resolved.status !== 'authorized') {
        if (!localOnlyModeRef.current) {
          setPortalOpen(true);
        }
      } else {
        setExternalAuthError(null);
      }
    } catch (err) {
      console.error('Failed to resolve clinic session:', err);
      setSession(null);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      void refreshSessionForUser(user);
    });
    return () => unsub();
  }, [refreshSessionForUser]);

  const handleToggleHandedness = useCallback(() => {
    setHandedness((prev) => {
      const next: Handedness = prev === 'right' ? 'left' : 'right';
      try {
        window.localStorage.setItem(STORAGE_HAND_KEY, next);
      } catch {
        // Ignore storage write errors
      }
      showGestureToast(
        next === 'left' ? 'Left-Hand Layout' : 'Right-Hand Layout'
      );
      return next;
    });
  }, [showGestureToast]);

  const handleDetectStylus = useCallback(() => {
    setStylusDetected((prev) => {
      if (!prev) {
        showGestureToast('Stylus Active · Finger Panning Enabled');
      }
      return true;
    });
  }, [showGestureToast]);

  const handleToggleInputMode = useCallback(() => {
    setInputMode((prev) => {
      const next: InputMode = prev === 'auto' ? 'stylus_only' : 'auto';
      showGestureToast(
        next === 'stylus_only'
          ? 'Stylus-Only Palm Lock'
          : 'Auto Pen + Touch Mode'
      );
      return next;
    });
  }, [showGestureToast]);

  const handleTogglePatientMode = useCallback(() => {
    setPatientMode((prev) => {
      const next = !prev;
      showGestureToast(next ? 'Patient Presentation View' : 'Doctor Studio View');
      return next;
    });
  }, [showGestureToast]);

  const handleFitScreen = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    showGestureToast('Fit 100%');
  }, [showGestureToast]);

  // Canvas Image Sources
  const [profileCanvas, setProfileCanvas] = useState<HTMLCanvasElement | null>(
    null
  );
  const [occlusalOrigCanvas, setOcclusalOrigCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [occlusalHealedCanvas, setOcclusalHealedCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [lowerOrigCanvas, setLowerOrigCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [lowerHealedCanvas, setLowerHealedCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [frontalOrigCanvas, setFrontalOrigCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [frontalHealedCanvas, setFrontalHealedCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [freeLabCanvas, setFreeLabCanvas] = useState<HTMLCanvasElement | null>(
    null
  );
  const [cephCanvas, setCephCanvas] = useState<HTMLCanvasElement | null>(null);
  const [profileRequestedMorphMode, setProfileRequestedMorphMode] = useState<{
    mode: MorphClinicalMode;
    nonce: number;
  } | null>(null);
  const [cephPatientMeta, setCephPatientMeta] = useState<CephPatientMeta>({
    patientName: '',
    age: '',
    sex: '',
    recordId: '',
    clinicianName: 'Dr. Kartik Dholakia',
  });

  // Active Workspace State + Undo/Redo History Stack
  const [currentSnap, setCurrentSnap] = useState<WorkspaceSnapshot>({
    gumFillColor: DEFAULT_GUM_FILL_HEX,
    profilePins: {},
    profileTracedSilhouette: [],
    profileDeltas: INITIAL_DELTAS,
    profileAutorotateDeg: 0,
    occlusalStickers: [],
    occlusalArch: [],
    lowerStickers: [],
    lowerArch: [],
    frontalStickers: [],
    frontalArch: [],
    occlusalCalibration: createDefaultOcclusalCalibrationMap(),
    freeLabState: EMPTY_FREELAB_STATE,
    cephState: createBlankCephWorkspaceState(),
  });
  const [historyPast, setHistoryPast] = useState<WorkspaceSnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<WorkspaceSnapshot[]>([]);

  // Saved Treatment Scenarios
  const [scenarios, setScenarios] = useState<SavedScenario[]>([]);
  const [activeScenarioId, setActiveScenarioId] = useState<string>('baseline');

  const activeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeExportFrameRef = useRef<
    ((targetCanvas: HTMLCanvasElement, progress01: number) => void) | null
  >(null);
  const [gifModalOpen, setGifModalOpen] = useState<boolean>(false);
  const currentSnapRef = useRef<WorkspaceSnapshot>(currentSnap);
  currentSnapRef.current = currentSnap;

  const commitWorkspaceUpdate = useCallback(
    (next: WorkspaceSnapshot, recordHistory = true) => {
      if (recordHistory) {
        setHistoryPast((prev) => [
          ...prev.slice(-29),
          cloneSnapshot(currentSnapRef.current),
        ]);
        setHistoryFuture([]);
      }
      setCurrentSnap(next);
      workspaceRevisionRef.current += 1;
      setWorkspaceRevision(workspaceRevisionRef.current);
    },
    []
  );

  const handleChangeGumFillColor = useCallback(
    (nextHex: string) => {
      commitWorkspaceUpdate(
        { ...currentSnapRef.current, gumFillColor: nextHex },
        false
      );
    },
    [commitWorkspaceUpdate]
  );

  const handleUpdateIntraState = useCallback(
    (
      nextStickers: WorkspaceSnapshot['occlusalStickers'],
      nextArch: WorkspaceSnapshot['occlusalArch'],
      recordHistory = true
    ) => {
      if (intraView === 'upper') {
        commitWorkspaceUpdate(
          {
            ...currentSnapRef.current,
            occlusalStickers: nextStickers,
            occlusalArch: nextArch,
          },
          recordHistory
        );
      } else if (intraView === 'lower') {
        commitWorkspaceUpdate(
          {
            ...currentSnapRef.current,
            lowerStickers: nextStickers,
            lowerArch: nextArch,
          },
          recordHistory
        );
      } else {
        commitWorkspaceUpdate(
          {
            ...currentSnapRef.current,
            frontalStickers: nextStickers,
            frontalArch: nextArch,
          },
          recordHistory
        );
      }
    },
    [intraView, commitWorkspaceUpdate]
  );

  const handleUpdateProfileState = useCallback(
    (
      nextPins: WorkspaceSnapshot['profilePins'],
      nextDeltas: WorkspaceSnapshot['profileDeltas'],
      recordHistory = true,
      nextAutorotateDeg?: number,
      nextTracedSilhouette?: WorkspaceSnapshot['profileTracedSilhouette']
    ) => {
      commitWorkspaceUpdate(
        {
          ...currentSnapRef.current,
          profilePins: nextPins,
          profileTracedSilhouette:
            nextTracedSilhouette !== undefined
              ? nextTracedSilhouette
              : currentSnapRef.current.profileTracedSilhouette,
          profileDeltas: nextDeltas,
          profileAutorotateDeg:
            nextAutorotateDeg !== undefined
              ? nextAutorotateDeg
              : currentSnapRef.current.profileAutorotateDeg,
        },
        recordHistory
      );
    },
    [commitWorkspaceUpdate]
  );

  const handleUpdateFreeLabState = useCallback(
    (nextFreeLab: WorkspaceSnapshot['freeLabState'], recordHistory = true) => {
      commitWorkspaceUpdate(
        {
          ...currentSnapRef.current,
          freeLabState: nextFreeLab,
        },
        recordHistory
      );
    },
    [commitWorkspaceUpdate]
  );

  const handleUpdateCephState = useCallback(
    (nextCeph: WorkspaceSnapshot['cephState'], recordHistory = true) => {
      commitWorkspaceUpdate(
        {
          ...currentSnapRef.current,
          cephState: nextCeph,
        },
        recordHistory
      );
    },
    [commitWorkspaceUpdate]
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setHistoryFuture((prevFuture) => [
        cloneSnapshot(currentSnapRef.current),
        ...prevFuture.slice(0, 29),
      ]);
      setCurrentSnap(cloneSnapshot(previous));
      workspaceRevisionRef.current += 1;
      setWorkspaceRevision(workspaceRevisionRef.current);
      return prevPast.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setHistoryPast((prevPast) => [
        ...prevPast.slice(-29),
        cloneSnapshot(currentSnapRef.current),
      ]);
      setCurrentSnap(cloneSnapshot(next));
      workspaceRevisionRef.current += 1;
      setWorkspaceRevision(workspaceRevisionRef.current);
      return prevFuture.slice(1);
    });
  }, []);

  // Global Keyboard Shortcuts (Undo/Redo, Fit 0, Patient Mode P)
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) =>
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (portalOpen || gifModalOpen || exportModalOpen || pendingPhotoPrep || qrCaptureSlot) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '0') {
        handleFitScreen();
      } else if (e.key.toLowerCase() === 'p') {
        handleTogglePatientMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [portalOpen, gifModalOpen, exportModalOpen, pendingPhotoPrep, qrCaptureSlot, handleUndo, handleRedo, handleFitScreen, handleTogglePatientMode]);

  const resetToBlankWorkspace = useCallback(() => {
    setProfileCanvas(null);
    setOcclusalOrigCanvas(null);
    setOcclusalHealedCanvas(null);
    setLowerOrigCanvas(null);
    setLowerHealedCanvas(null);
    setFrontalOrigCanvas(null);
    setFrontalHealedCanvas(null);
    setFreeLabCanvas(null);
    setCephCanvas(null);
    setCephPatientMeta({
      patientName: '',
      age: '',
      sex: '',
      recordId: '',
      clinicianName: 'Dr. Kartik Dholakia',
    });

    const initialSnap: WorkspaceSnapshot = {
      gumFillColor: DEFAULT_GUM_FILL_HEX,
      profilePins: {},
      profileTracedSilhouette: [],
      profileDeltas: INITIAL_DELTAS,
      profileAutorotateDeg: 0,
      occlusalStickers: [],
      occlusalArch: [],
      lowerStickers: [],
      lowerArch: [],
      frontalStickers: [],
      frontalArch: [],
      occlusalCalibration: createDefaultOcclusalCalibrationMap(),
      freeLabState: EMPTY_FREELAB_STATE,
      cephState: createBlankCephWorkspaceState(),
    };
    setCurrentSnap(initialSnap);
    setHistoryPast([]);
    setHistoryFuture([]);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    dirtyAssetsRef.current.clear();
    removedAssetsRef.current.clear();
    approvedCloudAssetsRef.current.clear();

    const todayIso = toIsoDateString();
    const baselineOnly: SavedScenario[] = [
      {
        id: 'baseline',
        name: 'Baseline (T0)',
        kind: 'baseline',
        visitDate: todayIso,
        note: 'Initial diagnostic records',
        profileDeltas: INITIAL_DELTAS,
        profileAutorotateDeg: 0,
        occlusalPositions: [],
        cephVto: { ...DEFAULT_CEPH_VTO_PLAN, enabled: false },
      },
    ];
    setScenarios(baselineOnly);
    setActiveScenarioId('baseline');
  }, []);

  useEffect(() => {
    resetToBlankWorkspace();
  }, [resetToBlankWorkspace]);

  // --- Remove an Uploaded Image from Local Studio AND Cloud Storage ---
  const handleRemoveStudioAsset = useCallback(
    async (assetType: CaseAssetType) => {
      if (
        !localOnlyMode &&
        activeCase &&
        session?.status === 'authorized' &&
        approvedCloudAssetsRef.current.has(assetType) &&
        !canDeleteClinicalRecord({
          isAdmin: session.isAdmin,
          lockApprovedPhotos: session.seatPolicy?.lockApprovedPhotos,
        })
      ) {
        showGestureToast(
          'Approved clinical photos are locked on this clinician seat and cannot be deleted.'
        );
        return;
      }

      const cur = currentSnapRef.current;
      let nextSnap: WorkspaceSnapshot = cur;
      let label = 'Image';

      if (assetType === 'occlusal_upper') {
        label = 'Upper Arch Photo';
        setOcclusalOrigCanvas(null);
        setOcclusalHealedCanvas(null);
        nextSnap = { ...cur, occlusalStickers: [], occlusalArch: [] };
      } else if (assetType === 'occlusal_lower') {
        label = 'Lower Arch Photo';
        setLowerOrigCanvas(null);
        setLowerHealedCanvas(null);
        nextSnap = { ...cur, lowerStickers: [], lowerArch: [] };
      } else if (assetType === 'frontal_smile') {
        label = 'Frontal Smile Photo';
        setFrontalOrigCanvas(null);
        setFrontalHealedCanvas(null);
        nextSnap = { ...cur, frontalStickers: [], frontalArch: [] };
      } else if (assetType === 'profile_photo') {
        label = 'Lateral Profile Photo';
        setProfileCanvas(null);
        nextSnap = {
          ...cur,
          profilePins: {},
          profileTracedSilhouette: [],
          profileDeltas: INITIAL_DELTAS,
          profileAutorotateDeg: 0,
          cephState: {
            ...cur.cephState,
            photoLandmarks: {},
            photoCalibrationMm: null,
            photoTransform: { ...DEFAULT_PHOTO_TRANSFORM },
            viewMode:
              cur.cephState.viewMode === 'blend' && cephCanvas
                ? 'ceph'
                : cur.cephState.viewMode,
          },
        };
      } else if (assetType === 'ceph_xray') {
        label = 'Lateral Cephalogram';
        setCephCanvas(null);
        nextSnap = {
          ...cur,
          cephState: {
            ...cur.cephState,
            landmarks: {},
            calibrationMm: null,
            viewMode:
              cur.cephState.viewMode === 'blend' && !profileCanvas
                ? 'ceph'
                : cur.cephState.viewMode,
          },
        };
      } else if (assetType === 'freelab_image') {
        label = 'Free-Form Lab Image';
        setFreeLabCanvas(null);
        nextSnap = {
          ...cur,
          freeLabState: EMPTY_FREELAB_STATE,
        };
      }

      dirtyAssetsRef.current.delete(assetType);
      removedAssetsRef.current.add(assetType);
      commitWorkspaceUpdate(nextSnap, true);

      if (!localOnlyMode && activeCase && session?.status === 'authorized') {
        try {
          await deleteCaseAsset(activeCase.id, assetType);
          removedAssetsRef.current.delete(assetType);
          approvedCloudAssetsRef.current.delete(assetType);
          showGestureToast(`Removed ${label} from case & cloud`);
        } catch (err) {
          console.error('Error removing cloud asset:', err);
          showGestureToast(`Removed ${label} locally — save to sync cloud`);
        }
      } else {
        showGestureToast(`Removed ${label}`);
      }
    },
    [localOnlyMode, activeCase, session, cephCanvas, profileCanvas, commitWorkspaceUpdate, showGestureToast]
  );

  // --- Photo Prep (Auto-Crop & Orientation Assist) + Post-Approval Lock Guard ---
  const canAcceptPhotoForSlot = useCallback(
    (slot: CaseAssetType): boolean => {
      if (
        !localOnlyMode &&
        activeCase &&
        session?.status === 'authorized' &&
        !canReplaceApprovedPhoto({
          isAdmin: session.isAdmin,
          lockApprovedPhotos: session.seatPolicy?.lockApprovedPhotos,
          hasExistingApprovedPhoto: approvedCloudAssetsRef.current.has(slot),
        })
      ) {
        showGestureToast(
          'This photo slot is already approved & locked on your seat. Open a new case or ask Master Admin to replace it.'
        );
        return false;
      }
      return true;
    },
    [localOnlyMode, activeCase, session, showGestureToast]
  );

  const requestPhotoPrepForFile = useCallback(
    async (
      slot: CaseAssetType,
      file: File,
      cephTargetView?: 'ceph' | 'photo'
    ) => {
      if (!canAcceptPhotoForSlot(slot)) return;
      if (file.type && !file.type.startsWith('image/')) {
        showGestureToast('Unsupported file — please choose a PNG, JPG, or WebP image');
        return;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        setPendingPhotoPrep({
          slot,
          imageSrc: dataUrl,
          sourceOrigin: 'file',
          cephTargetView,
        });
      } catch (err) {
        console.error('Failed to read uploaded image:', err);
        showGestureToast('Could not read image file — please try another photo');
      }
    },
    [canAcceptPhotoForSlot, showGestureToast]
  );

  const commitPreparedCanvasToSlot = useCallback(
    (
      slot: CaseAssetType,
      fitted: HTMLCanvasElement,
      cephTargetView?: 'ceph' | 'photo'
    ) => {
      if (slot === 'occlusal_upper' || slot === 'occlusal_lower' || slot === 'frontal_smile') {
        const healed = document.createElement('canvas');
        healed.width = CANVAS_W;
        healed.height = CANVAS_H;
        healed
          .getContext('2d', { willReadFrequently: true })!
          .drawImage(fitted, 0, 0);
        if (slot === 'occlusal_upper') {
          setOcclusalOrigCanvas(fitted);
          setOcclusalHealedCanvas(healed);
          markAssetDirty('occlusal_upper');
          commitWorkspaceUpdate(
            { ...currentSnapRef.current, occlusalStickers: [] },
            true
          );
        } else if (slot === 'occlusal_lower') {
          setLowerOrigCanvas(fitted);
          setLowerHealedCanvas(healed);
          markAssetDirty('occlusal_lower');
          commitWorkspaceUpdate(
            { ...currentSnapRef.current, lowerStickers: [] },
            true
          );
        } else {
          setFrontalOrigCanvas(fitted);
          setFrontalHealedCanvas(healed);
          markAssetDirty('frontal_smile');
          commitWorkspaceUpdate(
            { ...currentSnapRef.current, frontalStickers: [] },
            true
          );
        }
      } else if (slot === 'profile_photo') {
        setProfileCanvas(fitted);
        markAssetDirty('profile_photo');
        const cur = currentSnapRef.current;
        commitWorkspaceUpdate(
          {
            ...cur,
            profilePins: {},
            profileTracedSilhouette: [],
            profileDeltas: INITIAL_DELTAS,
            profileAutorotateDeg: 0,
            cephState: {
              ...cur.cephState,
              viewMode: cephTargetView === 'photo' ? 'photo' : cur.cephState.viewMode,
              photoLandmarks: {},
              photoCalibrationMm: null,
              photoTransform: { ...DEFAULT_PHOTO_TRANSFORM },
            },
          },
          true
        );
      } else if (slot === 'freelab_image') {
        setFreeLabCanvas(fitted);
        markAssetDirty('freelab_image');
        commitWorkspaceUpdate(
          {
            ...currentSnapRef.current,
            freeLabState: EMPTY_FREELAB_STATE,
          },
          true
        );
      } else if (slot === 'ceph_xray') {
        setCephCanvas(fitted);
        markAssetDirty('ceph_xray');
        commitWorkspaceUpdate(
          {
            ...currentSnapRef.current,
            cephState: {
              ...currentSnapRef.current.cephState,
              viewMode: 'ceph',
              landmarks: {},
              calibrationMm: null,
            },
          },
          true
        );
      }

      // If connected to a cloud case (not Local-Only), immediately lock & persist approved photo
      if (!localOnlyMode && activeCase && session?.status === 'authorized') {
        const ownerUid =
          activeCase.ownerUid ||
          resolveCaseOwnerScope({
            isAdmin: session.isAdmin,
            userUid: session.user.uid,
            seatId: session.clinician?.seatId,
            accessCodeId: session.clinician?.accessCodeId,
          });
        void saveCaseAssetCanvas(activeCase.id, ownerUid, slot, fitted)
          .then(() => {
            approvedCloudAssetsRef.current.add(slot);
            dirtyAssetsRef.current.delete(slot);
            showGestureToast(
              isAssociateLockedSeat
                ? `${getSlotPrepMeta(slot).label} approved & locked to case`
                : `${getSlotPrepMeta(slot).label} approved & saved`
            );
          })
          .catch((err) => {
            console.error('Failed to sync approved photo:', err);
            showGestureToast(`${getSlotPrepMeta(slot).label} ready — click Save to sync`);
          });
      } else {
        showGestureToast(`${getSlotPrepMeta(slot).label} approved & ready`);
      }
    },
    [
      localOnlyMode,
      activeCase,
      session,
      isAssociateLockedSeat,
      markAssetDirty,
      commitWorkspaceUpdate,
      showGestureToast,
    ]
  );

  const handleRequestQrCaptureForActiveSlot = useCallback(() => {
    let slot: CaseAssetType = 'occlusal_upper';
    if (activeMode === 'occlusal') {
      slot =
        intraView === 'upper'
          ? 'occlusal_upper'
          : intraView === 'lower'
          ? 'occlusal_lower'
          : 'frontal_smile';
    } else if (activeMode === 'profile') {
      slot = 'profile_photo';
    } else if (activeMode === 'freelab') {
      slot = 'freelab_image';
    } else {
      slot = currentSnapRef.current.cephState.viewMode === 'photo' ? 'profile_photo' : 'ceph_xray';
    }
    if (!canAcceptPhotoForSlot(slot)) return;
    setQrCaptureSlot(slot);
  }, [activeMode, intraView, canAcceptPhotoForSlot]);

  // --- Cloud Case Open & Hydrate ---
  const handleOpenCloudCase = useCallback(
    async (caseRecord: ClinicalCaseRecord) => {
      if (!session || session.status !== 'authorized') return;
      setActiveCase(caseRecord);
      setPortalOpen(false);
      showGestureToast(`Loading ${caseRecord.caseNumber}…`);

      try {
        const [assets, cloudScenarios] = await Promise.all([
          loadCaseAssets(caseRecord.id, caseRecord.ownerUid, session.isAdmin),
          loadCaseScenarios(caseRecord.id, caseRecord.ownerUid, session.isAdmin),
        ]);

        const upperC = assets.occlusal_upper?.dataUrl
          ? await dataUrlToCanvas(assets.occlusal_upper.dataUrl)
          : null;
        const lowerC = assets.occlusal_lower?.dataUrl
          ? await dataUrlToCanvas(assets.occlusal_lower.dataUrl)
          : null;
        const frontalC = assets.frontal_smile?.dataUrl
          ? await dataUrlToCanvas(assets.frontal_smile.dataUrl)
          : null;
        const profC = assets.profile_photo?.dataUrl
          ? await dataUrlToCanvas(assets.profile_photo.dataUrl)
          : null;
        const freeC = assets.freelab_image?.dataUrl
          ? await dataUrlToCanvas(assets.freelab_image.dataUrl)
          : null;
        const cephC = assets.ceph_xray?.dataUrl
          ? await dataUrlToCanvas(assets.ceph_xray.dataUrl)
          : null;

        setOcclusalOrigCanvas(upperC);
        setLowerOrigCanvas(lowerC);
        setFrontalOrigCanvas(frontalC);
        setProfileCanvas(profC);
        setFreeLabCanvas(freeC);
        setCephCanvas(cephC);
        approvedCloudAssetsRef.current = new Set(
          (Object.keys(assets) as CaseAssetType[]).filter((k) => Boolean(assets[k]?.dataUrl))
        );
        setCephPatientMeta({
          patientName: caseRecord.patientName,
          age: caseRecord.age || '',
          sex: caseRecord.sex || '',
          recordId: caseRecord.caseNumber || '',
          clinicianName: caseRecord.ownerName || 'Dr. Kartik Dholakia',
        });

        if (cloudScenarios.length > 0) {
          const latest = cloudScenarios[cloudScenarios.length - 1];
          const p = latest.payload;
          const gumHex = p.gumFillColor || DEFAULT_GUM_FILL_HEX;
          const occSt = upperC
            ? hydrateStickersFromCanvas(upperC, p.occlusalStickers, gumHex)
            : [];
          const lowSt = lowerC
            ? hydrateStickersFromCanvas(lowerC, p.lowerStickers, gumHex)
            : [];
          const froSt = frontalC
            ? hydrateStickersFromCanvas(frontalC, p.frontalStickers, gumHex)
            : [];

          setOcclusalHealedCanvas(
            upperC ? rebuildHealedCanvas(upperC, occSt, gumHex) : null
          );
          setLowerHealedCanvas(
            lowerC ? rebuildHealedCanvas(lowerC, lowSt, gumHex) : null
          );
          setFrontalHealedCanvas(
            frontalC ? rebuildHealedCanvas(frontalC, froSt, gumHex) : null
          );

          const rawCephState = p.cephState || createBlankCephWorkspaceState();
          const hydratedCephState: CephWorkspaceState = {
            ...rawCephState,
            viewMode:
              rawCephState.viewMode === 'blend' && !profC && cephC
                ? 'ceph'
                : rawCephState.viewMode,
          };

          setCurrentSnap({
            gumFillColor: gumHex,
            profilePins: profC ? p.profilePins || {} : {},
            profileTracedSilhouette: profC ? p.profileTracedSilhouette || [] : [],
            profileDeltas: p.profileDeltas || INITIAL_DELTAS,
            profileAutorotateDeg: p.profileAutorotateDeg || 0,
            occlusalStickers: occSt,
            occlusalArch: upperC ? p.occlusalArch || [] : [],
            lowerStickers: lowSt,
            lowerArch: lowerC ? p.lowerArch || [] : [],
            frontalStickers: froSt,
            frontalArch: frontalC ? p.frontalArch || [] : [],
            occlusalCalibration:
              p.occlusalCalibration || createDefaultOcclusalCalibrationMap(),
            freeLabState: p.freeLabState || EMPTY_FREELAB_STATE,
            cephState: hydratedCephState,
          });

          setScenarios(
            cloudScenarios.map((cs) => {
              const meta = cs.payload.visitMeta;
              const createdDate =
                cs.createdAt && typeof cs.createdAt.toDate === 'function'
                  ? toIsoDateString(cs.createdAt.toDate())
                  : toIsoDateString();
              return {
                id: cs.id,
                name: cs.name,
                kind: meta?.kind ?? inferVisitKindFromName(cs.id, cs.name),
                visitDate: meta?.visitDate || createdDate,
                visitNumber: meta?.visitNumber,
                note: meta?.note,
                syncedToCloud: true,
                profileDeltas: cs.payload.profileDeltas || INITIAL_DELTAS,
                profileAutorotateDeg: cs.payload.profileAutorotateDeg || 0,
                gumFillColor: cs.payload.gumFillColor,
                occlusalPositions: (cs.payload.occlusalStickers || []).map((s) => ({
                  fdi: s.fdi,
                  x: s.x,
                  y: s.y,
                  rot: s.rot,
                  ghost: s.ghost,
                  iprMm: s.iprMm,
                })),
                fullPayload: cs.payload,
              };
            })
          );
          setActiveScenarioId(latest.id);
        } else {
          // Brand-new cloud case starts cleanly with blank canvases & Baseline (T0) only
          setOcclusalHealedCanvas(null);
          setLowerHealedCanvas(null);
          setFrontalHealedCanvas(null);
          setCurrentSnap({
            gumFillColor: DEFAULT_GUM_FILL_HEX,
            profilePins: {},
            profileTracedSilhouette: [],
            profileDeltas: INITIAL_DELTAS,
            profileAutorotateDeg: 0,
            occlusalStickers: [],
            occlusalArch: [],
            lowerStickers: [],
            lowerArch: [],
            frontalStickers: [],
            frontalArch: [],
            occlusalCalibration: createDefaultOcclusalCalibrationMap(),
            freeLabState: EMPTY_FREELAB_STATE,
            cephState: createBlankCephWorkspaceState(),
          });
          setScenarios([
            {
              id: 'baseline',
              name: 'Baseline (T0)',
              kind: 'baseline',
              visitDate: toIsoDateString(),
              note: 'Initial diagnostic records',
              profileDeltas: INITIAL_DELTAS,
              profileAutorotateDeg: 0,
              occlusalPositions: [],
              cephVto: { ...DEFAULT_CEPH_VTO_PLAN, enabled: false },
            },
          ]);
          setActiveScenarioId('baseline');
        }

        const preferredStudio = resolvePreferredStudioForAssets(
          {
            hasCephXray: Boolean(cephC),
            hasOcclusalUpper: Boolean(upperC),
            hasOcclusalLower: Boolean(lowerC),
            hasFrontalSmile: Boolean(frontalC),
            hasProfilePhoto: Boolean(profC),
            hasFreeLabImage: Boolean(freeC),
          },
          activeMode
        );
        setActiveMode(preferredStudio);
        if (preferredStudio === 'occlusal') {
          if (upperC) setIntraView('upper');
          else if (lowerC) setIntraView('lower');
          else if (frontalC) setIntraView('frontal');
        }

        setHistoryPast([]);
        setHistoryFuture([]);
        setZoom(1);
        setPan({ x: 0, y: 0 });
        dirtyAssetsRef.current.clear();
        removedAssetsRef.current.clear();
        lastSavedRevisionRef.current = workspaceRevisionRef.current;
        setLastSavedRevision(workspaceRevisionRef.current);
        lastAutoSaveAttemptMsRef.current = Date.now();
        setLastCloudSavedAt(Date.now());
        showGestureToast(`Opened ${caseRecord.patientName}`);
      } catch (err) {
        console.error('Error loading cloud case:', err);
        showGestureToast('Could not load saved assets');
      }
    },
    [session, activeMode, showGestureToast]
  );

  // --- Save Active Case (Manual Full Save OR Quota-Efficient 5-Minute Auto-Save) ---
  const handleSaveCloudCase = useCallback(
    async (options?: { silent?: boolean; forceAllAssets?: boolean }) => {
      const silent = Boolean(options?.silent);
      const forceAllAssets = options?.forceAllAssets ?? !silent;

      if (localOnlyMode) {
        if (!silent) {
          showGestureToast('Zero-Cloud Local-Only Mode is active — use Export PNG or Reports to save locally');
        }
        return;
      }
      if (!activeCase || !session || session.status !== 'authorized') {
        if (!silent) {
          setPortalTab('cases');
          setPortalOpen(true);
        }
        return;
      }
      if (savingCloudRef.current) return;

      savingCloudRef.current = true;
      setSavingCloud(true);
      lastAutoSaveAttemptMsRef.current = Date.now();
      const targetRevision = workspaceRevisionRef.current;
      const dirtyAssets = new Set(dirtyAssetsRef.current);

      try {
        const ownerUid =
          activeCase.ownerUid ||
          resolveCaseOwnerScope({
            isAdmin: session.isAdmin,
            userUid: session.user.uid,
            seatId: session.clinician?.seatId,
            accessCodeId: session.clinician?.accessCodeId,
          });
        const tasks: Array<Promise<unknown>> = [];
        const uploadedAssets: CaseAssetType[] = [];
        const shouldUpload = (assetType: CaseAssetType) =>
          (forceAllAssets || dirtyAssets.has(assetType)) &&
          canReplaceApprovedPhoto({
            isAdmin: session.isAdmin,
            lockApprovedPhotos: session.seatPolicy?.lockApprovedPhotos,
            hasExistingApprovedPhoto: approvedCloudAssetsRef.current.has(assetType),
          });

        if (occlusalOrigCanvas && shouldUpload('occlusal_upper')) {
          uploadedAssets.push('occlusal_upper');
          tasks.push(
            saveCaseAssetCanvas(activeCase.id, ownerUid, 'occlusal_upper', occlusalOrigCanvas)
          );
        }
        if (lowerOrigCanvas && shouldUpload('occlusal_lower')) {
          uploadedAssets.push('occlusal_lower');
          tasks.push(
            saveCaseAssetCanvas(activeCase.id, ownerUid, 'occlusal_lower', lowerOrigCanvas)
          );
        }
        if (frontalOrigCanvas && shouldUpload('frontal_smile')) {
          uploadedAssets.push('frontal_smile');
          tasks.push(
            saveCaseAssetCanvas(activeCase.id, ownerUid, 'frontal_smile', frontalOrigCanvas)
          );
        }
        if (profileCanvas && shouldUpload('profile_photo')) {
          uploadedAssets.push('profile_photo');
          tasks.push(
            saveCaseAssetCanvas(activeCase.id, ownerUid, 'profile_photo', profileCanvas)
          );
        }
        if (freeLabCanvas && shouldUpload('freelab_image')) {
          uploadedAssets.push('freelab_image');
          tasks.push(
            saveCaseAssetCanvas(activeCase.id, ownerUid, 'freelab_image', freeLabCanvas)
          );
        }
        if (cephCanvas && shouldUpload('ceph_xray')) {
          uploadedAssets.push('ceph_xray');
          tasks.push(
            saveCaseAssetCanvas(activeCase.id, ownerUid, 'ceph_xray', cephCanvas)
          );
        }

        const activeSc = scenarios.find((s) => s.id === activeScenarioId);
        const scenId = activeSc ? activeSc.id : 'baseline';
        const scenName = activeSc ? activeSc.name : 'Baseline (T0)';
        const visitMeta = {
          kind: activeSc?.kind ?? inferVisitKindFromName(scenId, scenName),
          visitDate: activeSc?.visitDate || toIsoDateString(),
          ...(activeSc?.visitNumber !== undefined
            ? { visitNumber: activeSc.visitNumber }
            : {}),
          ...(activeSc?.note ? { note: activeSc.note } : {}),
        };
        const payload: CaseScenarioPayload = {
          ...serializeWorkspacePayload(currentSnapRef.current),
          visitMeta,
        };
        tasks.push(
          saveCaseScenario(
            activeCase.id,
            ownerUid,
            {
              id: scenId,
              name: scenName,
              moduleType: 'all',
              payload,
            },
            {
              isAdmin: session.isAdmin,
              maxSessionsPerCase: session.seatPolicy?.maxSessionsPerCase,
            }
          )
        );

        // Delete any assets explicitly removed while offline/before save (Master Admin / unlocked seats only)
        const pendingDeletes = canDeleteClinicalRecord({
          isAdmin: session.isAdmin,
          lockApprovedPhotos: session.seatPolicy?.lockApprovedPhotos,
        })
          ? Array.from(removedAssetsRef.current)
          : [];
        for (const rem of pendingDeletes) {
          tasks.push(deleteCaseAsset(activeCase.id, rem));
        }

        // Update compact thumbnail preview from real uploaded clinical imagery only
        const thumbSrc =
          cephCanvas ||
          profileCanvas ||
          occlusalOrigCanvas ||
          lowerOrigCanvas ||
          frontalOrigCanvas ||
          freeLabCanvas;
        const thumbUrl = thumbSrc
          ? compressCanvasToDataUrl(thumbSrc, 22000, 180, 132)
          : '';
        tasks.push(
          updateClinicalCaseMeta(activeCase.id, { thumbnailDataUrl: thumbUrl })
        );

        await Promise.all(tasks);
        for (const uploaded of uploadedAssets) {
          approvedCloudAssetsRef.current.add(uploaded);
        }
        for (const uploaded of dirtyAssets) {
          dirtyAssetsRef.current.delete(uploaded);
        }
        for (const deleted of pendingDeletes) {
          removedAssetsRef.current.delete(deleted);
          approvedCloudAssetsRef.current.delete(deleted);
        }
        if (forceAllAssets) {
          dirtyAssetsRef.current.clear();
        }
        lastSavedRevisionRef.current = Math.max(lastSavedRevisionRef.current, targetRevision);
        setLastSavedRevision(lastSavedRevisionRef.current);
        setLastCloudSavedAt(Date.now());
        setScenarios((prev) =>
          prev.map((item) =>
            item.id === scenId
              ? { ...item, syncedToCloud: true, fullPayload: payload }
              : item
          )
        );
        setJustSavedCloud(true);
        showGestureToast(
          silent ? 'Auto-saved to Cloud' : `Saved ${activeCase.caseNumber} to Cloud`
        );
        window.setTimeout(() => setJustSavedCloud(false), 1600);
      } catch (err) {
        console.error('Save cloud case failed:', err);
        if (!silent) {
          showGestureToast('Cloud Save Failed');
        }
      } finally {
        savingCloudRef.current = false;
        setSavingCloud(false);
      }
    },
    [
      localOnlyMode,
      activeCase,
      session,
      occlusalOrigCanvas,
      lowerOrigCanvas,
      frontalOrigCanvas,
      profileCanvas,
      freeLabCanvas,
      cephCanvas,
      scenarios,
      activeScenarioId,
      showGestureToast,
    ]
  );

  // Automatic 5-minute Cloud Auto-Save (only runs when dirty + authorized + active case open + NOT Local-Only)
  useEffect(() => {
    if (localOnlyMode || !autoSaveEnabled || !activeCase || !session || session.status !== 'authorized') {
      return;
    }
    const timer = window.setInterval(() => {
      const shouldRun = shouldRunCloudAutoSave({
        autoSaveEnabled,
        hasActiveCase: Boolean(activeCase),
        isAuthorized: session.status === 'authorized',
        isSaving: savingCloudRef.current,
        workspaceRevision: workspaceRevisionRef.current,
        lastSavedRevision: lastSavedRevisionRef.current,
        nowMs: Date.now(),
        lastSaveOrAttemptMs: lastAutoSaveAttemptMsRef.current,
      });
      if (shouldRun) {
        void handleSaveCloudCase({ silent: true, forceAllAssets: false });
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [localOnlyMode, autoSaveEnabled, activeCase, session, handleSaveCloudCase]);

  const handleSelectScenario = useCallback(
    (scenarioId: string) => {
      const sc = scenarios.find((item) => item.id === scenarioId);
      if (!sc) return;
      setActiveScenarioId(sc.id);

      if (sc.fullPayload) {
        const p = sc.fullPayload;
        const gumHex = p.gumFillColor || currentSnapRef.current.gumFillColor;
        const nextOccSt = hydrateStickersFromCanvas(
          occlusalOrigCanvas,
          p.occlusalStickers,
          gumHex
        );
        const nextLowSt = hydrateStickersFromCanvas(
          lowerOrigCanvas,
          p.lowerStickers,
          gumHex
        );
        const nextFroSt = hydrateStickersFromCanvas(
          frontalOrigCanvas,
          p.frontalStickers,
          gumHex
        );
        if (occlusalOrigCanvas) {
          setOcclusalHealedCanvas(
            rebuildHealedCanvas(occlusalOrigCanvas, nextOccSt, gumHex)
          );
        }
        if (lowerOrigCanvas) {
          setLowerHealedCanvas(
            rebuildHealedCanvas(lowerOrigCanvas, nextLowSt, gumHex)
          );
        }
        if (frontalOrigCanvas) {
          setFrontalHealedCanvas(
            rebuildHealedCanvas(frontalOrigCanvas, nextFroSt, gumHex)
          );
        }
        commitWorkspaceUpdate(
          {
            gumFillColor: gumHex,
            profilePins: p.profilePins || currentSnapRef.current.profilePins,
            profileTracedSilhouette:
              p.profileTracedSilhouette ||
              currentSnapRef.current.profileTracedSilhouette,
            profileDeltas: p.profileDeltas || INITIAL_DELTAS,
            profileAutorotateDeg: p.profileAutorotateDeg || 0,
            occlusalStickers: nextOccSt,
            occlusalArch: p.occlusalArch || currentSnapRef.current.occlusalArch,
            lowerStickers: nextLowSt,
            lowerArch: p.lowerArch || currentSnapRef.current.lowerArch,
            frontalStickers: nextFroSt,
            frontalArch: p.frontalArch || currentSnapRef.current.frontalArch,
            occlusalCalibration:
              p.occlusalCalibration ||
              currentSnapRef.current.occlusalCalibration ||
              createDefaultOcclusalCalibrationMap(),
            freeLabState: p.freeLabState || currentSnapRef.current.freeLabState,
            cephState: p.cephState || currentSnapRef.current.cephState,
          },
          true
        );
        showGestureToast(sc.name);
        return;
      }

      const nextOcclusal = currentSnapRef.current.occlusalStickers.map((s) => {
        const hit = sc.occlusalPositions.find((p) => p.fdi === s.fdi);
        return hit
          ? {
              ...s,
              x: hit.x,
              y: hit.y,
              rot: hit.rot,
              ghost: hit.ghost,
              iprMm: hit.iprMm,
            }
          : s;
      });
      const prevCeph = currentSnapRef.current.cephState;
      const nextCeph = sc.cephVto
        ? {
            ...prevCeph,
            vto: { ...DEFAULT_CEPH_VTO_PLAN, ...sc.cephVto },
            // Automatically display Photo + Ceph overlay when activating a VTO scenario while a photo exists
            viewMode:
              sc.cephVto.enabled &&
              prevCeph.viewMode === 'ceph' &&
              Boolean(profileCanvas)
                ? ('blend' as const)
                : prevCeph.viewMode,
          }
        : prevCeph;
      commitWorkspaceUpdate(
        {
          ...currentSnapRef.current,
          gumFillColor: sc.gumFillColor || currentSnapRef.current.gumFillColor,
          profileDeltas: JSON.parse(JSON.stringify(sc.profileDeltas)),
          profileAutorotateDeg: sc.profileAutorotateDeg,
          occlusalStickers: nextOcclusal,
          cephState: nextCeph,
        },
        true
      );
      showGestureToast(sc.name);
    },
    [
      scenarios,
      occlusalOrigCanvas,
      lowerOrigCanvas,
      frontalOrigCanvas,
      profileCanvas,
      commitWorkspaceUpdate,
      showGestureToast,
    ]
  );

  const handleSaveVisitEntry = useCallback(
    async (input: SaveVisitEntryInput) => {
      const cleanName = input.name.trim();
      if (!cleanName) return;
      const existingVisitsCount = scenarios.filter(
        (s) => s.kind === 'visit'
      ).length;
      const visitNumber =
        input.kind === 'visit' ? existingVisitsCount + 2 : undefined;
      const visitDate = input.visitDate || toIsoDateString();
      const cleanNote = input.note.trim();

      const visitMeta = {
        kind: input.kind,
        visitDate,
        ...(visitNumber !== undefined ? { visitNumber } : {}),
        ...(cleanNote ? { note: cleanNote } : {}),
      };
      const payload: CaseScenarioPayload = {
        ...serializeWorkspacePayload(currentSnapRef.current),
        visitMeta,
      };
      const localId = `${input.kind}_${Date.now()}`;
      const newSc: SavedScenario = {
        id: localId,
        name: cleanName,
        kind: input.kind,
        visitDate,
        visitNumber,
        note: cleanNote || undefined,
        syncedToCloud: false,
        profileDeltas: JSON.parse(
          JSON.stringify(currentSnapRef.current.profileDeltas)
        ),
        profileAutorotateDeg: currentSnapRef.current.profileAutorotateDeg,
        gumFillColor: currentSnapRef.current.gumFillColor,
        occlusalPositions: currentSnapRef.current.occlusalStickers.map((s) => ({
          fdi: s.fdi,
          x: s.x,
          y: s.y,
          rot: s.rot,
          ghost: s.ghost,
          iprMm: s.iprMm,
        })),
        fullPayload: payload,
      };
      setScenarios((prev) => [...prev, newSc]);
      setActiveScenarioId(newSc.id);

      if (!localOnlyMode && activeCase && session && session.status === 'authorized') {
        try {
          const ownerUid =
            activeCase.ownerUid ||
            resolveCaseOwnerScope({
              isAdmin: session.isAdmin,
              userUid: session.user.uid,
              seatId: session.clinician?.seatId,
              accessCodeId: session.clinician?.accessCodeId,
            });
          await saveCaseScenario(
            activeCase.id,
            ownerUid,
            {
              id: localId,
              name: cleanName,
              moduleType: activeMode,
              payload,
            },
            {
              isAdmin: session.isAdmin,
              maxSessionsPerCase: session.seatPolicy?.maxSessionsPerCase,
            }
          );
          setScenarios((prev) =>
            prev.map((item) =>
              item.id === localId ? { ...item, syncedToCloud: true } : item
            )
          );
          showGestureToast(`Saved "${cleanName}" to Cloud`);
          return;
        } catch (err) {
          console.error('Failed to persist visit/plan to Firestore:', err);
          const msg = err instanceof Error ? err.message : '';
          if (msg.toLowerCase().includes('session limit')) {
            setScenarios((prev) => prev.filter((item) => item.id !== localId));
            setActiveScenarioId('baseline');
            showGestureToast(msg);
            return;
          }
        }
      }
      showGestureToast(`Saved ${cleanName}`);
    },
    [localOnlyMode, scenarios, activeCase, session, activeMode, showGestureToast]
  );

  const handleSaveCurrentScenario = useCallback(
    async (cleanName: string) => {
      await handleSaveVisitEntry({
        name: cleanName,
        kind: 'plan',
        visitDate: toIsoDateString(),
        note: '',
      });
    },
    [handleSaveVisitEntry]
  );

  const handleUpdateVisitEntry = useCallback(
    async (entryId: string) => {
      const target = scenarios.find((s) => s.id === entryId);
      if (!target || target.kind === 'baseline') return;

      const visitMeta = {
        kind: target.kind,
        visitDate: target.visitDate || toIsoDateString(),
        ...(target.visitNumber !== undefined
          ? { visitNumber: target.visitNumber }
          : {}),
        ...(target.note ? { note: target.note } : {}),
      };
      const payload: CaseScenarioPayload = {
        ...serializeWorkspacePayload(currentSnapRef.current),
        visitMeta,
      };

      setScenarios((prev) =>
        prev.map((item) =>
          item.id === entryId
            ? {
                ...item,
                profileDeltas: JSON.parse(
                  JSON.stringify(currentSnapRef.current.profileDeltas)
                ),
                profileAutorotateDeg:
                  currentSnapRef.current.profileAutorotateDeg,
                gumFillColor: currentSnapRef.current.gumFillColor,
                occlusalPositions: currentSnapRef.current.occlusalStickers.map(
                  (s) => ({
                    fdi: s.fdi,
                    x: s.x,
                    y: s.y,
                    rot: s.rot,
                    ghost: s.ghost,
                    iprMm: s.iprMm,
                  })
                ),
                fullPayload: payload,
              }
            : item
        )
      );

      if (!localOnlyMode && activeCase && session && session.status === 'authorized') {
        try {
          const ownerUid =
            activeCase.ownerUid ||
            resolveCaseOwnerScope({
              isAdmin: session.isAdmin,
              userUid: session.user.uid,
              seatId: session.clinician?.seatId,
              accessCodeId: session.clinician?.accessCodeId,
            });
          await saveCaseScenario(
            activeCase.id,
            ownerUid,
            {
              id: target.id,
              name: target.name,
              moduleType: activeMode,
              payload,
            },
            {
              isAdmin: session.isAdmin,
              maxSessionsPerCase: session.seatPolicy?.maxSessionsPerCase,
            }
          );
          setScenarios((prev) =>
            prev.map((item) =>
              item.id === entryId ? { ...item, syncedToCloud: true } : item
            )
          );
          showGestureToast(`Updated "${target.name}" in Cloud`);
          return;
        } catch (err) {
          console.error('Failed to update visit/plan in Firestore:', err);
        }
      }
      showGestureToast(`Updated "${target.name}"`);
    },
    [localOnlyMode, scenarios, activeCase, session, activeMode, showGestureToast]
  );

  const handleDeleteVisitEntry = useCallback(
    async (entryId: string) => {
      const target = scenarios.find((s) => s.id === entryId);
      if (!target || target.id === 'baseline' || target.kind === 'baseline') {
        return;
      }
      if (
        !localOnlyMode &&
        activeCase &&
        session?.status === 'authorized' &&
        !canDeleteClinicalRecord({
          isAdmin: session.isAdmin,
          lockApprovedPhotos: session.seatPolicy?.lockApprovedPhotos,
        })
      ) {
        showGestureToast(
          'Saved visits & plans are locked on this clinician seat and cannot be deleted.'
        );
        return;
      }
      setScenarios((prev) => prev.filter((item) => item.id !== entryId));
      if (activeScenarioId === entryId) {
        setActiveScenarioId('baseline');
      }

      if (!localOnlyMode && activeCase && session && session.status === 'authorized') {
        try {
          await deleteCaseScenario(activeCase.id, entryId);
        } catch (err) {
          console.error('Failed to delete visit/plan from Firestore:', err);
        }
      }
      showGestureToast(`Removed "${target.name}"`);
    },
    [localOnlyMode, scenarios, activeScenarioId, activeCase, session, showGestureToast]
  );

  const visitTimelineItems = useMemo<VisitTimelineSummary[]>(
    () =>
      scenarios.map((s) => ({
        id: s.id,
        name: s.name,
        kind: s.kind,
        visitDate: s.visitDate,
        visitNumber: s.visitNumber,
        note: s.note,
        syncedToCloud: s.syncedToCloud,
      })),
    [scenarios]
  );

  const scenarioSummaries = visitTimelineItems;

  const patientGoalCards = useMemo(() => {
    const allStickers = [
      ...currentSnap.occlusalStickers,
      ...currentSnap.lowerStickers,
      ...currentSnap.frontalStickers,
    ];
    const movedTeethCount = allStickers.filter(
      (s) => Math.hypot(s.x - s.ox, s.y - s.oy) > 4 || Math.abs(s.rot) > 0.05
    ).length;
    const extractedTeethCount = allStickers.filter((s) => s.ghost).length;
    const totalIprMm = allStickers.reduce((sum, s) => sum + (s.iprMm || 0), 0);
    const vto = currentSnap.cephState.vto;
    const freeLabMovedRegions = currentSnap.freeLabState.regions.filter(
      (r) => Math.hypot(r.dx || 0, r.dy || 0) > 2 || Math.abs(r.rotDeg || 0) > 0.5
    ).length;
    return derivePlainLanguageGoalCards({
      studioMode: activeMode,
      profileUpperLipMm: (currentSnap.profileDeltas.Ls?.dx || 0) / 8,
      profileLowerLipMm: (currentSnap.profileDeltas.Li?.dx || 0) / 8,
      profileChinMm: (currentSnap.profileDeltas.Pg?.dx || 0) / 8,
      movedTeethCount,
      extractedTeethCount,
      totalIprMm,
      cephUpperIncisorMm: vto?.enabled ? vto.u1ApMm : 0,
      cephLowerIncisorMm: vto?.enabled ? vto.l1ApMm : 0,
      cephChinMm: vto?.enabled ? (vto.genioApMm || 0) + (vto.bssoApMm || 0) : 0,
      freeLabMovedRegions,
    });
  }, [activeMode, currentSnap]);

  const visitContextValue = useMemo<ChairsideVisitContextValue>(
    () => ({
      items: visitTimelineItems,
      onSaveVisitEntry: (input) => void handleSaveVisitEntry(input),
      onUpdateVisitEntry: (id) => void handleUpdateVisitEntry(id),
      onDeleteVisitEntry: (id) => void handleDeleteVisitEntry(id),
      cloudCaseLabel: localOnlyMode
        ? 'Local-Only (Zero Cloud)'
        : activeCase
        ? `${activeCase.caseNumber} · ${activeCase.patientName}`
        : null,
      onOpenCloudPortal: () => {
        setPortalTab('cases');
        setPortalOpen(true);
      },
      onSyncCloud: () => void handleSaveCloudCase({ silent: false, forceAllAssets: true }),
      savingCloud,
      autoSaveEnabled: localOnlyMode ? false : autoSaveEnabled,
      onToggleAutoSave: handleToggleAutoSave,
      lastCloudSavedAt,
      hasUnsavedChanges: localOnlyMode ? false : workspaceRevision > lastSavedRevision,
      patientGoalCards,
      onRequestQrCapture: handleRequestQrCaptureForActiveSlot,
      localOnlyMode,
    }),
    [
      visitTimelineItems,
      handleSaveVisitEntry,
      handleUpdateVisitEntry,
      handleDeleteVisitEntry,
      localOnlyMode,
      activeCase,
      handleSaveCloudCase,
      savingCloud,
      autoSaveEnabled,
      handleToggleAutoSave,
      lastCloudSavedAt,
      workspaceRevision,
      lastSavedRevision,
      patientGoalCards,
      handleRequestQrCaptureForActiveSlot,
    ]
  );

  const cephExportScenarios = useMemo<CephScenarioExportEntry[]>(
    () =>
      scenarios.map((sc) => {
        const isLiveActiveNonBaseline =
          sc.id === activeScenarioId && sc.kind !== 'baseline';
        const savedCeph = sc.fullPayload?.cephState;
        const effectiveCeph = isLiveActiveNonBaseline
          ? currentSnap.cephState
          : savedCeph;
        return {
          id: sc.id,
          name: sc.name,
          kind: sc.kind,
          visitDate: sc.visitDate,
          note: sc.note,
          vtoPlan: effectiveCeph?.vto ?? sc.cephVto,
          landmarks: effectiveCeph?.landmarks,
          calibrationMm: effectiveCeph?.calibrationMm,
          photoLandmarks: effectiveCeph?.photoLandmarks,
          photoTransform: effectiveCeph?.photoTransform,
        };
      }),
    [scenarios, activeScenarioId, currentSnap.cephState]
  );

  const handleExportConsultPng = () => {
    const canvas = activeCanvasRef.current;
    if (!canvas) {
      showGestureToast('Load a clinical image first before exporting');
      return;
    }
    setExportModalOpen(true);
  };

  const handleOpenGifModal = useCallback(() => {
    setGifModalOpen(true);
  }, []);

  const renderActiveStudioGifFrame = useCallback(
    (targetCanvas: HTMLCanvasElement, progress01: number) => {
      if (activeExportFrameRef.current) {
        activeExportFrameRef.current(targetCanvas, progress01);
        return;
      }
      const src = activeCanvasRef.current;
      if (!src) return;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(src, 0, 0, targetCanvas.width, targetCanvas.height);
    },
    []
  );

  const activeStudioDisplayName =
    activeMode === 'occlusal'
      ? '2D Occlusal Studio'
      : activeMode === 'profile'
      ? 'Profile Morph'
      : activeMode === 'freelab'
      ? 'Free-Form Lab'
      : 'Ceph & Photo';

  const activeScenarioDisplayName =
    scenarios.find((s) => s.id === activeScenarioId)?.name || 'Baseline (T0)';

  // Swift 1 / 2 / 3 / 4 single-key navigation across clinical modules
  const switchStudioMode = useCallback(
    (nextMode: StudioMode) => {
      if (nextMode === activeMode) return;
      setActiveMode(nextMode);
      setZoom(1);
      setPan({ x: 0, y: 0 });
    },
    [activeMode]
  );

  useEffect(() => {
    const onKeySwitch = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || portalOpen || gifModalOpen || exportModalOpen || pendingPhotoPrep || qrCaptureSlot) return;
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === '1') switchStudioMode('occlusal');
      else if (e.key === '2') switchStudioMode('profile');
      else if (e.key === '3') switchStudioMode('freelab');
      else if (e.key === '4') switchStudioMode('ceph');
    };
    window.addEventListener('keydown', onKeySwitch);
    return () => window.removeEventListener('keydown', onKeySwitch);
  }, [switchStudioMode, portalOpen, gifModalOpen, exportModalOpen, pendingPhotoPrep, qrCaptureSlot]);

  const activeBeforeCanvas =
    activeMode === 'occlusal'
      ? intraView === 'upper'
        ? occlusalOrigCanvas
        : intraView === 'lower'
        ? lowerOrigCanvas
        : frontalOrigCanvas
      : activeMode === 'profile'
      ? profileCanvas
      : activeMode === 'freelab'
      ? freeLabCanvas
      : cephCanvas || profileCanvas;

  const exportOptionsComparison = useMemo(() => {
    const nonBaseline = scenarios.filter((s) => s.kind !== 'baseline');
    if (nonBaseline.length === 0) return undefined;
    return nonBaseline.slice(0, 3).map((s, idx) => ({
      name: s.name,
      summary:
        s.note ||
        (s.kind === 'visit'
          ? `Progress check recorded ${s.visitDate}`
          : 'Simulated orthodontic treatment option'),
      isRecommended: s.id === activeScenarioId || idx === 0,
    }));
  }, [scenarios, activeScenarioId]);

  const qrOwnerUid =
    !localOnlyMode && session?.status === 'authorized'
      ? activeCase?.ownerUid ||
        resolveCaseOwnerScope({
          isAdmin: session.isAdmin,
          userUid: session.user.uid,
          seatId: session.clinician?.seatId,
          accessCodeId: session.clinician?.accessCodeId,
        })
      : null;

  // Dedicated mobile camera upload page when opened via Phone QR link (?capture=<token>)
  if (mobileCaptureToken) {
    return <MobileCapturePage tokenId={mobileCaptureToken} />;
  }

  return (
    <ClinicalTooltipProvider patientMode={patientMode}>
    <div
      className="flex flex-col h-[100dvh] w-full bg-[#f4f7fb] dark:bg-[#05080f] text-slate-900 dark:text-slate-100 overflow-hidden select-none"
      data-mode={activeMode}
      data-theme={theme}
      data-experience-mode={experienceMode}
      data-form-factor={formFactor}
      data-handedness={handedness}
    >
      {/* Adaptive Top Bar: Clean Single-Row Clinical Daylight & Studio Dark Navigation */}
      <header className="h-12 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 bg-white/95 dark:bg-gradient-to-b dark:from-[#0d1424] dark:to-[#080d18] border-b border-slate-200 dark:border-white/[0.09] shadow-xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_4px_20px_rgba(0,0,0,0.45)] shrink-0 z-30">
        {/* Zone 1: Brand Wordmark + Active Case / Clinic Portal Trigger */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 sm:flex-initial">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              switchStudioMode('occlusal');
            }}
            aria-label="inKD by Dr. Kartik Dholakia"
            className="whitespace-nowrap shrink-0 hover:opacity-95 active:scale-[0.98] transition-all duration-150"
          >
            <InkdLogo compact={formFactor === 'mobile'} />
          </a>

          <ClinicalTooltip
            placement="bottom"
            accent={localOnlyMode || activeCase ? 'emerald' : 'sky'}
            label={
              localOnlyMode
                ? 'Zero-Cloud Local-Only Mode'
                : activeCase
                ? `Case ${activeCase.caseNumber}`
                : 'Clinic Cases & Portal'
            }
            hint={
              localOnlyMode
                ? 'All photos and simulations stay strictly in browser memory. Click to open portal or switch modes.'
                : activeCase
                ? `${activeCase.patientName} — Switch patient or open saved cloud records`
                : 'Sign in or open saved patient treatment records'
            }
          >
            <button
              type="button"
              data-testid="open-clinic-portal-btn"
              onClick={() => {
                setMobileMenuOpen(false);
                setPortalTab('cases');
                setPortalOpen(true);
              }}
              className={`h-8 px-2.5 rounded-lg border text-[12.5px] font-semibold flex items-center gap-1.5 whitespace-nowrap max-w-[175px] sm:max-w-[205px] truncate transition-all duration-150 active:scale-[0.97] cursor-pointer ${
                localOnlyMode
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-500/18 dark:border-emerald-400/55 dark:text-emerald-200'
                  : activeCase
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-500/14 dark:border-emerald-400/45 dark:text-emerald-200 dark:hover:bg-emerald-500/22'
                  : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200/80 hover:border-sky-400 dark:bg-[#0f172a]/90 dark:border-white/[0.12] dark:text-slate-200 dark:hover:text-white dark:hover:border-sky-400/50 dark:hover:bg-[#131d33]'
              }`}
            >
              {localOnlyMode ? (
                <ShieldOff className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
              ) : (
                <FolderOpen className="w-3.5 h-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
              )}
              <span className="truncate">
                {localOnlyMode
                  ? 'Local-Only'
                  : activeCase
                  ? `${activeCase.caseNumber} · ${activeCase.patientName}`
                  : session?.status === 'authorized'
                  ? 'Cases'
                  : 'Sign In'}
              </span>
            </button>
          </ClinicalTooltip>
        </div>

        {/* Zone 2: Swift Single-Line 4-Module Studio Navigation */}
        <nav
          aria-label="Primary Studio Modes"
          className="hidden sm:flex items-center gap-3 md:gap-5 text-[13px] font-semibold text-slate-600 dark:text-slate-400 min-w-0"
        >
          <ClinicalTooltip
            placement="bottom"
            label="2D Occlusal Studio"
            shortcut="1"
            hint="Mark teeth, set arch direction, align arches, and simulate movement"
            enhanceIconMotion={false}
          >
            <a
              href="#occlusal"
              data-testid="nav-mode-occlusal"
              onClick={(e) => {
                e.preventDefault();
                switchStudioMode('occlusal');
              }}
              className={`relative transition-all duration-150 whitespace-nowrap shrink-0 py-1.5 active:scale-[0.97] ${
                activeMode === 'occlusal'
                  ? 'text-sky-700 dark:text-sky-300 after:content-[""] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-sky-600 dark:after:bg-sky-400'
                  : 'hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              <span className="lg:hidden">2D Arch</span>
              <span className="hidden lg:inline">2D Occlusal</span>
            </a>
          </ClinicalTooltip>
          <ClinicalTooltip
            placement="bottom"
            accent="emerald"
            label="Profile Morph"
            shortcut="2"
            hint="Trace side profile and preview soft-tissue & chin changes"
            enhanceIconMotion={false}
          >
            <a
              href="#profile"
              data-testid="nav-mode-profile"
              onClick={(e) => {
                e.preventDefault();
                switchStudioMode('profile');
              }}
              className={`relative transition-all duration-150 whitespace-nowrap shrink-0 py-1.5 active:scale-[0.97] ${
                activeMode === 'profile'
                  ? 'text-emerald-700 dark:text-emerald-300 after:content-[""] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-emerald-600 dark:after:bg-emerald-400'
                  : 'hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              <span>Profile Morph</span>
            </a>
          </ClinicalTooltip>
          <ClinicalTooltip
            placement="bottom"
            accent="amber"
            label="Free-Form Lab"
            shortcut="3"
            hint="Cut and move any region on a photo or radiograph freely"
            enhanceIconMotion={false}
          >
            <a
              href="#freelab"
              data-testid="nav-mode-freelab"
              onClick={(e) => {
                e.preventDefault();
                switchStudioMode('freelab');
              }}
              className={`relative transition-all duration-150 whitespace-nowrap shrink-0 py-1.5 active:scale-[0.97] ${
                activeMode === 'freelab'
                  ? 'text-amber-700 dark:text-amber-300 after:content-[""] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-amber-600 dark:after:bg-amber-400'
                  : 'hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              <span className="lg:hidden">Free Lab</span>
              <span className="hidden lg:inline">Free-Form Lab</span>
            </a>
          </ClinicalTooltip>
          <ClinicalTooltip
            placement="bottom"
            label="Ceph & Photo"
            shortcut="4"
            hint="Trace lateral X-ray, align profile photo, simulate treatment plans & reports"
            enhanceIconMotion={false}
          >
            <a
              href="#ceph"
              data-testid="nav-mode-ceph"
              onClick={(e) => {
                e.preventDefault();
                switchStudioMode('ceph');
              }}
              className={`relative transition-all duration-150 whitespace-nowrap shrink-0 py-1.5 active:scale-[0.97] ${
                activeMode === 'ceph'
                  ? 'text-cyan-700 dark:text-cyan-300 after:content-[""] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-cyan-600 dark:after:bg-cyan-400'
                  : 'hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              <span className="lg:hidden">Ceph</span>
              <span className="hidden lg:inline">Ceph &amp; Photo</span>
            </a>
          </ClinicalTooltip>
        </nav>

        {/* Zone 3 (Desktop/Tablet): Guided/Pro · Theme · Text Size · Cloud/Exports */}
        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          {/* Guided / Pro Experience Mode Switch */}
          <div
            data-testid="experience-mode-toggle"
            role="group"
            aria-label="Workspace mode"
            className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-300/90 dark:border-slate-700 shrink-0"
          >
            <button
              type="button"
              data-testid="mode-guided-btn"
              onClick={() => setExperienceMode('guided')}
              className={`h-7 px-2.5 rounded-md text-[12px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                isGuided
                  ? 'bg-sky-600 text-white shadow-xs dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Guided
            </button>
            <button
              type="button"
              data-testid="mode-pro-btn"
              onClick={() => setExperienceMode('pro')}
              className={`h-7 px-2.5 rounded-md text-[12px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                !isGuided
                  ? 'bg-slate-900 text-white shadow-xs dark:bg-slate-200 dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Pro
            </button>
          </div>

          {/* Clinical Daylight / Dark Theme Switch */}
          <ClinicalTooltip
            placement="bottom"
            label={isDark ? 'Switch to Clinical Daylight' : 'Switch to Dark Studio'}
            hint="Choose bright clinic lighting or dark-room radiograph viewing"
          >
            <button
              type="button"
              data-testid="theme-toggle-btn"
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              onClick={toggleTheme}
              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/90 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden xl:inline">Daylight</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-slate-700" />
                  <span className="hidden xl:inline">Dark</span>
                </>
              )}
            </button>
          </ClinicalTooltip>

          {/* Text Comfort Size Toggle */}
          <ClinicalTooltip
            placement="bottom"
            label={isLargeText ? 'Text Size: Large (Click for Standard)' : 'Text Size: Standard (Click for Large)'}
            hint="Enlarge labels and controls across all studios for easier reading"
          >
            <button
              type="button"
              data-testid="text-scale-toggle-btn"
              aria-label="Toggle Large Text"
              aria-pressed={isLargeText}
              onClick={toggleTextScale}
              className={`h-8 px-2 rounded-lg border text-[12px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                isLargeText
                  ? 'bg-sky-50 border-sky-400 text-sky-800 dark:bg-sky-500/20 dark:border-sky-400/60 dark:text-sky-200'
                  : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200/80 dark:bg-slate-800/90 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Type className="w-3.5 h-3.5 shrink-0" />
              <span>{isLargeText ? 'A+' : 'A'}</span>
            </button>
          </ClinicalTooltip>

          {isAdminAuthorized && (
            <ClinicalTooltip
              placement="bottom"
              accent="amber"
              label="Master Admin Console"
              hint="Manage clinician access codes and clinic permissions"
            >
              <button
                type="button"
                data-testid="topbar-admin-btn"
                onClick={() => {
                  setPortalTab('admin');
                  setPortalOpen(true);
                }}
                className="h-8 px-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100 dark:bg-amber-400/14 dark:border-amber-400/45 dark:text-amber-200 dark:hover:bg-amber-400/24 text-[12px] font-semibold flex items-center gap-1 whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                <span className="hidden xl:inline">Admin</span>
              </button>
            </ClinicalTooltip>
          )}

          {!localOnlyMode && activeCase && session?.status === 'authorized' && (
            <ClinicalTooltip
              placement="bottom"
              accent="emerald"
              label="Save Case to Cloud"
              hint="Sync current images, landmarks, and treatment scenario to Firestore"
            >
              <button
                type="button"
                data-testid="cloud-save-case-btn"
                disabled={savingCloud}
                onClick={() => void handleSaveCloudCase()}
                className="h-8 px-2.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-500/16 dark:border-emerald-400/50 dark:text-emerald-200 dark:hover:bg-emerald-500/26 text-[12px] font-semibold flex items-center gap-1 whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer"
              >
                {justSavedCloud ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" />
                )}
                <span>
                  {savingCloud ? 'Saving…' : justSavedCloud ? 'Saved' : 'Save'}
                </span>
              </button>
            </ClinicalTooltip>
          )}

          <ClinicalTooltip
            placement="bottom"
            accent="emerald"
            label="Before-After Morph GIF"
            hint="Preview Smooth Morph or Split Wipe loop and download for patient sharing"
          >
            <button
              type="button"
              data-testid="export-gif-btn"
              aria-label="Export Before-After GIF"
              onClick={handleOpenGifModal}
              className="h-8 px-2.5 text-[12px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100 dark:text-emerald-200 dark:bg-emerald-500/15 dark:border-emerald-400/45 dark:hover:bg-emerald-500/25 active:scale-[0.96] transition-all duration-150 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Film className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
              <span className="hidden md:inline">GIF</span>
            </button>
          </ClinicalTooltip>

          <ClinicalTooltip
            placement="bottom"
            label="Export Consultation PNG"
            hint="Download high-resolution snapshot of the current clinical stage"
          >
            <button
              type="button"
              aria-label="Export PNG"
              onClick={handleExportConsultPng}
              className="h-8 px-3 text-[12px] font-semibold text-white dark:text-slate-950 bg-sky-600 hover:bg-sky-700 dark:bg-gradient-to-b dark:from-sky-300 dark:to-sky-400 dark:hover:from-sky-200 dark:hover:to-sky-300 active:scale-[0.96] shadow-xs transition-all duration-150 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export PNG</span>
            </button>
          </ClinicalTooltip>
        </div>

        {/* Zone 3 (Mobile Compact Mode): Clean Quick Menu Trigger */}
        <div className="flex sm:hidden items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            onClick={toggleTheme}
            className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 flex items-center justify-center active:scale-95"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>
          {!localOnlyMode && activeCase && session?.status === 'authorized' && (
            <button
              type="button"
              aria-label="Save Case to Cloud"
              disabled={savingCloud}
              onClick={() => void handleSaveCloudCase()}
              className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/16 border border-emerald-300 dark:border-emerald-400/45 text-emerald-700 dark:text-emerald-200 flex items-center justify-center active:scale-95"
            >
              {justSavedCloud ? (
                <Check className="w-4 h-4" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
            </button>
          )}
          <button
            type="button"
            data-testid="mobile-header-menu-btn"
            aria-label="Open Studio Menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors active:scale-95 ${
              mobileMenuOpen
                ? 'bg-sky-600 text-white border-sky-600 dark:bg-sky-400 dark:text-slate-950 dark:border-sky-200'
                : 'bg-slate-100 border-slate-300 text-slate-800 dark:bg-[#0f172a]/90 dark:border-white/[0.12] dark:text-slate-100'
            }`}
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4" />
            ) : (
              <MoreVertical className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile Compact Quick Menu Sheet (Studios · Guided/Pro · Display · Exports) */}
      {mobileMenuOpen && (
        <div
          className="sm:hidden fixed inset-0 top-12 z-45 bg-slate-950/45 dark:bg-black/60 backdrop-blur-xs flex flex-col justify-start p-2.5"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            data-testid="mobile-header-menu"
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-2xl chairside-drawer-glass p-4 flex flex-col gap-3.5 animate-hud-rise text-slate-900 dark:text-slate-100"
          >
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Clinical Studio
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="mobile-menu-mode-occlusal"
                  onClick={() => {
                    switchStudioMode('occlusal');
                    setMobileMenuOpen(false);
                  }}
                  className={`min-h-[44px] px-2.5 rounded-xl border text-[13px] font-semibold flex items-center justify-center gap-1.5 ${
                    activeMode === 'occlusal'
                      ? 'bg-sky-50 border-sky-400 text-sky-800 dark:bg-sky-400/20 dark:border-sky-400/70 dark:text-sky-200'
                      : 'bg-slate-50 border-slate-200 text-slate-700 dark:bg-white/[0.04] dark:border-white/[0.08] dark:text-slate-200'
                  }`}
                >
                  <Scan className="w-4 h-4 shrink-0" />
                  <span>2D Arch</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-menu-mode-profile"
                  onClick={() => {
                    switchStudioMode('profile');
                    setMobileMenuOpen(false);
                  }}
                  className={`min-h-[44px] px-2.5 rounded-xl border text-[13px] font-semibold flex items-center justify-center gap-1.5 ${
                    activeMode === 'profile'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-800 dark:bg-emerald-400/20 dark:border-emerald-400/70 dark:text-emerald-200'
                      : 'bg-slate-50 border-slate-200 text-slate-700 dark:bg-white/[0.04] dark:border-white/[0.08] dark:text-slate-200'
                  }`}
                >
                  <UserIcon className="w-4 h-4 shrink-0" />
                  <span>Profile</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-menu-mode-freelab"
                  onClick={() => {
                    switchStudioMode('freelab');
                    setMobileMenuOpen(false);
                  }}
                  className={`min-h-[44px] px-2.5 rounded-xl border text-[13px] font-semibold flex items-center justify-center gap-1.5 ${
                    activeMode === 'freelab'
                      ? 'bg-amber-50 border-amber-400 text-amber-800 dark:bg-amber-400/20 dark:border-amber-400/70 dark:text-amber-200'
                      : 'bg-slate-50 border-slate-200 text-slate-700 dark:bg-white/[0.04] dark:border-white/[0.08] dark:text-slate-200'
                  }`}
                >
                  <Compass className="w-4 h-4 shrink-0" />
                  <span>Free Lab</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-menu-mode-ceph"
                  onClick={() => {
                    switchStudioMode('ceph');
                    setMobileMenuOpen(false);
                  }}
                  className={`min-h-[44px] px-2.5 rounded-xl border text-[13px] font-semibold flex items-center justify-center gap-1.5 ${
                    activeMode === 'ceph'
                      ? 'bg-cyan-50 border-cyan-400 text-cyan-800 dark:bg-cyan-400/20 dark:border-cyan-400/70 dark:text-cyan-200'
                      : 'bg-slate-50 border-slate-200 text-slate-700 dark:bg-white/[0.04] dark:border-white/[0.08] dark:text-slate-200'
                  }`}
                >
                  <Crosshair className="w-4 h-4 shrink-0" />
                  <span>Ceph &amp; Photo</span>
                </button>
              </div>
            </div>

            {/* Ease-of-use controls on Mobile */}
            <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-200 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setExperienceMode(isGuided ? 'pro' : 'guided')}
                className="min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[13px] font-semibold flex items-center justify-between"
              >
                <span>Mode</span>
                <span className="text-sky-700 dark:text-sky-300 font-bold">
                  {isGuided ? 'Guided' : 'Pro'}
                </span>
              </button>
              <button
                type="button"
                onClick={toggleTextScale}
                className="min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[13px] font-semibold flex items-center justify-between"
              >
                <span>Text Size</span>
                <span className="text-sky-700 dark:text-sky-300 font-bold">
                  {isLargeText ? 'Large (A+)' : 'Standard'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-200 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleOpenGifModal();
                }}
                className="min-h-[44px] px-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-400/45 dark:text-emerald-200 text-[13px] font-semibold flex items-center justify-center gap-1.5"
              >
                <Film className="w-4 h-4 shrink-0" />
                <span>Export GIF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleExportConsultPng();
                }}
                className="min-h-[44px] px-3 rounded-xl bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 text-[13px] font-bold flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Export PNG</span>
              </button>
            </div>

            <div className="flex flex-col gap-2 pt-2.5 border-t border-slate-200 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleTogglePatientMode();
                }}
                className="min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 text-[13px] font-semibold flex items-center justify-between"
              >
                <span className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
                  {patientMode ? 'Exit Patient Mode' : 'Patient Consult View'}
                </span>
                <span className="text-[12px] text-slate-500 dark:text-slate-400">
                  {patientMode ? 'On' : 'Off'}
                </span>
              </button>

              {isAdminAuthorized && (
                <button
                  type="button"
                  data-testid="mobile-menu-admin-btn"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPortalTab('admin');
                    setPortalOpen(true);
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 dark:bg-amber-400/15 dark:border-amber-400/45 dark:text-amber-200 text-[13px] font-semibold flex items-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                  <span>Master Admin · Access Codes</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Adaptive Multi-Device Studio Stage with Swift Compositor Reveal */}
      <ChairsideVisitContext.Provider value={visitContextValue}>
      <main
        key={activeMode}
        className="flex-1 relative flex min-h-0 overflow-hidden animate-stage-in"
      >
        {activeMode === 'occlusal' && (
          <Occlusal2DStudio
            formFactor={formFactor}
            intraView={intraView}
            setIntraView={setIntraView}
            origCanvas={
              intraView === 'upper'
                ? occlusalOrigCanvas
                : intraView === 'lower'
                ? lowerOrigCanvas
                : frontalOrigCanvas
            }
            healedCanvas={
              intraView === 'upper'
                ? occlusalHealedCanvas
                : intraView === 'lower'
                ? lowerHealedCanvas
                : frontalHealedCanvas
            }
            stickers={
              intraView === 'upper'
                ? currentSnap.occlusalStickers
                : intraView === 'lower'
                ? currentSnap.lowerStickers
                : currentSnap.frontalStickers
            }
            archCurve={
              intraView === 'upper'
                ? currentSnap.occlusalArch
                : intraView === 'lower'
                ? currentSnap.lowerArch
                : currentSnap.frontalArch
            }
            upperStickers={currentSnap.occlusalStickers}
            upperArchCurve={currentSnap.occlusalArch}
            lowerStickers={currentSnap.lowerStickers}
            lowerArchCurve={currentSnap.lowerArch}
            occlusalCalibration={
              currentSnap.occlusalCalibration ||
              createDefaultOcclusalCalibrationMap()
            }
            onUpdateOcclusalCalibration={(
              view: IntraoralArchView,
              nextCal: OcclusalArchCalibration
            ) => {
              const cur = currentSnapRef.current;
              const prevMap =
                cur.occlusalCalibration || createDefaultOcclusalCalibrationMap();
              commitWorkspaceUpdate(
                {
                  ...cur,
                  occlusalCalibration: {
                    ...prevMap,
                    [view]: nextCal,
                  },
                },
                true
              );
            }}
            gumFillColor={currentSnap.gumFillColor}
            onChangeGumFillColor={handleChangeGumFillColor}
            onUpdateIntraState={handleUpdateIntraState}
            patientMode={patientMode}
            onTogglePatientMode={handleTogglePatientMode}
            inputMode={inputMode}
            stylusDetected={stylusDetected}
            onDetectStylus={handleDetectStylus}
            onToggleInputMode={handleToggleInputMode}
            handedness={handedness}
            onToggleHandedness={handleToggleHandedness}
            zoom={zoom}
            setZoom={setZoom}
            pan={pan}
            setPan={setPan}
            onFitScreen={handleFitScreen}
            canUndo={historyPast.length > 0}
            canRedo={historyFuture.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            scenarios={scenarioSummaries}
            activeScenarioId={activeScenarioId}
            onSelectScenario={handleSelectScenario}
            onSaveScenario={(name) => void handleSaveCurrentScenario(name)}
            onShowGestureToast={showGestureToast}
            onUploadPhoto={(file) => {
              const slot: CaseAssetType =
                intraView === 'upper'
                  ? 'occlusal_upper'
                  : intraView === 'lower'
                  ? 'occlusal_lower'
                  : 'frontal_smile';
              void requestPhotoPrepForFile(slot, file);
            }}
            onRemovePhoto={() => {
              const assetType: CaseAssetType =
                intraView === 'upper'
                  ? 'occlusal_upper'
                  : intraView === 'lower'
                  ? 'occlusal_lower'
                  : 'frontal_smile';
              void handleRemoveStudioAsset(assetType);
            }}
            onResetCaseView={() => {
              const resetStickers = (list: ToothStickerWithCanvas[]) =>
                list
                  .filter((s) => !s.isDuplicate)
                  .map((s) => ({
                    ...s,
                    x: s.ox,
                    y: s.oy,
                    rot: 0,
                    scaleX: 1,
                    scaleY: 1,
                    opacity: 1,
                    ghost: false,
                    iprMm: 0,
                  }));

              if (intraView === 'upper') {
                commitWorkspaceUpdate(
                  {
                    ...currentSnapRef.current,
                    occlusalStickers: resetStickers(
                      currentSnapRef.current.occlusalStickers
                    ),
                  },
                  true
                );
              } else if (intraView === 'lower') {
                commitWorkspaceUpdate(
                  {
                    ...currentSnapRef.current,
                    lowerStickers: resetStickers(
                      currentSnapRef.current.lowerStickers
                    ),
                  },
                  true
                );
              } else {
                commitWorkspaceUpdate(
                  {
                    ...currentSnapRef.current,
                    frontalStickers: resetStickers(
                      currentSnapRef.current.frontalStickers
                    ),
                  },
                  true
                );
              }
            }}
            canvasRef={activeCanvasRef}
            exportFrameRef={activeExportFrameRef}
            onExportGif={handleOpenGifModal}
            exportingGifPct={null}
            activeStudioMode={activeMode}
            onSelectStudioMode={switchStudioMode}
          />
        )}

        {activeMode === 'profile' && (
          <ProfileSketchStudio
            formFactor={formFactor}
            sourceCanvas={profileCanvas}
            pins={currentSnap.profilePins}
            tracedSilhouette={currentSnap.profileTracedSilhouette}
            deltas={currentSnap.profileDeltas}
            autorotateDeg={currentSnap.profileAutorotateDeg}
            onUpdateState={handleUpdateProfileState}
            patientMode={patientMode}
            onTogglePatientMode={handleTogglePatientMode}
            inputMode={inputMode}
            stylusDetected={stylusDetected}
            onDetectStylus={handleDetectStylus}
            onToggleInputMode={handleToggleInputMode}
            handedness={handedness}
            onToggleHandedness={handleToggleHandedness}
            zoom={zoom}
            setZoom={setZoom}
            pan={pan}
            setPan={setPan}
            onFitScreen={handleFitScreen}
            canUndo={historyPast.length > 0}
            canRedo={historyFuture.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            scenarios={scenarioSummaries}
            activeScenarioId={activeScenarioId}
            onSelectScenario={handleSelectScenario}
            onSaveScenario={(name) => void handleSaveCurrentScenario(name)}
            onShowGestureToast={showGestureToast}
            onUploadPhoto={(file) => {
              void requestPhotoPrepForFile('profile_photo', file);
            }}
            onRemovePhoto={() => void handleRemoveStudioAsset('profile_photo')}
            canvasRef={activeCanvasRef}
            exportFrameRef={activeExportFrameRef}
            onExportGif={handleOpenGifModal}
            exportingGifPct={null}
            activeStudioMode={activeMode}
            onSelectStudioMode={switchStudioMode}
            requestedMorphMode={profileRequestedMorphMode}
          />
        )}

        {activeMode === 'freelab' && (
          <FreeClinicalLab
            formFactor={formFactor}
            sourceCanvas={freeLabCanvas}
            state={currentSnap.freeLabState}
            onUpdateState={handleUpdateFreeLabState}
            patientMode={patientMode}
            onTogglePatientMode={handleTogglePatientMode}
            inputMode={inputMode}
            stylusDetected={stylusDetected}
            onDetectStylus={handleDetectStylus}
            onToggleInputMode={handleToggleInputMode}
            handedness={handedness}
            onToggleHandedness={handleToggleHandedness}
            zoom={zoom}
            setZoom={setZoom}
            pan={pan}
            setPan={setPan}
            onFitScreen={handleFitScreen}
            canUndo={historyPast.length > 0}
            canRedo={historyFuture.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            scenarios={scenarioSummaries}
            activeScenarioId={activeScenarioId}
            onSelectScenario={handleSelectScenario}
            onSaveScenario={(name) => void handleSaveCurrentScenario(name)}
            onShowGestureToast={showGestureToast}
            onUploadImage={(file) => {
              void requestPhotoPrepForFile('freelab_image', file);
            }}
            onRemoveImage={() => void handleRemoveStudioAsset('freelab_image')}
            canvasRef={activeCanvasRef}
            exportFrameRef={activeExportFrameRef}
            onExportGif={handleOpenGifModal}
            exportingGifPct={null}
            activeStudioMode={activeMode}
            onSelectStudioMode={switchStudioMode}
          />
        )}

        {activeMode === 'ceph' && (
          <CephPhotoStudio
            formFactor={formFactor}
            cephCanvas={cephCanvas}
            photoCanvas={profileCanvas}
            profileStudioCanvas={profileCanvas}
            state={currentSnap.cephState}
            onUpdateState={handleUpdateCephState}
            patientMeta={cephPatientMeta}
            onUpdatePatientMeta={setCephPatientMeta}
            patientMode={patientMode}
            onTogglePatientMode={handleTogglePatientMode}
            inputMode={inputMode}
            stylusDetected={stylusDetected}
            onDetectStylus={handleDetectStylus}
            onToggleInputMode={handleToggleInputMode}
            handedness={handedness}
            onToggleHandedness={handleToggleHandedness}
            zoom={zoom}
            setZoom={setZoom}
            pan={pan}
            setPan={setPan}
            onFitScreen={handleFitScreen}
            canUndo={historyPast.length > 0}
            canRedo={historyFuture.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            scenarios={scenarioSummaries}
            activeScenarioId={activeScenarioId}
            onSelectScenario={handleSelectScenario}
            onSaveScenario={(name) => void handleSaveCurrentScenario(name)}
            savedScenariosForExport={cephExportScenarios}
            onShowGestureToast={showGestureToast}
            onUploadCeph={(file) => {
              void requestPhotoPrepForFile('ceph_xray', file, 'ceph');
            }}
            onRemoveCeph={() => void handleRemoveStudioAsset('ceph_xray')}
            onUploadPhoto={(file) => {
              void requestPhotoPrepForFile('profile_photo', file, 'photo');
            }}
            onRemovePhoto={() => void handleRemoveStudioAsset('profile_photo')}
            onUseProfileStudioPhoto={() => {
              if (!profileCanvas) {
                showGestureToast('No Lateral Profile photo loaded yet');
                return;
              }
              const snap = currentSnapRef.current;
              const pins = snap.profilePins || {};
              const importedPhotoLandmarks: Record<string, Point2D> = {
                ...snap.cephState.photoLandmarks,
              };
              const pinToPhotoMap: Array<[string, string]> = [
                ['G', 'G'],
                ['Pn', 'Pn'],
                ['Sn', 'Sn'],
                ['Ls', 'UL'],
                ['St', 'Sto'],
                ['Li', 'LL'],
                ['Pg', "Pog'"],
                ['Me', "Me'"],
                ['C', 'C'],
              ];
              for (const [srcPin, dstId] of pinToPhotoMap) {
                if (pins[srcPin]) {
                  importedPhotoLandmarks[dstId] = { ...pins[srcPin] };
                }
              }
              const reg = autoRegisterPhotoToCeph(
                snap.cephState.landmarks,
                importedPhotoLandmarks,
                {
                  opacity: snap.cephState.photoTransform.opacity,
                  canvasW: CANVAS_W,
                }
              );
              commitWorkspaceUpdate(
                {
                  ...snap,
                  cephState: {
                    ...snap.cephState,
                    viewMode: reg ? 'blend' : 'photo',
                    photoLandmarks: importedPhotoLandmarks,
                    photoTransform: reg ? reg.transform : { ...DEFAULT_PHOTO_TRANSFORM },
                  },
                },
                true
              );
              showGestureToast(
                reg
                  ? `Aligned shared Profile Photo on ${reg.matchedCount} landmarks`
                  : 'Profile Photo ready — plot 2 anchors in Photo Space to auto-align'
              );
            }}
            canvasRef={activeCanvasRef}
            exportFrameRef={activeExportFrameRef}
            onExportGif={handleOpenGifModal}
            exportingGifPct={null}
            activeStudioMode={activeMode}
            onSelectStudioMode={switchStudioMode}
          />
        )}
      </main>
      </ChairsideVisitContext.Provider>

      {/* Before → After Morph GIF Studio Modal */}
      <GifExportModal
        open={gifModalOpen}
        onClose={() => setGifModalOpen(false)}
        studioLabel={activeStudioDisplayName}
        scenarioLabel={activeScenarioDisplayName}
        filePrefix={`inKD_${activeCase ? `${activeCase.caseNumber}_` : ''}${activeMode}`}
        renderFrame={renderActiveStudioGifFrame}
        onDownloaded={() => showGestureToast('Downloaded Before→After GIF')}
      />

      {/* Export PNG Studio (Legal Disclaimer + Drag/Resize Privacy Masks + 1-Page Patient Summary) */}
      <ExportStudioModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        sourceCanvas={activeCanvasRef.current}
        beforeCanvas={activeBeforeCanvas}
        studioLabel={activeStudioDisplayName}
        patientName={activeCase?.patientName || cephPatientMeta.patientName || undefined}
        caseNumber={activeCase?.caseNumber || cephPatientMeta.recordId || undefined}
        doctorName={
          activeCase?.ownerName ||
          cephPatientMeta.clinicianName ||
          'Dr. Kartik Dholakia'
        }
        goals={patientGoalCards}
        optionsComparison={exportOptionsComparison}
        onExportComplete={(msg) => showGestureToast(msg)}
      />

      {/* 2-Stage Photo Review, Auto-Crop & Orientation Assist Modal */}
      <PhotoPrepModal
        open={Boolean(pendingPhotoPrep)}
        imageSrc={pendingPhotoPrep?.imageSrc ?? null}
        slotLabel={
          pendingPhotoPrep ? getSlotPrepMeta(pendingPhotoPrep.slot).label : 'Photo'
        }
        preset={
          pendingPhotoPrep ? getSlotPrepMeta(pendingPhotoPrep.slot).preset : 'general'
        }
        targetWidth={CANVAS_W}
        targetHeight={CANVAS_H}
        locksOnApproval={Boolean(isAssociateLockedSeat && activeCase)}
        onCancel={() => setPendingPhotoPrep(null)}
        onApprove={(preparedCanvas) => {
          if (!pendingPhotoPrep) return;
          const { slot, cephTargetView } = pendingPhotoPrep;
          setPendingPhotoPrep(null);
          commitPreparedCanvasToSlot(slot, preparedCanvas, cephTargetView);
        }}
      />

      {/* Direct Camera / QR Phone Capture Modal */}
      <PhoneQrCaptureModal
        open={Boolean(qrCaptureSlot)}
        ownerUid={qrOwnerUid}
        slot={qrCaptureSlot || 'occlusal_upper'}
        slotLabel={qrCaptureSlot ? getSlotPrepMeta(qrCaptureSlot).label : 'Photo'}
        localOnlyMode={localOnlyMode}
        onClose={() => setQrCaptureSlot(null)}
        onPhotoReceived={(dataUrl) => {
          const targetSlot = qrCaptureSlot || 'occlusal_upper';
          setQrCaptureSlot(null);
          setPendingPhotoPrep({
            slot: targetSlot,
            imageSrc: dataUrl,
            sourceOrigin: 'qr',
            cephTargetView:
              activeMode === 'ceph'
                ? targetSlot === 'ceph_xray'
                  ? 'ceph'
                  : 'photo'
                : undefined,
          });
          showGestureToast('Photo received from phone — review crop & approve');
        }}
      />

      {/* Clinic Access Gate, Saved Cases Library & Master Admin Portal */}
      <ClinicPortalOverlay
        open={
          portalOpen ||
          (!isLocalDemoPreview &&
            !localOnlyMode &&
            (!session || session.status !== 'authorized'))
        }
        canClose={Boolean(
          isLocalDemoPreview ||
            localOnlyMode ||
            (session && session.status === 'authorized')
        )}
        onClose={() => {
          if (isLocalDemoPreview || localOnlyMode || session?.status === 'authorized') {
            setPortalOpen(false);
          }
        }}
        authReady={authReady}
        session={session}
        activeCaseId={activeCase?.id ?? null}
        initialTab={portalTab}
        externalAuthError={externalAuthError}
        onClearExternalAuthError={() => setExternalAuthError(null)}
        onSignInGoogle={async () => {
          const cred = await signInWithPopup(auth, googleProvider);
          if (
            !isGoogleSignInAllowedForUser(
              cred.user.email,
              Boolean(cred.user.emailVerified)
            )
          ) {
            await signOut(auth);
            throw new Error(
              'This Google account is not authorized. Return to Step 1 and sign in using your Clinic Access Code.'
            );
          }
        }}
        onSignOut={async () => {
          const hasUnsaved = workspaceRevisionRef.current > lastSavedRevisionRef.current;
          if (
            shouldPromptUnsavedCaseSwitch({
              activeCaseId: activeCase?.id ?? null,
              targetCaseId: null,
              hasUnsavedChanges: hasUnsaved,
            })
          ) {
            setPendingCaseAction({ kind: 'sign_out' });
            return;
          }
          await signOut(auth);
          setActiveCase(null);
          resetToBlankWorkspace();
          setExternalAuthError(null);
          setPortalOpen(true);
          showGestureToast('Signed Out');
        }}
        onSessionRefresh={async () => {
          await refreshSessionForUser(auth.currentUser);
        }}
        onOpenCase={async (caseRecord) => {
          if (localOnlyMode) setLocalOnlyMode(false);
          const hasUnsaved = workspaceRevisionRef.current > lastSavedRevisionRef.current;
          if (
            shouldPromptUnsavedCaseSwitch({
              activeCaseId: activeCase?.id ?? null,
              targetCaseId: caseRecord.id,
              hasUnsavedChanges: hasUnsaved,
            })
          ) {
            setPendingCaseAction({ kind: 'open_case', caseRecord });
            return;
          }
          await handleOpenCloudCase(caseRecord);
        }}
        onDeletedCase={(deletedCaseId) => {
          if (activeCase?.id === deletedCaseId) {
            setActiveCase(null);
            resetToBlankWorkspace();
          }
        }}
        onShowToast={showGestureToast}
        localOnlyMode={localOnlyMode}
        onToggleLocalOnlyMode={handleToggleLocalOnlyMode}
      />

      {/* Unsaved Edits Guard Modal when Switching Cases or Signing Out */}
      {pendingCaseAction && (
        <div
          data-testid="unsaved-switch-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Unsaved Case Changes"
          className="fixed inset-0 z-[70] bg-slate-900/55 dark:bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPendingCaseAction(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-amber-300 dark:border-amber-400/35 bg-white dark:bg-[#0a101f] text-slate-900 dark:text-slate-100 shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                Unsaved edits in {activeCase?.patientName || 'current case'}
              </h3>
              <p className="text-[13.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {pendingCaseAction.kind === 'open_case'
                  ? `You have unsaved clinical changes before switching to "${pendingCaseAction.caseRecord.patientName}". Save to Cloud first or discard them?`
                  : 'You have unsaved clinical changes before signing out. Save to Cloud first or discard them?'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingCaseAction(null)}
                className="min-h-[38px] px-3.5 rounded-xl text-[13px] font-semibold bg-slate-100 border border-slate-300 text-slate-700 hover:bg-slate-200 dark:bg-white/[0.06] dark:border-white/[0.14] dark:text-slate-200 dark:hover:bg-white/[0.12] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const action = pendingCaseAction;
                  setPendingCaseAction(null);
                  if (action.kind === 'open_case') {
                    await handleOpenCloudCase(action.caseRecord);
                  } else {
                    await signOut(auth);
                    setActiveCase(null);
                    resetToBlankWorkspace();
                    setExternalAuthError(null);
                    setPortalOpen(true);
                    showGestureToast('Signed Out');
                  }
                }}
                className="min-h-[38px] px-3.5 rounded-xl text-[13px] font-semibold bg-rose-50 border border-rose-300 text-rose-700 hover:bg-rose-100 dark:bg-rose-500/15 dark:border-rose-400/40 dark:text-rose-200 dark:hover:bg-rose-500/25 cursor-pointer"
              >
                Discard &amp; Continue
              </button>
              <button
                type="button"
                onClick={async () => {
                  const action = pendingCaseAction;
                  setPendingCaseAction(null);
                  await handleSaveCloudCase({ silent: false, forceAllAssets: true });
                  if (action.kind === 'open_case') {
                    await handleOpenCloudCase(action.caseRecord);
                  } else {
                    await signOut(auth);
                    setActiveCase(null);
                    resetToBlankWorkspace();
                    setExternalAuthError(null);
                    setPortalOpen(true);
                    showGestureToast('Signed Out');
                  }
                }}
                className="min-h-[38px] px-4 rounded-xl text-[13px] font-semibold bg-sky-600 text-white hover:bg-sky-700 dark:bg-gradient-to-b dark:from-sky-300 dark:to-sky-400 dark:text-slate-950 border border-sky-600 dark:border-sky-200 cursor-pointer"
              >
                Save to Cloud &amp; Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ephemeral Gesture & Clinical Action Confirmation Toast */}
      <GestureToast message={gestureToast} />
    </div>
    </ClinicalTooltipProvider>
  );
}
