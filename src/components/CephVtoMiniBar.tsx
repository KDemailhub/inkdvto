import React, { useMemo } from 'react';
import {
  RotateCcw,
  Sparkles,
  Tag,
  X,
  Eye,
  TrendingUp,
  Scissors,
  SlidersHorizontal,
  Table2,
} from 'lucide-react';
import {
  CephGrowthPattern,
  CephGrowthVelocity,
  CephVtoPlanData,
  NormPackId,
  classifyVtoDeltaTrajectory,
} from '../utils/cephMath';
import {
  CEPH_GROWTH_VTO_PRESETS,
  CEPH_SURGICAL_VTO_PRESETS,
  CEPH_VTO_PRESETS,
  CephVtoPreset,
  CephVtoResult,
  suggestGrowthPatternFromCeph,
} from '../utils/cephVto';
import { Handedness } from '../utils/tabletGestures';
import { StepperSlider } from './StepperSlider';

export type VtoMiniBarTab = 'dental' | 'surgical' | 'growth' | 'summary';

interface CephVtoMiniBarProps {
  open: boolean;
  onClose: () => void;
  activeTab: VtoMiniBarTab;
  onSelectTab: (tab: VtoMiniBarTab) => void;
  vtoPlan: CephVtoPlanData;
  vtoResult: CephVtoResult;
  onUpdatePlan: (patch: Partial<CephVtoPlanData>, recordHistory?: boolean) => void;
  /** Instant 1:1 scrub callback (skips spring chase & root App re-render during drag) */
  onScrubPlan?: (patch: Partial<CephVtoPlanData>) => void;
  /** Commit final scrubbed VTO plan into history once on pointerUp / keyUp */
  onCommitScrub?: () => void;
  onApplyPreset: (preset: CephVtoPreset) => void;
  onResetPlan: () => void;
  hasPhoto: boolean;
  isPhotoVisibleInOverlay: boolean;
  onShowFaceOverlay: () => void;
  handedness: Handedness;
  normPack?: NormPackId;
  /** 'floating' = beside canvas in Doctor Mode · 'patient' = centered popover in Patient Mode */
  variant?: 'floating' | 'patient';
}

const isNum = (v: number | null | undefined): v is number =>
  typeof v === 'number' && Number.isFinite(v);

function fmtSigned(val: number, unit: string, isVertical = false): string {
  const r = Math.round(val * 10) / 10;
  if (isVertical) {
    if (Math.abs(r) < 0.05) return `0.0${unit}`;
    return `${r > 0 ? '↑+' : '↓−'}${Math.abs(r).toFixed(1)}${unit}`;
  }
  return `${r > 0 ? '+' : ''}${r.toFixed(unit === '°' ? 0 : 1)}${unit}`;
}

