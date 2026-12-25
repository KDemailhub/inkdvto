import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import {
  User,
  signInAnonymously,
  signOut,
} from 'firebase/auth';
import {
  auth,
  db,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import {
  hashAccessCodeSha256,
  hashStealthTriggerCandidates,
  isMasterAdminIdentity,
  isValidSha256Hex,
  isValidStealthTriggerCode,
  mapClinicAuthError,
} from '../utils/clinicAccessPolicy';
import {
  normalizeAccessCode,
  isValidNormalizedAccessCode,
  FreeLabWorkspaceState,
} from '../utils/freeLabMath';
import { Point2D } from '../utils/orthoMath';
import { ProfileDeltas } from '../components/ProfileSketchStudio';
import { CephWorkspaceState } from '../utils/cephMath';
import { VisitMetadata } from '../utils/visitHistory';
import { OcclusalCalibrationMap } from '../utils/occlusalSpaceMath';

export interface AccessCodeRecord {
  id: string;
  code: string;
  seatId?: string;
  doctorName: string;
  clinicRole: 'clinician' | 'admin';
  notes: string;
  active: boolean;
  maxCases?: number;
  maxSessionsPerCase?: number;
  lockApprovedPhotos?: boolean;
  assignedUid: string;
  assignedEmail: string;
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClinicianProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  accessCodeId: string;
  seatId?: string;
  role: 'clinician' | 'admin';
  status: 'active' | 'revoked';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SeatQuotaRecord {
  seatId: string;
  casesCreatedCount: number;
  maxCases: number;
  maxSessionsPerCase: number;
  updatedAt?: Timestamp;
}

export interface SeatPolicySnapshot {
  seatId: string;
  maxCases: number;
  maxSessionsPerCase: number;
  lockApprovedPhotos: boolean;
  casesCreatedCount: number;
}

export type CaseSex = 'Female' | 'Male' | 'Other' | '';

export interface ClinicalCaseRecord {
  id: string;
  ownerUid: string;
  ownerName: string;
  caseNumber: string;
  patientName: string;
  age: string;
  sex: CaseSex;
  malocclusionClass: string;
  chiefComplaint: string;
  notes: string;
  thumbnailDataUrl: string;
  status: 'active' | 'archived';
  sessionsCreatedCount?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type CaseAssetType =
  | 'occlusal_upper'
  | 'occlusal_lower'
  | 'frontal_smile'
  | 'profile_photo'
  | 'freelab_image'
  | 'ceph_xray';

export interface CaseAssetRecord {
  id: string;
  caseId: string;
  ownerUid: string;
  assetType: CaseAssetType;
  dataUrl: string;
  width: number;
  height: number;
  updatedAt?: Timestamp;
}

export interface CaptureSessionRecord {
  tokenId: string;
  ownerUid: string;
  slot: CaseAssetType;
  status: 'pending' | 'uploaded';
  dataUrl: string;
  width: number;
  height: number;
  createdAt?: Timestamp;
  expiresAt?: Timestamp;
}

export interface SerializedSticker {
  id: string;
  fdi: string;
  label: string;
  ox: number;
  oy: number;
  x: number;
  y: number;
  rot: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  ghost: boolean;
  iprMm: number;
  isDuplicate: boolean;
  mdAxisRad?: number;
  mdAxisManual?: boolean;
  polyLocal: Point2D[];
}

export interface CaseScenarioPayload {
  gumFillColor: string;
  profilePins: Record<string, Point2D>;
  profileTracedSilhouette: Point2D[];
  profileDeltas: ProfileDeltas;
  profileAutorotateDeg: number;
  occlusalStickers: SerializedSticker[];
  occlusalArch: Point2D[];
  lowerStickers: SerializedSticker[];
  lowerArch: Point2D[];
  frontalStickers: SerializedSticker[];
  frontalArch: Point2D[];
  freeLabState: FreeLabWorkspaceState;
  cephState?: CephWorkspaceState;
  occlusalCalibration?: OcclusalCalibrationMap;
  visitMeta?: VisitMetadata;
}

export interface CaseScenarioRecord {
  id: string;
  caseId: string;
  ownerUid: string;
  name: string;
  moduleType: 'all' | 'occlusal' | 'profile' | 'freelab' | 'ceph';
  payload: CaseScenarioPayload;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClinicianSession {
  user: User;
  isAdmin: boolean;
  clinician: ClinicianProfileRecord | null;
  seatPolicy?: SeatPolicySnapshot | null;
  status: 'authorized' | 'needs_access_code' | 'revoked' | 'unauthorized_google';
}

function makeDocId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeSecureCaptureToken(): string {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function resolveAccessCodeSeatId(record: Pick<AccessCodeRecord, 'code' | 'seatId'>): string {
  const seat = record.seatId?.trim();
  return seat && seat.length > 0 ? seat : record.code;
}

/**
 * Compresses an HTMLCanvasElement into a crisp, complete JPEG data URL guaranteed
 * to stay well below Firestore's 1 MiB document limit (<= 550 KB) without ever
 * truncating or corrupting base64 bytes.
 */
export function compressCanvasToDataUrl(
  canvas: HTMLCanvasElement,
  maxBytes = 520000,
  targetW?: number,
  targetH?: number
): string {
  let workCanvas = canvas;
  if (targetW && targetH && (canvas.width > targetW || canvas.height > targetH)) {
    const tmp = document.createElement('canvas');
    tmp.width = targetW;
    tmp.height = targetH;
    const cx = tmp.getContext('2d');
    if (cx) {
      cx.drawImage(canvas, 0, 0, targetW, targetH);
      workCanvas = tmp;
    }
  }
  const qualities = [0.8, 0.68, 0.56, 0.44, 0.34, 0.26];
  for (const q of qualities) {
    const url = workCanvas.toDataURL('image/jpeg', q);
    if (url.length <= maxBytes) return url;
  }

  let scaleW = workCanvas.width;
  let scaleH = workCanvas.height;
  for (let pass = 0; pass < 6; pass++) {
    scaleW = Math.max(64, Math.round(scaleW * 0.78));
    scaleH = Math.max(64, Math.round(scaleH * 0.78));
    const down = document.createElement('canvas');
    down.width = scaleW;
    down.height = scaleH;
    const dcx = down.getContext('2d');
    if (!dcx) break;
    dcx.drawImage(workCanvas, 0, 0, scaleW, scaleH);
    const url = down.toDataURL('image/jpeg', 0.32);
    if (url.length <= maxBytes) return url;
  }

  const tiny = document.createElement('canvas');
  tiny.width = Math.max(48, Math.min(160, workCanvas.width));
  tiny.height = Math.max(48, Math.min(160, workCanvas.height));
  const tcx = tiny.getContext('2d');
  if (tcx) {
    tcx.drawImage(workCanvas, 0, 0, tiny.width, tiny.height);
    const fallbackUrl = tiny.toDataURL('image/jpeg', 0.25);
    if (fallbackUrl.length <= maxBytes) return fallbackUrl;
  }
  return '';
}

export function dataUrlToCanvas(
  dataUrl: string,
  width = 900,
  height = 660
): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      const cx = c.getContext('2d', { willReadFrequently: true });
      if (cx) {
        cx.fillStyle = '#060911';
        cx.fillRect(0, 0, width, height);
        const scale = Math.min(width / img.width, height / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        cx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
      }
      resolve(c);
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}

// =========================================================================
// 1. CLINIC AUTH & ACCESS CODE RESOLUTION
// =========================================================================

export async function resolveClinicianSession(
  user: User
): Promise<ClinicianSession> {
  const isAdmin = isMasterAdminIdentity(user.email, Boolean(user.emailVerified));

  if (isAdmin) {
    return {
      user,
      isAdmin: true,
      clinician: null,
      seatPolicy: null,
      status: 'authorized',
    };
  }

  // Strictly block non-admin Google / email accounts from signing in via Google
  if (!user.isAnonymous) {
    return {
      user,
      isAdmin: false,
      clinician: null,
      seatPolicy: null,
      status: 'unauthorized_google',
    };
  }

  let clinician: ClinicianProfileRecord | null = null;
  try {
    const clinSnap = await getDoc(doc(db, 'clinicians', user.uid));
    if (clinSnap.exists()) {
      clinician = clinSnap.data() as ClinicianProfileRecord;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `clinicians/${user.uid}`);
  }

  if (!clinician) {
    return { user, isAdmin: false, clinician: null, seatPolicy: null, status: 'needs_access_code' };
  }
  if (clinician.status !== 'active' || clinician.role !== 'clinician') {
    return { user, isAdmin: false, clinician, seatPolicy: null, status: 'revoked' };
  }

  // Verify the bound access code is still active (synchronous Master Admin revocation)
  let codeData: AccessCodeRecord | null = null;
  try {
    const codeSnap = await getDoc(doc(db, 'access_codes', clinician.accessCodeId));
    if (!codeSnap.exists() || !(codeSnap.data() as AccessCodeRecord).active) {
      return { user, isAdmin: false, clinician, seatPolicy: null, status: 'revoked' };
    }
    codeData = { id: codeSnap.id, ...(codeSnap.data() as Omit<AccessCodeRecord, 'id'>) };
  } catch {
    return { user, isAdmin: false, clinician, seatPolicy: null, status: 'revoked' };
  }

  const resolvedSeatId = clinician.seatId?.trim() || resolveAccessCodeSeatId(codeData);
  let casesCreatedCount = 0;
  try {
    const quotaSnap = await getDoc(doc(db, 'seat_quotas', resolvedSeatId));
    if (quotaSnap.exists()) {
      const qData = quotaSnap.data() as SeatQuotaRecord;
      casesCreatedCount = Math.max(0, Number(qData.casesCreatedCount || 0));
    }
  } catch {
    // Quota doc does not exist yet until first case creation
  }

  const seatPolicy: SeatPolicySnapshot = {
    seatId: resolvedSeatId,
    maxCases: Math.max(0, Number(codeData.maxCases ?? 0)),
    maxSessionsPerCase: Math.max(0, Number(codeData.maxSessionsPerCase ?? 0)),
    lockApprovedPhotos: codeData.lockApprovedPhotos !== false,
    casesCreatedCount,
  };

  return {
    user,
    isAdmin: false,
    clinician: { ...clinician, seatId: resolvedSeatId },
    seatPolicy,
    status: 'authorized',
  };
}

/**
 * Access-Code-Only sign-in for associate clinicians (NO Google account, NO email).
 * Uses Firebase Anonymous Auth + Master-Admin-issued Clinic Access Code verification.
 * Preserves permanent seatId across code rotations so all existing cases stay intact.
 */
export async function signInWithClinicAccessCode(
  rawCode: string,
  displayNameInput?: string
): Promise<ClinicianProfileRecord> {
  const codeId = normalizeAccessCode(rawCode);
  if (!isValidNormalizedAccessCode(codeId)) {
    throw new Error(
      'Enter a valid clinic access code (3–48 letters, numbers, or dashes).'
    );
  }

  let currentUser = auth.currentUser;
  if (currentUser && !currentUser.isAnonymous) {
    await signOut(auth);
    currentUser = null;
  }

  if (!currentUser) {
    try {
      const cred = await signInAnonymously(auth);
      currentUser = cred.user;
    } catch (err) {
      throw new Error(mapClinicAuthError(err));
    }
  }

  const codeRef = doc(db, 'access_codes', codeId);
  let codeSnap;
  try {
    codeSnap = await getDoc(codeRef);
  } catch (err) {
    throw new Error(mapClinicAuthError(err));
  }

  if (!codeSnap.exists()) {
    throw new Error(
      `Access code "${codeId}" was not found. Please check your clinic code and try again.`
    );
  }

  const codeData = codeSnap.data() as AccessCodeRecord;
  if (!codeData.active) {
    throw new Error('This access code is currently paused. Please contact your clinic coordinator.');
  }

  const resolvedSeatId = resolveAccessCodeSeatId({
    code: codeId,
    seatId: codeData.seatId,
  });

  const clinRef = doc(db, 'clinicians', currentUser.uid);
  const resolvedName = (
    displayNameInput?.trim() ||
    codeData.doctorName ||
    'Associate Clinician'
  ).slice(0, 80);

  try {
    const existingClin = await getDoc(clinRef);
    if (existingClin.exists()) {
      await updateDoc(clinRef, {
        displayName: resolvedName,
        accessCodeId: codeId,
        seatId: resolvedSeatId,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(clinRef, {
        uid: currentUser.uid,
        email: '',
        displayName: resolvedName,
        accessCodeId: codeId,
        seatId: resolvedSeatId,
        role: 'clinician',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clinicians/${currentUser.uid}`);
  }

  return {
    uid: currentUser.uid,
    email: '',
    displayName: resolvedName,
    accessCodeId: codeId,
    seatId: resolvedSeatId,
    role: 'clinician',
    status: 'active',
  };
}

/**
 * Zero-knowledge stealth admin gate verification:
 * Supports exact symbol-preserving private codes (e.g. "Drived@21") as well as
 * legacy normalized uppercase codes. Hashes locally with SHA-256 and tests exact
 * doc existence at /portal_gate_hashes/{sha256}.
 */
export async function checkStealthAdminTriggerCode(
  rawCode: string
): Promise<boolean> {
  const candidates = await hashStealthTriggerCandidates(rawCode);
  if (candidates.length === 0) return false;

  try {
    let currentUser = auth.currentUser;
    if (!currentUser) {
      const cred = await signInAnonymously(auth);
      currentUser = cred.user;
    }
    if (!currentUser) return false;

    for (const inputHash of candidates) {
      if (!isValidSha256Hex(inputHash)) continue;
      try {
        const gateSnap = await getDoc(doc(db, 'portal_gate_hashes', inputHash));
        if (gateSnap.exists()) {
          const data = gateSnap.data() as { active?: unknown };
          if (data.active === true) return true;
        }
      } catch {
        // Continue checking remaining candidate hashes on permission-denied
      }
    }
    return false;
  } catch {
    return false;
  }
}

export async function getStealthAdminGateStatus(): Promise<{
  hasCustomCode: boolean;
  updatedAt?: Timestamp;
}> {
  try {
    const snap = await getDoc(doc(db, 'portal_config', 'admin_gate'));
    if (!snap.exists()) return { hasCustomCode: false };
    const data = snap.data() as {
      triggerCodeHash?: string;
      updatedAt?: Timestamp;
    };
    return {
      hasCustomCode: isValidSha256Hex(data.triggerCodeHash),
      updatedAt: data.updatedAt,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'portal_config/admin_gate');
  }
}

export async function updateStealthAdminTriggerCode(
  adminUid: string,
  rawCode: string
): Promise<void> {
  const exactTrimmed = rawCode.trim();
  if (!isValidStealthTriggerCode(exactTrimmed)) {
    throw new Error(
      'Admin login code must be 4–64 characters with no spaces (letters, numbers, and symbols like @ allowed).'
    );
  }

  // Prevent accidental collision with an associate clinician's access code
  const normalizedCandidate = normalizeAccessCode(exactTrimmed);
  if (isValidNormalizedAccessCode(normalizedCandidate)) {
    const existingAssociateCode = await getDoc(
      doc(db, 'access_codes', normalizedCandidate)
    );
    if (existingAssociateCode.exists()) {
      throw new Error(
        `"${normalizedCandidate}" is already assigned to an associate clinician. Choose a separate private admin code.`
      );
    }
  }

  const triggerCodeHash = await hashAccessCodeSha256(exactTrimmed);
  try {
    let previousHash: string | null = null;
    const prevSnap = await getDoc(doc(db, 'portal_config', 'admin_gate'));
    if (prevSnap.exists()) {
      const prevData = prevSnap.data() as { triggerCodeHash?: unknown };
      if (
        typeof prevData.triggerCodeHash === 'string' &&
        isValidSha256Hex(prevData.triggerCodeHash)
      ) {
        previousHash = prevData.triggerCodeHash;
      }
    }

    const batch = writeBatch(db);
    if (previousHash && previousHash !== triggerCodeHash) {
      batch.delete(doc(db, 'portal_gate_hashes', previousHash));
    }
    batch.set(doc(db, 'portal_gate_hashes', triggerCodeHash), {
      active: true,
      updatedByUid: adminUid,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'portal_config', 'admin_gate'), {
      triggerCodeHash,
      updatedByUid: adminUid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'portal_config/admin_gate');
  }
}

// Cached public clinic domain (defaults to https://inkd.snaponbraces.in when unset)
let cachedPublicDomain: string | null | undefined = undefined;

export async function getPublicClinicDomain(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && cachedPublicDomain !== undefined) {
    return cachedPublicDomain;
  }
  try {
    const snap = await getDoc(doc(db, 'portal_settings', 'public_domain'));
    if (!snap.exists()) {
      cachedPublicDomain = null;
      return null;
    }
    const data = snap.data() as { publicDomain?: unknown };
    const val = typeof data.publicDomain === 'string' ? data.publicDomain.trim() : null;
    cachedPublicDomain = val || null;
    return cachedPublicDomain;
  } catch {
    return cachedPublicDomain ?? null;
  }
}

export async function updatePublicClinicDomain(
  adminUid: string,
  normalizedHttpsOrigin: string
): Promise<string> {
  const clean = normalizedHttpsOrigin.trim();
  if (!/^https:\/\/[a-z0-9][a-z0-9.-]{1,180}(:[0-9]{1,5})?$/.test(clean)) {
    throw new Error(
      'Enter a valid clinic domain (e.g. inkd.snaponbraces.in).'
    );
  }
  try {
    await setDoc(doc(db, 'portal_settings', 'public_domain'), {
      publicDomain: clean,
      updatedByUid: adminUid,
      updatedAt: serverTimestamp(),
    });
    cachedPublicDomain = clean;
    return clean;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'portal_settings/public_domain');
  }
}

// =========================================================================
// 2. MASTER ADMIN ACCESS CODE, QUOTA & SAFE ROTATION MANAGEMENT
// =========================================================================

export async function listAccessCodes(): Promise<AccessCodeRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'access_codes'), limit(100)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AccessCodeRecord, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'access_codes');
  }
}

export async function listSeatQuotas(): Promise<Record<string, SeatQuotaRecord>> {
  try {
    const snap = await getDocs(query(collection(db, 'seat_quotas'), limit(200)));
    const map: Record<string, SeatQuotaRecord> = {};
    for (const d of snap.docs) {
      map[d.id] = d.data() as SeatQuotaRecord;
    }
    return map;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'seat_quotas');
  }
}

export async function listClinicians(): Promise<ClinicianProfileRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'clinicians'), limit(100)));
    return snap.docs.map((d) => d.data() as ClinicianProfileRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicians');
  }
}

export async function createClinicAccessCode(
  adminUid: string,
  input: {
    rawCode: string;
    doctorName: string;
    clinicRole?: 'clinician' | 'admin';
    notes?: string;
    maxCases?: number;
    maxSessionsPerCase?: number;
    lockApprovedPhotos?: boolean;
  }
): Promise<AccessCodeRecord> {
  const codeId = normalizeAccessCode(input.rawCode);
  if (!isValidNormalizedAccessCode(codeId)) {
    throw new Error(
      'Access code must be 3–48 characters (letters, numbers, hyphen, or underscore).'
    );
  }
  const doctorName = input.doctorName.trim().slice(0, 80);
  if (!doctorName) {
    throw new Error('Doctor name is required.');
  }

  const maxCases = Math.max(0, Math.min(10000, Math.floor(Number(input.maxCases ?? 0) || 0)));
  const maxSessionsPerCase = Math.max(
    0,
    Math.min(500, Math.floor(Number(input.maxSessionsPerCase ?? 0) || 0))
  );
  const lockApprovedPhotos = input.lockApprovedPhotos !== false;

  const ref = doc(db, 'access_codes', codeId);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    throw new Error(`Access code "${codeId}" already exists.`);
  }

  const seatId = codeId;
  const record = {
    code: codeId,
    seatId,
    doctorName,
    clinicRole: 'clinician' as const,
    notes: (input.notes ?? '').trim().slice(0, 240),
    active: true,
    maxCases,
    maxSessionsPerCase,
    lockApprovedPhotos,
    assignedUid: '',
    assignedEmail: '',
    createdByUid: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, record);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `access_codes/${codeId}`);
  }

  return {
    id: codeId,
    code: codeId,
    seatId,
    doctorName,
    clinicRole: 'clinician',
    notes: record.notes,
    active: true,
    maxCases,
    maxSessionsPerCase,
    lockApprovedPhotos,
    assignedUid: '',
    assignedEmail: '',
    createdByUid: adminUid,
  };
}

export async function updateClinicAccessCodeQuotas(
  record: AccessCodeRecord,
  patch: {
    maxCases: number;
    maxSessionsPerCase: number;
    lockApprovedPhotos: boolean;
  }
): Promise<void> {
  const maxCases = Math.max(0, Math.min(10000, Math.floor(Number(patch.maxCases) || 0)));
  const maxSessionsPerCase = Math.max(
    0,
    Math.min(500, Math.floor(Number(patch.maxSessionsPerCase) || 0))
  );
  const lockApprovedPhotos = Boolean(patch.lockApprovedPhotos);
  const seatId = resolveAccessCodeSeatId(record);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'access_codes', record.id), {
      seatId,
      maxCases,
      maxSessionsPerCase,
      lockApprovedPhotos,
      updatedAt: serverTimestamp(),
    });
    const quotaRef = doc(db, 'seat_quotas', seatId);
    const quotaSnap = await getDoc(quotaRef);
    if (quotaSnap.exists()) {
      batch.update(quotaRef, {
        maxCases,
        maxSessionsPerCase,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `access_codes/${record.id}`);
  }
}

/**
 * Safely rotates an existing clinician's access code WITHOUT losing or migrating any patient cases.
 * Preserves the exact permanent `seatId`, quotas, and usage counters, deletes the old code,
 * and revokes active sessions bound to the old code so the doctor signs back in with the new code.
 */
export async function rotateClinicAccessCode(
  adminUid: string,
  existingRecord: AccessCodeRecord,
  newRawCode: string
): Promise<AccessCodeRecord> {
  const nextCodeId = normalizeAccessCode(newRawCode);
  if (!isValidNormalizedAccessCode(nextCodeId)) {
    throw new Error(
      'New access code must be 3–48 characters (letters, numbers, hyphen, or underscore).'
    );
  }
  if (nextCodeId === existingRecord.id) {
    throw new Error('Enter a different code than the current access code.');
  }

  const nextRef = doc(db, 'access_codes', nextCodeId);
  const collision = await getDoc(nextRef);
  if (collision.exists()) {
    throw new Error(`Access code "${nextCodeId}" is already in use.`);
  }

  const preservedSeatId = resolveAccessCodeSeatId(existingRecord);
  const maxCases = Math.max(0, Math.floor(Number(existingRecord.maxCases ?? 0)));
  const maxSessionsPerCase = Math.max(
    0,
    Math.floor(Number(existingRecord.maxSessionsPerCase ?? 0))
  );
  const lockApprovedPhotos = existingRecord.lockApprovedPhotos !== false;

  try {
    // Find any active clinician sessions currently bound to the old code so they re-authenticate
    const boundCliniciansSnap = await getDocs(
      query(
        collection(db, 'clinicians'),
        where('accessCodeId', '==', existingRecord.id),
        limit(50)
      )
    );

    const batch = writeBatch(db);
    batch.set(nextRef, {
      code: nextCodeId,
      seatId: preservedSeatId,
      doctorName: existingRecord.doctorName,
      clinicRole: existingRecord.clinicRole || 'clinician',
      notes: existingRecord.notes || '',
      active: existingRecord.active,
      maxCases,
      maxSessionsPerCase,
      lockApprovedPhotos,
      assignedUid: '',
      assignedEmail: '',
      createdByUid: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Delete old code so it stops working immediately
    batch.delete(doc(db, 'access_codes', existingRecord.id));

    for (const clinDocSnap of boundCliniciansSnap.docs) {
      batch.update(clinDocSnap.ref, {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `access_codes/${nextCodeId}`);
  }

  return {
    id: nextCodeId,
    code: nextCodeId,
    seatId: preservedSeatId,
    doctorName: existingRecord.doctorName,
    clinicRole: existingRecord.clinicRole || 'clinician',
    notes: existingRecord.notes || '',
    active: existingRecord.active,
    maxCases,
    maxSessionsPerCase,
    lockApprovedPhotos,
    assignedUid: '',
    assignedEmail: '',
    createdByUid: adminUid,
  };
}

export async function toggleAccessCodeActive(
  record: AccessCodeRecord,
  nextActive: boolean
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'access_codes', record.id), {
      active: nextActive,
      updatedAt: serverTimestamp(),
    });
    if (record.assignedUid) {
      const clinRef = doc(db, 'clinicians', record.assignedUid);
      const clinSnap = await getDoc(clinRef);
      if (clinSnap.exists()) {
        batch.update(clinRef, {
          status: nextActive ? 'active' : 'revoked',
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `access_codes/${record.id}`);
  }
}

export async function deleteClinicAccessCode(record: AccessCodeRecord): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'access_codes', record.id));
    if (record.assignedUid) {
      const clinRef = doc(db, 'clinicians', record.assignedUid);
      const clinSnap = await getDoc(clinRef);
      if (clinSnap.exists()) {
        batch.update(clinRef, {
          status: 'revoked',
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `access_codes/${record.id}`);
  }
}

// =========================================================================
// 3. CLINICAL CASES, COMPRESSED MEDIA ASSETS & SCENARIOS
// =========================================================================

export async function listClinicalCases(
  uid: string,
  isAdmin: boolean
): Promise<ClinicalCaseRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'cases'), limit(60))
      : query(collection(db, 'cases'), where('ownerUid', '==', uid), limit(60));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ClinicalCaseRecord, 'id'>),
    }));
    return rows.sort((a, b) => {
      const ta = a.updatedAt?.toMillis?.() ?? 0;
      const tb = b.updatedAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'cases');
  }
}

export async function createClinicalCase(
  ownerUid: string,
  ownerName: string,
  input: {
    caseNumber: string;
    patientName: string;
    age: string;
    sex: CaseSex;
    malocclusionClass: string;
    chiefComplaint: string;
    notes: string;
  },
  quotaContext?: {
    isAdmin: boolean;
    seatPolicy?: SeatPolicySnapshot | null;
  }
): Promise<ClinicalCaseRecord> {
  const id = makeDocId('case');
  const caseNumber =
    (input.caseNumber.trim() || `INKD-${Math.floor(1000 + Math.random() * 9000)}`).slice(
      0,
      40
    );
  const patientName = input.patientName.trim().slice(0, 80);
  if (!patientName) throw new Error('Patient name or initials are required.');

  const isAdmin = Boolean(quotaContext?.isAdmin);
  const policy = quotaContext?.seatPolicy;

  const payload = {
    ownerUid,
    ownerName: (ownerName.trim() || 'Clinician').slice(0, 80),
    caseNumber,
    patientName,
    age: input.age.trim().slice(0, 16),
    sex: input.sex,
    malocclusionClass: input.malocclusionClass.trim().slice(0, 48),
    chiefComplaint: input.chiefComplaint.trim().slice(0, 280),
    notes: input.notes.trim().slice(0, 2000),
    thumbnailDataUrl: '',
    status: 'active' as const,
    sessionsCreatedCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (!isAdmin) {
      const seatId = policy?.seatId || ownerUid;
      const maxCases = Math.max(0, Number(policy?.maxCases ?? 0));
      const maxSessionsPerCase = Math.max(0, Number(policy?.maxSessionsPerCase ?? 0));
      const quotaRef = doc(db, 'seat_quotas', seatId);
      const quotaSnap = await getDoc(quotaRef);
      const currentCount = quotaSnap.exists()
        ? Math.max(0, Number((quotaSnap.data() as SeatQuotaRecord).casesCreatedCount || 0))
        : 0;
      if (maxCases > 0 && currentCount >= maxCases) {
        throw new Error(
          `Case quota reached (${currentCount} / ${maxCases} cases used). Contact your clinic administrator to increase your allocation.`
        );
      }

      const batch = writeBatch(db);
      if (quotaSnap.exists()) {
        batch.update(quotaRef, {
          casesCreatedCount: currentCount + 1,
          maxCases,
          maxSessionsPerCase,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(quotaRef, {
          seatId,
          casesCreatedCount: 1,
          maxCases,
          maxSessionsPerCase,
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'cases', id), payload);
      await batch.commit();
    } else {
      await setDoc(doc(db, 'cases', id), payload);
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('Case quota reached')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `cases/${id}`);
  }

  return {
    id,
    ownerUid: payload.ownerUid,
    ownerName: payload.ownerName,
    caseNumber: payload.caseNumber,
    patientName: payload.patientName,
    age: payload.age,
    sex: payload.sex,
    malocclusionClass: payload.malocclusionClass,
    chiefComplaint: payload.chiefComplaint,
    notes: payload.notes,
    thumbnailDataUrl: '',
    status: 'active',
    sessionsCreatedCount: 0,
  };
}

export async function updateClinicalCaseMeta(
  caseId: string,
  patch: Partial<
    Pick<
      ClinicalCaseRecord,
      | 'caseNumber'
      | 'patientName'
      | 'age'
      | 'sex'
      | 'malocclusionClass'
      | 'chiefComplaint'
      | 'notes'
      | 'thumbnailDataUrl'
      | 'status'
    >
  >
): Promise<void> {
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.caseNumber !== undefined) {
    const trimmed = patch.caseNumber.trim().slice(0, 40);
    if (!trimmed) throw new Error('Case number cannot be empty.');
    clean.caseNumber = trimmed;
  }
  if (patch.patientName !== undefined) {
    const trimmed = patch.patientName.trim().slice(0, 80);
    if (!trimmed) throw new Error('Patient name cannot be empty.');
    clean.patientName = trimmed;
  }
  if (patch.age !== undefined) clean.age = patch.age.trim().slice(0, 16);
  if (patch.sex !== undefined) clean.sex = patch.sex;
  if (patch.malocclusionClass !== undefined)
    clean.malocclusionClass = patch.malocclusionClass.trim().slice(0, 48);
  if (patch.chiefComplaint !== undefined)
    clean.chiefComplaint = patch.chiefComplaint.trim().slice(0, 280);
  if (patch.notes !== undefined) clean.notes = patch.notes.trim().slice(0, 2000);
  if (patch.thumbnailDataUrl !== undefined) {
    if (patch.thumbnailDataUrl === '') {
      clean.thumbnailDataUrl = '';
    } else if (
      patch.thumbnailDataUrl.startsWith('data:image/') &&
      patch.thumbnailDataUrl.length <= 88000
    ) {
      clean.thumbnailDataUrl = patch.thumbnailDataUrl;
    }
  }
  if (patch.status !== undefined) clean.status = patch.status;

  try {
    await updateDoc(doc(db, 'cases', caseId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `cases/${caseId}`);
  }
}

export async function deleteClinicalCase(
  caseId: string,
  ownerUid?: string,
  isAdmin = false
): Promise<void> {
  try {
    const childRefs: Array<ReturnType<typeof doc>> = [];
    if (isAdmin || ownerUid) {
      const assetsQ = isAdmin
        ? query(collection(db, 'cases', caseId, 'assets'), limit(20))
        : query(
            collection(db, 'cases', caseId, 'assets'),
            where('ownerUid', '==', ownerUid!),
            limit(20)
          );
      const scenariosQ = isAdmin
        ? query(collection(db, 'cases', caseId, 'scenarios'), limit(100))
        : query(
            collection(db, 'cases', caseId, 'scenarios'),
            where('ownerUid', '==', ownerUid!),
            limit(100)
          );
      const [assetsSnap, scenariosSnap] = await Promise.all([
        getDocs(assetsQ),
        getDocs(scenariosQ),
      ]);
      for (const d of assetsSnap.docs) childRefs.push(d.ref);
      for (const d of scenariosSnap.docs) childRefs.push(d.ref);
    }

    for (let i = 0; i < childRefs.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of childRefs.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    await deleteDoc(doc(db, 'cases', caseId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `cases/${caseId}`);
  }
}

export async function saveCaseAssetCanvas(
  caseId: string,
  ownerUid: string,
  assetType: CaseAssetType,
  canvas: HTMLCanvasElement
): Promise<void> {
  // Optimized clinical JPEG ceiling (~280 KB) stays crisp at 900x660 while cutting Firestore read/write usage nearly in half for 40+ concurrent users
  const dataUrl = compressCanvasToDataUrl(canvas, 280000);
  const ref = doc(db, 'cases', caseId, 'assets', assetType);
  try {
    await setDoc(ref, {
      caseId,
      ownerUid,
      assetType,
      dataUrl,
      width: canvas.width,
      height: canvas.height,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `cases/${caseId}/assets/${assetType}`
    );
  }
}

export async function deleteCaseAsset(
  caseId: string,
  assetType: CaseAssetType
): Promise<void> {
  const ref = doc(db, 'cases', caseId, 'assets', assetType);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `cases/${caseId}/assets/${assetType}`
    );
  }
}

export async function loadCaseAssets(
  caseId: string,
  ownerUid: string,
  isAdmin: boolean
): Promise<Partial<Record<CaseAssetType, CaseAssetRecord>>> {
  const path = `cases/${caseId}/assets`;
  try {
    const q = isAdmin
      ? query(collection(db, 'cases', caseId, 'assets'), limit(10))
      : query(
          collection(db, 'cases', caseId, 'assets'),
          where('ownerUid', '==', ownerUid),
          limit(10)
        );
    const snap = await getDocs(q);
    const result: Partial<Record<CaseAssetType, CaseAssetRecord>> = {};
    for (const d of snap.docs) {
      const rec = { id: d.id, ...(d.data() as Omit<CaseAssetRecord, 'id'>) };
      result[rec.assetType] = rec;
    }
    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCaseScenario(
  caseId: string,
  ownerUid: string,
  input: {
    id?: string;
    name: string;
    moduleType: 'all' | 'occlusal' | 'profile' | 'freelab' | 'ceph';
    payload: CaseScenarioPayload;
  },
  quotaContext?: {
    isAdmin: boolean;
    maxSessionsPerCase?: number;
  }
): Promise<CaseScenarioRecord> {
  const scenarioId = input.id || makeDocId('scen');
  const cleanName = (input.name.trim() || 'Treatment Option').slice(0, 80);
  const ref = doc(db, 'cases', caseId, 'scenarios', scenarioId);
  const isAdmin = Boolean(quotaContext?.isAdmin);
  const maxSessionsPerCase = Math.max(
    0,
    Math.floor(Number(quotaContext?.maxSessionsPerCase ?? 0))
  );

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: cleanName,
        moduleType: input.moduleType,
        payload: input.payload,
        updatedAt: serverTimestamp(),
      });
    } else if (!isAdmin && maxSessionsPerCase > 0) {
      const caseRef = doc(db, 'cases', caseId);
      const caseSnap = await getDoc(caseRef);
      const currentSessions = caseSnap.exists()
        ? Math.max(
            0,
            Number((caseSnap.data() as ClinicalCaseRecord).sessionsCreatedCount || 0)
          )
        : 0;
      if (currentSessions >= maxSessionsPerCase) {
        throw new Error(
          `Session quota reached for this case (${currentSessions} / ${maxSessionsPerCase} visits/plans used). You can still update existing saved plans.`
        );
      }
      const batch = writeBatch(db);
      batch.update(caseRef, {
        sessionsCreatedCount: currentSessions + 1,
        updatedAt: serverTimestamp(),
      });
      batch.set(ref, {
        caseId,
        ownerUid,
        name: cleanName,
        moduleType: input.moduleType,
        payload: input.payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await setDoc(ref, {
        caseId,
        ownerUid,
        name: cleanName,
        moduleType: input.moduleType,
        payload: input.payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('Session quota reached')) {
      throw err;
    }
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `cases/${caseId}/scenarios/${scenarioId}`
    );
  }

  return {
    id: scenarioId,
    caseId,
    ownerUid,
    name: cleanName,
    moduleType: input.moduleType,
    payload: input.payload,
  };
}

export async function loadCaseScenarios(
  caseId: string,
  ownerUid: string,
  isAdmin: boolean
): Promise<CaseScenarioRecord[]> {
  const path = `cases/${caseId}/scenarios`;
  try {
    const q = isAdmin
      ? query(collection(db, 'cases', caseId, 'scenarios'), limit(40))
      : query(
          collection(db, 'cases', caseId, 'scenarios'),
          where('ownerUid', '==', ownerUid),
          limit(40)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CaseScenarioRecord, 'id'>),
      }))
      .sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return ta - tb;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteCaseScenario(
  caseId: string,
  scenarioId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'cases', caseId, 'scenarios', scenarioId));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `cases/${caseId}/scenarios/${scenarioId}`
    );
  }
}

// =========================================================================
// 4. EPHEMERAL QR PHONE-TO-CHAIRSIDE CAMERA RELAY
// =========================================================================

export async function createPhoneCaptureSession(
  ownerUid: string,
  slot: CaseAssetType
): Promise<{ tokenId: string; expiresAtMs: number }> {
  const tokenId = makeSecureCaptureToken();
  const expiresAtMs = Date.now() + 10 * 60 * 1000;
  try {
    await setDoc(doc(db, 'capture_sessions', tokenId), {
      tokenId,
      ownerUid,
      slot,
      status: 'pending',
      dataUrl: '',
      width: 0,
      height: 0,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(expiresAtMs),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `capture_sessions/${tokenId}`
    );
  }
  return { tokenId, expiresAtMs };
}

export function subscribePhoneCaptureSession(
  tokenId: string,
  onUploaded: (record: CaptureSessionRecord) => void,
  onError?: (err: unknown) => void
): () => void {
  const ref = doc(db, 'capture_sessions', tokenId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const rec = snap.data() as CaptureSessionRecord;
      if (rec.status === 'uploaded' && rec.dataUrl) {
        onUploaded(rec);
      }
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function ensureMobileCaptureAuth(): Promise<User | null> {
  let currentUser = auth.currentUser;
  if (!currentUser) {
    const cred = await signInAnonymously(auth);
    currentUser = cred.user;
  }
  return currentUser;
}

export async function fetchPendingCaptureSession(
  tokenId: string
): Promise<CaptureSessionRecord | null> {
  const currentUser = await ensureMobileCaptureAuth();
  if (!currentUser) return null;
  try {
    const snap = await getDoc(doc(db, 'capture_sessions', tokenId));
    if (!snap.exists()) return null;
    return snap.data() as CaptureSessionRecord;
  } catch {
    return null;
  }
}

export async function uploadPhoneCapturePhoto(
  tokenId: string,
  dataUrl: string,
  width: number,
  height: number
): Promise<void> {
  let currentUser = auth.currentUser;
  if (!currentUser) {
    const cred = await signInAnonymously(auth);
    currentUser = cred.user;
  }
  if (!currentUser) {
    throw new Error('Could not connect to Clinic Cloud. Please refresh and scan again.');
  }
  try {
    await updateDoc(doc(db, 'capture_sessions', tokenId), {
      status: 'uploaded',
      dataUrl,
      width: Math.max(1, Math.min(2048, Math.round(width))),
      height: Math.max(1, Math.min(2048, Math.round(height))),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `capture_sessions/${tokenId}`
    );
  }
}

export async function deletePhoneCaptureSession(tokenId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'capture_sessions', tokenId));
  } catch {
    // Best-effort cleanup if already expired or deleted
  }
}
