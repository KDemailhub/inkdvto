import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Ruler,
  Scale,
  Scissors,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { IntraoralArchView } from '../utils/orthoMath';
import {
  BoltonAnalysisResult,
  MAX_SAFE_IPR_PER_TOOTH_MM,
  OcclusalArchCalibration,
  OcclusalSpaceAnalysisResult,
  getDefaultToothWidthMm,
} from '../utils/occlusalSpaceMath';

interface OcclusalSpacePanelProps {
  archView: IntraoralArchView;
  hasPhoto: boolean;
  calibration: OcclusalArchCalibration;
  onUpdateCalibration: (next: OcclusalArchCalibration) => void;
  isCalibratingRuler: boolean;
  onStartRulerCalibrate: () => void;
  onCancelRulerCalibrate: () => void;
  analysis: OcclusalSpaceAnalysisResult;
  boltonBaseline: BoltonAnalysisResult;
  boltonPostIpr: BoltonAnalysisResult;
  showArchWidthGuides: boolean;
  onToggleArchWidthGuides: () => void;
  onSetToothIpr: (toothId: string, nextIprMm: number) => void;
  onToggleToothExtract: (toothId: string) => void;
  onApplyAnteriorIprPreset: (iprPerToothMm: number) => void;
  onClearAllIpr: () => void;
}

