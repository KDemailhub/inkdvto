import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkPlus,
  CalendarClock,
  Check,
  Cloud,
  CloudOff,
  Keyboard,
  PenTool,
  RefreshCw,
  SplitSquareHorizontal,
  Trash2,
  UserCheck,
  ZoomIn,
} from 'lucide-react';
import { InputMode } from '../utils/deviceErgonomics';
import { Handedness } from '../utils/tabletGestures';
import {
  VisitRecordKind,
  VisitTimelineFilter,
  VisitTimelineSummary,
  filterVisitTimeline,
  formatShortVisitDate,
  suggestNextEntryName,
  toIsoDateString,
} from '../utils/visitHistory';
import { formatShortClockTime } from '../utils/autoSavePolicy';

export interface SaveVisitEntryInput {
  name: string;
  kind: 'visit' | 'plan';
  visitDate: string;
  note: string;
}

interface VisitHistoryPanelProps {
  items: VisitTimelineSummary[];
  activeId: string;
  onSelect: (id: string) => void;
  onSaveNew: (input: SaveVisitEntryInput) => void;
  onUpdateEntry?: (id: string) => void;
  onDeleteEntry?: (id: string) => void;
  cloudCaseLabel?: string | null;
  onOpenCloudPortal?: () => void;
  onSyncCloud?: () => void;
  savingCloud?: boolean;
  autoSaveEnabled?: boolean;
  onToggleAutoSave?: () => void;
  lastCloudSavedAt?: number | null;
  hasUnsavedChanges?: boolean;
  splitActive: boolean;
  onToggleSplit: () => void;
  // Compact ergonomics controls tucked cleanly inside the drawer
  zoom: number;
  onFitScreen: () => void;
  inputMode: InputMode;
  stylusDetected: boolean;
  onToggleInputMode: () => void;
  handedness: Handedness;
  onToggleHandedness: () => void;
  hasShortcuts: boolean;
  onOpenShortcuts: () => void;
  onLaunchPatientMode: () => void;
}

