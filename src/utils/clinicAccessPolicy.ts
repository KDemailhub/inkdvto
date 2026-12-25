import {
  normalizeAccessCode,
  isValidNormalizedAccessCode,
} from './freeLabMath';

export const MASTER_ADMIN_EMAIL_CANONICAL = 'illuld76@gmail.com';

export interface AccessPolicyIdentity {
  uid: string;
  email?: string | null;
  emailVerified?: boolean;
  isAnonymous?: boolean;
}

export interface AccessPolicySessionSummary {
  isAdmin: boolean;
  status: 'authorized' | 'needs_access_code' | 'revoked' | 'unauthorized_google';
  userUid: string;
  accessCodeId?: string | null;
  seatId?: string | null;
}

export interface AccessCodeThrottleState {
  failedAttempts: number;
  lockedUntilMs: number;
}

export interface SeatQuotaEvaluationInput {
  isAdmin: boolean;
  maxCases?: number | null;
  casesCreatedCount?: number | null;
  maxSessionsPerCase?: number | null;
  caseSessionsCreatedCount?: number | null;
}

export interface SeatQuotaEvaluationResult {
  canCreateCase: boolean;
  casesUsed: number;
  maxCases: number;
  casesRemaining: number | null;
  canCreateSession: boolean;
  sessionsUsed: number;
  maxSessionsPerCase: number;
  sessionsRemaining: number | null;
  caseLimitReason: string | null;
  sessionLimitReason: string | null;
}

export const ACCESS_CODE_MAX_ATTEMPTS = 5;
export const ACCESS_CODE_COOLDOWN_MS = 15_000;

/**
 * Strictly determines whether a Firebase Auth identity is the sole Master Admin.
 * Only verified Google Sign-In for illuld76@gmail.com passes.
 */
export function isMasterAdminIdentity(
  email: string | null | undefined,
  emailVerified: boolean
): boolean {
  if (!emailVerified || !email) return false;
  return email.trim().toLowerCase() === MASTER_ADMIN_EMAIL_CANONICAL;
}

/**
 * Only the sole Master Admin may sign in via Google Sign-In.
 * Associate clinicians must sign in exclusively via Clinic Access Code (no email or Google).
 */
export function isGoogleSignInAllowedForUser(
  email: string | null | undefined,
  emailVerified: boolean
): boolean {
  return isMasterAdminIdentity(email, emailVerified);
}

/**
 * Strict UI & routing guard for the Master Admin module.
 * Access-code clinicians can NEVER access the Admin tab, codes list, or admin actions.
 */
export function canAccessAdminModule(
  session: Pick<AccessPolicySessionSummary, 'isAdmin' | 'status'> | null | undefined
): boolean {
  return Boolean(session && session.isAdmin && session.status === 'authorized');
}

/**
 * Resolves the Firestore ownerUid scope for creating & querying patient cases:
 * - Master Admin uses their Firebase Auth UID (and can view all clinic cases).
 * - Associate Clinicians use their permanent Seat ID (`seatId`), falling back to
 *   `accessCodeId` for legacy seats so rotating an access code preserves 100% of cases.
 */
export function resolveCaseOwnerScope(
  session: Pick<
    AccessPolicySessionSummary,
    'isAdmin' | 'userUid' | 'accessCodeId' | 'seatId'
  >
): string {
  if (session.isAdmin) return session.userUid;
  const permanentSeat = session.seatId?.trim();
  if (permanentSeat) return permanentSeat;
  return (session.accessCodeId || session.userUid).trim();
}

export function isValidSha256Hex(value: string | null | undefined): boolean {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

/**
 * Validates a private stealth admin login trigger code (supports symbols like '@'
 * and mixed case, e.g. 'Drived@21', without spaces).
 */
export function isValidStealthTriggerCode(raw: string | null | undefined): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return trimmed.length >= 4 && trimmed.length <= 64 && !/\s/.test(trimmed);
}

/**
 * Computes lowercase SHA-256 hex digest of an input string.
 * Used for zero-knowledge document-ID lookups against /portal_gate_hashes/{sha256}
 * so NO admin gate hash is ever stored in client code or downloaded over the network.
 */
export async function hashAccessCodeSha256(
  value: string
): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Computes candidate SHA-256 lookup hashes for the stealth admin trigger code:
 * 1. Exact trimmed input (preserves symbols & case, e.g. "Drived@21").
 * 2. Legacy normalized uppercase code if distinct (backwards-compatible with older codes).
 */
export async function hashStealthTriggerCandidates(
  rawInput: string
): Promise<string[]> {
  const trimmed = rawInput.trim();
  if (!trimmed) return [];
  const hashes: string[] = [];
  if (isValidStealthTriggerCode(trimmed)) {
    hashes.push(await hashAccessCodeSha256(trimmed));
  }
  const normalized = normalizeAccessCode(trimmed);
  if (normalized && normalized !== trimmed && isValidNormalizedAccessCode(normalized)) {
    const legacyHash = await hashAccessCodeSha256(normalized);
    if (!hashes.includes(legacyHash)) {
      hashes.push(legacyHash);
    }
  }
  return hashes;
}

/**
 * Evaluates per-seat patient case and per-case session quotas.
 * A limit of 0 (or unset) means unlimited. Master Admin is always exempt.
 */