function fmtSignedMm(v: number): string {
  const rounded = Math.abs(v) < 0.05 ? 0 : v;
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} mm`;
}

export const OcclusalSpacePanel: React.FC<OcclusalSpacePanelProps> = ({
  archView,
  hasPhoto,
  calibration,
  onUpdateCalibration,
  isCalibratingRuler,
  onStartRulerCalibrate,
  onCancelRulerCalibrate,
  analysis,
  boltonBaseline,
  boltonPostIpr,
  showArchWidthGuides,
  onToggleArchWidthGuides,
  onSetToothIpr,
  onToggleToothExtract,
  onApplyAnteriorIprPreset,
  onClearAllIpr,
}) => {
  const [boltonPostIprMode, setBoltonPostIprMode] = useState<boolean>(false);
  const activeBolton = boltonPostIprMode ? boltonPostIpr : boltonBaseline;
  const archName =
    archView === 'upper'
      ? 'Upper Arch'
      : archView === 'lower'
      ? 'Lower Arch'
      : 'Frontal View';

  const statusBadge =
    analysis.status === 'insufficient'
      ? {
          text: 'Mark ≥ 2 Teeth',
          cls: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800/80 dark:text-slate-300 dark:border-white/10',
        }
      : analysis.status === 'balanced'
      ? {
          text: 'Balanced (±1 mm)',
          cls: 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/35',
        }
      : analysis.status === 'crowding'
      ? {
          text: 'Crowding',
          cls: 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/35',
        }
      : {
          text: 'Excess Space',
          cls: 'bg-sky-50 text-sky-800 border-sky-300 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/35',
        };

  return (
    <div
      data-testid="occlusal-space-panel"
      className="flex flex-col gap-3 text-slate-800 dark:text-slate-200"
    >
      {/* 1. Millimeter Calibration Card */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.08] p-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Ruler className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>{archName} Calibration</span>
          </div>
          <span
            data-testid="occlusal-cal-status"
            className={`px-1.5 py-0.5 rounded text-[10.5px] font-mono font-semibold border ${
              analysis.scale.isCalibrated
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/35'
                : 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/35'
            }`}
          >
            {analysis.scale.isCalibrated
              ? `${analysis.scale.pxPerMm.toFixed(1)} px/mm`
              : 'Unscaled'}
          </span>
        </div>

        {/* Dual Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-300/70 dark:border-white/[0.06]">
          <button
            type="button"
            data-testid="occlusal-cal-mode-ruler"
            onClick={() =>
              onUpdateCalibration({ ...calibration, mode: 'ruler' })
            }
            className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors ${
              calibration.mode === 'ruler'
                ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            2-Point Ruler
          </button>
          <button
            type="button"
            data-testid="occlusal-cal-mode-tooth"
            onClick={() => {
              const firstTooth = analysis.teeth[0];
              const fdi = calibration.refToothFdi || firstTooth?.fdi || (archView === 'lower' ? '31' : '11');
              onUpdateCalibration({
                ...calibration,
                mode: 'tooth',
                refToothFdi: fdi,
                refToothMm:
                  calibration.refToothMm > 2
                    ? calibration.refToothMm
                    : getDefaultToothWidthMm(fdi),
              });
            }}
            className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors ${
              calibration.mode === 'tooth'
                ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Known Tooth
          </button>
        </div>

        {calibration.mode === 'ruler' ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="occlusal-start-ruler-btn"
                disabled={!hasPhoto}
                onClick={
                  isCalibratingRuler
                    ? onCancelRulerCalibrate
                    : onStartRulerCalibrate
                }
                className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11.5px] font-semibold border flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                  isCalibratingRuler
                    ? 'bg-amber-500 text-white border-amber-600 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-300'
                    : 'bg-sky-50 text-sky-800 border-sky-300 hover:bg-sky-100 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-400/40 dark:hover:bg-sky-500/25'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" />
                <span>
                  {!hasPhoto
                    ? 'Upload Photo First to Calibrate'
                    : isCalibratingRuler
                    ? 'Click 2 Points on Photo…'
                    : calibration.rulerP1 && calibration.rulerP2
                    ? 'Re-place 2-Pt Ruler'
                    : 'Place 2-Pt Ruler'}
                </span>
              </button>
              {calibration.rulerP1 && calibration.rulerP2 && (
                <button
                  type="button"
                  title="Clear Ruler Calibration"
                  onClick={() =>
                    onUpdateCalibration({
                      ...calibration,
                      mode: 'default',
                      rulerP1: null,
                      rulerP2: null,
                    })
                  }
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.08] text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-600 dark:text-slate-400">Known Length</span>
              <div className="flex items-center gap-1">
                {[10, 20, 30].map((mm) => (
                  <button
                    key={mm}
                    type="button"
                    onClick={() =>
                      onUpdateCalibration({ ...calibration, rulerMm: mm })
                    }
                    className={`px-1.5 py-0.5 rounded text-[10.5px] font-mono font-medium border ${
                      Math.abs(calibration.rulerMm - mm) < 0.01
                        ? 'bg-sky-100 border-sky-400 text-sky-800 dark:bg-sky-500/25 dark:border-sky-400/60 dark:text-sky-200'
                        : 'bg-white border-slate-300 text-slate-700 hover:text-slate-950 dark:bg-slate-900 dark:border-white/[0.08] dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {mm}
                  </button>
                ))}
                <input
                  type="number"
                  aria-label="Known ruler distance in millimeters"
                  min={2}
                  max={120}
                  step={0.5}
                  value={calibration.rulerMm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) {
                      onUpdateCalibration({ ...calibration, rulerMm: v });
                    }
                  }}
                  className="w-14 px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] text-[11px] font-mono text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                />
                <span className="text-[10.5px] text-slate-600 dark:text-slate-400 font-mono">mm</span>
              </div>
            </div>
          </div>
        ) : calibration.mode === 'tooth' ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] text-slate-600 dark:text-slate-400">
                Reference Tooth
              </label>
              <select
                aria-label="Reference FDI tooth for calibration"
                data-testid="occlusal-cal-tooth-select"
                value={calibration.refToothFdi || ''}
                onChange={(e) => {
                  const nextFdi = e.target.value;
                  onUpdateCalibration({
                    ...calibration,
                    mode: 'tooth',
                    refToothFdi: nextFdi,
                    refToothMm: getDefaultToothWidthMm(nextFdi),
                  });
                }}
                className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] text-[11px] font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
              >
                {analysis.teeth.length === 0 ? (
                  <option value={calibration.refToothFdi || '11'}>
                    #{calibration.refToothFdi || '11'} (mark tooth first)
                  </option>
                ) : (
                  analysis.teeth.map((t) => (
                    <option key={t.id} value={t.fdi}>
                      #{t.fdi} · {t.label}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] text-slate-600 dark:text-slate-400">
                Measured Width
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  aria-label="Known mesiodistal tooth width in millimeters"
                  data-testid="occlusal-cal-tooth-mm"
                  min={3.5}
                  max={14}
                  step={0.1}
                  value={calibration.refToothMm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) {
                      onUpdateCalibration({
                        ...calibration,
                        mode: 'tooth',
                        refToothMm: v,
                      });
                    }
                  }}
                  className="w-16 px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] text-[11px] font-mono text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
                />
                <span className="text-[10.5px] text-slate-600 dark:text-slate-400 font-mono">mm</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
            Pick <strong className="text-slate-900 dark:text-slate-200">2-Point Ruler</strong> or{' '}
            <strong className="text-slate-900 dark:text-slate-200">Known Tooth</strong> above for
            true millimeter measurements.
          </div>
        )}
      </div>

      {/* 2. Arch Length Discrepancy (Crowding / Space Balance) */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.08] p-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Scale className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Space Balance (ALD)</span>
          </div>
          <span
            data-testid="occlusal-ald-status"
            className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold border ${statusBadge.cls}`}
          >
            {statusBadge.text}
          </span>
        </div>

        <div className="text-[10.5px] font-mono text-slate-600 dark:text-slate-400 flex items-center justify-between">
          <span>Segment: {analysis.segmentSpanLabel}</span>
          {!analysis.scale.isCalibrated && (
            <span className="text-amber-700 dark:text-amber-300/90 font-semibold">Est. mm</span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div className="rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/[0.06] px-2.5 py-1.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Space Required
            </div>
            <div className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100">
              {analysis.teeth.length >= 2
                ? `${analysis.requiredSpaceMm.toFixed(1)} mm`
                : '—'}
            </div>
          </div>
          <div className="rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/[0.06] px-2.5 py-1.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              T0 Available
            </div>
            <div className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100">
              {analysis.teeth.length >= 2
                ? `${analysis.baselineAvailableMm.toFixed(1)} mm`
                : '—'}
            </div>
          </div>
        </div>

        {/* Ledger Breakdown */}
        <div className="rounded-lg bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-white/[0.06] px-2.5 py-2 flex flex-col gap-1 text-[11.5px] font-mono">
          <div className="flex items-center justify-between">
            <span className="text-slate-600 dark:text-slate-400 font-sans">Initial ALD (Crowding)</span>
            <span
              data-testid="occlusal-initial-ald"
              className={
                analysis.initialAldMm < -1
                  ? 'text-rose-700 dark:text-rose-300 font-semibold'
                  : analysis.initialAldMm > 1
                  ? 'text-sky-700 dark:text-sky-300 font-semibold'
                  : 'text-emerald-700 dark:text-emerald-300 font-semibold'
              }
            >
              {analysis.teeth.length >= 2 ? fmtSignedMm(analysis.initialAldMm) : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600 dark:text-slate-400 font-sans">
              Extraction Gain{' '}
              {analysis.extractedFdis.length > 0
                ? `(${analysis.extractedFdis.map((f) => `#${f}`).join(', ')})`
                : ''}
            </span>
            <span className="text-amber-700 dark:text-amber-300 font-medium">
              +{analysis.extractionGainMm.toFixed(1)} mm
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600 dark:text-slate-400 font-sans">Planned IPR Gain</span>
            <span data-testid="occlusal-ipr-gain" className="text-cyan-700 dark:text-cyan-300 font-medium">
              +{analysis.iprGainMm.toFixed(1)} mm
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600 dark:text-slate-400 font-sans">Arch Expansion / Δ</span>
            <span className="text-violet-700 dark:text-violet-300 font-medium">
              {fmtSignedMm(analysis.archExpansionGainMm)}
            </span>
          </div>
          <div className="pt-1.5 mt-1 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between text-xs font-bold">
            <span className="text-slate-900 dark:text-slate-100 font-sans">Net Space Balance</span>
            <span
              data-testid="occlusal-net-balance"
              className={
                analysis.status === 'balanced'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : analysis.status === 'crowding'
                  ? 'text-rose-700 dark:text-rose-300'
                  : analysis.status === 'spacing'
                  ? 'text-sky-700 dark:text-sky-300'
                  : 'text-slate-500 dark:text-slate-400'
              }
            >
              {analysis.teeth.length >= 2
                ? fmtSignedMm(analysis.netSpaceBalanceMm)
                : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Arch Width Calipers (3-3, 4-4, 6-6) */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.08] p-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Arch Widths (mm)
          </span>
          <button
            type="button"
            data-testid="occlusal-toggle-width-guides"
            onClick={onToggleArchWidthGuides}
            className={`px-2 py-1 rounded-md text-[10.5px] font-semibold border flex items-center gap-1 transition-colors ${
              showArchWidthGuides
                ? 'bg-sky-100 border-sky-400 text-sky-800 dark:bg-sky-500/20 dark:border-sky-400/50 dark:text-sky-200'
                : 'bg-white border-slate-300 text-slate-700 hover:text-slate-950 dark:bg-slate-900 dark:border-white/[0.08] dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {showArchWidthGuides ? (
              <Eye className="w-3 h-3" />
            ) : (
              <EyeOff className="w-3 h-3" />
            )}
            <span>{showArchWidthGuides ? 'Lines ON' : 'Show Lines'}</span>
          </button>
        </div>

        <div className="flex flex-col gap-1">
          {analysis.archWidths.map((w) => (
            <div
              key={w.id}
              data-testid={`occlusal-width-${w.id}`}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-white/[0.05] text-[11.5px]"
            >
              <div className="flex flex-col">
                <span className="font-medium text-slate-800 dark:text-slate-200">{w.label}</span>
                <span className="text-[10px] font-mono text-slate-500">
                  #{w.pairLabel}
                </span>
              </div>
              {w.baselineMm !== null && w.currentMm !== null && w.deltaMm !== null ? (
                <div className="text-right font-mono">
                  <div className="text-slate-900 dark:text-slate-100 font-semibold">
                    {w.baselineMm.toFixed(1)} → {w.currentMm.toFixed(1)}
                  </div>
                  <div
                    className={`text-[10.5px] ${
                      Math.abs(w.deltaMm) < 0.1
                        ? 'text-slate-500 dark:text-slate-400'
                        : w.deltaMm > 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    Δ {fmtSignedMm(w.deltaMm)}
                  </div>
                </div>
              ) : (
                <span className="text-[10.5px] text-slate-500 font-mono">
                  Mark {w.pairLabel}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 4. Anterior & Overall Bolton Tooth-Size Ratio */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.08] p-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
            <span>Bolton Ratio (U/L)</span>
          </div>
          <div className="flex items-center gap-0.5 p-0.5 rounded bg-slate-200/70 dark:bg-slate-900 border border-slate-300/70 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={() => setBoltonPostIprMode(false)}
              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                !boltonPostIprMode
                  ? 'bg-violet-600 text-white dark:bg-violet-500/30 dark:text-violet-200'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              T0
            </button>
            <button
              type="button"
              onClick={() => setBoltonPostIprMode(true)}
              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                boltonPostIprMode
                  ? 'bg-violet-600 text-white dark:bg-violet-500/30 dark:text-violet-200'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Post-IPR
            </button>
          </div>
        </div>

        {activeBolton.calibrationMismatch && (
          <div
            data-testid="bolton-calibration-warning"
            className="rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-400/40 px-2.5 py-2 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200 leading-snug"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
            <span>
              <strong>Calibration mismatch:</strong>{' '}
              {activeBolton.upperCalibrated ? 'Upper arch' : 'Lower arch'} is calibrated in mm, while{' '}
              {activeBolton.upperCalibrated ? 'Lower arch' : 'Upper arch'} is still using an estimated scale. Calibrate both arches for an accurate Bolton ratio.
            </span>
          </div>
        )}

        {[activeBolton.anterior, activeBolton.overall].map((band) => (
          <div
            key={band.label}
            className="rounded-lg bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-white/[0.06] p-2 flex flex-col gap-1"
          >
            <div className="flex items-center justify-between gap-1 text-[11.5px]">
              <span className="font-medium text-slate-800 dark:text-slate-200">{band.label}</span>
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                {band.ratioPct !== null ? `${band.ratioPct.toFixed(1)}%` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
              <span>
                Norm {band.normPct}% ± {band.sdPct}%
              </span>
              {band.maxSumMm !== null && band.mandSumMm !== null && (
                <span>
                  L {band.mandSumMm.toFixed(1)} / U {band.maxSumMm.toFixed(1)}
                </span>
              )}
            </div>
            {band.excessArch === 'incomplete' ? (
              <div className="text-[10.5px] text-slate-600 dark:text-slate-400 leading-snug">
                {band.missingUpperFdis.length > 0 && (
                  <span>Need U: {band.missingUpperFdis.slice(0, 6).join(', ')}{band.missingUpperFdis.length > 6 ? '…' : ''}. </span>
                )}
                {band.missingLowerFdis.length > 0 && (
                  <span>Need L: {band.missingLowerFdis.slice(0, 6).join(', ')}{band.missingLowerFdis.length > 6 ? '…' : ''}</span>
                )}
              </div>
            ) : band.excessArch === 'balanced' ? (
              <div className="flex items-center gap-1 text-[10.5px] text-emerald-700 dark:text-emerald-300 font-medium">
                <CheckCircle2 className="w-3 h-3" />
                <span>Tooth-size ratio within Bolton norm</span>
              </div>
            ) : (
              <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                {band.excessArch === 'mandibular'
                  ? `Mandibular excess +${(band.excessMm ?? 0).toFixed(1)} mm`
                  : `Maxillary excess +${(band.excessMm ?? 0).toFixed(1)} mm`}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 5. Live Tooth-by-Tooth IPR & Extraction Planner */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.08] p-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Scissors className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>IPR &amp; Extraction Planner</span>
          </div>
          <span className="text-[10.5px] font-mono text-cyan-700 dark:text-cyan-300 font-semibold">
            +{analysis.iprGainMm.toFixed(1)} mm IPR
          </span>
        </div>

        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            data-testid="occlusal-ipr-preset-02"
            onClick={() => onApplyAnteriorIprPreset(0.2)}
            disabled={analysis.teeth.length === 0}
            className="px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.08] hover:border-cyan-500 dark:hover:border-cyan-400/50 text-[10.5px] font-semibold text-cyan-800 dark:text-cyan-200 disabled:opacity-40"
          >
            0.2 mm Ant 3–3
          </button>
          <button
            type="button"
            data-testid="occlusal-ipr-preset-03"
            onClick={() => onApplyAnteriorIprPreset(0.3)}
            disabled={analysis.teeth.length === 0}
            className="px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.08] hover:border-cyan-500 dark:hover:border-cyan-400/50 text-[10.5px] font-semibold text-cyan-800 dark:text-cyan-200 disabled:opacity-40"
          >
            0.3 mm Ant 3–3
          </button>
          <button
            type="button"
            onClick={onClearAllIpr}
            disabled={analysis.iprGainMm <= 0.01}
            className="px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.08] hover:border-rose-400 text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-40"
          >
            Clear IPR
          </button>
        </div>

        {analysis.iprOverLimitFdis.length > 0 && (
          <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/12 border border-amber-300 dark:border-amber-400/35 text-[10.5px] text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Enamel alert (&gt;{MAX_SAFE_IPR_PER_TOOTH_MM.toFixed(1)} mm): #
              {analysis.iprOverLimitFdis.join(', #')}
            </span>
          </div>
        )}

        {analysis.teeth.length === 0 ? (
          <div className="text-[11px] text-slate-600 dark:text-slate-400 py-2 text-center">
            Outline teeth with <strong className="text-slate-900 dark:text-slate-200">Mark Teeth (L)</strong>{' '}
            to measure crown widths and plan IPR / extractions.
          </div>
        ) : (
          <div className="flex flex-col gap-1 max-h-56 overflow-y-auto pr-0.5">
            {analysis.teeth.map((t) => (
              <div
                key={t.id}
                className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] ${
                  t.extracted
                    ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-300 dark:border-amber-400/30 opacity-85'
                    : t.iprOverLimit
                    ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-400 dark:border-amber-400/45'
                    : 'bg-white dark:bg-slate-900/80 border-slate-200 dark:border-white/[0.05]'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100 w-6">
                    #{t.fdi}
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400 text-[10.5px]">
                    {t.widthMm.toFixed(1)}mm
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {!t.extracted && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Decrease IPR on tooth #${t.fdi}`}
                        onClick={() =>
                          onSetToothIpr(
                            t.id,
                            Math.max(0, Number((t.iprMm - 0.1).toFixed(1)))
                          )
                        }
                        className="w-6 h-6 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center font-bold"
                      >
                        −
                      </button>
                      <span
                        className={`w-9 text-center font-mono text-[10.5px] font-semibold ${
                          t.iprOverLimit
                            ? 'text-amber-700 dark:text-amber-300'
                            : t.iprMm > 0
                            ? 'text-cyan-700 dark:text-cyan-300'
                            : 'text-slate-500'
                        }`}
                      >
                        {t.iprMm.toFixed(1)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase IPR on tooth #${t.fdi}`}
                        onClick={() =>
                          onSetToothIpr(
                            t.id,
                            Math.min(0.8, Number((t.iprMm + 0.1).toFixed(1)))
                          )
                        }
                        className="w-6 h-6 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-white/[0.1] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center font-bold"
                      >
                        +
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    aria-label={
                      t.extracted
                        ? `Restore extracted tooth #${t.fdi}`
                        : `Extract tooth #${t.fdi}`
                    }
                    onClick={() => onToggleToothExtract(t.id)}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                      t.extracted
                        ? 'bg-amber-500 text-white border-amber-600 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-300'
                        : 'bg-slate-100 text-slate-700 border-slate-300 hover:text-amber-800 hover:border-amber-400 dark:bg-slate-950 dark:text-slate-400 dark:border-white/[0.08] dark:hover:text-amber-200 dark:hover:border-amber-400/40'
                    }`}
                  >
                    {t.extracted ? 'Ext ✓' : 'Ext'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
