import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileText,
  EyeOff,
  Square,
  Circle,
  Grid,
  Trash2,
  X,
  ShieldCheck,
  Printer,
} from 'lucide-react';
import {
  MANDATORY_SIMULATION_DISCLAIMER,
  PrivacyMaskKind,
  PrivacyMaskShape,
  buildPatientTakeHomeSummaryHtml,
  clampPrivacyMask,
  createDefaultPrivacyMask,
  renderCanvasWithCompliance,
  resolveExportFilenamePrefix,
} from '../utils/exportCompliance';
import { PatientGoalCard } from '../utils/chairsideShowUtils';
import { loadEmbeddedClinicLogoDataUrl } from '../utils/publicDomainUtils';
import {
  printStandaloneHtmlDocument,
  triggerBlobDownload,
} from '../utils/printExportUtils';

export interface ExportStudioModalProps {
  open: boolean;
  onClose: () => void;
  sourceCanvas: HTMLCanvasElement | null;
  beforeCanvas?: HTMLCanvasElement | null;
  studioLabel: string;
  patientName?: string;
  caseNumber?: string;
  doctorName?: string;
  goals: PatientGoalCard[];
  optionsComparison?: Array<{
    name: string;
    summary: string;
    isRecommended?: boolean;
  }>;
  onExportComplete?: (msg: string) => void;
}

