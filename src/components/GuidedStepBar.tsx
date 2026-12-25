import React from 'react';
import { Check, ChevronRight, ChevronDown, ChevronUp, Compass, SlidersHorizontal } from 'lucide-react';
import { GuidedStep } from '../utils/uiPreferences';

export interface GuidedStepBarProps {
  steps: GuidedStep[];
  nextStepHelper: string;
  onSelectStep?: (stepId: string) => void;
  studioName?: string;
  hasCollapsibleRibbon?: boolean;
  ribbonExpanded?: boolean;
  onToggleRibbon?: () => void;
}

export const GuidedStepBar: React.FC<GuidedStepBarProps> = ({
  steps,
  nextStepHelper,
  onSelectStep,
  hasCollapsibleRibbon = false,
  ribbonExpanded = false,
  onToggleRibbon,
}) => {
  if (!steps.length) return null;

  return (
    <div
      data-testid="guided-step-bar"
      className="w-full shrink-0 border-b border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-2.5 sm:px-4 py-1.5 z-25"
    >
      <div className="flex items-center justify-between gap-2 max-w-[1440px] mx-auto">
        {/* Numbered step sequence */}
        <nav
          aria-label="Guided workflow steps"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 min-w-0"
        >
          {steps.map((step, idx) => {
            const isCurrent = step.status === 'current';
            const isCompleted = step.status === 'completed';
            return (
              <React.Fragment key={step.id}>
                <button
                  type="button"
                  disabled={step.disabled}
                  onClick={() => onSelectStep?.(step.id)}
                  data-testid={`guided-step-${step.id}`}
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[12px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer border ${
                    isCurrent
                      ? 'bg-sky-600 text-white border-sky-600 shadow-xs dark:bg-sky-500 dark:border-sky-400 dark:text-slate-950'
                      : isCompleted
                      ? 'bg-emerald-50/90 text-emerald-800 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 dark:hover:bg-emerald-500/25'
                      : 'bg-slate-100/90 text-slate-600 border-slate-200/90 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800'
                  } disabled:opacity-45 disabled:cursor-not-allowed`}
                >
                  <span
                    className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold shrink-0 ${
                      isCurrent
                        ? 'bg-white/25 text-white dark:bg-slate-950/25 dark:text-slate-950'
                        : isCompleted
                        ? 'bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950'
                        : 'bg-white text-slate-700 border border-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {isCompleted ? <Check className="w-2.5 h-2.5" strokeWidth={3} /> : step.number}
                  </span>
                  <span>{step.label}</span>
                </button>
                {idx < steps.length - 1 && (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600 shrink-0" />
                )}
              </React.Fragment>
            );
          })}
        </nav>

        {/* Right Zone: Slim Next Step Helper + Collapsible Studio Controls Toggle */}
        <div className="flex items-center gap-1.5 shrink-0 min-w-0 max-w-[48%] lg:max-w-[44%]">
          {nextStepHelper && (
            <div
              data-testid="guided-next-step"
              className="hidden md:flex items-center gap-1.5 h-7 text-[12px] text-slate-700 dark:text-slate-200 bg-sky-50/90 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-500/25 rounded-lg px-2.5 min-w-0"
            >
              <Compass className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="font-semibold text-sky-800 dark:text-sky-300 shrink-0">Next:</span>
              <span className="truncate font-medium" title={nextStepHelper}>
                {nextStepHelper}
              </span>
            </div>
          )}

          {hasCollapsibleRibbon && onToggleRibbon && (
            <button
              type="button"
              data-testid="guided-ribbon-toggle-btn"
              aria-expanded={ribbonExpanded}
              onClick={onToggleRibbon}
              title={
                ribbonExpanded
                  ? 'Collapse studio toolbar ribbon to maximize canvas space'
                  : 'Expand full studio toolbar ribbon (views, compare, quick actions)'
              }
              className={`h-7 px-2.5 rounded-lg text-[12px] font-semibold border inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                ribbonExpanded
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-200 dark:text-slate-950 dark:border-slate-200 shadow-xs'
                  : 'bg-slate-100 text-slate-700 border-slate-300/90 hover:bg-slate-200/80 hover:text-slate-950 dark:bg-slate-800/90 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">
                {ribbonExpanded ? 'Hide Bar' : 'Controls'}
              </span>
              {ribbonExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
