import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Film,
  Loader2,
  RefreshCw,
  SplitSquareHorizontal,
  Sparkles,
  X,
  ShieldCheck,
  Square,
  Grid,
  Circle,
  Trash2,
} from 'lucide-react';
import {
  GifSpeedPreset,
  GifTransitionStyle,
  exportBeforeAfterGifBlob,
} from '../utils/gifExporter';
import {
  PrivacyMaskKind,
  PrivacyMaskShape,
  clampPrivacyMask,
  createDefaultPrivacyMask,
} from '../utils/exportCompliance';

interface GifExportModalProps {
  open: boolean;
  onClose: () => void;
  studioLabel: string;
  scenarioLabel: string;
  filePrefix: string;
  renderFrame: (targetCanvas: HTMLCanvasElement, progress01: number) => void;
  onDownloaded?: () => void;
}

export const GifExportModal: React.FC<GifExportModalProps> = ({
  open,
  onClose,
  studioLabel,
  scenarioLabel,
  filePrefix,
  renderFrame,
  onDownloaded,
}) => {
  const [style, setStyle] = useState<GifTransitionStyle>('morph');
  const [speed, setSpeed] = useState<GifSpeedPreset>('standard');
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [includeDisclaimer, setIncludeDisclaimer] = useState<boolean>(true);
  const [masks, setMasks] = useState<PrivacyMaskShape[]>([]);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [encoding, setEncoding] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileSizeKb, setFileSizeKb] = useState<number | null>(null);

  const blobRef = useRef<Blob | null>(null);
  const runIdRef = useRef<number>(0);
  const renderFrameRef = useRef(renderFrame);
  renderFrameRef.current = renderFrame;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'se';
    startX: number;
    startY: number;
    orig: PrivacyMaskShape;
  } | null>(null);

  const revokeUrl = (url: string | null) => {
    if (url) URL.revokeObjectURL(url);
  };

  const generatePreview = useCallback(
    async (
      nextStyle: GifTransitionStyle,
      nextSpeed: GifSpeedPreset,
      nextLabels: boolean,
      nextDisclaimer: boolean,
      nextMasks: PrivacyMaskShape[]
    ) => {
      const myRun = ++runIdRef.current;
      setEncoding(true);
      setErrorMsg(null);
      setProgressPct(4);

      try {
        const blob = await exportBeforeAfterGifBlob(renderFrameRef.current, {
          width: 720,
          height: 528,
          style: nextStyle,
          speed: nextSpeed,
          showLabels: nextLabels,
          includeDisclaimer: nextDisclaimer,
          privacyMasks: nextMasks,
          beforeLabel: 'Before (T0)',
          afterLabel:
            scenarioLabel === 'T0 · Baseline' ||
            scenarioLabel === 'Baseline (T0)' ||
            scenarioLabel === 'Day-1'
              ? 'Simulated'
              : scenarioLabel,
          onProgress: (pct) => {
            if (myRun === runIdRef.current) setProgressPct(pct);
          },
        });
        if (myRun !== runIdRef.current) return;

        blobRef.current = blob;
        setFileSizeKb(Math.max(1, Math.round(blob.size / 1024)));
        const nextUrl = URL.createObjectURL(blob);
        setPreviewUrl((prev) => {
          revokeUrl(prev);
          return nextUrl;
        });
      } catch (err) {
        if (myRun !== runIdRef.current) return;
        console.error('GIF preview generation failed:', err);
        setErrorMsg('Could not render Before-After GIF preview. Try again.');
      } finally {
        if (myRun === runIdRef.current) {
          setEncoding(false);
        }
      }
    },
    [scenarioLabel]
  );

  useEffect(() => {
    if (!open) {
      runIdRef.current++;
      setPreviewUrl((prev) => {
        revokeUrl(prev);
        return null;
      });
      blobRef.current = null;
      return;
    }
    const timer = window.setTimeout(() => {
      void generatePreview(style, speed, showLabels, includeDisclaimer, masks);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [open, style, speed, showLabels, includeDisclaimer, masks, generatePreview]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleDownload = () => {
    if (!previewUrl || !blobRef.current) return;
    const link = document.createElement('a');
    link.download = `${filePrefix}_${style}_${Date.now()}.gif`;
    link.href = previewUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onDownloaded?.();
  };

  return (
    <div
      data-testid="gif-export-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gif-export-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/55 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[680px] rounded-2xl chairside-drawer-glass border border-slate-200 dark:border-white/[0.14] overflow-hidden flex flex-col animate-hud-rise text-slate-900 dark:text-slate-100"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.1] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="gif-export-title"
              className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <Film className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Before → After Morph GIF Export</span>
            </h2>
            <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
              <span>{studioLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{scenarioLabel}</span>
              {fileSizeKb !== null && !encoding && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 dark:text-emerald-300 font-semibold">{fileSizeKb} KB</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close GIF Export Modal"
            className="w-8 h-8 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Looping Preview Stage */}
        <div className="p-4 flex flex-col gap-3">
          <div
            ref={stageRef}
            onPointerMove={(e) => {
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
            }}
            onPointerUp={() => {
              dragRef.current = null;
            }}
            onPointerCancel={() => {
              dragRef.current = null;
            }}
            className="relative aspect-[720/528] w-full max-h-[340px] rounded-xl bg-slate-950 border border-slate-300 dark:border-white/[0.1] overflow-hidden flex items-center justify-center touch-none select-none"
          >
            {previewUrl ? (
              <img
                data-testid="gif-preview-image"
                src={previewUrl}
                draggable={false}
                alt="Before and After clinical animation preview"
                className={`w-full h-full object-contain transition-opacity duration-150 ${
                  encoding ? 'opacity-45' : 'opacity-100'
                }`}
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-slate-400 text-xs">
                <Film className="w-6 h-6 text-slate-500" />
                <span>Preparing looping clinical animation…</span>
              </div>
            )}

            {/* Drag/resize privacy mask handles */}
            {masks.map((m) => (
              <div
                key={m.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragRef.current = {
                    id: m.id,
                    mode: 'move',
                    startX: e.clientX,
                    startY: e.clientY,
                    orig: m,
                  };
                }}
                style={{
                  left: `${m.x * 100}%`,
                  top: `${m.y * 100}%`,
                  width: `${m.w * 100}%`,
                  height: `${m.h * 100}%`,
                }}
                className={`absolute border-2 border-amber-300/85 hover:border-sky-300 cursor-move ${
                  m.kind === 'oval' ? 'rounded-full' : 'rounded-md'
                }`}
              >
                <button
                  type="button"
                  aria-label="Remove privacy mask"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setMasks((prev) => prev.filter((x) => x.id !== m.id))}
                  className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
                <button
                  type="button"
                  aria-label="Resize privacy mask"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragRef.current = {
                      id: m.id,
                      mode: 'se',
                      startX: e.clientX,
                      startY: e.clientY,
                      orig: m,
                    };
                  }}
                  className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-sky-400 border border-white cursor-nwse-resize"
                />
              </div>
            ))}

            {encoding && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-950/60 backdrop-blur-[2px]">
                <Loader2 className="w-6 h-6 text-sky-400 animate-spin" />
                <div className="w-48 h-1.5 rounded-full bg-white/[0.14] overflow-hidden">
                  <div
                    style={{ width: `${Math.max(8, progressPct)}%` }}
                    className="h-full bg-sky-400 transition-all duration-150"
                  />
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-200">
                  Encoding GIF {progressPct}%
                </span>
              </div>
            )}
          </div>

          {/* Privacy Masks & Disclaimer Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Masks:
              </span>
              {(
                [
                  ['bar', '+ Eye Bar', <Square key="s" className="w-3 h-3" />],
                  ['blur', '+ Blur', <Grid key="g" className="w-3 h-3" />],
                  ['oval', '+ Oval', <Circle key="c" className="w-3 h-3" />],
                ] as Array<[PrivacyMaskKind, string, React.ReactNode]>
              ).map(([kind, label, icon]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() =>
                    setMasks((prev) => [
                      ...prev,
                      createDefaultPrivacyMask(kind, prev.length),
                    ])
                  }
                  className="h-7 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] hover:border-sky-400 text-[11px] font-semibold flex items-center gap-1"
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
              {masks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMasks([])}
                  className="h-7 px-2 rounded-lg text-[11px] font-medium text-rose-600 dark:text-rose-400"
                >
                  Clear
                </button>
              )}
            </div>
            <label className="flex items-center gap-1.5 cursor-pointer select-none font-medium text-[11.5px]">
              <input
                type="checkbox"
                data-testid="gif-disclaimer-toggle"
                checked={includeDisclaimer}
                onChange={(e) => setIncludeDisclaimer(e.target.checked)}
                className="w-3.5 h-3.5 accent-sky-600"
              />
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Simulation Disclaimer Footer</span>
            </label>
          </div>

          {errorMsg && (
            <p className="text-xs text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-400/30 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          {/* Clean Single-Row Style, Pace & Labels Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                Transition Style
              </span>
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.09]">
                <button
                  type="button"
                  data-testid="gif-style-morph"
                  onClick={() => setStyle('morph')}
                  className={`min-h-[34px] px-2 rounded-md text-[11.5px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                    style === 'morph'
                      ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Morph</span>
                </button>
                <button
                  type="button"
                  data-testid="gif-style-wipe"
                  onClick={() => setStyle('wipe')}
                  className={`min-h-[34px] px-2 rounded-md text-[11.5px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                    style === 'wipe'
                      ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  <SplitSquareHorizontal className="w-3 h-3" />
                  <span>Split Wipe</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                Playback Pace
              </span>
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.09]">
                {(
                  [
                    ['calm', 'Calm'],
                    ['standard', 'Normal'],
                    ['quick', 'Quick'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    data-testid={`gif-speed-${key}`}
                    onClick={() => setSpeed(key)}
                    className={`min-h-[34px] px-1.5 rounded-md text-[11.5px] font-semibold transition-colors ${
                      speed === key
                        ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                Frame Captions
              </span>
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.09]">
                <button
                  type="button"
                  data-testid="gif-labels-on"
                  onClick={() => setShowLabels(true)}
                  className={`min-h-[34px] px-2 rounded-md text-[11.5px] font-semibold transition-colors ${
                    showLabels
                      ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  Labeled
                </button>
                <button
                  type="button"
                  data-testid="gif-labels-off"
                  onClick={() => setShowLabels(false)}
                  className={`min-h-[34px] px-2 rounded-md text-[11.5px] font-semibold transition-colors ${
                    !showLabels
                      ? 'bg-sky-600 dark:bg-sky-400 text-white dark:text-slate-950'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  Clean
                </button>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-2 border-t border-slate-200 dark:border-white/[0.09] flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={encoding}
              onClick={() =>
                void generatePreview(style, speed, showLabels, includeDisclaimer, masks)
              }
              className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-white/[0.05] border border-slate-300 dark:border-white/[0.1] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/[0.1] disabled:opacity-50 flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${encoding ? 'animate-spin' : ''}`} />
              <span>Re-render</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-3.5 rounded-xl bg-slate-100 dark:bg-white/[0.05] text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/[0.1]"
              >
                Close
              </button>
              <button
                type="button"
                data-testid="gif-download-btn"
                disabled={encoding || !previewUrl}
                onClick={handleDownload}
                className="min-h-[38px] px-4 rounded-xl bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950 text-xs font-bold hover:bg-emerald-700 dark:hover:brightness-105 disabled:opacity-50 flex items-center gap-1.5 transition-all active:scale-[0.97]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download GIF</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
