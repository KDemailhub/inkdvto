/**
 * Public custom domain resolution, QR capture link builder, inline offline logo loader,
 * and Ceph PDF/Handout export clarity helpers.
 */

import type {
  CephReportExportOptions,
  CephScenarioSimPlate,
} from './cephReportExporter';
import { DEFAULT_CEPH_REPORT_EXPORT_OPTIONS } from './cephReportExporter';

export const DEFAULT_CUSTOM_CLINIC_DOMAIN = 'https://inkd.snaponbraces.in';

export const PATIENT_BRIEF_CEPH_EXPORT_OPTIONS: Readonly<
  Omit<CephReportExportOptions, 'selectedScenarioIds'>
> = {
  includeSummary: true,
  includeTracedCeph: true,
  includeSimBeforeAfter: true,
  includeVtoSuperimposition: false,
  includeCompositeCeph: false,
  includeArnettTvl: false,
  includePhotographic: false,
  includeVtoMetrics: true,
  includeClinicianNotes: true,
};

export interface CephExportSectionMeta {
  key: keyof Omit<CephReportExportOptions, 'selectedScenarioIds'>;
  label: string;
  shortLabel: string;
}

export const CEPH_EXPORT_SECTION_ITEMS: ReadonlyArray<CephExportSectionMeta> = [
  { key: 'includeSummary', label: 'Diagnostic Summary', shortLabel: 'Summary' },
  { key: 'includeTracedCeph', label: 'Traced Ceph', shortLabel: 'Traced X-Ray' },
  { key: 'includeSimBeforeAfter', label: 'Before/After Blend', shortLabel: 'Before/After' },
  { key: 'includeVtoSuperimposition', label: 'VTO Skeletal Overlay', shortLabel: 'VTO Overlay' },
  { key: 'includeVtoMetrics', label: 'VTO & Growth Metrics', shortLabel: 'VTO Metrics' },
  { key: 'includeCompositeCeph', label: 'Composite Ceph (57)', shortLabel: 'Ceph Table (57)' },
  { key: 'includeArnettTvl', label: 'Arnett TVL (10)', shortLabel: 'Arnett TVL' },
  { key: 'includePhotographic', label: 'Photographic (20)', shortLabel: 'Photo Analysis' },
  { key: 'includeClinicianNotes', label: 'Clinician Notes', shortLabel: 'Notes' },
];

export type CephExportPresetId = 'full_clinical' | 'patient_brief' | 'custom';

/**
 * Normalizes a user-entered clinic domain (e.g. "inkd.snaponbraces.in" or "https://inkd.snaponbraces.in/")
 * into a clean HTTPS origin string without trailing slashes. Returns null if invalid or unsafe.
 */
export function normalizeCustomClinicDomain(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let trimmed = raw.trim();
  if (!trimmed) return null;

  // Strip surrounding whitespace/slashes and add https:// if protocol omitted
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    // Require a valid hostname with at least one dot (or localhost for local dev override)
    if (!host || (!host.includes('.') && host !== 'localhost')) {
      return null;
    }
    // Never accept builder/preview URLs as a saved custom clinic domain
    if (isBuilderPreviewHost(host)) {
      return null;
    }
    // Always upgrade non-localhost http to https
    const protocol = host === 'localhost' ? parsed.protocol : 'https:';
    const portSuffix = parsed.port ? `:${parsed.port}` : '';
    return `${protocol}//${host}${portSuffix}`;
  } catch {
    return null;
  }
}

export function isBuilderPreviewHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h.startsWith('ais-dev-') ||
    h.startsWith('ais-pre-') ||
    h.endsWith('.run.app') && (h.includes('ais-dev') || h.includes('ais-pre'))
  );
}

/**
 * Resolves the canonical public origin for QR capture links so builder preview domains
 * (ais-dev / ais-pre) are never exposed to clinicians or patients.
 */
export function resolvePublicClinicOrigin(params?: {
  configuredDomain?: string | null;
  currentOrigin?: string | null;
}): string {
  const configured = normalizeCustomClinicDomain(params?.configuredDomain);
  if (configured) return configured;

  if (params?.currentOrigin) {
    try {
      const parsed = new URL(params.currentOrigin);
      const host = parsed.hostname.toLowerCase();
      if (
        host &&
        host !== 'localhost' &&
        host !== '127.0.0.1' &&
        !isBuilderPreviewHost(host)
      ) {
        return parsed.origin;
      }
    } catch {
      // Fall through to default custom clinic domain
    }
  }

  return DEFAULT_CUSTOM_CLINIC_DOMAIN;
}

