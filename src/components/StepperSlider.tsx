import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { stepSliderValue } from '../utils/uiPreferences';

export type StepperAccent = 'sky' | 'cyan' | 'emerald' | 'amber' | 'violet' | 'rose' | 'teal' | 'indigo';

export interface StepperSliderProps {
  label?: React.ReactNode;
  ariaLabel?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
  valueText?: string;
  valueDisplay?: string;
  leftCue?: string;
  rightCue?: string;
  accent?: StepperAccent;
  disabled?: boolean;
  compact?: boolean;
  inline?: boolean;
  testId?: string;
  className?: string;
}

const ACCENT_RANGE_CLASS: Record<StepperAccent, string> = {
  sky: 'accent-sky-600 dark:accent-sky-400',
  cyan: 'accent-cyan-600 dark:accent-cyan-400',
  emerald: 'accent-emerald-600 dark:accent-emerald-400',
  amber: 'accent-amber-600 dark:accent-amber-400',
  violet: 'accent-violet-600 dark:accent-violet-400',
  rose: 'accent-rose-600 dark:accent-rose-400',
  teal: 'accent-teal-600 dark:accent-teal-400',
  indigo: 'accent-indigo-600 dark:accent-indigo-400',
};

const ACCENT_VALUE_CLASS: Record<StepperAccent, string> = {
  sky: 'text-sky-700 dark:text-sky-300',
  cyan: 'text-cyan-700 dark:text-cyan-300',
  emerald: 'text-emerald-700 dark:text-emerald-300',
  amber: 'text-amber-700 dark:text-amber-300',
  violet: 'text-violet-700 dark:text-violet-300',
  rose: 'text-rose-700 dark:text-rose-300',
  teal: 'text-teal-700 dark:text-teal-300',
  indigo: 'text-indigo-700 dark:text-indigo-300',
};

export const StepperSlider: React.FC<StepperSliderProps> = ({
  label,
  ariaLabel,
  value,
  min,
  max,
  step = 1,
  onChange,
  onCommit,
  valueText,
  valueDisplay,
  leftCue,
  rightCue,
  accent = 'sky',
  disabled = false,
  compact = false,
  inline = false,
  testId,
  className = '',
}) => {
  const safeName = ariaLabel || (typeof label === 'string' ? label : 'Value');
  const resolvedValueText = valueDisplay ?? valueText;
  const atMin = value <= min + 1e-9;
  const atMax = value >= max - 1e-9;

  const handleStep = (direction: -1 | 1) => {
    if (disabled) return;
    const next = stepSliderValue(value, direction, min, max, step);
    onChange(next);
    if (onCommit) onCommit(next);
  };

  if (inline) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 h-7 whitespace-nowrap ${className}`}
      >
        {label && (
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 shrink-0 select-none">
            {label}
          </span>
        )}
        <button
          type="button"
          onClick={() => handleStep(-1)}
          disabled={disabled || atMin}
          aria-label={`Decrease ${safeName}`}
          data-testid={testId ? `${testId}-dec` : undefined}
          className="h-6 w-6 shrink-0 inline-flex items-center justify-center rounded-md border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-95 transition-all disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          title={`Decrease (${step})`}
        >
          <Minus className="w-3 h-3" strokeWidth={2.4} />
        </button>

        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-label={safeName}
          data-testid={testId}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          onMouseUp={(e) => onCommit?.(parseFloat((e.target as HTMLInputElement).value))}
          onTouchEnd={(e) => onCommit?.(parseFloat((e.target as HTMLInputElement).value))}
          className={`w-16 sm:w-20 min-w-0 h-1.5 cursor-pointer disabled:opacity-40 ${ACCENT_RANGE_CLASS[accent]}`}
        />

        <button
          type="button"
          onClick={() => handleStep(1)}
          disabled={disabled || atMax}
          aria-label={`Increase ${safeName}`}
          data-testid={testId ? `${testId}-inc` : undefined}
          className="h-6 w-6 shrink-0 inline-flex items-center justify-center rounded-md border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-95 transition-all disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          title={`Increase (+${step})`}
        >
          <Plus className="w-3 h-3" strokeWidth={2.4} />
        </button>

        {resolvedValueText && (
          <span
            className={`text-[11.5px] font-mono font-semibold tabular-nums min-w-[34px] text-right shrink-0 ${
              Math.abs(value) > 0.001 || min >= 0
                ? ACCENT_VALUE_CLASS[accent]
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {resolvedValueText}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`w-full ${className}`}>
      {(label || resolvedValueText) && (
        <div className={`flex items-center justify-between gap-2 ${compact ? 'mb-1' : 'mb-1.5'}`}>
          {label && (
            <span className={`${compact ? 'text-[12px]' : 'text-[13px]'} font-medium text-slate-800 dark:text-slate-200 leading-snug`}>
              {label}
            </span>
          )}
          {resolvedValueText && (
            <span
              className={`${compact ? 'text-[12px]' : 'text-[13px]'} font-mono font-semibold tabular-nums shrink-0 ${
                Math.abs(value) > 0.001 || min >= 0
                  ? ACCENT_VALUE_CLASS[accent]
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {resolvedValueText}
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleStep(-1)}
          disabled={disabled || atMin}
          aria-label={`Decrease ${safeName}`}
          data-testid={testId ? `${testId}-dec` : undefined}
          className={`${
            compact ? 'h-7 w-7' : 'h-8 w-8'
          } shrink-0 inline-flex items-center justify-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 hover:border-slate-400 dark:hover:border-slate-600 active:scale-95 transition-all disabled:opacity-35 disabled:pointer-events-none cursor-pointer`}
          title={`Decrease (${step})`}
        >
          <Minus className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} strokeWidth={2.25} />
        </button>

        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-label={safeName}
          data-testid={testId}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          onMouseUp={(e) => onCommit?.(parseFloat((e.target as HTMLInputElement).value))}
          onTouchEnd={(e) => onCommit?.(parseFloat((e.target as HTMLInputElement).value))}
          className={`flex-1 min-w-0 cursor-pointer disabled:opacity-40 ${ACCENT_RANGE_CLASS[accent]}`}
        />

        <button
          type="button"
          onClick={() => handleStep(1)}
          disabled={disabled || atMax}
          aria-label={`Increase ${safeName}`}
          data-testid={testId ? `${testId}-inc` : undefined}
          className={`${
            compact ? 'h-7 w-7' : 'h-8 w-8'
          } shrink-0 inline-flex items-center justify-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 hover:border-slate-400 dark:hover:border-slate-600 active:scale-95 transition-all disabled:opacity-35 disabled:pointer-events-none cursor-pointer`}
          title={`Increase (+${step})`}
        >
          <Plus className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} strokeWidth={2.25} />
        </button>
      </div>

      {(leftCue || rightCue) && (
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 px-9 select-none">
          <span>{leftCue || ''}</span>
          <span>{rightCue || ''}</span>
        </div>
      )}
    </div>
  );
};