export const CephVtoMiniBar: React.FC<CephVtoMiniBarProps> = ({
  open,
  onClose,
  activeTab,
  onSelectTab,
  vtoPlan,
  vtoResult,
  onUpdatePlan,
  onScrubPlan,
  onCommitScrub,
  onApplyPreset,
  onResetPlan,
  hasPhoto,
  isPhotoVisibleInOverlay,
  onShowFaceOverlay,
  handedness,
  normPack = 'default',
  variant = 'floating',
}) => {
  const suggestedPattern = useMemo(
    () => suggestGrowthPatternFromCeph(vtoResult.t1Values),
    [vtoResult.t1Values]
  );

  if (!open) return null;

  const hasDental =
    vtoPlan.enabled &&
    (Math.abs(vtoPlan.u1ApMm) > 0.05 ||
      Math.abs(vtoPlan.u1VertMm) > 0.05 ||
      Math.abs(vtoPlan.u1TorqueDeg) > 0.05 ||
      Math.abs(vtoPlan.l1ApMm) > 0.05 ||
      Math.abs(vtoPlan.l1VertMm || 0) > 0.05 ||
      Math.abs(vtoPlan.l1TorqueDeg) > 0.05 ||
      Math.abs(vtoPlan.mandAutorotDeg) > 0.05);

  const hasSurgical =
    vtoPlan.enabled &&
    (Math.abs(vtoPlan.lefortApMm) > 0.05 ||
      Math.abs(vtoPlan.lefortVertMm) > 0.05 ||
      Math.abs(vtoPlan.bssoApMm) > 0.05 ||
      Math.abs(vtoPlan.bssoVertMm || 0) > 0.05 ||
      Math.abs(vtoPlan.genioApMm) > 0.05 ||
      Math.abs(vtoPlan.genioVertMm || 0) > 0.05);

  const hasGrowth = vtoPlan.enabled && (vtoPlan.growthYears || 0) > 0.05;

  const showShiftTags = vtoPlan.showShiftTags !== false;
  const growthYears = vtoPlan.growthYears || 0;
  const growthPattern: CephGrowthPattern = vtoPlan.growthPattern || 'neutral';
  const growthVelocity: CephGrowthVelocity = vtoPlan.growthVelocity || 'female';

  const containerPositionCls =
    variant === 'patient'
      ? 'w-[min(372px,calc(100vw-24px))]'
      : `absolute bottom-[74px] sm:bottom-auto sm:top-2.5 z-35 w-[calc(100%-16px)] max-w-[376px] sm:w-[348px] left-1/2 -translate-x-1/2 sm:translate-x-0 ${
          handedness === 'left'
            ? 'sm:left-3 sm:right-auto'
            : 'sm:left-auto sm:right-3'
        }`;

  const emitScrub = (patch: Partial<CephVtoPlanData>) => {
    if (onScrubPlan) {
      onScrubPlan(patch);
    } else {
      onUpdatePlan(patch, false);
    }
  };

  const emitCommit = () => {
    if (onCommitScrub) {
      onCommitScrub();
    } else {
      onUpdatePlan({}, true);
    }
  };

  const renderMiniSlider = (
    field: keyof CephVtoPlanData,
    label: string,
    min: number,
    max: number,
    step: number,
    unit: string,
    accent: 'violet' | 'amber' | 'emerald',
    isVertical = false,
    leftCue?: string,
    rightCue?: string
  ) => {
    const val = Number(vtoPlan[field] || 0);
    return (
      <StepperSlider
        key={field}
        compact
        label={label}
        value={val}
        min={min}
        max={max}
        step={step}
        accent={accent}
        valueText={fmtSigned(val, unit, isVertical)}
        leftCue={leftCue}
        rightCue={rightCue}
        testId={`ceph-vto-slider-${field}`}
        onChange={(nextVal) => emitScrub({ enabled: true, [field]: nextVal })}
        onCommit={() => emitCommit()}
      />
    );
  };

  return (
    <section
      data-testid="ceph-vto-minibar"
      aria-label="Treatment Simulation Controls"
      className={`${containerPositionCls} rounded-2xl chairside-drawer-glass text-slate-900 dark:text-slate-100 animate-hud-rise overflow-hidden ${
        variant === 'patient'
          ? 'max-h-[calc(100dvh-190px)]'
          : 'max-h-[calc(100%-82px)]'
      } flex flex-col`}
    >
      {/* Header Row: Simulation Master Toggle · Ghost · Tags · Reset · Close */}
      <div className="px-3 py-2.5 border-b border-slate-200 dark:border-white/[0.09] flex items-center justify-between gap-1.5 shrink-0">
        <button
          type="button"
          data-testid="ceph-vto-toggle-btn"
          onClick={() => onUpdatePlan({ enabled: !vtoPlan.enabled }, true)}
          className={`h-8 px-2.5 rounded-lg text-[12px] font-bold border flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
            vtoPlan.enabled
              ? 'bg-violet-600 text-white border-violet-600 dark:bg-violet-400 dark:text-slate-950 dark:border-violet-200'
              : 'bg-violet-50 border-violet-300 text-violet-800 hover:bg-violet-100 dark:bg-violet-400/12 dark:border-violet-400/35 dark:text-violet-200 dark:hover:bg-violet-400/22'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{vtoPlan.enabled ? 'Simulation ON' : 'Simulation OFF'}</span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {variant === 'floating' && (
            <>
              <button
                type="button"
                data-testid="vto-toggle-ghost"
                title="Show Before (T1) Ghost Reference"
                onClick={() =>
                  onUpdatePlan({ showT1Ghost: !vtoPlan.showT1Ghost }, false)
                }
                className={`h-8 px-2 rounded-lg text-[11.5px] font-semibold border transition-colors cursor-pointer ${
                  vtoPlan.showT1Ghost
                    ? 'bg-sky-50 border-sky-400 text-sky-800 dark:bg-sky-400/18 dark:border-sky-400/50 dark:text-sky-200'
                    : 'bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-white/[0.04] dark:border-white/[0.09] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Ghost
              </button>
              <button
                type="button"
                data-testid="vto-toggle-tags"
                title="Show mm Shift Tags on Canvas"
                onClick={() =>
                  onUpdatePlan({ showShiftTags: !showShiftTags }, false)
                }
                className={`h-8 px-2 rounded-lg text-[11.5px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                  showShiftTags
                    ? 'bg-amber-50 border-amber-400 text-amber-800 dark:bg-amber-400/18 dark:border-amber-400/50 dark:text-amber-200'
                    : 'bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-white/[0.04] dark:border-white/[0.09] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Tag className="w-3 h-3" />
                <span>mm</span>
              </button>
            </>
          )}

          <button
            type="button"
            data-testid="vto-reset-btn"
            aria-label="Reset Simulation"
            title="Reset all simulated movements"
            onClick={onResetPlan}
            className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:text-slate-950 hover:bg-slate-200 dark:bg-white/[0.04] dark:border-white/[0.09] dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/[0.1] flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="vto-minibar-close"
            aria-label="Close Simulation Panel"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/[0.1] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4-Deck Segmented Switcher: Dental · Surgical · Growth · Metrics */}
      <div className="px-3 pt-2.5 pb-1.5 shrink-0">
        <div
          role="tablist"
          aria-label="Simulation categories"
          className={`grid gap-1 p-0.5 rounded-xl bg-slate-100 border border-slate-200 dark:bg-slate-950/65 dark:border-white/[0.08] ${
            variant === 'patient' ? 'grid-cols-3' : 'grid-cols-4'
          }`}
        >
          {(
            [
              {
                id: 'dental' as const,
                label: 'Teeth',
                icon: SlidersHorizontal,
                hasActive: hasDental,
                activeCls: 'bg-violet-600 text-white dark:bg-violet-400 dark:text-slate-950',
                modifiedCls: 'text-violet-700 dark:text-violet-300',
              },
              {
                id: 'surgical' as const,
                label: 'Jaws',
                icon: Scissors,
                hasActive: hasSurgical,
                activeCls: 'bg-amber-500 text-white dark:bg-amber-400 dark:text-slate-950',
                modifiedCls: 'text-amber-700 dark:text-amber-300',
              },
              {
                id: 'growth' as const,
                label: 'Growth',
                icon: TrendingUp,
                hasActive: hasGrowth,
                activeCls: 'bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950',
                modifiedCls: 'text-emerald-700 dark:text-emerald-300',
              },
              ...(variant === 'floating'
                ? [
                    {
                      id: 'summary' as const,
                      label: 'Results',
                      icon: Table2,
                      hasActive: false,
                      activeCls: 'bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950',
                      modifiedCls: 'text-sky-700 dark:text-sky-300',
                    },
                  ]
                : []),
            ]
          ).map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`vto-tab-${tab.id}`}
                onClick={() => onSelectTab(tab.id)}
                className={`h-8 px-1.5 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                  isSelected
                    ? tab.activeCls
                    : tab.hasActive
                    ? `${tab.modifiedCls} hover:bg-white dark:hover:bg-white/[0.06]`
                    : 'text-slate-600 hover:text-slate-950 hover:bg-white dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Cross-Tab Indicator */}
      {vtoPlan.enabled &&
        ((hasDental ? 1 : 0) + (hasSurgical ? 1 : 0) + (hasGrowth ? 1 : 0) > 1 ||
          (activeTab === 'surgical' && (hasDental || hasGrowth)) ||
          (activeTab === 'dental' && (hasSurgical || hasGrowth)) ||
          (activeTab === 'growth' && (hasDental || hasSurgical))) && (
          <div
            data-testid="vto-active-layers-strip"
            className="mx-3 mb-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 border border-slate-200 dark:bg-slate-950/75 dark:border-white/[0.09] flex items-center justify-between gap-2 text-[11.5px] shrink-0"
          >
            <span className="text-slate-600 dark:text-slate-400 truncate">
              Active:{' '}
              <strong className="text-slate-900 dark:text-slate-200">
                {[
                  hasDental ? 'Teeth' : null,
                  hasSurgical ? 'Jaws' : null,
                  hasGrowth ? `Growth (+${growthYears.toFixed(1)}y)` : null,
                ]
                  .filter(Boolean)
                  .join(' + ')}
              </strong>
            </span>
            <button
              type="button"
              onClick={onResetPlan}
              className="text-sky-700 hover:text-sky-900 dark:text-sky-300 dark:hover:text-sky-200 font-semibold shrink-0 cursor-pointer"
            >
              Clear All
            </button>
          </div>
        )}

      {/* Slim Show-Face Nudge when Photo exists but is currently hidden */}
      {hasPhoto && !isPhotoVisibleInOverlay && (
        <div className="mx-3 mb-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 dark:bg-emerald-400/12 dark:border-emerald-400/30 flex items-center justify-between gap-2 text-[12px] shrink-0">
          <span className="text-emerald-900 dark:text-emerald-100 truncate font-medium">
            Switch to Overlay to watch face morph live
          </span>
          <button
            type="button"
            data-testid="vto-show-face-btn"
            onClick={onShowFaceOverlay}
            className="px-2.5 py-1 rounded-md bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950 font-bold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Show Face</span>
          </button>
        </div>
      )}

      {/* Scrollable Deck Body with Tactile − / + Stepper Sliders */}
      <div className="px-3 pb-3 pt-1 overflow-y-auto flex-1">
        {activeTab === 'dental' && (
          <div data-testid="vto-deck-dental" className="space-y-3">
            <div className="space-y-2.5">
              {renderMiniSlider('u1ApMm', 'Upper Incisor Forward / Back', -10, 8, 0.5, 'mm', 'violet', false, 'Retract', 'Advance')}
              {renderMiniSlider('u1VertMm', 'Upper Incisor Up / Down', -6, 6, 0.5, 'mm', 'violet', true, 'Extrude', 'Intrude')}
              {renderMiniSlider('l1ApMm', 'Lower Incisor Forward / Back', -8, 8, 0.5, 'mm', 'violet', false, 'Retract', 'Advance')}
              {renderMiniSlider('l1VertMm', 'Lower Incisor Up / Down', -6, 6, 0.5, 'mm', 'violet', true, 'Intrude', 'Extrude')}
              {renderMiniSlider('u1TorqueDeg', 'Upper Incisor Tilt (Torque)', -18, 18, 1, '°', 'violet', false, 'Retrocline', 'Procline')}
              {renderMiniSlider('l1TorqueDeg', 'Lower Incisor Tilt (Torque)', -16, 16, 1, '°', 'violet', false, 'Upright', 'Procline')}
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08]">
              {renderMiniSlider('mandAutorotDeg', 'Lower Jaw Rotation', -5, 5, 0.5, '°', 'violet', false, 'Close Bite', 'Open Bite')}
            </div>

            <div className="pt-2.5 border-t border-slate-200 dark:border-white/[0.08]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Quick Presets
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CEPH_VTO_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`ceph-vto-preset-${preset.id}`}
                    onClick={() => onApplyPreset(preset)}
                    className="px-2.5 py-2 rounded-lg text-left bg-slate-100 hover:bg-violet-50 border border-slate-200 hover:border-violet-400 dark:bg-white/[0.04] dark:hover:bg-violet-400/18 dark:border-white/[0.08] dark:hover:border-violet-400/45 transition-colors cursor-pointer"
                  >
                    <div className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {preset.label}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'surgical' && (
          <div data-testid="vto-deck-surgical" className="space-y-3">
            <div className="divide-y divide-slate-200 dark:divide-white/[0.08]">
              <div className="pb-3 space-y-2">
                <div className="text-[12px] font-bold text-amber-700 dark:text-amber-300 flex items-center justify-between gap-1">
                  <span>Upper Jaw (Le Fort I)</span>
                  <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {Math.abs(vtoResult.coupledLeFortAutorotDeg) >= 0.1
                      ? `Autorot ${
                          vtoResult.coupledLeFortAutorotDeg > 0 ? '+' : '−'
                        }${Math.abs(vtoResult.coupledLeFortAutorotDeg).toFixed(1)}°`
                      : 'AP & Vertical'}
                  </span>
                </div>
                {renderMiniSlider('lefortApMm', 'Forward / Back', -8, 10, 0.5, 'mm', 'amber', false, 'Setback', 'Advance')}
                {renderMiniSlider('lefortVertMm', 'Up / Down', -6, 8, 0.5, 'mm', 'amber', true, 'Downgraft', 'Impact')}
              </div>

              <div className="py-3 space-y-2">
                <div className="text-[12px] font-bold text-cyan-700 dark:text-cyan-300">
                  Lower Jaw (BSSO)
                </div>
                {renderMiniSlider('bssoApMm', 'Forward / Back', -10, 12, 0.5, 'mm', 'amber', false, 'Setback', 'Advance')}
                {renderMiniSlider('bssoVertMm', 'Up / Down', -6, 6, 0.5, 'mm', 'amber', true, 'Down', 'Up')}
              </div>

              <div className="pt-3 space-y-2">
                <div className="text-[12px] font-bold text-amber-700 dark:text-amber-200">
                  Chin (Genioplasty)
                </div>
                {renderMiniSlider('genioApMm', 'Forward / Back', -6, 10, 0.5, 'mm', 'amber', false, 'Setback', 'Advance')}
                {renderMiniSlider('genioVertMm', 'Up / Down', -6, 6, 0.5, 'mm', 'amber', true, 'Elongate', 'Reduce')}
              </div>
            </div>

            <div className="pt-2.5 border-t border-slate-200 dark:border-white/[0.08] grid grid-cols-2 gap-1.5">
              {CEPH_SURGICAL_VTO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`ceph-vto-preset-${preset.id}`}
                  onClick={() => onApplyPreset(preset)}
                  className="px-2.5 py-2 rounded-lg text-left bg-slate-100 hover:bg-amber-50 border border-slate-200 hover:border-amber-400 dark:bg-white/[0.04] dark:hover:bg-amber-400/18 dark:border-white/[0.08] dark:hover:border-amber-400/45 transition-colors cursor-pointer"
                >
                  <div className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {preset.label}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'growth' && (
          <div data-testid="vto-deck-growth" className="space-y-3">
            <StepperSlider
              compact
              label="Facial Growth Forecast"
              value={growthYears}
              min={0}
              max={4}
              step={0.5}
              accent="emerald"
              valueText={growthYears > 0 ? `+${growthYears.toFixed(1)} yrs` : '0.0 yrs'}
              testId="ceph-vto-slider-growthYears"
              onChange={(nextVal) => emitScrub({ enabled: true, growthYears: nextVal })}
              onCommit={() => emitCommit()}
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px] text-slate-600 dark:text-slate-400">
                <span className="font-medium">Growth Direction</span>
                <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                  Suggested:{' '}
                  {suggestedPattern === 'anterior'
                    ? 'Forward'
                    : suggestedPattern === 'posterior'
                    ? 'Downward'
                    : 'Balanced'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 border border-slate-200 dark:bg-slate-950/60 dark:border-white/[0.08]">
                {(
                  [
                    ['anterior', 'Forward'],
                    ['neutral', 'Balanced'],
                    ['posterior', 'Downward'],
                  ] as Array<[CephGrowthPattern, string]>
                ).map(([pat, lbl]) => (
                  <button
                    key={pat}
                    type="button"
                    data-testid={`growth-pattern-${pat}`}
                    onClick={() =>
                      onUpdatePlan(
                        {
                          enabled: true,
                          growthPattern: pat,
                          growthYears: growthYears > 0 ? growthYears : 2,
                        },
                        true
                      )
                    }
                    className={`h-8 px-1.5 rounded-md text-[12px] font-semibold truncate transition-colors cursor-pointer ${
                      growthPattern === pat
                        ? 'bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950'
                        : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 border border-slate-200 dark:bg-slate-950/60 dark:border-white/[0.08]">
              {(
                [
                  ['female', 'Female'],
                  ['male', 'Male'],
                  ['peak', 'Peak Spurt'],
                ] as Array<[CephGrowthVelocity, string]>
              ).map(([vel, lbl]) => (
                <button
                  key={vel}
                  type="button"
                  data-testid={`growth-velocity-${vel}`}
                  onClick={() =>
                    onUpdatePlan(
                      {
                        enabled: true,
                        growthVelocity: vel,
                        growthYears: growthYears > 0 ? growthYears : 2,
                      },
                      true
                    )
                  }
                  className={`h-7 px-1.5 rounded-md text-[12px] font-semibold transition-colors cursor-pointer ${
                    growthVelocity === vel
                      ? 'bg-emerald-50 border border-emerald-400 text-emerald-800 dark:bg-emerald-400/25 dark:border-emerald-400/60 dark:text-emerald-200'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08] grid grid-cols-4 gap-1 text-center font-mono tabular-nums">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Nose</div>
                <div className="text-[12.5px] font-bold text-emerald-700 dark:text-emerald-300">
                  +{vtoResult.growthSummary.noseMm.toFixed(1)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Max AP</div>
                <div className="text-[12.5px] font-bold text-emerald-700 dark:text-emerald-300">
                  +{vtoResult.growthSummary.maxillaApMm.toFixed(1)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Mand AP</div>
                <div className="text-[12.5px] font-bold text-emerald-700 dark:text-emerald-300">
                  +{vtoResult.growthSummary.mandibleApMm.toFixed(1)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Vert</div>
                <div className="text-[12.5px] font-bold text-emerald-700 dark:text-emerald-300">
                  +{vtoResult.growthSummary.verticalMm.toFixed(1)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {CEPH_GROWTH_VTO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`ceph-vto-preset-${preset.id}`}
                  onClick={() => onApplyPreset(preset)}
                  className="px-2.5 py-2 rounded-lg text-left bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-400 dark:bg-white/[0.04] dark:hover:bg-emerald-400/18 dark:border-white/[0.08] dark:hover:border-emerald-400/45 transition-colors cursor-pointer"
                >
                  <div className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {preset.label}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'summary' && (
          <div data-testid="vto-deck-summary" className="space-y-2">
            <div className="divide-y divide-slate-200 dark:divide-white/[0.06] rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-slate-950/55 text-[12px]">
              <div className="px-3 py-2 flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400">
                <span>Measurement</span>
                <span>Before &rarr; After</span>
              </div>
              {vtoResult.comparisonRows
                .filter((r) =>
                  ['SNA', 'SNB', 'ANB', 'SNPog', 'FMA', 'U1SN', 'IMPA', 'Overjet', 'ULE', 'LLE'].includes(
                    r.key
                  )
                )
                .map((row) => {
                  const traj = classifyVtoDeltaTrajectory(row.key, row.t1, row.t2, normPack);
                  const deltaCls =
                    traj === 'improved'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : traj === 'worsened'
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-slate-600 dark:text-slate-300';
                  return (
                    <div
                      key={row.key}
                      className="px-3 py-1.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-800 dark:text-slate-300 font-medium truncate">
                        {row.label}
                      </span>
                      <span className="font-mono tabular-nums whitespace-nowrap">
                        <span className="text-slate-500 dark:text-slate-400">
                          {isNum(row.t1) ? row.t1.toFixed(1) : '—'}
                        </span>
                        <span className="text-slate-400 dark:text-slate-600 mx-1">&rarr;</span>
                        <strong className="text-sky-700 dark:text-sky-300">
                          {isNum(row.t2) ? `${row.t2.toFixed(1)}${row.unit}` : '—'}
                        </strong>
                        {isNum(row.delta) && Math.abs(row.delta) >= 0.05 && (
                          <span className={`ml-1 font-semibold ${deltaCls}`}>
                            ({row.delta > 0 ? '+' : ''}
                            {row.delta.toFixed(1)})
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