export const VisitHistoryPanel: React.FC<VisitHistoryPanelProps> = ({
  items,
  activeId,
  onSelect,
  onSaveNew,
  onUpdateEntry,
  onDeleteEntry,
  cloudCaseLabel,
  onOpenCloudPortal,
  onSyncCloud,
  savingCloud = false,
  autoSaveEnabled = true,
  onToggleAutoSave,
  lastCloudSavedAt = null,
  hasUnsavedChanges = false,
  splitActive,
  onToggleSplit,
  zoom,
  onFitScreen,
  inputMode,
  stylusDetected,
  onToggleInputMode,
  handedness,
  onToggleHandedness,
  hasShortcuts,
  onOpenShortcuts,
  onLaunchPatientMode,
}) => {
  const [filter, setFilter] = useState<VisitTimelineFilter>('all');
  const [composerOpen, setComposerOpen] = useState<boolean>(false);
  const [entryKind, setEntryKind] = useState<'visit' | 'plan'>('visit');
  const [entryName, setEntryName] = useState<string>('');
  const [entryDate, setEntryDate] = useState<string>(() => toIsoDateString());
  const [entryNote, setEntryNote] = useState<string>('');

  const filteredItems = useMemo(
    () => filterVisitTimeline(items, filter),
    [items, filter]
  );

  const visitCount = useMemo(
    () => items.filter((i) => i.kind === 'baseline' || i.kind === 'visit').length,
    [items]
  );
  const planCount = useMemo(
    () => items.filter((i) => i.kind === 'plan').length,
    [items]
  );

  const activeItem = useMemo(
    () => items.find((i) => i.id === activeId) || null,
    [items, activeId]
  );

  const openComposer = (kind: 'visit' | 'plan') => {
    setEntryKind(kind);
    const suggested = suggestNextEntryName(items, kind);
    // When saving a new Treatment Plan while on a specific Follow-Up Visit, prefix with that Visit for clarity
    const visitLinkedName =
      kind === 'plan' && activeItem && activeItem.kind === 'visit'
        ? `${activeItem.name.split('·')[0].trim()} · ${suggested}`
        : suggested;
    setEntryName(visitLinkedName);
    setEntryDate(
      kind === 'plan' && activeItem?.visitDate
        ? activeItem.visitDate
        : toIsoDateString()
    );
    setEntryNote('');
    setComposerOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = entryName.trim() || suggestNextEntryName(items, entryKind);
    onSaveNew({
      name: cleanName,
      kind: entryKind,
      visitDate: entryDate || toIsoDateString(),
      note: entryNote.trim(),
    });
    setComposerOpen(false);
    setEntryNote('');
  };

  const getKindText = (kind: VisitRecordKind) => {
    if (kind === 'baseline') return 'Baseline (T0)';
    if (kind === 'visit') return 'Clinical Visit';
    return 'Treatment Plan';
  };

  const lastSavedClock = formatShortClockTime(lastCloudSavedAt);

  return (
    <div data-testid="visit-history-panel" className="flex flex-col gap-3 text-slate-900 dark:text-slate-100">
      {/* Cloud Sync & 5-Minute Auto-Save Strip */}
      <div className="flex flex-col gap-1.5 pb-2.5 border-b border-slate-200 dark:border-white/[0.09] text-[12px]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 text-slate-700 dark:text-slate-300">
            {cloudCaseLabel ? (
              <>
                <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate font-semibold text-emerald-800 dark:text-emerald-200">
                  {cloudCaseLabel}
                </span>
              </>
            ) : (
              <>
                <CloudOff className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                <span className="truncate text-slate-600 dark:text-slate-400">
                  Local preview · Open a case to sync
                </span>
              </>
            )}
          </div>
          {cloudCaseLabel && onSyncCloud ? (
            <button
              type="button"
              data-testid="visit-sync-now-btn"
              disabled={savingCloud}
              onClick={onSyncCloud}
              className="text-[12px] font-semibold text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-emerald-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {savingCloud ? 'Syncing…' : 'Sync Now'}
            </button>
          ) : (
            onOpenCloudPortal && (
              <button
                type="button"
                onClick={onOpenCloudPortal}
                className="text-[12px] font-semibold text-sky-700 hover:text-sky-900 dark:text-sky-300 dark:hover:text-sky-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Open Cases
              </button>
            )
          )}
        </div>

        {/* Auto-Save (5 min) Control Row */}
        <div className="flex items-center justify-between gap-2 text-[11.5px]">
          <span className="text-slate-500 dark:text-slate-400 truncate">
            {cloudCaseLabel
              ? lastSavedClock
                ? `Saved ${lastSavedClock}${hasUnsavedChanges ? ' · Edits pending' : ''}`
                : hasUnsavedChanges
                ? 'Unsaved edits · Auto-saves every 5m'
                : 'Cloud database connected'
              : 'Auto-save activates when a cloud case is open'}
          </span>
          {onToggleAutoSave && (
            <button
              type="button"
              data-testid="cloud-autosave-toggle"
              role="switch"
              aria-checked={autoSaveEnabled}
              onClick={onToggleAutoSave}
              className={`px-2 py-0.5 rounded-md font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                autoSaveEnabled
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-400/16 dark:border-emerald-400/45 dark:text-emerald-200'
                  : 'bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-white/[0.04] dark:border-white/[0.1] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Auto-Save: {autoSaveEnabled ? 'ON' : 'OFF'}
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs + Quick Compare Baseline Action */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filter visit history and plans"
          className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 border border-slate-200 dark:bg-white/[0.04] dark:border-white/[0.08]"
        >
          {(
            [
              ['all', `All (${items.length})`],
              ['visits', `Visits (${visitCount})`],
              ['plans', `Plans (${planCount})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              data-testid={`visit-filter-${key}`}
              onClick={() => setFilter(key)}
              className={`px-2.5 py-1 rounded-md text-[12px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                filter === key
                  ? 'bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleSplit}
          className={`h-8 px-2.5 rounded-lg text-[12px] font-semibold border flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            splitActive
              ? 'bg-sky-50 border-sky-400 text-sky-800 dark:bg-sky-400/20 dark:border-sky-400/60 dark:text-sky-200'
              : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950 hover:bg-slate-200 dark:bg-white/[0.04] dark:border-white/[0.1] dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/[0.09]'
          }`}
        >
          <SplitSquareHorizontal className="w-3.5 h-3.5" />
          <span>{splitActive ? 'Split On' : 'Compare'}</span>
        </button>
      </div>

      {/* Chronological Visit & Plan Timeline */}
      <div
        data-testid="visit-timeline-list"
        className="divide-y divide-slate-200 dark:divide-white/[0.07] rounded-xl border border-slate-200 dark:border-white/[0.09] bg-slate-50/90 dark:bg-slate-950/45 max-h-[176px] overflow-y-auto"
      >
        {filteredItems.map((item) => {
          const isActive = item.id === activeId;
          const dateLabel = formatShortVisitDate(item.visitDate);
          const isBaseline = item.kind === 'baseline';

          return (
            <div
              key={item.id}
              data-testid={`scenario-option-${item.id}`}
              className={`px-3 py-2 flex items-start justify-between gap-2 transition-colors ${
                isActive ? 'bg-sky-50 dark:bg-sky-400/[0.12]' : 'hover:bg-slate-100 dark:hover:bg-white/[0.04]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(item.id)}
                className="flex-1 min-w-0 text-left group cursor-pointer"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`text-[13px] font-semibold truncate ${
                      isActive
                        ? 'text-sky-800 dark:text-sky-200'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {item.name}
                  </span>
                  {isActive && (
                    <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300 whitespace-nowrap shrink-0 flex items-center gap-0.5">
                      <Check className="w-3.5 h-3.5" />
                      Active
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center flex-wrap gap-1.5 text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <span
                    className={
                      item.kind === 'visit'
                        ? 'text-emerald-700 dark:text-emerald-300/90 font-medium'
                        : item.kind === 'baseline'
                        ? 'text-slate-600 dark:text-slate-300 font-medium'
                        : 'text-sky-700 dark:text-sky-300/90 font-medium'
                    }
                  >
                    {getKindText(item.kind)}
                  </span>
                  {dateLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{dateLabel}</span>
                    </>
                  )}
                  {item.syncedToCloud && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400/90">Cloud</span>
                    </>
                  )}
                </div>
                {item.note && (
                  <p className="mt-0.5 text-[11.5px] text-slate-600 dark:text-slate-300/85 line-clamp-1">
                    {item.note}
                  </p>
                )}
              </button>

              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                {isActive && !isBaseline && onUpdateEntry && (
                  <button
                    type="button"
                    aria-label={`Update ${item.name} with current edits`}
                    title="Update this entry with current edits"
                    onClick={() => onUpdateEntry(item.id)}
                    className="h-7 px-2 rounded-lg bg-white hover:bg-sky-50 border border-slate-300 dark:bg-white/[0.06] dark:hover:bg-sky-400/20 dark:border-white/[0.1] text-[11.5px] font-semibold text-slate-800 hover:text-sky-800 dark:text-slate-200 dark:hover:text-sky-200 flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                )}
                {!isBaseline && onDeleteEntry && (
                  <button
                    type="button"
                    aria-label={`Delete ${item.name}`}
                    title={`Delete ${item.name}`}
                    onClick={() => onDeleteEntry(item.id)}
                    className="w-7 h-7 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-300 dark:hover:bg-rose-500/15 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Record New Visit / Save Treatment Plan Composer */}
      {composerOpen ? (
        <form
          data-testid="visit-composer-form"
          onSubmit={handleSubmit}
          className="p-3 rounded-xl bg-slate-50 border border-sky-400 dark:bg-slate-950/75 dark:border-sky-400/40 flex flex-col gap-2"
        >
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-200/70 border border-slate-300 dark:bg-white/[0.04] dark:border-white/[0.08]">
            <button
              type="button"
              data-testid="composer-kind-visit"
              onClick={() => {
                setEntryKind('visit');
                setEntryName(suggestNextEntryName(items, 'visit'));
              }}
              className={`min-h-[34px] rounded-md text-[12px] font-semibold transition-colors cursor-pointer ${
                entryKind === 'visit'
                  ? 'bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Follow-Up Visit
            </button>
            <button
              type="button"
              data-testid="composer-kind-plan"
              onClick={() => {
                setEntryKind('plan');
                setEntryName(suggestNextEntryName(items, 'plan'));
              }}
              className={`min-h-[34px] rounded-md text-[12px] font-semibold transition-colors cursor-pointer ${
                entryKind === 'plan'
                  ? 'bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Treatment Plan
            </button>
          </div>

          <div className="grid grid-cols-[1fr_auto] gap-1.5">
            <input
              type="text"
              aria-label="Visit or plan title"
              placeholder={
                entryKind === 'visit'
                  ? 'e.g. Visit 2 · Month 3 Review'
                  : 'e.g. Plan C: IPR + Elastics'
              }
              value={entryName}
              onChange={(e) => setEntryName(e.target.value)}
              className="min-w-0 h-9 bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.14] focus:border-sky-500 rounded-lg px-2.5 text-[13px] text-slate-900 dark:text-white focus:outline-none"
              autoFocus
            />
            <input
              type="date"
              aria-label="Visit date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="h-9 bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.14] focus:border-sky-500 rounded-lg px-2 text-[12px] text-slate-800 dark:text-slate-200 font-mono focus:outline-none"
            />
          </div>

          <input
            type="text"
            aria-label="Short clinical note"
            placeholder="Optional note (e.g. 0.016 NiTi, Class II elastics)"
            value={entryNote}
            onChange={(e) => setEntryNote(e.target.value)}
            className="w-full h-9 bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] focus:border-sky-500 rounded-lg px-2.5 text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />

          <div className="flex items-center justify-end gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="min-h-[36px] px-3 rounded-lg bg-slate-200 dark:bg-white/[0.05] text-[12.5px] font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="composer-submit-btn"
              className="min-h-[36px] px-3.5 rounded-lg bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950 text-[12.5px] font-bold hover:brightness-105 cursor-pointer"
            >
              {entryKind === 'visit' ? 'Save Visit' : 'Save Plan'}
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="record-new-visit-btn"
            onClick={() => openComposer('visit')}
            className="min-h-[40px] px-2.5 rounded-xl text-[12.5px] font-semibold bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-400/14 dark:border-emerald-400/40 dark:text-emerald-200 dark:hover:bg-emerald-400/24 flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          >
            <CalendarClock className="w-4 h-4 shrink-0" />
            <span>+ Record Visit</span>
          </button>
          <button
            type="button"
            data-testid="save-new-plan-btn"
            onClick={() => openComposer('plan')}
            className="min-h-[40px] px-2.5 rounded-xl text-[12.5px] font-semibold bg-sky-50 border border-sky-300 text-sky-800 hover:bg-sky-100 dark:bg-sky-400/14 dark:border-sky-400/40 dark:text-sky-200 dark:hover:bg-sky-400/24 flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          >
            <BookmarkPlus className="w-4 h-4 shrink-0" />
            <span>+ Save Plan</span>
          </button>
        </div>
      )}

      {/* Chairside Ergonomics & Quick Launch */}
      <div className="pt-2.5 border-t border-slate-200 dark:border-white/[0.09] grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onFitScreen}
          className="min-h-[38px] px-2.5 rounded-xl bg-slate-100 border border-slate-200 text-[12.5px] font-mono tabular-nums text-slate-800 hover:bg-slate-200 dark:bg-white/[0.04] dark:border-white/[0.09] dark:text-slate-200 dark:hover:bg-white/[0.1] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
          <span>Fit ({Math.round(zoom * 100)}%)</span>
        </button>

        <button
          type="button"
          data-testid="drawer-handedness-toggle"
          onClick={onToggleHandedness}
          className="min-h-[38px] px-2.5 rounded-xl bg-slate-100 border border-slate-200 text-[12.5px] font-semibold text-slate-800 hover:bg-slate-200 dark:bg-white/[0.04] dark:border-white/[0.09] dark:text-slate-200 dark:hover:bg-white/[0.1] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
          <span>{handedness === 'left' ? 'Left Hand' : 'Right Hand'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleInputMode}
          className={`min-h-[38px] px-2.5 rounded-xl text-[12.5px] font-semibold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            inputMode === 'stylus_only'
              ? 'bg-amber-50 border-amber-400 text-amber-800 dark:bg-amber-400/18 dark:border-amber-400/60 dark:text-amber-200'
              : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200 dark:bg-white/[0.04] dark:border-white/[0.09] dark:text-slate-200 dark:hover:bg-white/[0.1]'
          }`}
        >
          <PenTool className="w-3.5 h-3.5" />
          <span>
            {inputMode === 'stylus_only'
              ? 'Stylus Lock'
              : stylusDetected
              ? 'Smart Pen'
              : 'Pen + Touch'}
          </span>
        </button>

        {hasShortcuts && (
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="min-h-[38px] px-2.5 rounded-xl bg-slate-100 border border-slate-200 text-[12.5px] font-semibold text-slate-800 hover:bg-slate-200 dark:bg-white/[0.04] dark:border-white/[0.09] dark:text-slate-200 dark:hover:bg-white/[0.1] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
            <span>Shortcuts</span>
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={onLaunchPatientMode}
        className="min-h-[42px] w-full rounded-xl bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950 text-[13px] font-bold hover:brightness-105 active:scale-[0.98] flex items-center justify-center gap-2 transition-all cursor-pointer"
      >
        <UserCheck className="w-4 h-4" />
        <span>Present in Patient View</span>
      </button>
    </div>
  );
};
