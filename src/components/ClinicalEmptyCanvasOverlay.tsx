import React from 'react';
import { Smartphone, Upload } from 'lucide-react';
import { ChairsideVisitContext } from './StudioShell';

export interface ClinicalEmptyCanvasOverlayProps {
  title: string;
  subtitle: string;
  buttonLabel: string;
  onUploadClick: () => void;
  onDropFile?: (file: File) => void;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  accent?: 'sky' | 'emerald' | 'violet' | 'amber';
  testId?: string;
}

export const ClinicalEmptyCanvasOverlay: React.FC<ClinicalEmptyCanvasOverlayProps> = ({
  title,
  subtitle,
  buttonLabel,
  onUploadClick,
  onDropFile,
  secondaryAction,
  accent = 'sky',
  testId,
}) => {
  const [draggingOver, setDraggingOver] = React.useState(false);
  const visitCtx = React.useContext(ChairsideVisitContext);

  const accentRing =
    accent === 'emerald'
      ? 'border-emerald-400/60 hover:border-emerald-500 dark:border-emerald-400/35 dark:hover:border-emerald-400/70'
      : accent === 'violet'
      ? 'border-violet-400/60 hover:border-violet-500 dark:border-violet-400/35 dark:hover:border-violet-400/70'
      : accent === 'amber'
      ? 'border-amber-400/60 hover:border-amber-500 dark:border-amber-400/35 dark:hover:border-amber-400/70'
      : 'border-sky-400/60 hover:border-sky-500 dark:border-sky-400/35 dark:hover:border-sky-400/70';

  const iconBg =
    accent === 'emerald'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-400/15 dark:border-emerald-400/35 dark:text-emerald-300'
      : accent === 'violet'
      ? 'bg-violet-50 border-violet-200 text-violet-700 dark:bg-violet-400/15 dark:border-violet-400/35 dark:text-violet-300'
      : accent === 'amber'
      ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-400/15 dark:border-amber-400/35 dark:text-amber-300'
      : 'bg-sky-50 border-sky-200 text-sky-700 dark:bg-sky-400/15 dark:border-sky-400/35 dark:text-sky-300';

  const btnStyle =
    accent === 'emerald'
      ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700 dark:bg-gradient-to-b dark:from-emerald-300 dark:to-emerald-400 dark:text-slate-950 dark:border-emerald-200 dark:hover:brightness-105'
      : accent === 'violet'
      ? 'bg-violet-600 text-white border-violet-700 hover:bg-violet-700 dark:bg-gradient-to-b dark:from-violet-300 dark:to-violet-400 dark:text-slate-950 dark:border-violet-200 dark:hover:brightness-105'
      : accent === 'amber'
      ? 'bg-amber-500 text-white border-amber-600 hover:bg-amber-600 dark:bg-gradient-to-b dark:from-amber-300 dark:to-amber-400 dark:text-slate-950 dark:border-amber-200 dark:hover:brightness-105'
      : 'bg-sky-600 text-white border-sky-700 hover:bg-sky-700 dark:bg-gradient-to-b dark:from-sky-300 dark:to-sky-400 dark:text-slate-950 dark:border-sky-200 dark:hover:brightness-105';

  return (
    <div
      data-testid={testId || 'clinical-empty-dropzone'}
      onDragOver={(e) => {
        if (!onDropFile) return;
        e.preventDefault();
        e.stopPropagation();
        setDraggingOver(true);
      }}
      onDragLeave={() => setDraggingOver(false)}
      onDrop={(e) => {
        setDraggingOver(false);
        if (!onDropFile) return;
        e.preventDefault();
        e.stopPropagation();
        const f = e.dataTransfer.files?.[0];
        if (f && f.type.startsWith('image/')) {
          onDropFile(f);
        }
      }}
      className="absolute -inset-px z-10 flex items-center justify-center p-4 sm:p-8 rounded-xl bg-slate-100 dark:bg-[#070b14]"
    >
      <div
        onClick={onUploadClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onUploadClick();
          }
        }}
        className={`w-full max-w-md rounded-2xl border-2 border-dashed ${
          draggingOver
            ? 'border-sky-500 bg-sky-50 dark:border-sky-300 dark:bg-sky-500/15 scale-[1.01]'
            : `${accentRing} bg-white dark:bg-slate-950/70 shadow-sm`
        } px-6 py-8 sm:py-10 flex flex-col items-center text-center gap-3.5 cursor-pointer transition-all hover:bg-slate-50 dark:hover:bg-slate-900/70 focus:outline-none focus:ring-2 focus:ring-sky-500/60 dark:focus:ring-sky-400/60`}
      >
        <div
          className={`w-12 h-12 rounded-2xl border flex items-center justify-center ${iconBg}`}
        >
          <Upload className="w-5 h-5" />
        </div>

        <div className="space-y-1.5">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            {title}
          </h3>
          <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUploadClick();
            }}
            className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-[13px] font-semibold border flex items-center gap-1.5 shadow-sm transition-all active:scale-[0.98] ${btnStyle}`}
          >
            <Upload className="w-4 h-4" />
            <span>{buttonLabel}</span>
          </button>

          {visitCtx?.onRequestQrCapture && (
            <button
              type="button"
              data-testid="empty-overlay-qr-capture-btn"
              onClick={(e) => {
                e.stopPropagation();
                visitCtx.onRequestQrCapture?.();
              }}
              className="min-h-[40px] px-3.5 rounded-xl text-xs sm:text-[13px] font-semibold bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-400/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 flex items-center gap-1.5 transition-colors"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>Snap via Phone QR</span>
            </button>
          )}

          {secondaryAction && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                secondaryAction.onClick();
              }}
              className="min-h-[40px] px-3.5 rounded-xl text-xs sm:text-[13px] font-semibold bg-slate-100 dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.14] text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/[0.12] transition-colors"
            >
              {secondaryAction.label}
            </button>
          )}
        </div>

        <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
          Drag &amp; drop JPG, PNG, or WebP directly onto the stage
        </span>
      </div>
    </div>
  );
};
