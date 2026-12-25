import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  FileDown,
  Printer,
  Copy,
  Check,
  FileJson,
  Upload,
  AlertTriangle,
  FileText,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  EyeOff,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  CEPH_SECTIONS,
  PHOTO_SECTION,
  NORM_PACKS,
  CephWorkspaceState,
  NormPackId,
  EvaluatedMeasurement,
  computeCephMeasurements,
  computePhotoMeasurements,
  evaluateMeasurement,
  generateClinicalSummary,
} from '../utils/cephMath';
import {
  CephPatientMeta,
  CephReportExportOptions,
  CephReportVisualPlates,
  CephScenarioExportEntry,
  DEFAULT_CEPH_REPORT_EXPORT_OPTIONS,
  buildPlainTextClinicalSummary,
  buildPrintableReportBodyHtml,
  buildStandaloneHtmlReport,
  describeVtoMovements,
  serializeCephCaseJson,
  parseCephCaseJson,
} from '../utils/cephReportExporter';
import { computeCephVto } from '../utils/cephVto';
import { derivePlainLanguageGoalCards } from '../utils/chairsideShowUtils';
import {
  MANDATORY_SIMULATION_DISCLAIMER,
  buildPatientTakeHomeSummaryHtml,
  resolveExportFilenamePrefix,
} from '../utils/exportCompliance';
import {
  CEPH_EXPORT_SECTION_ITEMS,
  PATIENT_BRIEF_CEPH_EXPORT_OPTIONS,
  detectCephExportPreset,
  loadEmbeddedClinicLogoDataUrl,
  resolvePatientHandoutAfterPlate,
  selectPatientHandoutOptions,
} from '../utils/publicDomainUtils';
import {
  printStandaloneHtmlDocument,
  triggerBlobDownload,
} from '../utils/printExportUtils';

export interface CephReportModalProps {
  open: boolean;
  onClose: () => void;
  state: CephWorkspaceState;
  onUpdateState: (next: CephWorkspaceState, recordHistory?: boolean) => void;
  patientMeta: CephPatientMeta;
  onUpdatePatientMeta: (next: CephPatientMeta) => void;
  getTracedSnapshotDataUrl: () => string | null;
  getReportVisualPlates?: (opts: CephReportExportOptions) => CephReportVisualPlates;
  savedScenarios?: CephScenarioExportEntry[];
  onNotify: (msg: string) => void;
}

type ReportTab = 'quick' | 'ceph' | 'arnett' | 'photo' | 'vto';

const QUICK_SUMMARY_KEYS = [
  'SNA',
  'SNB',
  'ANB',
  'Wits',
  'FMA',
  'SNGoGn',
  'Jarabak',
  'U1SN',
  'IMPA',
  'Interincisal',
  'ULE',
  'LLE',
  'Nasolabial',
];

function triggerFileDownload(content: string, filename: string, mime: string) {
  triggerBlobDownload(content, filename, mime);
}

function formatValueCell(ev: EvaluatedMeasurement): string {
  if (typeof ev.value !== 'number' || !Number.isFinite(ev.value)) {
    return ev.needsCalibration ? 'Calibrate' : '—';
  }
  const sign = ev.param.unit === 'mm' && ev.value > 0 ? '+' : '';
  return `${sign}${ev.value.toFixed(1)} ${ev.param.unit}`;
}

