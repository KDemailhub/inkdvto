import React from 'react';

interface InkdLogoProps {
  compact?: boolean;
  size?: number;
  onDarkSurface?: boolean;
}

export const InkdLogo: React.FC<InkdLogoProps> = ({
  compact = false,
  size = 28,
  onDarkSurface = false,
}) => {
  return (
    <div className="flex items-center gap-2 shrink-0 select-none">
      <img
        src="/favicon.ico"
        alt=""
        width={size}
        height={size}
        aria-hidden="true"
        draggable={false}
        className={`rounded-[7px] object-cover shrink-0 shadow-[0_2px_8px_rgba(2,132,199,0.28)] ring-1 ${
          onDarkSurface ? 'ring-white/20' : 'ring-slate-900/12 dark:ring-white/15'
        }`}
        style={{ width: size, height: size }}
      />

      <div className="flex items-baseline gap-1.5 leading-none whitespace-nowrap">
        <span className="text-[16px] sm:text-[17px] font-extrabold tracking-tight">
          <span className={onDarkSurface ? 'text-white' : 'text-slate-900 dark:text-slate-100'}>
            in
          </span>
          <span
            className={
              onDarkSurface
                ? 'bg-gradient-to-r from-sky-300 via-cyan-300 to-emerald-300 bg-clip-text text-transparent'
                : 'bg-gradient-to-r from-sky-600 via-cyan-600 to-emerald-600 dark:from-sky-400 dark:via-cyan-300 dark:to-emerald-400 bg-clip-text text-transparent'
            }
          >
            KD
          </span>
        </span>
        {!compact && (
          <span className="hidden xl:inline text-[12px] font-medium text-slate-500 dark:text-slate-400 tracking-normal">
            by Dr. Kartik Dholakia
          </span>
        )}
      </div>
    </div>
  );
};
