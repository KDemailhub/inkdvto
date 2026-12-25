import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  FolderOpen,
  Plus,
  Copy,
  Check,
  UserCheck,
  UserX,
  Trash2,
  LogOut,
  X,
  Search,
  Sparkles,
  RefreshCw,
  FileText,
  Users,
  LayoutGrid,
  List,
  ArrowLeft,
  Lock,
  Eye,
  EyeOff,
  Archive,
  RotateCcw,
  Sliders,
  ShieldOff,
  Globe,
} from 'lucide-react';
import { InkdLogo } from './InkdLogo';
import {
  AccessCodeRecord,
  CaseSex,
  ClinicalCaseRecord,
  ClinicianSession,
  SeatQuotaRecord,
  checkStealthAdminTriggerCode,
  createClinicAccessCode,
  createClinicalCase,
  deleteClinicAccessCode,
  deleteClinicalCase,
  getPublicClinicDomain,
  getStealthAdminGateStatus,
  listAccessCodes,
  listClinicalCases,
  listSeatQuotas,
  resolveAccessCodeSeatId,
  rotateClinicAccessCode,
  signInWithClinicAccessCode,
  toggleAccessCodeActive,
  updateClinicAccessCodeQuotas,
  updateClinicalCaseMeta,
  updatePublicClinicDomain,
  updateStealthAdminTriggerCode,
} from '../services/clinicDb';
import {
  DEFAULT_CUSTOM_CLINIC_DOMAIN,
  normalizeCustomClinicDomain,
} from '../utils/publicDomainUtils';
import {
  AccessCodeThrottleState,
  canAccessAdminModule,
  canDeleteClinicalRecord,
  evaluateAccessCodeThrottle,
  evaluateSeatQuota,
  mapClinicAuthError,
  recordAccessCodeFailure,
  resolveCaseOwnerScope,
} from '../utils/clinicAccessPolicy';
import {
  generateRandomClinicAccessCode,
  normalizeAccessCode,
} from '../utils/freeLabMath';

const MALOCCLUSION_CLASSES = [
  'Class I Crowding',
  'Class II Div 1',
  'Class II Div 2',
  'Class III Skeletal',
  'Bimaxillary Protrusion',
  'Anterior Open Bite',
  'Deep Bite / Impaction',
  'Orthognathic / Surgical',
];

interface ClinicPortalOverlayProps {
  open: boolean;
  canClose: boolean;
  onClose: () => void;
  authReady: boolean;
  session: ClinicianSession | null;
  activeCaseId: string | null;
  initialTab?: 'cases' | 'admin';
  externalAuthError?: string | null;
  onClearExternalAuthError?: () => void;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSessionRefresh: () => Promise<void>;
  onOpenCase: (caseRecord: ClinicalCaseRecord) => Promise<void>;
  onDeletedCase?: (caseId: string) => void;
  onShowToast: (msg: string) => void;
  localOnlyMode?: boolean;
  onToggleLocalOnlyMode?: (enabled: boolean) => void;
}