export const CephReportModal: React.FC<CephReportModalProps> = ({
  open,
  onClose,
  state,
  onUpdateState,
  patientMeta,
  onUpdatePatientMeta,
  getTracedSnapshotDataUrl,
  getReportVisualPlates,
  savedScenarios = [],
  onNotify,
}) => {
  const [reportMode, setReportMode] = useState<'clinical' | 'patient_summary'>('clinical');
  const [anonymizeExport, setAnonymizeExport] = useState<boolean>(false);
  const [includeLegalSignature, setIncludeLegalSignature] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<ReportTab>(
    state.depthMode === 'deep' ? 'ceph' : 'quick'
  );
  const [copied, setCopied] = useState<boolean>(false);
  const [printingPdf, setPrintingPdf] = useState<boolean>(false);
  const [customizeOpen, setCustomizeOpen] = useState<boolean>(true);
  const [exportOptions, setExportOptions] = useState<CephReportExportOptions>({
    ...DEFAULT_CEPH_REPORT_EXPORT_OPTIONS,
  });
  const [selectedScenarioIds, setSelectedScenarioIds] = useState<string[]>(() =>
    savedScenarios.map((s) => s.id)
  );
  const seenScenarioIdsRef = useRef<Set<string>>(
    new Set(savedScenarios.map((s) => s.id))
  );
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedScenarioIds((prev) => {
      const currentIds = new Set(savedScenarios.map((sc) => sc.id));
      const validPrev = prev.filter((id) => currentIds.has(id));
      const newlyAdded = savedScenarios
        .filter((sc) => !seenScenarioIdsRef.current.has(sc.id))
        .map((sc) => sc.id);
      seenScenarioIdsRef.current = currentIds;
      if (validPrev.length === 0 && newlyAdded.length === 0 && prev.length === 0) {
        return [];
      }
      const merged = Array.from(new Set([...validPrev, ...newlyAdded]));
      return merged.length > 0 ? merged : savedScenarios.map((sc) => sc.id);
    });
  }, [open, savedScenarios]);

  const ceph = useMemo(
    () =>
      open
        ? computeCephMeasurements(state.landmarks, state.calibrationMm)
        : { values: {}, facing: 1 as const, calibrated: false, mmPerPx: null },
    [open, state.landmarks, state.calibrationMm]
  );

  const photo = useMemo(
    () =>
      open
        ? computePhotoMeasurements(
            state.landmarks,
            state.photoLandmarks,
            state.calibrationMm,
            {
              photoCalibrationMm: state.photoCalibrationMm,
              photoTransform: state.photoTransform,
            }
          )
        : {
            values: {},
            calibrated: false,
            mmPerPx: null,
            scaleSource: 'none' as const,
          },
    [
      open,
      state.landmarks,
      state.photoLandmarks,
      state.calibrationMm,
      state.photoCalibrationMm,
      state.photoTransform,
    ]
  );

  const vtoResult = useMemo(
    () =>
      open
        ? computeCephVto(
            state.landmarks,
            state.calibrationMm,
            state.vto,
            state.normPack
          )
        : null,
    [open, state.landmarks, state.calibrationMm, state.vto, state.normPack]
  );

  const summaryLines = useMemo(
    () =>
      open
        ? generateClinicalSummary(
            ceph.values,
            photo.values,
            state.normPack,
            ceph.calibrated
          )
        : [],
    [open, ceph.values, photo.values, state.normPack, ceph.calibrated]
  );

  const evaluatedBySection = useMemo(() => {
    if (!open) return [];
    return CEPH_SECTIONS.map((sec) => ({
      section: sec,
      rows: sec.rows.map((row) =>
        evaluateMeasurement(row, ceph.values[row.key], state.normPack, ceph.calibrated)
      ),
    }));
  }, [open, ceph.values, ceph.calibrated, state.normPack]);

  const photoRows = useMemo(() => {
    if (!open) return [];
    return PHOTO_SECTION.rows.map((row) =>
      evaluateMeasurement(row, photo.values[row.key], state.normPack, photo.calibrated)
    );
  }, [open, photo.values, photo.calibrated, state.normPack]);

  const quickRows = useMemo(() => {
    if (!open) return [];
    const allEvaluated = evaluatedBySection.flatMap((s) => s.rows);
    return QUICK_SUMMARY_KEYS.map((key) =>
      allEvaluated.find((ev) => ev.param.key === key)
    ).filter((ev): ev is EvaluatedMeasurement => Boolean(ev));
  }, [open, evaluatedBySection]);

  if (!open || !vtoResult) return null;

  const mergedExportOptions: CephReportExportOptions = {
    ...exportOptions,
    selectedScenarioIds:
      savedScenarios.length > 0 ? selectedScenarioIds : undefined,
  };

  const selectedSectionItems = CEPH_EXPORT_SECTION_ITEMS.filter(
    (item) => exportOptions[item.key]
  );
  const activeExportPreset = detectCephExportPreset(exportOptions);
  const hasAnySelectedExportSection = selectedSectionItems.length > 0;

  const collectVisualPlates = (
    opts: CephReportExportOptions
  ): CephReportVisualPlates => {
    if (getReportVisualPlates) {
      return getReportVisualPlates(opts);
    }
    return {
      tracedCephDataUrl: opts.includeTracedCeph
        ? getTracedSnapshotDataUrl()
        : null,
    };
  };

  const handleToggleOption = (key: keyof Omit<CephReportExportOptions, 'selectedScenarioIds'>) => {
    setExportOptions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleToggleScenarioId = (id: string) => {
    setSelectedScenarioIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const loadFaviconLogoDataUrl = async (): Promise<string | null> => {
    const raw = await loadEmbeddedClinicLogoDataUrl();
    if (!raw || !raw.includes(';base64,')) return null;
    if (/^data:image\/(png|jpeg|jpg|webp|x-icon|vnd\.microsoft\.icon);base64,/.test(raw)) {
      return raw;
    }
    return raw.replace(/^data:[^;]+;base64,/, 'data:image/png;base64,');
  };

  const effectiveExportMeta: CephPatientMeta = anonymizeExport
    ? {
        ...patientMeta,
        patientName: `Case ${patientMeta.recordId || 'De-Identified'}`,
        age: '',
        sex: '',
      }
    : patientMeta;

  const effectiveSafeSlug = resolveExportFilenamePrefix({
    patientName: patientMeta.patientName,
    caseNumber: patientMeta.recordId,
    anonymize: anonymizeExport,
  });

  const patientGoalCards = derivePlainLanguageGoalCards({
    studioMode: 'ceph',
    cephUpperIncisorMm: state.vto?.u1ApMm ?? 0,
    cephLowerIncisorMm: state.vto?.l1ApMm ?? 0,
    cephChinMm: (state.vto?.genioApMm ?? 0) + (state.vto?.bssoApMm ?? 0),
  });

  const signatureBlockHtml = includeLegalSignature
    ? `<section style="margin-top:18px;padding:12px 14px;border:1px solid #fde68a;background:#fffbeb;border-radius:10px;font-size:11px;color:#92400e;page-break-inside:avoid;">
        <div><strong>Simulation Disclaimer:</strong> ${MANDATORY_SIMULATION_DISCLAIMER}</div>
        <div style="display:grid;grid-template-columns:1.4fr 1fr 0.6fr;gap:14px;margin-top:14px;color:#475569;">
          <div><div style="border-bottom:1px solid #94a3b8;height:20px;margin-bottom:4px;"></div>Patient / Guardian Acknowledgment</div>
          <div><div style="border-bottom:1px solid #94a3b8;height:20px;margin-bottom:4px;"></div>Clinician Signature</div>
          <div><div style="border-bottom:1px solid #94a3b8;height:20px;margin-bottom:4px;"></div>Date</div>
        </div>
      </section>`
    : '';

  const patientHandoutOptions = selectPatientHandoutOptions(savedScenarios);

  const buildOnePagePatientHandout = async (): Promise<string> => {
    const plates = collectVisualPlates({
      includeSummary: false,
      includeTracedCeph: true,
      includeSimBeforeAfter: true,
      includeVtoSuperimposition: false,
      includeCompositeCeph: false,
      includeArnettTvl: false,
      includePhotographic: false,
      includeVtoMetrics: false,
      includeClinicianNotes: false,
      selectedScenarioIds: [],
    });
    const logoDataUrl = await loadFaviconLogoDataUrl();
    const resolvedAfterPlate = resolvePatientHandoutAfterPlate({
      simAfterDataUrl: plates.simAfterDataUrl,
      scenarioSimPlates: plates.scenarioSimPlates,
      tracedCephDataUrl: plates.tracedCephDataUrl,
    });
    return buildPatientTakeHomeSummaryHtml({
      clinicName: 'inKD Orthodontic Studio',
      doctorName: patientMeta.clinicianName || 'Treating Orthodontist',
      patientName: patientMeta.patientName,
      caseNumber: patientMeta.recordId,
      anonymize: anonymizeExport,
      includeDisclaimer: includeLegalSignature,
      includeSignatureBlock: includeLegalSignature,
      logoHref: logoDataUrl || '',
      beforeImageDataUrl: plates.simBeforeDataUrl || null,
      afterImageDataUrl: resolvedAfterPlate,
      goals: patientGoalCards,
      optionsComparison:
        patientHandoutOptions.length > 0
          ? patientHandoutOptions.map((opt) => ({
              name: opt.name,
              summary: opt.summary,
              isRecommended: opt.isRecommended,
            }))
          : undefined,
    });
  };

  const handleExportHtml = async () => {
    try {
      if (reportMode === 'patient_summary') {
        const handoutHtml = await buildOnePagePatientHandout();
        triggerFileDownload(
          handoutHtml,
          `inKD_Patient_Summary_${effectiveSafeSlug}.html`,
          'text/html;charset=utf-8'
        );
        onNotify('1-Page Patient Take-Home Summary downloaded');
        return;
      }
      if (!hasAnySelectedExportSection) {
        onNotify('Select at least one section to export');
        return;
      }
      const visualPlates = collectVisualPlates(mergedExportOptions);
      const logoDataUrl = await loadFaviconLogoDataUrl();
      let html = buildStandaloneHtmlReport({
        state,
        meta: effectiveExportMeta,
        visualPlates,
        options: mergedExportOptions,
        scenarios: savedScenarios,
        logoDataUrl,
      });
      if (signatureBlockHtml) {
        html = html.replace('</body>', `${signatureBlockHtml}</body>`);
      }
      triggerFileDownload(
        html,
        `inKD_Ceph_Report_${effectiveSafeSlug}.html`,
        'text/html;charset=utf-8'
      );
      onNotify('Responsive tabbed HTML report downloaded');
    } catch {
      onNotify('Could not generate report file — please try again');
    }
  };

  const handlePrintPdf = async () => {
    if (reportMode === 'clinical' && !hasAnySelectedExportSection) {
      onNotify('Select at least one section to print');
      return;
    }
    if (printingPdf) return;
    setPrintingPdf(true);
    try {
      let fullHtml = '';
      let iosSheetBodyHtml: string | undefined;
      let fallbackFilename = `inKD_Ceph_Report_${effectiveSafeSlug}.html`;

      if (reportMode === 'patient_summary') {
        fullHtml = await buildOnePagePatientHandout();
        fallbackFilename = `inKD_Patient_Summary_${effectiveSafeSlug}.html`;
      } else {
        const visualPlates = collectVisualPlates(mergedExportOptions);
        const logoDataUrl = await loadFaviconLogoDataUrl();
        fullHtml = buildStandaloneHtmlReport({
          state,
          meta: effectiveExportMeta,
          visualPlates,
          options: mergedExportOptions,
          scenarios: savedScenarios,
          logoDataUrl,
        });
        if (signatureBlockHtml) {
          fullHtml = fullHtml.replace('</body>', `${signatureBlockHtml}</body>`);
        }
        iosSheetBodyHtml =
          buildPrintableReportBodyHtml({
            state,
            meta: effectiveExportMeta,
            visualPlates,
            options: mergedExportOptions,
            scenarios: savedScenarios,
            logoDataUrl,
          }) + signatureBlockHtml;
      }

      const result = await printStandaloneHtmlDocument({
        html: fullHtml,
        fallbackFilename,
        iosSheetBodyHtml,
      });

      if (result.status === 'fallback_downloaded' && result.message) {
        onNotify(result.message);
      }
    } catch {
      onNotify('Could not prepare print layout — try Download HTML Report');
    } finally {
      setPrintingPdf(false);
    }
  };

  const handleCopySummary = async () => {
    const txt = buildPlainTextClinicalSummary(state, effectiveExportMeta);
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      onNotify('Clinical summary copied to clipboard');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        onNotify('Clinical summary copied to clipboard');
        window.setTimeout(() => setCopied(false), 2000);
      } catch {
        onNotify('Unable to access clipboard in this browser');
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  const handleSaveJson = () => {
    const raw = serializeCephCaseJson(state, effectiveExportMeta);
    triggerFileDownload(
      raw,
      `inKD_Ceph_${effectiveSafeSlug}.inkd.json`,
      'application/json;charset=utf-8'
    );
    onNotify('Portable .inkd.json tracing package saved');
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseCephCaseJson(text);
      if (!parsed) {
        onNotify('Invalid .inkd.json file — no landmarks restored');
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
      onNotify('Imported tracing landmarks & clinical parameters');
    };
    reader.readAsText(file);
  };

  const renderStatusBadge = (ev: EvaluatedMeasurement) => {
    if (ev.status === 'high') {
      return (
        <span className="font-mono text-[11.5px] font-semibold text-rose-700 dark:text-rose-300">
          HIGH · <span className="font-sans font-normal text-rose-700/90 dark:text-rose-200/90">{ev.interpretation}</span>
        </span>
      );
    }
    if (ev.status === 'low') {
      return (
        <span className="font-mono text-[11.5px] font-semibold text-sky-700 dark:text-sky-300">
          LOW · <span className="font-sans font-normal text-sky-700/90 dark:text-sky-200/90">{ev.interpretation}</span>
        </span>
      );
    }
    if (ev.status === 'borderline_high' || ev.status === 'borderline_low') {
      const detail =
        ev.status === 'borderline_low' ? ev.param.lowLabel : ev.param.highLabel;
      return (
        <span className="font-mono text-[11.5px] font-semibold text-amber-700 dark:text-amber-300">
          BORDERLINE · <span className="font-sans font-normal text-amber-800/90 dark:text-amber-200/90">{detail}</span>
        </span>
      );
    }
    if (ev.status === 'normal') {
      return (
        <span className="font-mono text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300">
          NORMAL · <span className="font-sans font-normal text-slate-600 dark:text-slate-300">{ev.interpretation}</span>
        </span>
      );
    }
    return <span className="text-[11.5px] text-slate-500 dark:text-slate-400">{ev.interpretation}</span>;
  };

  const renderTable = (title: string, rows: EvaluatedMeasurement[]) => (
    <div key={title} className="space-y-2">
      <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 tracking-wide uppercase border-b border-slate-200 dark:border-white/[0.1] pb-1.5">
        {title}
      </h3>
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-950/60 shadow-xs">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] text-[11.5px] text-slate-600 dark:text-slate-400">
              <th className="py-2.5 px-3 font-semibold">Parameter</th>
              <th className="py-2.5 px-2.5 font-semibold hidden sm:table-cell">Source</th>
              <th className="py-2.5 px-2.5 font-semibold text-right">Measured</th>
              <th className="py-2.5 px-2.5 font-semibold text-right">Norm</th>
              <th className="py-2.5 px-3 font-semibold">Clinical Reading</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {rows.map((ev) => (
              <tr key={ev.param.key} className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors">
                <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                  {ev.param.label}
                  {ev.adjusted && (
                    <span className="ml-1.5 text-[10px] font-mono text-sky-700 dark:text-sky-300">
                      ADJ
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-2.5 text-slate-500 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                  {ev.param.source}
                </td>
                <td
                  className={`py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                    ev.status === 'high'
                      ? 'text-rose-700 dark:text-rose-300'
                      : ev.status === 'low'
                      ? 'text-sky-700 dark:text-sky-300'
                      : ev.status === 'borderline_high' || ev.status === 'borderline_low'
                      ? 'text-amber-700 dark:text-amber-300'
                      : ev.status === 'normal'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {formatValueCell(ev)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  {ev.normTxt} {ev.param.unit}
                </td>
                <td className="py-2.5 px-3">{renderStatusBadge(ev)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const cephOnlySections = evaluatedBySection.filter(
    (s) => s.section.id !== 'arnett_tvl'
  );
  const arnettSection = evaluatedBySection.find(
    (s) => s.section.id === 'arnett_tvl'
  );

  return (
    <div
      data-testid="ceph-report-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Cephalometric and Photographic Clinical Report"
      className="fixed inset-0 z-50 bg-slate-900/55 dark:bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[92dvh] rounded-2xl border border-slate-200 dark:border-white/[0.14] bg-[#f8fafc] dark:bg-[#090f1d] text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.1] flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-950/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-sky-100 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-400/30 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                Cephalometric &amp; Photographic Report
              </h2>
              <div className="text-[11.5px] text-slate-600 dark:text-slate-400 font-mono tabular-nums truncate">
                {NORM_PACKS[state.normPack].label} ·{' '}
                {ceph.calibrated && state.calibrationMm
                  ? `Calibrated (${state.calibrationMm} mm)`
                  : 'Uncalibrated (angular & % only)'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Report audience format"
              className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/[0.1]"
            >
              <button
                type="button"
                data-testid="report-mode-clinical-btn"
                onClick={() => setReportMode('clinical')}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  reportMode === 'clinical'
                    ? 'bg-white dark:bg-sky-400/20 text-sky-700 dark:text-sky-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Doctor Report
              </button>
              <button
                type="button"
                data-testid="report-mode-patient-btn"
                onClick={() => setReportMode('patient_summary')}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                  reportMode === 'patient_summary'
                    ? 'bg-white dark:bg-emerald-400/20 text-emerald-700 dark:text-emerald-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>1-Page Patient Handout</span>
              </button>
            </div>
            <button
              type="button"
              data-testid="ceph-report-close-btn"
              onClick={onClose}
              aria-label="Close Clinical Report"
              className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.12] text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/[0.14] flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Export Action Ribbon */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              data-testid="ceph-export-html-btn"
              onClick={handleExportHtml}
              className="min-h-[36px] px-3 rounded-xl text-xs font-semibold bg-sky-600 dark:bg-gradient-to-b dark:from-sky-300 dark:to-sky-400 text-white dark:text-slate-950 border border-sky-700 dark:border-sky-200 hover:bg-sky-700 dark:hover:brightness-105 flex items-center gap-1.5 whitespace-nowrap transition-all active:scale-[0.98]"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>
                {reportMode === 'patient_summary'
                  ? 'Download 1-Page Handout'
                  : 'Export HTML Report'}
              </span>
            </button>

            <button
              type="button"
              data-testid="ceph-print-pdf-btn"
              onClick={() => void handlePrintPdf()}
              disabled={printingPdf}
              className="min-h-[36px] px-3 rounded-xl text-xs font-semibold bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.14] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.12] disabled:opacity-60 flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{printingPdf ? 'Preparing PDF…' : 'Print / Save PDF'}</span>
            </button>

            {reportMode === 'clinical' && (
              <button
                type="button"
                data-testid="ceph-export-customize-toggle"
                onClick={() => setCustomizeOpen((v) => !v)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  customizeOpen
                    ? 'bg-sky-100 dark:bg-sky-500/20 border-sky-400 dark:border-sky-400/45 text-sky-800 dark:text-sky-200'
                    : 'bg-white dark:bg-white/[0.05] border-slate-300 dark:border-white/[0.12] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.12]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>What to Export</span>
                {customizeOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            <label className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold bg-white dark:bg-white/[0.05] border border-slate-300 dark:border-white/[0.12] text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="report-anonymize-toggle"
                checked={anonymizeExport}
                onChange={(e) => setAnonymizeExport(e.target.checked)}
                className="w-3.5 h-3.5 accent-sky-600"
              />
              <EyeOff className="w-3.5 h-3.5 text-slate-500" />
              <span>Case-ID Only</span>
            </label>

            <label className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold bg-white dark:bg-white/[0.05] border border-slate-300 dark:border-white/[0.12] text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="report-legal-signature-toggle"
                checked={includeLegalSignature}
                onChange={(e) => setIncludeLegalSignature(e.target.checked)}
                className="w-3.5 h-3.5 accent-emerald-600"
              />
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Disclaimer &amp; Signature</span>
            </label>

            <button
              type="button"
              data-testid="ceph-copy-summary-btn"
              onClick={handleCopySummary}
              className="min-h-[36px] px-3 rounded-xl text-xs font-semibold bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.14] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.12] flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? 'Copied' : 'Copy Summary'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="ceph-save-json-btn"
              onClick={handleSaveJson}
              className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold bg-white dark:bg-white/[0.05] border border-slate-300 dark:border-white/[0.12] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.12] flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <FileJson className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
              <span>Save .inkd.json</span>
            </button>

            <button
              type="button"
              data-testid="ceph-import-json-btn"
              onClick={() => importInputRef.current?.click()}
              className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold bg-white dark:bg-white/[0.05] border border-slate-300 dark:border-white/[0.12] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.12] flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
              <span>Import</span>
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,.inkd.json,application/json"
              onChange={handleImportJsonFile}
              className="hidden"
            />
          </div>
        </div>

        {/* Always-Visible Layman Summary Bar: Shows Exactly What Will Be Exported */}
        {reportMode === 'clinical' && (
          <div
            data-testid="ceph-export-summary-bar"
            className="px-4 py-2 border-b border-slate-200 dark:border-white/[0.08] bg-sky-50/70 dark:bg-sky-950/25 flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-800 dark:text-sky-200 whitespace-nowrap">
                Will Export ({selectedSectionItems.length}/{CEPH_EXPORT_SECTION_ITEMS.length}):
              </span>
              <span
                data-testid="ceph-export-active-preset-badge"
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold whitespace-nowrap ${
                  activeExportPreset === 'full_clinical'
                    ? 'bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950'
                    : activeExportPreset === 'patient_brief'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950'
                    : 'bg-violet-600 text-white dark:bg-violet-400 dark:text-slate-950'
                }`}
              >
                {activeExportPreset === 'full_clinical'
                  ? 'Full Clinical'
                  : activeExportPreset === 'patient_brief'
                  ? 'Patient Visual Brief'
                  : 'Custom Selection'}
              </span>
              {selectedSectionItems.length === 0 ? (
                <span className="text-[11.5px] font-semibold text-amber-700 dark:text-amber-300">
                  Nothing checked — pick at least one section below
                </span>
              ) : (
                selectedSectionItems.map((item) => (
                  <span
                    key={item.key}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900/80 border border-sky-200/90 dark:border-sky-400/30 text-[11px] font-medium text-slate-800 dark:text-slate-200"
                  >
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{item.shortLabel}</span>
                  </span>
                ))
              )}
              {savedScenarios.length > 1 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-100/80 dark:bg-cyan-500/20 border border-cyan-300 dark:border-cyan-400/40 text-[11px] font-semibold text-cyan-900 dark:text-cyan-100">
                  {selectedScenarioIds.length} of {savedScenarios.length} scenarios
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCustomizeOpen((v) => !v)}
              className="text-[11.5px] font-semibold text-sky-700 dark:text-sky-300 hover:underline whitespace-nowrap shrink-0"
            >
              {customizeOpen ? 'Hide options' : 'Change sections'}
            </button>
          </div>
        )}

        {/* Scrollable Clinical Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {reportMode === 'patient_summary' ? (
            <div
              data-testid="patient-take-home-preview"
              className="max-w-3xl mx-auto p-5 rounded-2xl bg-white dark:bg-slate-950/90 border border-emerald-200 dark:border-emerald-400/30 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-white/[0.1] pb-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/favicon.ico"
                    alt="inKD"
                    className="w-9 h-9 rounded-lg object-contain"
                  />
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      Your Personalized Smile &amp; Profile Preview
                    </div>
                    <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
                      1-Page Patient Take-Home Summary · {effectiveExportMeta.patientName || 'Patient Case'}
                    </div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                  Family-Friendly 1-Page Print
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {patientGoalCards.map((g) => (
                  <div
                    key={g.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-white/[0.08]"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {g.title}
                    </div>
                    <p className="text-[11.5px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {g.subtitle}
                    </p>
                  </div>
                ))}
              </div>

              {patientHandoutOptions.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {patientHandoutOptions.map((opt, idx) => (
                    <div
                      key={opt.id}
                      className={`p-3 rounded-xl border ${
                        idx === 0
                          ? 'bg-sky-50/70 dark:bg-sky-500/10 border-sky-300 dark:border-sky-400/40'
                          : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-white/[0.08]'
                      }`}
                    >
                      <div className="text-[10.5px] font-bold uppercase text-sky-700 dark:text-sky-300">
                        Option {idx === 0 ? 'A · Selected Plan' : 'B · Alternative'}
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                        {opt.name}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        {opt.summary}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11.5px]">
                <div className="p-2.5 rounded-lg border-l-2 border-emerald-500 bg-slate-50 dark:bg-slate-900/60">
                  <div className="font-bold">Phase 1 · Alignment</div>
                  <div className="text-emerald-700 dark:text-emerald-300 text-[11px]">Months 1–6</div>
                </div>
                <div className="p-2.5 rounded-lg border-l-2 border-sky-500 bg-slate-50 dark:bg-slate-900/60">
                  <div className="font-bold">Phase 2 · Bite &amp; Profile</div>
                  <div className="text-sky-700 dark:text-sky-300 text-[11px]">Months 7–14</div>
                </div>
                <div className="p-2.5 rounded-lg border-l-2 border-amber-500 bg-slate-50 dark:bg-slate-900/60">
                  <div className="font-bold">Phase 3 · Retention</div>
                  <div className="text-amber-700 dark:text-amber-300 text-[11px]">Final + Retainers</div>
                </div>
              </div>

              {includeLegalSignature && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/30 text-[11.5px] text-amber-900 dark:text-amber-200 space-y-2">
                  <div>
                    <strong>Simulation Notice:</strong> {MANDATORY_SIMULATION_DISCLAIMER}
                  </div>
                  <div className="text-[11px] opacity-85">
                    Includes printable Patient / Parent Acknowledgment &amp; Clinician Signature lines on the downloaded/printed 1-page PDF.
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
          {/* Granular HTML & Print PDF Export Customizer */}
          {customizeOpen && (
            <div
              data-testid="ceph-export-options-panel"
              className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-400/25 bg-white dark:bg-slate-950/75 shadow-xs space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-sky-800 dark:text-sky-200">
                    Customize HTML &amp; Print PDF Export
                  </div>
                  <div className="text-[11.5px] text-slate-600 dark:text-slate-400">
                    HTML downloads with responsive section tabs (Mobile · Tablet · Laptop). Print/PDF expands all checked sections cleanly on A4.
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    data-testid="ceph-preset-full-btn"
                    aria-pressed={activeExportPreset === 'full_clinical'}
                    onClick={() => {
                      setExportOptions({ ...DEFAULT_CEPH_REPORT_EXPORT_OPTIONS });
                      setSelectedScenarioIds(savedScenarios.map((s) => s.id));
                    }}
                    className={`h-8 px-3 rounded-lg text-[11.5px] font-bold border inline-flex items-center gap-1.5 transition-all ${
                      activeExportPreset === 'full_clinical'
                        ? 'bg-sky-600 text-white border-sky-700 shadow-sm dark:bg-sky-400 dark:text-slate-950 dark:border-sky-200'
                        : 'bg-white dark:bg-white/[0.05] border-slate-300 dark:border-white/[0.14] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.12]'
                    }`}
                  >
                    {activeExportPreset === 'full_clinical' && (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>Full Clinical</span>
                  </button>
                  <button
                    type="button"
                    data-testid="ceph-preset-brief-btn"
                    aria-pressed={activeExportPreset === 'patient_brief'}
                    onClick={() =>
                      setExportOptions({ ...PATIENT_BRIEF_CEPH_EXPORT_OPTIONS })
                    }
                    className={`h-8 px-3 rounded-lg text-[11.5px] font-bold border inline-flex items-center gap-1.5 transition-all ${
                      activeExportPreset === 'patient_brief'
                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm dark:bg-emerald-400 dark:text-slate-950 dark:border-emerald-200'
                        : 'bg-white dark:bg-white/[0.05] border-slate-300 dark:border-white/[0.14] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.12]'
                    }`}
                  >
                    {activeExportPreset === 'patient_brief' && (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>Patient Visual Brief</span>
                  </button>
                  {activeExportPreset === 'custom' && (
                    <span
                      data-testid="ceph-preset-custom-pill"
                      className="h-8 px-2.5 rounded-lg text-[11px] font-bold border border-violet-300 dark:border-violet-400/45 bg-violet-100 dark:bg-violet-500/20 text-violet-800 dark:text-violet-200 inline-flex items-center"
                    >
                      Custom ({selectedSectionItems.length})
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5">
                {CEPH_EXPORT_SECTION_ITEMS.map((item) => {
                  const checked = exportOptions[item.key];
                  return (
                    <label
                      key={item.key}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-[11.5px] font-medium cursor-pointer transition-colors select-none ${
                        checked
                          ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-400 dark:border-sky-400/45 text-slate-900 dark:text-slate-100 shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleOption(item.key)}
                        data-testid={`export-opt-${item.key}`}
                        className="accent-sky-600 dark:accent-sky-400 w-3.5 h-3.5 shrink-0"
                      />
                      <span className="truncate">{item.label}</span>
                    </label>
                  );
                })}
              </div>

              {savedScenarios.length > 1 && (
                <div
                  data-testid="ceph-export-scenario-list"
                  className="pt-2 border-t border-slate-200 dark:border-white/[0.08] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-cyan-800 dark:text-cyan-200">
                      Saved Visits &amp; Scenarios to Compare ({selectedScenarioIds.length}/{savedScenarios.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedScenarioIds(
                          selectedScenarioIds.length === savedScenarios.length
                            ? [savedScenarios[0].id]
                            : savedScenarios.map((s) => s.id)
                        )
                      }
                      className="text-[11.5px] text-sky-700 dark:text-sky-300 hover:underline font-medium"
                    >
                      {selectedScenarioIds.length === savedScenarios.length
                        ? 'Keep First Only'
                        : 'Select All Scenarios'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {savedScenarios.map((sc) => {
                      const active = selectedScenarioIds.includes(sc.id);
                      return (
                        <label
                          key={sc.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] cursor-pointer transition-colors select-none ${
                            active
                              ? 'bg-cyan-50 dark:bg-cyan-500/15 border-cyan-300 dark:border-cyan-400/45 text-cyan-900 dark:text-cyan-100'
                              : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => handleToggleScenarioId(sc.id)}
                            className="accent-cyan-600 dark:accent-cyan-400 w-3.5 h-3.5"
                          />
                          <span className="font-medium">{sc.name}</span>
                          {sc.visitDate && (
                            <span className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                              {sc.visitDate}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Patient Meta & Norm Pack Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 p-3.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-950/50 shadow-xs">
            <label className="space-y-1">
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400 block">Patient Name</span>
              <input
                type="text"
                value={patientMeta.patientName}
                onChange={(e) =>
                  onUpdatePatientMeta({ ...patientMeta, patientName: e.target.value })
                }
                placeholder="Clinical Case"
                className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400 block">Age</span>
              <input
                type="text"
                value={patientMeta.age}
                onChange={(e) =>
                  onUpdatePatientMeta({ ...patientMeta, age: e.target.value })
                }
                placeholder="e.g. 16y"
                className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400 block">Sex</span>
              <select
                value={patientMeta.sex}
                onChange={(e) =>
                  onUpdatePatientMeta({ ...patientMeta, sex: e.target.value })
                }
                className="w-full h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
              >
                <option value="">Unspecified</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400 block">Record ID</span>
              <input
                type="text"
                value={patientMeta.recordId}
                onChange={(e) =>
                  onUpdatePatientMeta({ ...patientMeta, recordId: e.target.value })
                }
                placeholder="Case #"
                className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
              />
            </label>
            <label className="space-y-1 col-span-2 sm:col-span-1">
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400 block">Population Norms</span>
              <select
                data-testid="ceph-report-norm-select"
                value={state.normPack}
                onChange={(e) =>
                  onUpdateState(
                    { ...state, normPack: e.target.value as NormPackId },
                    true
                  )
                }
                className="w-full h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
              >
                {(Object.keys(NORM_PACKS) as NormPackId[]).map((id) => (
                  <option key={id} value={id}>
                    {NORM_PACKS[id].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {!ceph.calibrated && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-300 dark:border-amber-400/35 bg-amber-50 dark:bg-amber-500/10 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
              <span>
                Radiograph is uncalibrated. Angular and proportional metrics are live,
                while linear millimetre measurements (Wits, U1–NA mm, E-Line, Arnett TVL)
                remain locked until Cal1–Cal2 calibration is set.
              </span>
            </div>
          )}

          {/* Automated Clinical Diagnostic Summary */}
          <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-400/25 bg-sky-50/70 dark:bg-sky-500/[0.08] space-y-1.5">
            <div className="text-xs font-semibold text-sky-900 dark:text-sky-200">
              Diagnostic Impression ({NORM_PACKS[state.normPack].label})
            </div>
            <ul className="space-y-1 text-xs text-slate-800 dark:text-slate-200 list-disc pl-4">
              {summaryLines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>

          {/* Report View Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'quick', label: 'Quick Screening (13)' },
                { id: 'ceph', label: 'Full Composite Ceph (57)' },
                { id: 'arnett', label: 'Arnett TVL (10)' },
                { id: 'photo', label: 'Photographic (20)' },
                {
                  id: 'vto',
                  label: vtoResult.active ? 'VTO Prediction (Active)' : 'VTO Prediction',
                },
              ] as Array<{ id: ReportTab; label: string }>
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`ceph-report-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950 border-sky-700 dark:border-sky-200'
                      : 'bg-white dark:bg-white/[0.04] border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.1]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Active Tab Table Content */}
          {activeTab === 'quick' &&
            renderTable('Chairside Core Screening Parameters', quickRows)}

          {activeTab === 'ceph' && (
            <div className="space-y-4">
              {cephOnlySections.map((s) => renderTable(s.section.title, s.rows))}
            </div>
          )}

          {activeTab === 'arnett' &&
            arnettSection &&
            renderTable(arnettSection.section.title, arnettSection.rows)}

          {activeTab === 'photo' &&
            renderTable(PHOTO_SECTION.title, photoRows)}

          {activeTab === 'vto' && (() => {
            const activeMovements = describeVtoMovements(state.vto);
            if (Math.abs(vtoResult.coupledLeFortAutorotDeg) >= 0.1) {
              activeMovements.push(
                `Coupled Mand Autorot ${vtoResult.coupledLeFortAutorotDeg > 0 ? '+' : '−'}${Math.abs(
                  vtoResult.coupledLeFortAutorotDeg
                ).toFixed(1)}° ${vtoResult.coupledLeFortAutorotDeg < 0 ? 'CCW' : 'CW'}`
              );
            }
            return (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.1] pb-1.5">
                  <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 tracking-wide uppercase">
                    Cephalometric Visual Treatment Objective (T1 &rarr; VTO T2)
                  </h3>
                  <span className="text-[11.5px] font-mono text-slate-600 dark:text-slate-400">
                    {vtoResult.active ? 'Biomechanical VTO Active' : 'No active VTO movements'}
                  </span>
                </div>
                {!vtoResult.active ? (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-950/60 text-xs text-slate-700 dark:text-slate-300">
                    Open the <strong className="text-sky-700 dark:text-sky-300">VTO</strong> floating bar inside Ceph &amp; Photo to choose a Teeth, Jaws, or Growth preset or dial custom movements. Predicted T1 &rarr; T2 values will appear here and in HTML / Print exports automatically.
                  </div>
                ) : (
                  <>
                    {activeMovements.length > 0 && (
                      <div
                        data-testid="ceph-report-vto-active-movements"
                        className="px-3 py-2 rounded-xl border border-sky-200 dark:border-sky-400/25 bg-white dark:bg-slate-950/75 flex flex-wrap items-center justify-between gap-2 text-[11.5px]"
                      >
                        <div className="text-slate-700 dark:text-slate-300">
                          <span className="text-slate-500 dark:text-slate-400 font-semibold mr-1.5">Active Movements:</span>
                          <span className="font-mono text-sky-800 dark:text-sky-200">{activeMovements.join(' · ')}</span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          <span className="text-emerald-700 dark:text-emerald-300 font-medium">Green</span> toward norm ·{' '}
                          <span className="text-slate-700 dark:text-slate-300 font-medium">Slate</span> within norm ·{' '}
                          <span className="text-amber-700 dark:text-amber-300 font-medium">Amber</span> away from norm
                        </div>
                      </div>
                    )}
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-950/60 shadow-xs">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] text-[11.5px] text-slate-600 dark:text-slate-400">
                            <th className="py-2.5 px-3 font-semibold">Parameter</th>
                            <th className="py-2.5 px-2.5 font-semibold text-right">T1 Baseline</th>
                            <th className="py-2.5 px-2.5 font-semibold text-right">VTO Predicted T2</th>
                            <th className="py-2.5 px-3 font-semibold text-right">&Delta; Change</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                          {vtoResult.comparisonRows.map((row) => {
                            const fmt = (v: number | null | undefined) =>
                              typeof v !== 'number' || !Number.isFinite(v)
                                ? row.unit === 'mm' && !vtoResult.calibrated
                                  ? 'Calibrate'
                                  : '—'
                                : `${row.unit === 'mm' && v > 0 ? '+' : ''}${v.toFixed(1)} ${row.unit}`;
                            const dTxt =
                              typeof row.delta !== 'number' || !Number.isFinite(row.delta)
                                ? '—'
                                : `${row.delta > 0 ? '+' : ''}${row.delta.toFixed(1)} ${row.unit}`;
                            const deltaCls =
                              row.delta === null || Math.abs(row.delta) < 0.05
                                ? 'text-slate-400 dark:text-slate-500'
                                : row.trajectory === 'improved'
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : row.trajectory === 'worsened'
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-slate-700 dark:text-slate-300';
                            return (
                              <tr key={row.key} className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors">
                                <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">{row.label}</td>
                                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                  {fmt(row.t1)}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-cyan-700 dark:text-cyan-300">
                                  {fmt(row.t2)}
                                </td>
                                <td
                                  className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${deltaCls}`}
                                >
                                  {dTxt}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {/* Clinician Notes */}
          <div className="space-y-1.5">
            <label
              htmlFor="ceph-report-notes"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
            >
              Clinician Notes (included in HTML, Print &amp; Text Exports)
            </label>
            <textarea
              id="ceph-report-notes"
              rows={3}
              value={state.caseNotes}
              onChange={(e) =>
                onUpdateState({ ...state, caseNotes: e.target.value }, false)
              }
              placeholder="Add treatment mechanics notes, extraction / anchorage plan, or soft-tissue considerations..."
              className="w-full rounded-xl bg-white dark:bg-slate-950/70 border border-slate-300 dark:border-white/[0.12] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400 resize-y"
            />
          </div>
          </>
          )}
        </div>
      </div>
    </div>
  );
};