export function evaluateSeatQuota(
  input: SeatQuotaEvaluationInput
): SeatQuotaEvaluationResult {
  const maxCases = Math.max(0, Math.floor(Number(input.maxCases ?? 0) || 0));
  const casesUsed = Math.max(0, Math.floor(Number(input.casesCreatedCount ?? 0) || 0));
  const maxSessionsPerCase = Math.max(
    0,
    Math.floor(Number(input.maxSessionsPerCase ?? 0) || 0)
  );
  const sessionsUsed = Math.max(
    0,
    Math.floor(Number(input.caseSessionsCreatedCount ?? 0) || 0)
  );

  if (input.isAdmin) {
    return {
      canCreateCase: true,
      casesUsed,
      maxCases: 0,
      casesRemaining: null,
      canCreateSession: true,
      sessionsUsed,
      maxSessionsPerCase: 0,
      sessionsRemaining: null,
      caseLimitReason: null,
      sessionLimitReason: null,
    };
  }

  const canCreateCase = maxCases === 0 || casesUsed < maxCases;
  const casesRemaining = maxCases === 0 ? null : Math.max(0, maxCases - casesUsed);
  const canCreateSession =
    maxSessionsPerCase === 0 || sessionsUsed < maxSessionsPerCase;
  const sessionsRemaining =
    maxSessionsPerCase === 0
      ? null
      : Math.max(0, maxSessionsPerCase - sessionsUsed);

  return {
    canCreateCase,
    casesUsed,
    maxCases,
    casesRemaining,
    canCreateSession,
    sessionsUsed,
    maxSessionsPerCase,
    sessionsRemaining,
    caseLimitReason: canCreateCase
      ? null
      : `Case quota reached (${casesUsed} / ${maxCases} cases used). Contact your clinic administrator to increase your allocation.`,
    sessionLimitReason: canCreateSession
      ? null
      : `Session quota reached for this case (${sessionsUsed} / ${maxSessionsPerCase} visits/plans used). You can still update existing saved plans.`,
  };
}

/**
 * Determines whether a clinician may permanently delete cases, scenarios, or approved photos.
 * Master Admin always retains full delete rights; associate seats lock deletions by default
 * to prevent quota circumvention.
 */
export function canDeleteClinicalRecord(params: {
  isAdmin: boolean;
  lockApprovedPhotos?: boolean | null;
}): boolean {
  if (params.isAdmin) return true;
  return params.lockApprovedPhotos === false;
}

/**
 * Determines whether an already-approved photo slot may be overwritten/replaced.
 */
export function canReplaceApprovedPhoto(params: {
  isAdmin: boolean;
  lockApprovedPhotos?: boolean | null;
  hasExistingApprovedPhoto: boolean;
}): boolean {
  if (params.isAdmin) return true;
  if (!params.hasExistingApprovedPhoto) return true;
  return params.lockApprovedPhotos === false;
}

/**
 * Evaluates whether the login form is currently in a cooldown window after repeated failures.
 */
export function evaluateAccessCodeThrottle(
  state: AccessCodeThrottleState,
  nowMs: number
): { blocked: boolean; remainingSec: number } {
  if (state.lockedUntilMs > nowMs) {
    return {
      blocked: true,
      remainingSec: Math.max(1, Math.ceil((state.lockedUntilMs - nowMs) / 1000)),
    };
  }
  return { blocked: false, remainingSec: 0 };
}

/**
 * Records a failed access-code verification attempt and triggers a cooldown after
 * ACCESS_CODE_MAX_ATTEMPTS consecutive failures.
 */
export function recordAccessCodeFailure(
  state: AccessCodeThrottleState,
  nowMs: number
): AccessCodeThrottleState {
  const baseCount = state.lockedUntilMs > nowMs ? state.failedAttempts : state.failedAttempts;
  const nextCount = baseCount + 1;
  if (nextCount >= ACCESS_CODE_MAX_ATTEMPTS) {
    return {
      failedAttempts: 0,
      lockedUntilMs: nowMs + ACCESS_CODE_COOLDOWN_MS,
    };
  }
  return {
    failedAttempts: nextCount,
    lockedUntilMs: state.lockedUntilMs > nowMs ? state.lockedUntilMs : 0,
  };
}

/**
 * Maps raw Firebase Auth / Firestore errors to clear, clinician-friendly messages.
 * Keeps Step 1 (access-code) errors strictly neutral without disclosing admin login details
 * or whether a given code exists vs is paused.
 */
export function mapClinicAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('auth/admin-restricted-operation') ||
    lower.includes('auth/operation-not-allowed')
  ) {
    return 'Access-code sign-in requires Anonymous Sign-In to be enabled once in Firebase Console (Authentication → Sign-in method → Anonymous → Enable).';
  }
  if (lower.includes('auth/popup-blocked')) {
    return 'Browser blocked the verification window. Allow popups for this site and try again.';
  }
  if (
    lower.includes('auth/popup-closed-by-user') ||
    lower.includes('auth/cancelled-popup-request')
  ) {
    return 'Account verification was closed before completing. Tap Continue with Google to retry.';
  }
  if (lower.includes('auth/network-request-failed')) {
    return 'Could not reach Clinic Cloud. Please check your internet connection and try again.';
  }
  if (lower.includes('quota reached')) {
    return raw;
  }
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'This access code is invalid or currently paused. Please verify your code and try again.';
  }
  return raw || 'Sign-in failed. Please try again.';
}
