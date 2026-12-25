import React, { useRef } from 'react';
import {
  Undo2,
  Redo2,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  X,
  PanelLeftOpen,
  PanelRightOpen,
  Wrench,
} from 'lucide-react';
import {
  Handedness,
  DrawerSide,
  clampRadialMenuPosition,
  detectEdgeSwipeClose,
} from '../utils/tabletGestures';

export interface RailToolItem {
  id: string;
  label: string;
  shortLabel: string;
  title: string;
  shortcut?: string;
  hint?: string;
  icon: React.ReactNode;
  accent?: 'sky' | 'amber' | 'emerald' | 'violet';
  hidden?: boolean;
}

export interface RailActionItem {
  id: string;
  label: string;
  title: string;
  shortcut?: string;
  hint?: string;
  icon: React.ReactNode;
  active?: boolean;
  accent?: 'sky' | 'emerald' | 'amber' | 'violet';
  showLabel?: boolean;
  testId?: string;
  onClick: () => void;
}

interface FloatingToolRailProps {
  handedness: Handedness;
  onToggleHandedness: () => void;
  tools: RailToolItem[];
  activeTool: string;
  onSelectTool: (id: string) => void;
  quickActions?: RailActionItem[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  railExpanded: boolean;
  onToggleExpand: () => void;
  railCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const FloatingToolRail: React.FC<FloatingToolRailProps> = ({
  handedness,
  onToggleHandedness,
  tools,
  activeTool,
  onSelectTool,
  quickActions = [],
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  railExpanded,
  onToggleExpand,
  railCollapsed,
  onToggleCollapse,
}) => {
  const railSideClass =
    handedness === 'right' ? 'left-1.5 sm:left-3' : 'right-1.5 sm:right-3';
  const visibleTools = tools.filter((t) => !t.hidden);

  if (railCollapsed) {
    return (
      <div
        className={`absolute top-1/2 -translate-y-1/2 ${railSideClass} z-30`}
        data-testid="floating-tool-rail-collapsed"
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand Tool Rail"
          title="Open Floating Tool Rail"
          className="min-w-[44px] min-h-[44px] sm:min-w-[48px] sm:min-h-[48px] rounded-2xl bg-white/95 dark:bg-slate-900/85 border border-slate-300 dark:border-white/[0.12] shadow-lg dark:shadow-[0_12px_36px_rgba(0,0,0,0.65)] backdrop-blur-2xl text-sky-700 dark:text-sky-400 hover:bg-slate-50 dark:hover:bg-slate-800/90 active:scale-95 transition-all flex items-center justify-center"
        >
          <Wrench className="w-5 h-5" />
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="floating-tool-rail"
      className={`absolute top-1/2 -translate-y-1/2 ${railSideClass} z-30 flex flex-col gap-0.5 sm:gap-1 p-1 sm:p-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/80 border border-slate-300 dark:border-white/[0.09] shadow-xl dark:shadow-[0_16px_44px_rgba(0,0,0,0.68)] backdrop-blur-2xl max-h-[calc(100%-88px)] overflow-y-auto no-scrollbar transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]`}
    >
      {/* Primary Stylus Tools */}
      <div className="flex flex-col gap-1">
        {visibleTools.map((t) => {
          const isActive = activeTool === t.id;
          const activeClass =
            t.accent === 'amber'
              ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
              : t.accent === 'emerald'
              ? 'bg-gradient-to-b from-emerald-400 to-emerald-500 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.35)]'
              : 'bg-gradient-to-b from-sky-400 to-sky-500 text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.35)]';

          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTool(t.id)}
              aria-label={t.label}
              title={t.title}
              className={`min-h-[44px] ${
                railExpanded ? 'px-3 justify-start gap-2.5' : 'min-w-[44px] justify-center'
              } rounded-xl text-xs font-semibold flex items-center transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                isActive
                  ? activeClass
                  : 'text-slate-300 hover:text-white hover:bg-white/[0.07]'
              }`}
            >
              <span className="shrink-0">{t.icon}</span>
              {railExpanded && <span>{t.shortLabel}</span>}
            </button>
          );
        })}
      </div>

      {/* Contextual Quick Actions (e.g. Snap to Arch, Pins Toggle, Guide, Reset) */}
      {quickActions.length > 0 && (
        <>
          <div className="h-px bg-white/[0.08] my-0.5 mx-1" />
          <div className="flex flex-col gap-1">
            {quickActions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={act.onClick}
                aria-label={act.label}
                title={act.title}
                className={`min-h-[44px] ${
                  railExpanded ? 'px-3 justify-start gap-2.5' : 'min-w-[44px] justify-center'
                } rounded-xl text-xs font-medium flex items-center transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                  act.accent === 'emerald'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 hover:bg-emerald-500/30'
                    : act.active
                    ? 'bg-white/[0.11] text-sky-300'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <span className="shrink-0">{act.icon}</span>
                {railExpanded && <span>{act.label}</span>}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="h-px bg-white/[0.08] my-0.5 mx-1" />

      {/* Universal Undo / Redo */}
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo"
          title="Undo (2-finger tap or Ctrl+Z)"
          className={`min-h-[44px] ${
            railExpanded ? 'px-3 justify-start gap-2.5' : 'min-w-[44px] justify-center'
          } rounded-xl text-xs font-medium flex items-center transition-all active:scale-95 whitespace-nowrap shrink-0 ${
            canUndo
              ? 'text-slate-200 hover:text-white hover:bg-white/[0.07]'
              : 'text-slate-600 cursor-not-allowed'
          }`}
        >
          <Undo2 className="w-4 h-4 shrink-0" />
          {railExpanded && <span>Undo</span>}
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo"
          title="Redo (3-finger tap or Ctrl+Shift+Z)"
          className={`min-h-[44px] ${
            railExpanded ? 'px-3 justify-start gap-2.5' : 'min-w-[44px] justify-center'
          } rounded-xl text-xs font-medium flex items-center transition-all active:scale-95 whitespace-nowrap shrink-0 ${
            canRedo
              ? 'text-slate-200 hover:text-white hover:bg-white/[0.07]'
              : 'text-slate-600 cursor-not-allowed'
          }`}
        >
          <Redo2 className="w-4 h-4 shrink-0" />
          {railExpanded && <span>Redo</span>}
        </button>
      </div>

      <div className="h-px bg-white/[0.08] my-0.5 mx-1" />

      {/* Ergonomics: Handedness Flip (L/R), Expand Labels, Collapse Rail */}
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={onToggleHandedness}
          aria-label="Switch Left or Right Hand Layout"
          title={`Switch to ${handedness === 'right' ? 'Left-Handed' : 'Right-Handed'} Layout`}
          className={`min-h-[44px] ${
            railExpanded ? 'px-3 justify-start gap-2.5' : 'min-w-[44px] justify-center'
          } rounded-xl text-xs font-medium text-slate-300 hover:text-sky-300 hover:bg-white/[0.07] flex items-center transition-all active:scale-95 whitespace-nowrap shrink-0`}
        >
          <ArrowLeftRight className="w-4 h-4 shrink-0" />
          {railExpanded && (
            <span>{handedness === 'right' ? 'Right Hand' : 'Left Hand'}</span>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleExpand}
          aria-label={railExpanded ? 'Compact Icon Rail' : 'Show Rail Labels'}
          title={railExpanded ? 'Compact Icons Only' : 'Show Tool Labels'}
          className={`min-h-[44px] ${
            railExpanded ? 'px-3 justify-start gap-2.5' : 'min-w-[44px] justify-center'
          } rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] flex items-center transition-all active:scale-95 whitespace-nowrap shrink-0`}
        >
          {handedness === 'right' ? (
            railExpanded ? (
              <ChevronLeft className="w-4 h-4 shrink-0" />
            ) : (
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
            )
          ) : railExpanded ? (
            <ChevronRight className="w-4 h-4 shrink-0" />
          ) : (
            <PanelRightOpen className="w-4 h-4 shrink-0" />
          )}
          {railExpanded && <span>Compact</span>}
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Hide Tool Rail"
          title="Collapse Rail for Unobstructed View"
          className={`min-h-[40px] ${
            railExpanded ? 'px-3 justify-start gap-2.5' : 'min-w-[44px] justify-center'
          } rounded-xl text-[11px] font-medium text-slate-500 hover:text-slate-200 hover:bg-white/[0.05] flex items-center transition-all whitespace-nowrap shrink-0`}
        >
          <X className="w-3.5 h-3.5 shrink-0" />
          {railExpanded && <span>Hide Rail</span>}
        </button>
      </div>
    </div>
  );
};

interface SlideOverDrawerProps {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  handedness: Handedness;
  title: string;
  children: React.ReactNode;
}

export const SlideOverDrawer: React.FC<SlideOverDrawerProps> = ({
  open,
  onOpenChange,
  handedness,
  title,
  children,
}) => {
  // Right-handed clinicians get drawer on the Right edge; Left-handed get drawer on the Left edge
  const side: DrawerSide = handedness === 'right' ? 'right' : 'left';
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleBezelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleBezelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = Math.abs(e.clientY - swipeStartRef.current.y);
    if (dy > 48) {
      swipeStartRef.current = null;
      return;
    }
    if ((side === 'right' && dx <= -32) || (side === 'left' && dx >= 32)) {
      onOpenChange(true);
      swipeStartRef.current = null;
    }
  };

  const handleDrawerPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    // Do not hijack range sliders inside the drawer
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleDrawerPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!swipeStartRef.current) return;
    const dy = Math.abs(e.clientY - swipeStartRef.current.y);
    if (dy > 45) {
      swipeStartRef.current = null;
      return;
    }
    if (detectEdgeSwipeClose(swipeStartRef.current.x, e.clientX, side, 54)) {
      onOpenChange(false);
      swipeStartRef.current = null;
    }
  };

  const handleDrawerPointerUp = () => {
    swipeStartRef.current = null;
  };

  const closedTransform =
    side === 'right' ? 'translate-x-full' : '-translate-x-full';
  const edgePositionClass = side === 'right' ? 'right-0' : 'left-0';
  const handlePositionClass =
    side === 'right' ? 'right-1.5 sm:right-2.5' : 'left-1.5 sm:left-2.5';

  return (
    <>
      {/* Invisible Bezel Edge-Swipe Zone when Drawer is Closed */}
      {!open && (
        <div
          onPointerDown={handleBezelPointerDown}
          onPointerMove={handleBezelPointerMove}
          onPointerUp={handleDrawerPointerUp}
          aria-hidden="true"
          className={`absolute top-0 bottom-0 ${edgePositionClass} w-6 z-20 touch-none`}
        />
      )}

      {/* Tactile Floating Edge Handle Pill to Open Drawer */}
      {!open && (
        <button
          type="button"
          data-testid="inspector-edge-handle"
          onClick={() => onOpenChange(true)}
          aria-label="Open Controls Drawer"
          title="Tap or swipe inward from bezel to open Controls"
          className={`absolute top-1/2 -translate-y-1/2 ${handlePositionClass} z-30 min-w-[40px] sm:min-w-[44px] min-h-[60px] sm:min-h-[68px] px-1.5 sm:px-2 rounded-2xl bg-slate-900/85 border border-white/[0.11] shadow-[0_12px_36px_rgba(0,0,0,0.65)] backdrop-blur-2xl text-slate-200 hover:text-sky-300 hover:border-sky-400/40 active:scale-95 transition-all flex flex-col items-center justify-center gap-1.5`}
        >
          <SlidersHorizontal className="w-4 h-4 text-sky-400" />
          <span className="w-1 h-5 rounded-full bg-white/25" />
        </button>
      )}

      {/* Subtle Tap-Outside Dismiss Backdrop (never dims clinical photo aggressively) */}
      {open && (
        <div
          onClick={() => onOpenChange(false)}
          aria-hidden="true"
          className="absolute inset-0 z-30 bg-black/25 backdrop-blur-[1px] transition-opacity duration-200"
        />
      )}

      {/* Hardware-Accelerated Slide-Over Translucent Glass Drawer */}
      <aside
        data-testid="slide-over-drawer"
        aria-label={title}
        onPointerDown={handleDrawerPointerDown}
        onPointerMove={handleDrawerPointerMove}
        onPointerUp={handleDrawerPointerUp}
        className={`absolute top-2 bottom-16 ${
          side === 'right' ? 'right-2' : 'left-2'
        } z-40 w-[min(316px,calc(100vw-24px))] rounded-2xl bg-slate-900/88 backdrop-blur-2xl border border-white/[0.1] shadow-[0_24px_64px_rgba(0,0,0,0.78)] flex flex-col overflow-hidden transform transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          open ? 'translate-x-0 pointer-events-auto' : `${closedTransform} pointer-events-none opacity-0`
        }`}
      >
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            <h2 className="text-xs font-semibold tracking-wide text-slate-100">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close Controls Drawer"
            className="min-w-[40px] min-h-[40px] -mr-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.08] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
          {children}
        </div>
      </aside>
    </>
  );
};

export interface DrawerSectionItem {
  id: string;
  label: string;
  title: string;
  icon: React.ReactNode;
  accent?: 'sky' | 'violet' | 'emerald' | 'amber';
  content: React.ReactNode;
  hidden?: boolean;
}

interface MultiSectionEdgeDrawerProps {
  sections: DrawerSectionItem[];
  activeSectionId: string | null;
  onSelectSection: (id: string | null) => void;
  handedness: Handedness;
}

export const MultiSectionEdgeDrawer: React.FC<MultiSectionEdgeDrawerProps> = ({
  sections,
  activeSectionId,
  onSelectSection,
  handedness,
}) => {
  const side: DrawerSide = handedness === 'right' ? 'right' : 'left';
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const visibleSections = sections.filter((s) => !s.hidden);
  const activeSection =
    visibleSections.find((s) => s.id === activeSectionId) || null;
  const open = activeSection !== null;

  const handleDrawerPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleDrawerPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!swipeStartRef.current) return;
    const dy = Math.abs(e.clientY - swipeStartRef.current.y);
    if (dy > 45) {
      swipeStartRef.current = null;
      return;
    }
    if (detectEdgeSwipeClose(swipeStartRef.current.x, e.clientX, side, 54)) {
      onSelectSection(null);
      swipeStartRef.current = null;
    }
  };

  const handleDrawerPointerUp = () => {
    swipeStartRef.current = null;
  };

  const handlePositionClass =
    side === 'right' ? 'right-1.5 sm:right-2.5' : 'left-1.5 sm:left-2.5';
  const closedTransform =
    side === 'right' ? 'translate-x-full' : '-translate-x-full';

  const accentIconColor = (accent?: DrawerSectionItem['accent']) => {
    if (accent === 'violet') return 'text-violet-400';
    if (accent === 'emerald') return 'text-emerald-400';
    if (accent === 'amber') return 'text-amber-400';
    return 'text-sky-400';
  };

  const accentActivePill = (accent?: DrawerSectionItem['accent']) => {
    if (accent === 'violet')
      return 'bg-violet-500/20 text-violet-300 border-violet-400/60';
    if (accent === 'emerald')
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60';
    if (accent === 'amber')
      return 'bg-amber-500/20 text-amber-300 border-amber-400/60';
    return 'bg-sky-500/20 text-sky-300 border-sky-400/60';
  };

  return (
    <>
      {/* Vertical Stack of Focused Section Edge-Drawer Triggers (Zero Scrolling!) */}
      {!open && (
        <div
          data-testid="multi-drawer-edge-tabs"
          className={`absolute top-1/2 -translate-y-1/2 ${handlePositionClass} z-30 flex flex-col gap-1 p-1 rounded-2xl bg-slate-900/82 border border-white/[0.1] shadow-[0_14px_40px_rgba(0,0,0,0.68)] backdrop-blur-2xl`}
        >
          {visibleSections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              data-testid={`edge-tab-${sec.id}`}
              onClick={() => onSelectSection(sec.id)}
              aria-label={`Open ${sec.title} Drawer`}
              title={`Open ${sec.title}`}
              className="min-w-[44px] sm:min-w-[50px] min-h-[48px] px-1.5 py-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.08] active:scale-95 transition-all flex flex-col items-center justify-center gap-1"
            >
              <span className={accentIconColor(sec.accent)}>{sec.icon}</span>
              <span className="text-[9px] font-semibold tracking-tight leading-none whitespace-nowrap">
                {sec.label}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Subtle Tap-Outside Dismiss Backdrop */}
      {open && (
        <div
          onClick={() => onSelectSection(null)}
          aria-hidden="true"
          className="absolute inset-0 z-30 bg-black/20 backdrop-blur-[1px] transition-opacity duration-200"
        />
      )}

      {/* Focused Section Slide-Over Glass Drawer (Compact Height — No Long Scrolls!) */}
      <aside
        data-testid="slide-over-drawer"
        aria-label={activeSection?.title || 'Profile Controls'}
        onPointerDown={handleDrawerPointerDown}
        onPointerMove={handleDrawerPointerMove}
        onPointerUp={handleDrawerPointerUp}
        className={`absolute top-2.5 max-h-[calc(100%-78px)] ${
          side === 'right' ? 'right-2' : 'left-2'
        } z-40 w-[min(324px,calc(100vw-20px))] rounded-2xl bg-slate-900/90 backdrop-blur-2xl border border-white/[0.11] shadow-[0_24px_64px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden transform transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          open
            ? 'translate-x-0 pointer-events-auto'
            : `${closedTransform} pointer-events-none opacity-0`
        }`}
      >
        {/* Top Segmented Sub-Drawer Switcher + Close */}
        <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {visibleSections.map((sec) => {
              const isAct = sec.id === activeSection?.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => onSelectSection(sec.id)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                    isAct
                      ? accentActivePill(sec.accent)
                      : 'bg-transparent border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.05]'
                  }`}
                >
                  <span className="shrink-0">{sec.icon}</span>
                  <span>{sec.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => onSelectSection(null)}
            aria-label="Close Controls Drawer"
            className="min-w-[34px] min-h-[34px] rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.08] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dedicated Single-Section Content */}
        <div className="overflow-y-auto p-3 flex flex-col gap-2.5">
          {activeSection?.content}
        </div>
      </aside>
    </>
  );
};

export interface RadialMenuItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  onSelect: () => void;
}

interface RadialQuickMenuProps {
  open: boolean;
  x: number;
  y: number;
  items: RadialMenuItem[];
  onClose: () => void;
}

export const RadialQuickMenu: React.FC<RadialQuickMenuProps> = ({
  open,
  x,
  y,
  items,
  onClose,
}) => {
  if (!open || items.length === 0) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const isCompact = vw < 440;
  const radius = isCompact ? 72 : 84;
  const clamped = clampRadialMenuPosition(x, y, vw, vh, isCompact ? 116 : 132);

  return (
    <div
      data-testid="radial-quick-menu"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[1px]"
    >
      <div
        style={{
          transform: `translate3d(${clamped.x}px, ${clamped.y}px, 0)`,
        }}
        className="fixed top-0 left-0 w-0 h-0"
      >
        {/* Translucent Orbital Ring Halo */}
        <div
          className={`absolute -translate-x-1/2 -translate-y-1/2 ${
            isCompact ? 'w-[196px] h-[196px]' : 'w-[224px] h-[224px]'
          } rounded-full bg-white/90 dark:bg-slate-950/65 border border-slate-300 dark:border-white/[0.12] shadow-2xl dark:shadow-[0_20px_60px_rgba(0,0,0,0.75)] backdrop-blur-2xl pointer-events-none`}
        />

        {/* Center Dismiss Hub */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Quick Tool Menu"
          className="absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white dark:bg-slate-900/95 border border-slate-300 dark:border-white/[0.15] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center shadow-lg active:scale-95 transition-transform"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Radial Wedge Action Buttons */}
        {items.map((item, idx) => {
          const angle = -Math.PI / 2 + (idx / items.length) * Math.PI * 2;
          const ox = Math.cos(angle) * radius;
          const oy = Math.sin(angle) * radius;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                item.onSelect();
                onClose();
              }}
              style={{
                transform: `translate3d(calc(-50% + ${ox}px), calc(-50% + ${oy}px), 0)`,
              }}
              className={`absolute w-[62px] h-[62px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[10px] font-semibold border shadow-lg transition-all active:scale-95 ${
                item.active
                  ? 'bg-sky-600 dark:bg-gradient-to-b dark:from-sky-400 dark:to-sky-500 text-white dark:text-slate-950 border-sky-500 dark:border-sky-300 shadow-[0_0_20px_rgba(2,132,199,0.35)] dark:shadow-[0_0_20px_rgba(56,189,248,0.45)]'
                  : 'bg-white dark:bg-slate-900/95 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-white/[0.12] hover:border-sky-500 dark:hover:border-sky-400/60 hover:text-sky-800 dark:hover:text-white'
              }`}
            >
              <span>{item.icon}</span>
              <span className="leading-none truncate max-w-[54px]">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface GestureToastProps {
  message: string | null;
}

export const GestureToast: React.FC<GestureToastProps> = ({ message }) => {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[122px] left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full chairside-ribbon-glass border-sky-500/45 dark:border-sky-400/45 text-xs font-semibold text-sky-900 dark:text-sky-200 pointer-events-none whitespace-nowrap"
    >
      {message}
    </div>
  );
};