/**
 * Builds the fast-path Phone QR Capture URL encoding both the one-time token and target slot
 * so the mobile camera screen can render its Capture button immediately (<300ms) without
 * blocking on a Firestore round-trip.
 */
export function buildPhoneCaptureQrUrl(params: {
  tokenId: string;
  slot: string;
  configuredDomain?: string | null;
  currentOrigin?: string | null;
}): string {
  const origin = resolvePublicClinicOrigin({
    configuredDomain: params.configuredDomain,
    currentOrigin: params.currentOrigin,
  });
  const search = new URLSearchParams();
  search.set('capture', params.tokenId);
  search.set('s', params.slot);
  return `${origin}/?${search.toString()}`;
}

/**
 * Detects which Ceph PDF/HTML export preset matches the currently checked sections.
 */
export function detectCephExportPreset(
  options: Omit<CephReportExportOptions, 'selectedScenarioIds'>
): CephExportPresetId {
  const matchesAll = (
    target: Readonly<Omit<CephReportExportOptions, 'selectedScenarioIds'>>
  ): boolean =>
    CEPH_EXPORT_SECTION_ITEMS.every((item) => Boolean(options[item.key]) === Boolean(target[item.key]));

  if (matchesAll(DEFAULT_CEPH_REPORT_EXPORT_OPTIONS)) return 'full_clinical';
  if (matchesAll(PATIENT_BRIEF_CEPH_EXPORT_OPTIONS)) return 'patient_brief';
  return 'custom';
}

/**
 * Resolves the best "After / Proposed Outcome" plate for the 1-Page Patient Handout.
 * Never accidentally prefers a T0 Baseline plate when an active simulated After plate
 * or non-baseline treatment plan plate exists.
 */
export function resolvePatientHandoutAfterPlate(params: {
  simAfterDataUrl?: string | null;
  scenarioSimPlates?: CephScenarioSimPlate[];
  tracedCephDataUrl?: string | null;
}): string | null {
  if (params.simAfterDataUrl) {
    return params.simAfterDataUrl;
  }
  const plates = params.scenarioSimPlates || [];
  const preferredPlan = plates.find((p) => p.kind === 'plan' && p.simDataUrl);
  if (preferredPlan) return preferredPlan.simDataUrl;
  const preferredVisit = plates.find((p) => p.kind === 'visit' && p.simDataUrl);
  if (preferredVisit) return preferredVisit.simDataUrl;
  const anyOther = plates.find((p) => Boolean(p.simDataUrl));
  if (anyOther) return anyOther.simDataUrl;
  return params.tracedCephDataUrl || null;
}

export interface PatientHandoutOptionSummary {
  id: string;
  name: string;
  summary: string;
  isRecommended: boolean;
}

/**
 * Selects up to 2 treatment options for the 1-Page Patient Handout comparison cards.
 * Excludes Baseline (T0) so patients see actual treatment plans ("Option A" vs "Option B")
 * rather than mistakenly comparing Baseline as a treatment option.
 */
export function selectPatientHandoutOptions(
  scenarios: ReadonlyArray<{
    id: string;
    name: string;
    kind: 'baseline' | 'visit' | 'plan';
    note?: string;
  }>
): PatientHandoutOptionSummary[] {
  const plans = scenarios.filter((s) => s.kind === 'plan');
  const visits = scenarios.filter((s) => s.kind === 'visit');
  const candidates = plans.length > 0 ? plans : visits;
  return candidates.slice(0, 2).map((sc, idx) => ({
    id: sc.id,
    name: sc.name,
    summary:
      sc.note?.trim() ||
      (idx === 0
        ? 'Primary treatment visualization discussed during consultation.'
        : 'Alternative treatment option compared side-by-side.'),
    isRecommended: idx === 0,
  }));
}

/**
 * Cached helper that loads `/favicon.ico` once and converts it into a self-contained
 * base64 data URI so exported HTML & 1-Page Patient Summaries never leak any live domain
 * URL and display the clinic logo reliably offline.
 */
let cachedFaviconDataUrlPromise: Promise<string | null> | null = null;

export function loadEmbeddedClinicLogoDataUrl(): Promise<string | null> {
  if (cachedFaviconDataUrlPromise) return cachedFaviconDataUrlPromise;
  cachedFaviconDataUrlPromise = (async () => {
    try {
      const resp = await fetch('/favicon.ico');
      if (!resp.ok) return null;
      const blob = await resp.blob();
      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () =>
          resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  })();
  return cachedFaviconDataUrlPromise;
}