export const ExportStudioModal: React.FC<ExportStudioModalProps> = ({
  open,
  onClose,
  sourceCanvas,
  beforeCanvas = null,
  studioLabel,
  patientName,
  caseNumber,
  doctorName = 'Treating Orthodontist',
  goals,
  optionsComparison,
  onExportComplete,
}) => {
  const [includeDisclaimer, setIncludeDisclaimer] = useState<boolean>(true);
  const [anonymize, setAnonymize] = useState<boolean>(false);
  const [includeSignature, setIncludeSignature] = useState<boolean>(true);
  const [masks, setMasks] = useState<PrivacyMaskShape[]>([]);
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);
  const [printingPdf, setPrintingPdf] = useState<boolean>(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'se';
    startX: number;
    startY: number;
    orig: PrivacyMaskShape;
  } | null>(null);

  useEffect(() => {
    if (!open) {
      setSelectedMaskId(null);
      setPrintingPdf(false);
    }
  }, [open]);

  // Render preview without baking masks on every pointer-move frame so mask drag/resize stays 60fps.
  // Live mask boxes render directly over the preview and are baked into the final canvas on export.
  const previewUrl = useMemo(() => {
    if (!open || !sourceCanvas) return null;
    try {
      const rendered = renderCanvasWithCompliance(sourceCanvas, {
        includeDisclaimer,
        masks: [],
      });
      return rendered.toDataURL('image/jpeg', 0.9);
    } catch {
      return null;
    }
  }, [open, sourceCanvas, includeDisclaimer]);

  if (!open || !sourceCanvas) return null;

  const addMask = (kind: PrivacyMaskKind) => {
    const next = createDefaultPrivacyMask(kind, masks.length);
    setMasks((prev) => [...prev, next]);
    setSelectedMaskId(next.id);
  };

  const removeMask = (id: string) => {
    setMasks((prev) => prev.filter((m) => m.id !== id));
    if (selectedMaskId === id) setSelectedMaskId(null);
  };

  const startDrag = (
    e: React.PointerEvent,
    mask: PrivacyMaskShape,
    mode: 'move' | 'se'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelectedMaskId(mask.id);
    dragRef.current = {
      id: mask.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      orig: mask,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!drag || !rect || rect.width < 10 || rect.height < 10) return;
    const dx = (e.clientX - drag.startX) / rect.width;
    const dy = (e.clientY - drag.startY) / rect.height;

    setMasks((prev) =>
      prev.map((m) => {
        if (m.id !== drag.id) return m;
        if (drag.mode === 'move') {
          return clampPrivacyMask({
            ...m,
            x: drag.orig.x + dx,
            y: drag.orig.y + dy,
          });
        }
        return clampPrivacyMask({
          ...m,
          w: Math.min(1 - drag.orig.x, drag.orig.w + dx),
          h: Math.min(1 - drag.orig.y, drag.orig.h + dy),
        });
      })
    );
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const buildHandoutPayload = async () => {
    const afterCanvas = renderCanvasWithCompliance(sourceCanvas, {
      includeDisclaimer: false,
      masks,
    });
    const beforeMaskedUrl = beforeCanvas
      ? renderCanvasWithCompliance(beforeCanvas, {
          includeDisclaimer: false,
          masks,
        }).toDataURL('image/jpeg', 0.88)
      : null;
    const embeddedLogo = await loadEmbeddedClinicLogoDataUrl();
    const prefix = resolveExportFilenamePrefix({
      patientName,
      caseNumber,
      anonymize,
    });
    const html = buildPatientTakeHomeSummaryHtml({
      clinicName: 'inKD Orthodontic Studio',
      doctorName,
      patientName,
      caseNumber,
      anonymize,
      includeDisclaimer,
      includeSignatureBlock: includeSignature,
      logoHref: embeddedLogo || '',
      beforeImageDataUrl: beforeMaskedUrl,
      afterImageDataUrl: afterCanvas.toDataURL('image/jpeg', 0.9),
      goals,
      optionsComparison,
    });
    return { html, filename: `${prefix}-patient-summary.html` };
  };

  const handleDownloadPng = () => {
    try {
      const finalCanvas = renderCanvasWithCompliance(sourceCanvas, {
        includeDisclaimer,
        masks,
      });
      const prefix = resolveExportFilenamePrefix({
        patientName,
        caseNumber,
        anonymize,
      });
      const link = document.createElement('a');
      link.download = `${prefix}-${studioLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      link.href = finalCanvas.toDataURL('image/png');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onExportComplete?.('Exported PNG with compliance & privacy settings');
      onClose();
    } catch {
      onExportComplete?.('Could not export PNG — please try again');
    }
  };

  const handleDownloadPatientHandout = async () => {
    try {
      const { html, filename } = await buildHandoutPayload();
      triggerBlobDownload(html, filename, 'text/html;charset=utf-8');
      onExportComplete?.('Downloaded 1-Page Patient Take-Home Summary');
    } catch {
      onExportComplete?.('Could not generate 1-Page Patient Summary');
    }
  };

  const handlePrintPatientHandout = async () => {
    if (printingPdf) return;
    setPrintingPdf(true);
    try {
      const { html, filename } = await buildHandoutPayload();
      const result = await printStandaloneHtmlDocument({
        html,
        fallbackFilename: filename,
      });
      if (result.status === 'fallback_downloaded' && result.message) {
        onExportComplete?.(result.message);
      }
    } catch {
      onExportComplete?.('Could not open print dialog — try downloading the 1-Page Summary');
    } finally {
      setPrintingPdf(false);
    }
  };

  return (
    <div
      data-testid="export-studio-modal"
      className="fixed inset-0 z-50 bg-slate-900/75 dark:bg-[#04070e]/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-3xl max-h-[92dvh] rounded-2xl bg-white dark:bg-[#0b111d] border border-slate-200 dark:border-white/[0.12] shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold">
              Export &amp; Privacy Controls — {studioLabel}
            </h2>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
              Drag &amp; resize quick privacy masks over eyes or identifiers before downloading.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close export modal"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-600 dark:text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Privacy Masks & Compliance Bar */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#090e18] border-b border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-0.5">
              Privacy Masks:
            </span>
            <button
              type="button"
              data-testid="add-mask-bar-btn"
              onClick={() => addMask('bar')}
              className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] hover:border-sky-400 text-[11.5px] font-semibold flex items-center gap-1"
            >
              <Square className="w-3 h-3 text-slate-700 dark:text-slate-300" />
              <span>+ Eye Bar</span>
            </button>
            <button
              type="button"
              data-testid="add-mask-blur-btn"
              onClick={() => addMask('blur')}
              className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] hover:border-sky-400 text-[11.5px] font-semibold flex items-center gap-1"
            >
              <Grid className="w-3 h-3 text-sky-600 dark:text-sky-400" />
              <span>+ Blur Box</span>
            </button>
            <button
              type="button"
              data-testid="add-mask-oval-btn"
              onClick={() => addMask('oval')}
              className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] hover:border-sky-400 text-[11.5px] font-semibold flex items-center gap-1"
            >
              <Circle className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>+ Oval</span>
            </button>
            {masks.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMasks([]);
                  setSelectedMaskId(null);
                }}
                className="h-7 px-2 rounded-lg text-[11.5px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                Clear ({masks.length})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer select-none font-medium">
              <input
                type="checkbox"
                data-testid="export-anonymize-toggle"
                checked={anonymize}
                onChange={(e) => setAnonymize(e.target.checked)}
                className="w-3.5 h-3.5 accent-sky-600"
              />
              <EyeOff className="w-3.5 h-3.5 text-slate-500" />
              <span>Case-ID Only</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer select-none font-medium">
              <input
                type="checkbox"
                data-testid="export-disclaimer-toggle"
                checked={includeDisclaimer}
                onChange={(e) => setIncludeDisclaimer(e.target.checked)}
                className="w-3.5 h-3.5 accent-sky-600"
              />
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Legal Disclaimer</span>
            </label>
          </div>
        </div>

        {/* Interactive Preview + Drag/Resize Mask Overlay */}
        <div className="p-4 bg-slate-950 flex-1 flex items-center justify-center overflow-hidden min-h-[280px] select-none">
          {previewUrl && (
            <div
              ref={stageRef}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative inline-block max-w-full max-h-[48vh] touch-none"
            >
              <img
                src={previewUrl}
                alt="Export preview with compliance footer and privacy masks"
                draggable={false}
                className="block max-w-full max-h-[48vh] object-contain rounded-lg border border-white/[0.1]"
              />
              {/* Interactive drag/resize handles aligned over the image portion */}
              {masks.map((m) => {
                const isSelected = m.id === selectedMaskId;
                return (
                  <div
                    key={m.id}
                    data-testid={`privacy-mask-handle-${m.kind}`}
                    onPointerDown={(e) => startDrag(e, m, 'move')}
                    style={{
                      left: `${m.x * 100}%`,
                      top: `${m.y * (includeDisclaimer ? 95.4 : 100)}%`,
                      width: `${m.w * 100}%`,
                      height: `${m.h * (includeDisclaimer ? 95.4 : 100)}%`,
                    }}
                    className={`absolute cursor-move border-2 transition-colors ${
                      m.kind === 'oval' ? 'rounded-full' : 'rounded-md'
                    } ${
                      m.kind === 'blur'
                        ? 'backdrop-blur-md bg-slate-900/55'
                        : 'bg-slate-950/92'
                    } ${
                      isSelected
                        ? 'border-sky-400 ring-2 ring-sky-400/35'
                        : 'border-amber-300/80 hover:border-sky-300'
                    }`}
                  >
                    <button
                      type="button"
                      aria-label="Remove privacy mask"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => removeMask(m.id)}
                      className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Resize privacy mask"
                      onPointerDown={(e) => startDrag(e, m, 'se')}
                      className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-sky-400 border-2 border-white shadow cursor-nwse-resize"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-white dark:bg-[#090e18] border-t border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5 text-[11px] text-slate-500 dark:text-slate-400 max-w-md">
            <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300 font-medium">
              <input
                type="checkbox"
                checked={includeSignature}
                onChange={(e) => setIncludeSignature(e.target.checked)}
                className="w-3.5 h-3.5 accent-sky-600"
              />
              <span>Include Patient Acknowledgment Signature Block on 1-Page Handout</span>
            </label>
            {includeDisclaimer && (
              <span className="truncate opacity-80">
                Footer: &ldquo;{MANDATORY_SIMULATION_DISCLAIMER}&rdquo;
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              data-testid="export-print-handout-btn"
              disabled={printingPdf}
              onClick={() => void handlePrintPatientHandout()}
              className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.12] text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-white/[0.12] disabled:opacity-60 text-xs font-bold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{printingPdf ? 'Opening Print…' : 'Print / PDF'}</span>
            </button>
            <button
              type="button"
              data-testid="export-patient-handout-btn"
              onClick={() => void handleDownloadPatientHandout()}
              className="h-9 px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-400/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-xs font-bold flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>1-Page Patient Summary</span>
            </button>
            <button
              type="button"
              data-testid="export-download-png-btn"
              onClick={handleDownloadPng}
              className="h-9 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-400 dark:hover:bg-sky-300 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