export const ClinicPortalOverlay: React.FC<ClinicPortalOverlayProps> = ({
  open,
  canClose,
  onClose,
  authReady,
  session,
  activeCaseId,
  initialTab = 'cases',
  externalAuthError = null,
  onClearExternalAuthError,
  onSignInGoogle,
  onSignOut,
  onSessionRefresh,
  onOpenCase,
  onDeletedCase,
  onShowToast,
  localOnlyMode = false,
  onToggleLocalOnlyMode,
}) => {
  const [tab, setTab] = useState<'cases' | 'admin'>(initialTab);
  const [loginStep, setLoginStep] = useState<'access_code' | 'google_verify'>('access_code');
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const isAdminAuthorized = canAccessAdminModule(session);
  const effectiveTab: 'cases' | 'admin' =
    isAdminAuthorized && tab === 'admin' ? 'admin' : 'cases';
  const combinedError = authError || externalAuthError;

  // Access code claim state (masked by default to prevent over-the-shoulder capture)
  const [accessCodeInput, setAccessCodeInput] = useState<string>('');
  const [showAccessCode, setShowAccessCode] = useState<boolean>(false);
  const [claimNameInput, setClaimNameInput] = useState<string>('');
  const [claimingCode, setClaimingCode] = useState<boolean>(false);
  const [throttleState, setThrottleState] = useState<AccessCodeThrottleState>({
    failedAttempts: 0,
    lockedUntilMs: 0,
  });
  const [throttleNowMs, setThrottleNowMs] = useState<number>(() => Date.now());

  // Cases library state
  const [cases, setCases] = useState<ClinicalCaseRecord[]>([]);
  const [casesLoading, setCasesLoading] = useState<boolean>(false);
  const [caseSearch, setCaseSearch] = useState<string>('');
  const [casesViewMode, setCasesViewMode] = useState<'cards' | 'list'>(() => {
    try {
      const saved = window.localStorage.getItem('inkd_cases_view_mode');
      return saved === 'list' ? 'list' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const setPersistedCasesViewMode = (mode: 'cards' | 'list') => {
    setCasesViewMode(mode);
    try {
      window.localStorage.setItem('inkd_cases_view_mode', mode);
    } catch {
      // Ignore storage access errors
    }
  };
  const [creatingCase, setCreatingCase] = useState<boolean>(false);
  const [confirmDeleteCaseId, setConfirmDeleteCaseId] = useState<string | null>(null);
  const [deletingCaseId, setDeletingCaseId] = useState<string | null>(null);
  const [showNewCaseForm, setShowNewCaseForm] = useState<boolean>(false);

  const handleConfirmDeleteCase = useCallback(
    async (c: ClinicalCaseRecord) => {
      if (deletingCaseId) return;
      setDeletingCaseId(c.id);
      try {
        await deleteClinicalCase(c.id, c.ownerUid, Boolean(session?.isAdmin));
        setCases((prev) => prev.filter((item) => item.id !== c.id));
        setConfirmDeleteCaseId(null);
        onDeletedCase?.(c.id);
        onShowToast(`Deleted Case ${c.caseNumber}`);
      } catch (err) {
        console.error('Failed to delete case:', err);
        onShowToast('Could not delete case. Please try again.');
      } finally {
        setDeletingCaseId(null);
      }
    },
    [deletingCaseId, session?.isAdmin, onDeletedCase, onShowToast]
  );
  const [newCaseForm, setNewCaseForm] = useState<{
    caseNumber: string;
    patientName: string;
    age: string;
    sex: CaseSex;
    malocclusionClass: string;
    chiefComplaint: string;
    notes: string;
  }>({
    caseNumber: '',
    patientName: '',
    age: '',
    sex: 'Female',
    malocclusionClass: 'Class II Div 1',
    chiefComplaint: '',
    notes: '',
  });

  // Master Admin state
  const [accessCodes, setAccessCodes] = useState<AccessCodeRecord[]>([]);
  const [seatQuotas, setSeatQuotas] = useState<Record<string, SeatQuotaRecord>>({});
  const [adminLoading, setAdminLoading] = useState<boolean>(false);
  const [newCodeDoctor, setNewCodeDoctor] = useState<string>('');
  const [newCodeValue, setNewCodeValue] = useState<string>('');
  const [newCodeNotes, setNewCodeNotes] = useState<string>('');
  const [newCodeMaxCases, setNewCodeMaxCases] = useState<string>('0');
  const [newCodeMaxSessions, setNewCodeMaxSessions] = useState<string>('0');
  const [newCodeLockPhotos, setNewCodeLockPhotos] = useState<boolean>(true);
  const [creatingCode, setCreatingCode] = useState<boolean>(false);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [hasCustomAdminTrigger, setHasCustomAdminTrigger] = useState<boolean>(false);
  const [newAdminTriggerInput, setNewAdminTriggerInput] = useState<string>('');
  const [updatingAdminTrigger, setUpdatingAdminTrigger] = useState<boolean>(false);
  const [publicDomainInput, setPublicDomainInput] = useState<string>(
    DEFAULT_CUSTOM_CLINIC_DOMAIN.replace(/^https?:\/\//i, '')
  );
  const [savedPublicDomain, setSavedPublicDomain] = useState<string>(
    DEFAULT_CUSTOM_CLINIC_DOMAIN
  );
  const [savingPublicDomain, setSavingPublicDomain] = useState<boolean>(false);

  // Inline code rotation & quota editing state
  const [rotatingCodeId, setRotatingCodeId] = useState<string | null>(null);
  const [rotateTargetValue, setRotateTargetValue] = useState<string>('');
  const [rotateBusy, setRotateBusy] = useState<boolean>(false);
  const [editingQuotaId, setEditingQuotaId] = useState<string | null>(null);
  const [editQuotaCases, setEditQuotaCases] = useState<string>('0');
  const [editQuotaSessions, setEditQuotaSessions] = useState<string>('0');
  const [editQuotaLock, setEditQuotaLock] = useState<boolean>(true);
  const [savingQuota, setSavingQuota] = useState<boolean>(false);

  // Hidden 5-rapid-tap logo recovery gesture for Master Admin Google Sign-In
  const logoTapTimestampsRef = React.useRef<number[]>([]);
  const handleSecretLogoTap = () => {
    const now = Date.now();
    const recent = logoTapTimestampsRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    logoTapTimestampsRef.current = recent;
    if (recent.length >= 5) {
      logoTapTimestampsRef.current = [];
      clearErrors();
      setLoginStep('google_verify');
    }
  };

  useEffect(() => {
    setTab(isAdminAuthorized ? initialTab : 'cases');
  }, [initialTab, open, isAdminAuthorized]);

  useEffect(() => {
    if (!open || session?.status === 'authorized') {
      setLoginStep('access_code');
      setShowAccessCode(false);
    }
  }, [open, session?.status]);

  useEffect(() => {
    if (throttleState.lockedUntilMs <= Date.now()) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setThrottleNowMs(now);
      if (now >= throttleState.lockedUntilMs) {
        window.clearInterval(id);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [throttleState.lockedUntilMs]);

  const loadCasesData = useCallback(async () => {
    if (!session || session.status !== 'authorized') return;
    setCasesLoading(true);
    try {
      const ownerScope = resolveCaseOwnerScope({
        isAdmin: session.isAdmin,
        userUid: session.user.uid,
        accessCodeId: session.clinician?.accessCodeId,
        seatId: session.clinician?.seatId,
      });
      const list = await listClinicalCases(ownerScope, session.isAdmin);
      setCases(list);
    } catch (err) {
      setAuthError(mapClinicAuthError(err));
    } finally {
      setCasesLoading(false);
    }
  }, [session]);

  const loadAdminData = useCallback(async () => {
    if (!isAdminAuthorized) return;
    setAdminLoading(true);
    try {
      const [codes, quotas, gateStatus, customDom] = await Promise.all([
        listAccessCodes(),
        listSeatQuotas(),
        getStealthAdminGateStatus(),
        getPublicClinicDomain(true),
      ]);
      setAccessCodes(codes);
      setSeatQuotas(quotas);
      setHasCustomAdminTrigger(gateStatus.hasCustomCode);
      const effectiveDom = customDom || DEFAULT_CUSTOM_CLINIC_DOMAIN;
      setSavedPublicDomain(effectiveDom);
      setPublicDomainInput(effectiveDom.replace(/^https?:\/\//i, ''));
    } catch (err) {
      setAuthError(mapClinicAuthError(err));
    } finally {
      setAdminLoading(false);
    }
  }, [isAdminAuthorized]);

  useEffect(() => {
    if (!open || !session || session.status !== 'authorized') return;
    void loadCasesData();
    if (isAdminAuthorized) {
      void loadAdminData();
    }
  }, [open, session, isAdminAuthorized, loadCasesData, loadAdminData]);

  if (!open) return null;

  const clearErrors = () => {
    setAuthError(null);
    onClearExternalAuthError?.();
  };

  const handleGoogleSignIn = async () => {
    clearErrors();
    setAuthBusy(true);
    try {
      await onSignInGoogle();
    } catch (err) {
      setAuthError(mapClinicAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const throttleEval = evaluateAccessCodeThrottle(throttleState, throttleNowMs);

  const handleAccessCodeSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    const now = Date.now();
    setThrottleNowMs(now);
    const check = evaluateAccessCodeThrottle(throttleState, now);
    if (check.blocked) {
      setAuthError(
        `Too many attempts. Please wait ${check.remainingSec}s before trying again.`
      );
      return;
    }
    setClaimingCode(true);
    try {
      // Zero-knowledge stealth check: hashes code locally and tests exact /portal_gate_hashes/{sha256}
      const isStealthAdminTrigger = await checkStealthAdminTriggerCode(accessCodeInput);
      if (isStealthAdminTrigger) {
        setAccessCodeInput('');
        setClaimNameInput('');
        setThrottleState({ failedAttempts: 0, lockedUntilMs: 0 });
        setLoginStep('google_verify');
        return;
      }

      await signInWithClinicAccessCode(accessCodeInput, claimNameInput);
      setAccessCodeInput('');
      setClaimNameInput('');
      setThrottleState({ failedAttempts: 0, lockedUntilMs: 0 });
      onShowToast('Clinic Access Verified');
      await onSessionRefresh();
    } catch (err) {
      const failNow = Date.now();
      setThrottleNowMs(failNow);
      const nextThrottle = recordAccessCodeFailure(throttleState, failNow);
      setThrottleState(nextThrottle);
      const nextEval = evaluateAccessCodeThrottle(nextThrottle, failNow);
      setAuthError(
        nextEval.blocked
          ? `Too many invalid attempts. Please wait ${nextEval.remainingSec}s before retrying.`
          : mapClinicAuthError(err)
      );
    } finally {
      setClaimingCode(false);
    }
  };

  const handleUpdateAdminTriggerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.isAdmin) return;
    clearErrors();
    setUpdatingAdminTrigger(true);
    try {
      await updateStealthAdminTriggerCode(session.user.uid, newAdminTriggerInput);
      setHasCustomAdminTrigger(true);
      setNewAdminTriggerInput('');
      onShowToast('Private Admin Login Code Updated');
    } catch (err) {
      setAuthError(mapClinicAuthError(err));
    } finally {
      setUpdatingAdminTrigger(false);
    }
  };

  const handleSavePublicDomainSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.isAdmin) return;
    clearErrors();
    const normalized = normalizeCustomClinicDomain(publicDomainInput);
    if (!normalized) {
      setAuthError(
        'Enter a valid custom domain (e.g. inkd.snaponbraces.in). Preview/dev URLs cannot be saved.'
      );
      return;
    }
    setSavingPublicDomain(true);
    try {
      const saved = await updatePublicClinicDomain(session.user.uid, normalized);
      setSavedPublicDomain(saved);
      setPublicDomainInput(saved.replace(/^https?:\/\//i, ''));
      onShowToast(`QR Capture Domain saved: ${saved.replace(/^https?:\/\//i, '')}`);
    } catch (err) {
      setAuthError(mapClinicAuthError(err));
    } finally {
      setSavingPublicDomain(false);
    }
  };

  const handleCreateCaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || session.status !== 'authorized') return;
    clearErrors();
    setCreatingCase(true);
    try {
      const ownerScope = resolveCaseOwnerScope({
        isAdmin: session.isAdmin,
        userUid: session.user.uid,
        accessCodeId: session.clinician?.accessCodeId,
        seatId: session.clinician?.seatId,
      });
      const ownerName =
        session.clinician?.displayName ||
        (session.isAdmin ? 'Dr. Kartik Dholakia' : 'Associate Clinician');
      const created = await createClinicalCase(
        ownerScope,
        ownerName,
        newCaseForm,
        {
          isAdmin: session.isAdmin,
          seatPolicy: session.seatPolicy,
        }
      );
      setCases((prev) => [created, ...prev]);
      setShowNewCaseForm(false);
      setNewCaseForm({
        caseNumber: '',
        patientName: '',
        age: '',
        sex: 'Female',
        malocclusionClass: 'Class II Div 1',
        chiefComplaint: '',
        notes: '',
      });
      await onSessionRefresh();
      await onOpenCase(created);
      onShowToast(`Created Case ${created.caseNumber}`);
    } catch (err) {
      setAuthError(mapClinicAuthError(err));
    } finally {
      setCreatingCase(false);
    }
  };

  const handleToggleArchiveCase = async (c: ClinicalCaseRecord) => {
    const nextStatus = c.status === 'archived' ? 'active' : 'archived';
    try {
      await updateClinicalCaseMeta(c.id, { status: nextStatus });
      setCases((prev) =>
        prev.map((item) =>
          item.id === c.id ? { ...item, status: nextStatus } : item
        )
      );
      onShowToast(
        nextStatus === 'archived'
          ? `Archived Case ${c.caseNumber}`
          : `Restored Case ${c.caseNumber}`
      );
    } catch (err) {
      setAuthError(mapClinicAuthError(err));
    }
  };

  const handleCreateAccessCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.isAdmin) return;
    setAuthError(null);
    setCreatingCode(true);
    try {
      const raw =
        newCodeValue.trim() ||
        generateRandomClinicAccessCode(newCodeDoctor.split(' ')[0] || 'INKD');
      const created = await createClinicAccessCode(session.user.uid, {
        rawCode: raw,
        doctorName: newCodeDoctor,
        notes: newCodeNotes,
        maxCases: Math.max(0, parseInt(newCodeMaxCases, 10) || 0),
        maxSessionsPerCase: Math.max(0, parseInt(newCodeMaxSessions, 10) || 0),
        lockApprovedPhotos: newCodeLockPhotos,
      });
      setAccessCodes((prev) => [created, ...prev]);
      setNewCodeDoctor('');
      setNewCodeValue('');
      setNewCodeNotes('');
      setNewCodeMaxCases('0');
      setNewCodeMaxSessions('0');
      setNewCodeLockPhotos(true);
      onShowToast(`Issued Code ${created.code}`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not create code.');
    } finally {
      setCreatingCode(false);
    }
  };

  const handleRotateCodeSubmit = async (ac: AccessCodeRecord) => {
    if (!session?.isAdmin || !rotateTargetValue.trim()) return;
    clearErrors();
    setRotateBusy(true);
    try {
      const rotated = await rotateClinicAccessCode(
        session.user.uid,
        ac,
        rotateTargetValue
      );
      setAccessCodes((prev) =>
        prev.map((item) => (item.id === ac.id ? rotated : item))
      );
      setRotatingCodeId(null);
      setRotateTargetValue('');
      onShowToast(
        `Rotated ${ac.code} → ${rotated.code} (all patient cases preserved)`
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not rotate code.');
    } finally {
      setRotateBusy(false);
    }
  };

  const handleSaveQuotaSubmit = async (ac: AccessCodeRecord) => {
    if (!session?.isAdmin) return;
    clearErrors();
    setSavingQuota(true);
    try {
      const nextMaxCases = Math.max(0, parseInt(editQuotaCases, 10) || 0);
      const nextMaxSessions = Math.max(0, parseInt(editQuotaSessions, 10) || 0);
      await updateClinicAccessCodeQuotas(ac, {
        maxCases: nextMaxCases,
        maxSessionsPerCase: nextMaxSessions,
        lockApprovedPhotos: editQuotaLock,
      });
      setAccessCodes((prev) =>
        prev.map((item) =>
          item.id === ac.id
            ? {
                ...item,
                maxCases: nextMaxCases,
                maxSessionsPerCase: nextMaxSessions,
                lockApprovedPhotos: editQuotaLock,
              }
            : item
        )
      );
      setEditingQuotaId(null);
      onShowToast(`Updated limits for ${ac.code}`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not update limits.');
    } finally {
      setSavingQuota(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCodeId(code);
      onShowToast(`Copied ${code}`);
      window.setTimeout(() => setCopiedCodeId(null), 1500);
    } catch {
      onShowToast(`Code: ${code}`);
    }
  };

  const filteredCases = cases.filter((c) => {
    const q = caseSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.patientName.toLowerCase().includes(q) ||
      c.caseNumber.toLowerCase().includes(q) ||
      c.malocclusionClass.toLowerCase().includes(q) ||
      (c.chiefComplaint || '').toLowerCase().includes(q) ||
      (c.notes || '').toLowerCase().includes(q) ||
      c.ownerName.toLowerCase().includes(q)
    );
  });

  // -------------------------------------------------------------------------
  // VIEW A & B: STEALTH ACCESS-CODE LOGIN (STEP 1) -> GOOGLE VERIFY (STEP 2)
  // Zero mention of Master Admin or Google on Step 1; no Local Demo Mode.
  // -------------------------------------------------------------------------
  if (!authReady || !session || session.status !== 'authorized') {
    const isRevoked = session?.status === 'revoked';
    return (
      <div
        data-testid="clinic-auth-portal"
        className="fixed inset-0 z-50 bg-slate-200/85 dark:bg-[#050810]/96 backdrop-blur-xl flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      >
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#0b111d] border border-slate-200 dark:border-white/[0.1] shadow-[0_24px_80px_rgba(15,23,42,0.18)] dark:shadow-[0_24px_80px_rgba(0,0,0,0.85)] p-5 sm:p-6 flex flex-col gap-4 my-auto text-slate-900 dark:text-slate-100">
          <div className="flex items-center justify-between gap-2">
            <div
              onClick={handleSecretLogoTap}
              data-testid="portal-brand-logo-trigger"
              className="select-none"
            >
              <InkdLogo compact />
            </div>
            <div className="flex items-center gap-1.5">
              {loginStep === 'google_verify' && (
                <button
                  type="button"
                  data-testid="google-step-back-btn"
                  onClick={() => {
                    clearErrors();
                    setLoginStep('access_code');
                  }}
                  className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              )}
              {isRevoked && loginStep === 'access_code' && (
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {loginStep === 'access_code' ? (
            <>
              <div className="flex flex-col gap-1">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  Clinic Case Portal
                </h1>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Enter your clinic access code to open your patient workspace.
                </p>
              </div>

              {isRevoked && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/40 flex flex-col gap-1.5">
                  <div className="text-xs font-semibold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                    <UserX className="w-4 h-4 shrink-0" />
                    <span>Access Code Paused</span>
                  </div>
                  <p className="text-[11.5px] text-rose-700 dark:text-rose-200/85 leading-relaxed">
                    This access code is currently paused. Enter another active
                    clinic code below or contact your clinic coordinator.
                  </p>
                </div>
              )}

              {combinedError && (
                <div
                  role="alert"
                  data-testid="clinic-auth-error"
                  className="px-3 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/65 border border-rose-300 dark:border-rose-500/45 text-xs text-rose-800 dark:text-rose-200 leading-relaxed flex items-start justify-between gap-2"
                >
                  <span>{combinedError}</span>
                  <button
                    type="button"
                    onClick={clearErrors}
                    aria-label="Dismiss error"
                    className="text-rose-600 dark:text-rose-300 hover:text-rose-900 dark:hover:text-white shrink-0 mt-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <form
                onSubmit={handleAccessCodeSignInSubmit}
                data-testid="access-code-login-form"
                className="flex flex-col gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/[0.08]"
              >
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="inkd-access-code-input"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Clinic Access Code *
                  </label>
                  <div className="relative">
                    <input
                      id="inkd-access-code-input"
                      type={showAccessCode ? 'text' : 'password'}
                      required
                      autoFocus
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      data-testid="access-code-input"
                      placeholder="Enter access code"
                      value={accessCodeInput}
                      onChange={(e) => setAccessCodeInput(e.target.value)}
                      className="w-full h-11 pl-3.5 pr-10 rounded-xl bg-white dark:bg-[#070b14] border border-slate-300 dark:border-white/[0.14] font-mono text-sm tracking-wider text-sky-700 dark:text-sky-300 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                    />
                    <button
                      type="button"
                      data-testid="toggle-access-code-visibility"
                      aria-label={showAccessCode ? 'Hide access code' : 'Show access code'}
                      onClick={() => setShowAccessCode((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 flex items-center justify-center"
                    >
                      {showAccessCode ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="inkd-clinician-name-input"
                    className="text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Doctor Name (Optional)
                  </label>
                  <input
                    id="inkd-clinician-name-input"
                    type="text"
                    autoComplete="off"
                    placeholder="Defaults to code profile"
                    value={claimNameInput}
                    onChange={(e) => setClaimNameInput(e.target.value.slice(0, 80))}
                    className="h-10 px-3.5 rounded-xl bg-white dark:bg-[#070b14] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={
                    !authReady ||
                    claimingCode ||
                    throttleEval.blocked ||
                    !accessCodeInput.trim()
                  }
                  data-testid="verify-access-code-btn"
                  className="h-11 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-400 dark:hover:bg-sky-300 disabled:opacity-50 text-white dark:text-slate-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <KeyRound className="w-4 h-4 shrink-0" />
                  <span>
                    {!authReady
                      ? 'Connecting to Clinic Cloud…'
                      : throttleEval.blocked
                      ? `Wait ${throttleEval.remainingSec}s…`
                      : claimingCode
                      ? 'Verifying Access Code…'
                      : 'Continue'}
                  </span>
                </button>
              </form>

              {onToggleLocalOnlyMode && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-white/[0.08]">
                  <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    Strict local privacy (zero cloud storage)?
                  </span>
                  <button
                    type="button"
                    data-testid="enter-local-only-btn"
                    onClick={() => {
                      onToggleLocalOnlyMode(true);
                      onClose();
                    }}
                    className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200 dark:hover:bg-white/[0.1] border border-slate-200 dark:border-white/[0.1] text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ShieldOff className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Zero-Cloud Local Mode</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            /* STEP 2: Stealth Google Identity Verification (only visible after valid trigger code) */
            <div
              data-testid="stealth-google-verify-step"
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1">
                <div className="text-xs font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Step 2 · Identity Verification</span>
                </div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  Verify Google Account
                </h1>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Complete Google authentication to continue to your clinic workspace.
                </p>
              </div>

              {combinedError && (
                <div
                  role="alert"
                  data-testid="clinic-auth-error"
                  className="px-3 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/65 border border-rose-300 dark:border-rose-500/45 text-xs text-rose-800 dark:text-rose-200 leading-relaxed flex items-start justify-between gap-2"
                >
                  <span>{combinedError}</span>
                  <button
                    type="button"
                    onClick={clearErrors}
                    aria-label="Dismiss error"
                    className="text-rose-600 dark:text-rose-300 hover:text-rose-900 dark:hover:text-white shrink-0 mt-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/[0.08] flex flex-col gap-3">
                <button
                  type="button"
                  data-testid="google-signin-btn"
                  disabled={!authReady || authBusy}
                  onClick={handleGoogleSignIn}
                  className="h-11 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-400 dark:hover:bg-sky-300 disabled:opacity-50 text-white dark:text-slate-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {authBusy
                      ? 'Opening Google Sign-In…'
                      : 'Continue with Google'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // VIEW C: AUTHORIZED CLINICIAN (CASES ONLY) / MASTER ADMIN (CASES + ADMIN)
  // -------------------------------------------------------------------------
  return (
    <div
      data-testid="clinic-cases-portal"
      className="fixed inset-0 z-50 bg-slate-900/55 dark:bg-[#050810]/90 backdrop-blur-xl flex items-center justify-center p-2 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-4xl max-h-[94dvh] sm:max-h-[90vh] rounded-2xl bg-[#f8fafc] dark:bg-[#0b111d] border border-slate-200 dark:border-white/[0.1] shadow-[0_24px_80px_rgba(15,23,42,0.22)] dark:shadow-[0_24px_80px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Top Portal Header */}
        <div className="px-3 sm:px-4 py-2.5 sm:py-3 bg-white dark:bg-[#090e18] border-b border-slate-200 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shrink-0">
          <div className="flex items-center justify-between sm:justify-start gap-2.5 min-w-0">
            <InkdLogo compact />
            <div className="flex sm:hidden items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void onSignOut()}
                aria-label="Sign out"
                title="Sign out"
                className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white text-xs font-medium flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Exit</span>
              </button>
              {canClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Return to Active Studio"
                  className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Desktop/Tablet Inline Tabs */}
            <div className="hidden sm:flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/[0.08]">
              <button
                type="button"
                data-testid="portal-tab-cases"
                onClick={() => setTab('cases')}
                className={`h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  effectiveTab === 'cases'
                    ? 'bg-white dark:bg-sky-400/20 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Saved Cases ({cases.length})</span>
              </button>
              {isAdminAuthorized && (
                <button
                  type="button"
                  data-testid="portal-tab-admin"
                  onClick={() => setTab('admin')}
                  className={`h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    effectiveTab === 'admin'
                      ? 'bg-white dark:bg-amber-400/20 text-amber-700 dark:text-amber-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Master Admin ({accessCodes.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Mobile Full-Width Segmented Tab Row */}
          <div className="flex sm:hidden items-center justify-between gap-2">
            <div className="flex-1 grid grid-flow-col auto-cols-fr p-0.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setTab('cases')}
                className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  effectiveTab === 'cases'
                    ? 'bg-white dark:bg-sky-400/20 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Cases ({cases.length})</span>
              </button>
              {isAdminAuthorized && (
                <button
                  type="button"
                  onClick={() => setTab('admin')}
                  className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    effectiveTab === 'admin'
                      ? 'bg-white dark:bg-amber-400/20 text-amber-700 dark:text-amber-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Admin ({accessCodes.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Desktop/Tablet Identity + Local-Only Switch + Sign Out + Close */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            {onToggleLocalOnlyMode && (
              <button
                type="button"
                data-testid="portal-local-only-toggle"
                onClick={() => onToggleLocalOnlyMode(!localOnlyMode)}
                title="Keep all photos & simulations strictly on this device with zero cloud sync"
                className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  localOnlyMode
                    ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                    : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <ShieldOff className="w-3.5 h-3.5" />
                <span>{localOnlyMode ? 'Local-Only ON' : 'Local-Only'}</span>
              </button>
            )}
            <div className="flex flex-col items-end text-[11.5px] leading-tight">
              <span className="font-semibold text-slate-900 dark:text-slate-200">
                {isAdminAuthorized
                  ? 'Master Admin · Dr. Kartik Dholakia'
                  : session.clinician?.displayName || 'Associate Clinician'}
              </span>
              <span className="text-slate-500 dark:text-slate-400 font-mono text-[10.5px]">
                {isAdminAuthorized
                  ? session.user.email
                  : `Code · ${session.clinician?.accessCodeId || 'Active'}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onSignOut()}
              title="Sign out"
              className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white text-xs font-medium flex items-center gap-1 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
            {canClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Return to Active Studio"
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {combinedError && (
          <div className="mx-3 sm:mx-4 mt-3 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-500/40 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
            <span>{combinedError}</span>
            <button
              type="button"
              onClick={clearErrors}
              className="text-rose-600 dark:text-rose-300 hover:text-rose-900 dark:hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          {effectiveTab === 'cases' ? (
            <div className="flex flex-col gap-3.5">
              {/* Action Bar: Quick Search + Cards/List Switcher + New Patient Case */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="relative w-full sm:flex-1 sm:max-w-md min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    data-testid="case-search-input"
                    value={caseSearch}
                    onChange={(e) => setCaseSearch(e.target.value)}
                    placeholder="Quick search patient, chart #, class, doctor…"
                    className="w-full h-10 sm:h-9 pl-8 pr-8 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                  />
                  {caseSearch && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setCaseSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2">
                  {/* Cards / List View Toggle */}
                  <div
                    role="group"
                    aria-label="Patient list layout"
                    className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/[0.09] shrink-0"
                  >
                    <button
                      type="button"
                      data-testid="cases-view-cards"
                      onClick={() => setPersistedCasesViewMode('cards')}
                      title="Cards View"
                      className={`h-9 sm:h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                        casesViewMode === 'cards'
                          ? 'bg-white dark:bg-sky-400/20 text-sky-700 dark:text-sky-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Cards</span>
                    </button>
                    <button
                      type="button"
                      data-testid="cases-view-list"
                      onClick={() => setPersistedCasesViewMode('list')}
                      title="List View"
                      className={`h-9 sm:h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                        casesViewMode === 'list'
                          ? 'bg-white dark:bg-sky-400/20 text-sky-700 dark:text-sky-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">List</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    aria-label="Refresh cases"
                    onClick={() => void loadCasesData()}
                    className="h-10 sm:h-9 px-2.5 sm:px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.09] text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center gap-1.5 shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${casesLoading ? 'animate-spin' : ''}`}
                    />
                    <span className="hidden sm:inline">Refresh</span>
                  </button>
                  <button
                    type="button"
                    data-testid="new-case-toggle-btn"
                    disabled={
                      !evaluateSeatQuota({
                        isAdmin: session.isAdmin,
                        maxCases: session.seatPolicy?.maxCases,
                        casesCreatedCount: session.seatPolicy?.casesCreatedCount,
                      }).canCreateCase
                    }
                    onClick={() => setShowNewCaseForm((v) => !v)}
                    className="flex-1 sm:flex-none h-10 sm:h-9 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-400 dark:hover:bg-sky-300 disabled:opacity-45 text-white dark:text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>New Case</span>
                  </button>
                </div>
              </div>

              {!session.isAdmin &&
                session.seatPolicy &&
                (session.seatPolicy.maxCases > 0 ||
                  session.seatPolicy.maxSessionsPerCase > 0) && (
                  <div className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-400/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-sky-900 dark:text-sky-200">
                      Seat Allocation:{' '}
                      <strong>
                        {session.seatPolicy.maxCases > 0
                          ? `${session.seatPolicy.casesCreatedCount} / ${session.seatPolicy.maxCases} cases used`
                          : 'Unlimited cases'}
                      </strong>
                      {session.seatPolicy.maxSessionsPerCase > 0
                        ? ` · Up to ${session.seatPolicy.maxSessionsPerCase} visits/plans per case`
                        : ''}
                    </span>
                    {session.seatPolicy.lockApprovedPhotos && (
                      <span className="text-[11px] text-slate-600 dark:text-slate-400">
                        Approved photos lock after upload (Archive available)
                      </span>
                    )}
                  </div>
                )}

              {caseSearch.trim() && (
                <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between px-1">
                  <span>
                    Showing <strong className="text-slate-900 dark:text-slate-200">{filteredCases.length}</strong> of{' '}
                    {cases.length} patients matching &ldquo;{caseSearch.trim()}&rdquo;
                  </span>
                  <button
                    type="button"
                    onClick={() => setCaseSearch('')}
                    className="text-sky-700 dark:text-sky-300 hover:underline font-medium"
                  >
                    Show All
                  </button>
                </div>
              )}

              {/* New Case Intake Form */}
              {showNewCaseForm && (
                <form
                  onSubmit={handleCreateCaseSubmit}
                  data-testid="new-case-form"
                  className="p-4 rounded-2xl bg-white dark:bg-slate-950/90 border border-sky-300 dark:border-sky-400/35 shadow-sm flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                      <FileText className="w-4 h-4" />
                      New Orthodontic Case Intake
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowNewCaseForm(false)}
                      className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                        Patient Name / Initials *
                      </label>
                      <input
                        type="text"
                        required
                        data-testid="case-patient-name-input"
                        placeholder="e.g. Aarav S."
                        value={newCaseForm.patientName}
                        onChange={(e) =>
                          setNewCaseForm((f) => ({
                            ...f,
                            patientName: e.target.value,
                          }))
                        }
                        className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                        Case / Chart #
                      </label>
                      <input
                        type="text"
                        placeholder="Auto (e.g. INKD-2041)"
                        value={newCaseForm.caseNumber}
                        onChange={(e) =>
                          setNewCaseForm((f) => ({
                            ...f,
                            caseNumber: e.target.value,
                          }))
                        }
                        className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-1">
                        <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">Age</label>
                        <input
                          type="text"
                          placeholder="15y"
                          value={newCaseForm.age}
                          onChange={(e) =>
                            setNewCaseForm((f) => ({ ...f, age: e.target.value }))
                          }
                          className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">Sex</label>
                        <select
                          value={newCaseForm.sex}
                          onChange={(e) =>
                            setNewCaseForm((f) => ({
                              ...f,
                              sex: e.target.value as CaseSex,
                            }))
                          }
                          className="h-9 px-2 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100"
                        >
                          <option value="Female">Female</option>
                          <option value="Male">Male</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                        Malocclusion / Skeletal Class
                      </label>
                      <select
                        value={newCaseForm.malocclusionClass}
                        onChange={(e) =>
                          setNewCaseForm((f) => ({
                            ...f,
                            malocclusionClass: e.target.value,
                          }))
                        }
                        className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100"
                      >
                        {MALOCCLUSION_CLASSES.map((mc) => (
                          <option key={mc} value={mc}>
                            {mc}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                        Chief Complaint
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Forwardly placed upper incisors & crowding"
                        value={newCaseForm.chiefComplaint}
                        onChange={(e) =>
                          setNewCaseForm((f) => ({
                            ...f,
                            chiefComplaint: e.target.value,
                          }))
                        }
                        className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                      Clinical Notes
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Diagnostic summary, extraction vs non-extraction considerations…"
                      value={newCaseForm.notes}
                      onChange={(e) =>
                        setNewCaseForm((f) => ({ ...f, notes: e.target.value }))
                      }
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100 resize-none focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={creatingCase || !newCaseForm.patientName.trim()}
                      data-testid="create-case-submit-btn"
                      className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 dark:hover:bg-emerald-300 disabled:opacity-50 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      {creatingCase
                        ? 'Creating Case…'
                        : 'Save Case & Launch Studio'}
                    </button>
                  </div>
                </form>
              )}

              {/* Saved Cases: Visual Cards Grid OR High-Density Patient List */}
              {casesLoading && cases.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-600 dark:text-slate-400">
                  Loading saved clinic cases…
                </div>
              ) : filteredCases.length === 0 ? (
                <div className="py-12 px-4 rounded-2xl bg-white dark:bg-slate-950/50 border border-dashed border-slate-300 dark:border-white/[0.1] text-center flex flex-col items-center gap-3">
                  <FolderOpen className="w-8 h-8 text-slate-400 dark:text-slate-600" />
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {caseSearch.trim()
                      ? 'No Matching Patients Found'
                      : 'No Saved Clinical Cases Yet'}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm">
                    {caseSearch.trim()
                      ? 'Try searching by a different name, chart number, malocclusion class, or clear the search filter.'
                      : 'Create your first patient case to save occlusal/frontal photos, profile morphs, free-form radiograph simulations, and treatment scenarios directly to the cloud.'}
                  </p>
                  {caseSearch.trim() ? (
                    <button
                      type="button"
                      onClick={() => setCaseSearch('')}
                      className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-white/[0.12] text-slate-800 dark:text-slate-100 text-xs font-semibold"
                    >
                      Clear Search
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowNewCaseForm(true)}
                      className="h-9 px-4 rounded-xl bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      Create First Patient Case
                    </button>
                  )}
                </div>
              ) : casesViewMode === 'list' ? (
                <div
                  data-testid="cases-list-container"
                  className="rounded-2xl bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.08] overflow-hidden divide-y divide-slate-100 dark:divide-white/[0.06] shadow-xs"
                >
                  <div className="hidden sm:grid grid-cols-[52px_105px_minmax(130px,1.2fr)_90px_minmax(120px,1fr)_130px] gap-3 px-3.5 py-2.5 bg-slate-50 dark:bg-[#090e18] text-[10.5px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    <span>Preview</span>
                    <span>Chart #</span>
                    <span>Patient &amp; Notes</span>
                    <span>Age / Sex</span>
                    <span>Class</span>
                    <span className="text-right">Action</span>
                  </div>
                  {filteredCases.map((c) => {
                    const isCurrent = c.id === activeCaseId;
                    return (
                      <div
                        key={c.id}
                        className={`grid grid-cols-[44px_1fr_auto] sm:grid-cols-[52px_105px_minmax(130px,1.2fr)_90px_minmax(120px,1fr)_130px] items-center gap-3 px-3.5 py-2.5 transition-colors ${
                          isCurrent
                            ? 'bg-sky-50 dark:bg-sky-500/[0.08]'
                            : 'hover:bg-slate-50 dark:hover:bg-white/[0.025]'
                        }`}
                      >
                        <div className="w-11 h-9 rounded-lg bg-slate-100 dark:bg-[#070b14] border border-slate-200 dark:border-white/[0.08] overflow-hidden flex items-center justify-center shrink-0">
                          {c.thumbnailDataUrl ? (
                            <img
                              src={c.thumbnailDataUrl}
                              alt={`${c.patientName} preview`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FolderOpen className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600" />
                          )}
                        </div>

                        <div className="hidden sm:flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-[11.5px] text-sky-700 dark:text-sky-300 truncate">
                            {c.caseNumber}
                          </span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 font-bold text-[9.5px] shrink-0">
                              Active
                            </span>
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {c.patientName}
                            </span>
                            <span className="sm:hidden font-mono text-[10.5px] text-sky-700 dark:text-sky-300">
                              {c.caseNumber}
                            </span>
                            {isCurrent && (
                              <span className="sm:hidden px-1.5 py-0.5 rounded bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 font-bold text-[9.5px]">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="text-[11.5px] text-slate-600 dark:text-slate-400 truncate">
                            {c.chiefComplaint ||
                              (session.isAdmin ? `Doctor: ${c.ownerName}` : 'Saved clinical workspace')}
                          </div>
                        </div>

                        <div className="hidden sm:block text-[11.5px] text-slate-700 dark:text-slate-300 truncate">
                          {[c.age, c.sex].filter(Boolean).join(' · ') || '—'}
                        </div>

                        <div className="hidden sm:block text-[11.5px] text-amber-700 dark:text-amber-300/90 font-medium truncate">
                          {c.malocclusionClass || 'Orthodontic'}
                        </div>

                        <div className="flex items-center justify-end gap-1.5 shrink-0">
                          {confirmDeleteCaseId === c.id ? (
                            <>
                              <button
                                type="button"
                                disabled={deletingCaseId === c.id}
                                onClick={() => void handleConfirmDeleteCase(c)}
                                className="h-7 px-2.5 rounded-lg bg-rose-600 dark:bg-rose-500 text-white hover:bg-rose-700 dark:hover:bg-rose-400 text-[11px] font-bold whitespace-nowrap disabled:opacity-60"
                              >
                                {deletingCaseId === c.id ? 'Deleting…' : 'Delete?'}
                              </button>
                              <button
                                type="button"
                                disabled={deletingCaseId === c.id}
                                onClick={() => setConfirmDeleteCaseId(null)}
                                className="h-7 px-2 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.12] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.12] text-[11px] font-semibold"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => void onOpenCase(c)}
                                className="h-7 px-2.5 rounded-lg bg-sky-50 dark:bg-sky-400/18 border border-sky-300 dark:border-sky-400/50 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-400/28 text-[11.5px] font-semibold whitespace-nowrap"
                              >
                                {isCurrent ? 'Resume' : 'Open'}
                              </button>
                                {canDeleteClinicalRecord({
                                  isAdmin: session.isAdmin,
                                  lockApprovedPhotos: session.seatPolicy?.lockApprovedPhotos,
                                }) ? (
                                  <button
                                    type="button"
                                    aria-label={`Delete case ${c.caseNumber}`}
                                    onClick={() => setConfirmDeleteCaseId(c.id)}
                                    className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 flex items-center justify-center"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    title={c.status === 'archived' ? 'Restore case' : 'Archive case'}
                                    aria-label={
                                      c.status === 'archived'
                                        ? `Restore case ${c.caseNumber}`
                                        : `Archive case ${c.caseNumber}`
                                    }
                                    onClick={() => void handleToggleArchiveCase(c)}
                                    className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.12] text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center"
                                  >
                                    {c.status === 'archived' ? (
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    ) : (
                                      <Archive className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                              </>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div
                  data-testid="cases-cards-container"
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
                >
                  {filteredCases.map((c) => {
                    const isCurrent = c.id === activeCaseId;
                    return (
                      <div
                        key={c.id}
                        className={`rounded-2xl bg-white dark:bg-slate-950/90 border overflow-hidden flex flex-col transition-colors shadow-xs ${
                          isCurrent
                            ? 'border-sky-500 dark:border-sky-400/75 ring-1 ring-sky-500/30 dark:ring-sky-400/30'
                            : 'border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.2]'
                        }`}
                      >
                        <div className="h-28 bg-slate-100 dark:bg-[#070b14] relative overflow-hidden flex items-center justify-center border-b border-slate-200 dark:border-white/[0.06]">
                          {c.thumbnailDataUrl ? (
                            <img
                              src={c.thumbnailDataUrl}
                              alt={`${c.patientName} clinical thumbnail`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="text-[11.5px] text-slate-500 dark:text-slate-600 font-mono">
                              {c.caseNumber}
                            </div>
                          )}
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-950/85 border border-slate-200 dark:border-white/[0.1] font-mono text-[10.5px] font-semibold text-sky-800 dark:text-sky-300">
                            {c.caseNumber}
                          </span>
                          {isCurrent && (
                            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 font-bold text-[10px]">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="p-3 flex flex-col gap-1.5 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {c.patientName}
                            </span>
                            <span className="text-[11.5px] text-slate-600 dark:text-slate-400 shrink-0">
                              {[c.age, c.sex].filter(Boolean).join(' · ')}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-amber-700 dark:text-amber-300/90 font-medium truncate">
                            {c.malocclusionClass || 'Orthodontic Case'}
                          </div>
                          {c.chiefComplaint && (
                            <p className="text-[11.5px] text-slate-600 dark:text-slate-400 line-clamp-2">
                              {c.chiefComplaint}
                            </p>
                          )}
                          {session.isAdmin && (
                            <div className="text-[10.5px] text-slate-500 mt-auto pt-1">
                              Doctor: {c.ownerName}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 pt-2 mt-auto border-t border-slate-100 dark:border-white/[0.06]">
                            {confirmDeleteCaseId === c.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={deletingCaseId === c.id}
                                  onClick={() => void handleConfirmDeleteCase(c)}
                                  className="flex-1 h-8 rounded-lg bg-rose-600 dark:bg-rose-500 text-white hover:bg-rose-700 dark:hover:bg-rose-400 text-xs font-bold disabled:opacity-60"
                                >
                                  {deletingCaseId === c.id ? 'Deleting…' : 'Confirm Delete'}
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingCaseId === c.id}
                                  onClick={() => setConfirmDeleteCaseId(null)}
                                  className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.12] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.12] text-xs font-semibold"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void onOpenCase(c)}
                                  className="flex-1 h-8 rounded-lg bg-sky-50 dark:bg-sky-400/18 border border-sky-300 dark:border-sky-400/50 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-400/28 text-xs font-semibold"
                                >
                                  {isCurrent ? 'Resume Case' : 'Open Case'}
                                </button>
                                {canDeleteClinicalRecord({
                                  isAdmin: session.isAdmin,
                                  lockApprovedPhotos: session.seatPolicy?.lockApprovedPhotos,
                                }) ? (
                                  <button
                                    type="button"
                                    aria-label={`Delete case ${c.caseNumber}`}
                                    onClick={() => setConfirmDeleteCaseId(c.id)}
                                    className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 flex items-center justify-center"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    title={c.status === 'archived' ? 'Restore case' : 'Archive case'}
                                    aria-label={
                                      c.status === 'archived'
                                        ? `Restore case ${c.caseNumber}`
                                        : `Archive case ${c.caseNumber}`
                                    }
                                    onClick={() => void handleToggleArchiveCase(c)}
                                    className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.12] text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center"
                                  >
                                    {c.status === 'archived' ? (
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    ) : (
                                      <Archive className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : isAdminAuthorized ? (
            /* MASTER ADMIN CONSOLE (Strict Admin-Only Render Guard) */
            <div className="flex flex-col gap-4" data-testid="master-admin-console">
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.08] shadow-xs">
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">Issued Codes</div>
                  <div className="text-lg sm:text-xl font-bold font-mono text-sky-700 dark:text-sky-300">
                    {accessCodes.length}
                  </div>
                </div>
                <div className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.08] shadow-xs">
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">Active Codes</div>
                  <div className="text-lg sm:text-xl font-bold font-mono text-emerald-700 dark:text-emerald-300">
                    {accessCodes.filter((c) => c.active).length}
                  </div>
                </div>
                <div className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.08] shadow-xs">
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">Clinic Cases</div>
                  <div className="text-lg sm:text-xl font-bold font-mono text-amber-700 dark:text-amber-300">
                    {cases.length}
                  </div>
                </div>
              </div>

              {/* Create New Clinician Access Code */}
              <form
                onSubmit={handleCreateAccessCodeSubmit}
                data-testid="admin-create-code-form"
                className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-950/90 border border-amber-300 dark:border-amber-400/35 shadow-xs flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <Users className="w-4 h-4 shrink-0" />
                    Issue Clinician Access Code
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setNewCodeValue(
                        generateRandomClinicAccessCode(
                          newCodeDoctor.split(' ')[0] || 'INKD'
                        )
                      )
                    }
                    className="h-8 px-2.5 rounded-lg bg-amber-50 dark:bg-amber-400/15 border border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-amber-200 text-[11.5px] font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Sparkles className="w-3 h-3" />
                    Auto-Generate
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                      Doctor Name *
                    </label>
                    <input
                      type="text"
                      required
                      data-testid="admin-doctor-name-input"
                      placeholder="e.g. Dr. Mehta"
                      value={newCodeDoctor}
                      onChange={(e) => setNewCodeDoctor(e.target.value)}
                      className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                      Peculiar Access Code (Auto if blank)
                    </label>
                    <input
                      type="text"
                      data-testid="admin-custom-code-input"
                      placeholder="e.g. DR-MEHTA-2026"
                      value={newCodeValue}
                      onChange={(e) => setNewCodeValue(e.target.value)}
                      className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] font-mono text-xs uppercase text-sky-700 dark:text-sky-300"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                      Clinic Notes (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Associate Orthodontist"
                      value={newCodeNotes}
                      onChange={(e) => setNewCodeNotes(e.target.value)}
                      className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-slate-100 dark:border-white/[0.06]">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                      Max Patient Cases (0 = Unlimited)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      data-testid="admin-max-cases-input"
                      value={newCodeMaxCases}
                      onChange={(e) => setNewCodeMaxCases(e.target.value)}
                      className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] font-mono text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                      Max Visits / Case (0 = Unlimited)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      data-testid="admin-max-sessions-input"
                      value={newCodeMaxSessions}
                      onChange={(e) => setNewCodeMaxSessions(e.target.value)}
                      className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] font-mono text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <label className="flex items-center gap-2 pt-4 sm:pt-5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newCodeLockPhotos}
                      onChange={(e) => setNewCodeLockPhotos(e.target.checked)}
                      className="w-4 h-4 accent-sky-600 rounded"
                    />
                    <span>Lock approved photos &amp; prevent delete</span>
                  </label>
                </div>

                {newCodeValue.trim() && (
                  <div className="text-[11.5px] text-slate-600 dark:text-slate-400 font-mono">
                    Normalized Code:{' '}
                    <span className="text-sky-700 dark:text-sky-300 font-bold">
                      {normalizeAccessCode(newCodeValue)}
                    </span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={creatingCode || !newCodeDoctor.trim()}
                    data-testid="admin-issue-code-btn"
                    className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 dark:bg-amber-400 dark:hover:bg-amber-300 disabled:opacity-50 text-white dark:text-slate-950 font-bold text-xs flex items-center gap-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {creatingCode ? 'Issuing…' : 'Create Access Code'}
                  </button>
                </div>
              </form>

              {/* Issued Codes List */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Issued Clinic Access Codes
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadAdminData()}
                    className="text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white flex items-center gap-1"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${adminLoading ? 'animate-spin' : ''}`}
                    />
                    Refresh
                  </button>
                </div>

                {accessCodes.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-600 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-white/[0.08] bg-white dark:bg-transparent">
                    No clinician access codes issued yet. Create one above and share
                    the code with your associate doctor.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {accessCodes.map((ac) => {
                      const seatId = resolveAccessCodeSeatId(ac);
                      const quota = seatQuotas[seatId];
                      const casesUsed = quota?.casesCreatedCount ?? 0;
                      const maxCases = ac.maxCases ?? 0;
                      const maxSessions = ac.maxSessionsPerCase ?? 0;
                      const photoLocked = ac.lockApprovedPhotos !== false;
                      return (
                        <div
                          key={ac.id}
                          className="p-3 rounded-xl bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.08] shadow-xs flex flex-col gap-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-col gap-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-xs text-sky-700 dark:text-sky-300">
                                  {ac.code}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyCode(ac.code)}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-[10.5px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1"
                                >
                                  {copiedCodeId === ac.code ? (
                                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  Copy
                                </button>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold ${
                                    ac.active
                                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                  }`}
                                >
                                  {ac.active ? 'Active' : 'Paused'}
                                </span>
                                {photoLocked && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10.5px] font-semibold">
                                    Photo Lock ON
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-900 dark:text-slate-200 font-medium">
                                {ac.doctorName}
                                {ac.notes ? (
                                  <span className="text-slate-500 font-normal">
                                    {' '}
                                    · {ac.notes}
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-2">
                                <span>
                                  Cases:{' '}
                                  <strong className="font-mono text-slate-800 dark:text-slate-200">
                                    {casesUsed} / {maxCases > 0 ? maxCases : '∞'}
                                  </strong>
                                </span>
                                <span>·</span>
                                <span>
                                  Visits/Case:{' '}
                                  <strong className="font-mono text-slate-800 dark:text-slate-200">
                                    {maxSessions > 0 ? maxSessions : '∞'}
                                  </strong>
                                </span>
                                {seatId !== ac.code && (
                                  <>
                                    <span>·</span>
                                    <span className="font-mono text-[10.5px] text-slate-500">
                                      Seat: {seatId}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingQuotaId(null);
                                  setRotatingCodeId(
                                    rotatingCodeId === ac.id ? null : ac.id
                                  );
                                  setRotateTargetValue('');
                                }}
                                className="h-8 px-2.5 rounded-lg text-xs font-semibold border border-sky-300 dark:border-sky-400/40 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 flex items-center gap-1"
                              >
                                <KeyRound className="w-3 h-3" />
                                Change Code
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRotatingCodeId(null);
                                  if (editingQuotaId === ac.id) {
                                    setEditingQuotaId(null);
                                  } else {
                                    setEditingQuotaId(ac.id);
                                    setEditQuotaCases(String(maxCases));
                                    setEditQuotaSessions(String(maxSessions));
                                    setEditQuotaLock(photoLocked);
                                  }
                                }}
                                className="h-8 px-2.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.1] flex items-center gap-1"
                              >
                                <Sliders className="w-3 h-3" />
                                Limits
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await toggleAccessCodeActive(ac, !ac.active);
                                  setAccessCodes((prev) =>
                                    prev.map((item) =>
                                      item.id === ac.id
                                        ? { ...item, active: !ac.active }
                                        : item
                                    )
                                  );
                                  onShowToast(
                                    ac.active
                                      ? `Paused ${ac.code}`
                                      : `Reactivated ${ac.code}`
                                  );
                                }}
                                className={`h-8 px-2.5 rounded-lg text-xs font-semibold border flex items-center gap-1 ${
                                  ac.active
                                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                                }`}
                              >
                                {ac.active ? (
                                  <>
                                    <UserX className="w-3.5 h-3.5" />
                                    Pause
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-3.5 h-3.5" />
                                    Activate
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete access code ${ac.code}`}
                                onClick={async () => {
                                  await deleteClinicAccessCode(ac);
                                  setAccessCodes((prev) =>
                                    prev.filter((item) => item.id !== ac.id)
                                  );
                                  onShowToast(`Deleted ${ac.code}`);
                                }}
                                className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Safe Zero-Corruption Code Rotation Drawer */}
                          {rotatingCodeId === ac.id && (
                            <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08] flex flex-col gap-2">
                              <div className="text-[11.5px] text-slate-600 dark:text-slate-300">
                                Rotate <strong className="font-mono">{ac.code}</strong> to a new code. All existing patient cases &amp; quota history stay 100% intact via permanent seat ID <span className="font-mono">{seatId}</span>.
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  placeholder="Enter new access code"
                                  value={rotateTargetValue}
                                  onChange={(e) => setRotateTargetValue(e.target.value)}
                                  className="flex-1 min-w-[180px] h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.12] font-mono text-xs uppercase text-sky-700 dark:text-sky-300"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRotateTargetValue(
                                      generateRandomClinicAccessCode(
                                        ac.doctorName.split(' ')[0] || 'INKD'
                                      )
                                    )
                                  }
                                  className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs font-medium text-slate-700 dark:text-slate-200"
                                >
                                  Generate
                                </button>
                                <button
                                  type="button"
                                  disabled={rotateBusy || !rotateTargetValue.trim()}
                                  onClick={() => void handleRotateCodeSubmit(ac)}
                                  className="h-8 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 dark:bg-sky-400 text-white dark:text-slate-950 text-xs font-bold disabled:opacity-50"
                                >
                                  {rotateBusy ? 'Rotating…' : 'Confirm Change'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRotatingCodeId(null)}
                                  className="h-8 px-2.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Inline Quota & Lock Editor */}
                          {editingQuotaId === ac.id && (
                            <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08] flex flex-wrap items-end gap-2.5">
                              <div className="flex flex-col gap-1">
                                <label className="text-[11px] text-slate-500">
                                  Max Cases (0 = ∞)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={10000}
                                  value={editQuotaCases}
                                  onChange={(e) => setEditQuotaCases(e.target.value)}
                                  className="w-28 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.12] font-mono text-xs"
                                />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-[11px] text-slate-500">
                                  Max Visits / Case
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={500}
                                  value={editQuotaSessions}
                                  onChange={(e) => setEditQuotaSessions(e.target.value)}
                                  className="w-28 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.12] font-mono text-xs"
                                />
                              </div>
                              <label className="flex items-center gap-1.5 h-8 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={editQuotaLock}
                                  onChange={(e) => setEditQuotaLock(e.target.checked)}
                                  className="w-4 h-4 accent-sky-600"
                                />
                                <span>Lock approved photos</span>
                              </label>
                              <div className="flex items-center gap-1.5 ml-auto">
                                <button
                                  type="button"
                                  disabled={savingQuota}
                                  onClick={() => void handleSaveQuotaSubmit(ac)}
                                  className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 text-white dark:text-slate-950 text-xs font-bold disabled:opacity-50"
                                >
                                  {savingQuota ? 'Saving…' : 'Save Limits'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingQuotaId(null)}
                                  className="h-8 px-2 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Private Master Admin Stealth Login Code Rotation */}
              <form
                onSubmit={handleUpdateAdminTriggerSubmit}
                data-testid="admin-stealth-code-form"
                className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.09] shadow-xs flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-200">
                    <Lock className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" />
                    <span>Private Admin Login Code</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                      hasCustomAdminTrigger
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {hasCustomAdminTrigger
                      ? 'Stealth Code Active'
                      : 'Hidden 5-Tap Logo Recovery Only'}
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Set your private code (supports symbols &amp; mixed case, e.g. <span className="font-mono">Drived@21</span>) to unlock Step 2 Google Sign-In directly from the access-code box. Stored solely as a zero-knowledge SHA-256 hash.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="password"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    data-testid="admin-stealth-code-input"
                    placeholder="Enter private admin code (symbols allowed)"
                    value={newAdminTriggerInput}
                    onChange={(e) => setNewAdminTriggerInput(e.target.value)}
                    className="flex-1 h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] font-mono text-xs text-sky-700 dark:text-sky-300 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                  />
                  <button
                    type="submit"
                    disabled={updatingAdminTrigger || !newAdminTriggerInput.trim()}
                    data-testid="admin-stealth-code-submit"
                    className="h-9 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-400 dark:hover:bg-sky-300 disabled:opacity-50 text-white dark:text-slate-950 font-bold text-xs whitespace-nowrap"
                  >
                    {updatingAdminTrigger ? 'Saving…' : 'Save Stealth Code'}
                  </button>
                </div>
              </form>

              {/* Custom Clinic Domain for QR Phone Capture (Masks Preview/Dev URLs) */}
              <form
                onSubmit={handleSavePublicDomainSubmit}
                data-testid="admin-public-domain-form"
                className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.09] shadow-xs flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-200">
                    <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Custom Clinic Domain (QR Links)</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[10.5px] font-mono font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    {savedPublicDomain.replace(/^https?:\/\//i, '')}
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  All chairside Phone QR capture links use this domain so preview or builder URLs never appear when clinicians scan a QR code.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    data-testid="admin-public-domain-input"
                    placeholder="inkd.snaponbraces.in"
                    value={publicDomainInput}
                    onChange={(e) => setPublicDomainInput(e.target.value)}
                    className="flex-1 h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0b111d] border border-slate-300 dark:border-white/[0.1] font-mono text-xs text-emerald-700 dark:text-emerald-300 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    disabled={savingPublicDomain || !publicDomainInput.trim()}
                    data-testid="admin-public-domain-submit"
                    className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 dark:hover:bg-emerald-300 disabled:opacity-50 text-white dark:text-slate-950 font-bold text-xs whitespace-nowrap"
                  >
                    {savingPublicDomain ? 'Saving…' : 'Save Domain'}
                  </button>
                </div>
              </form>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
