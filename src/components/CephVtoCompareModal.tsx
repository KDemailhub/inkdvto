import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Download,
  Eye,
  EyeOff,
  Layers,
  PenTool,
  SplitSquareHorizontal,
  X,
} from 'lucide-react';
import {
  CephVtoPlanData,
  CephWorkspaceState,
} from '../utils/cephMath';
import {
  CephVtoResult,
  buildCephPhotoWarpInputs,
} from '../utils/cephVto';
import {
  CANVAS_H,
  CANVAS_W,
} from '../utils/demoCaseGenerator';
import {
  computeWarpedProfileCanvas,
  createProfileWarpScratchBuffer,
  ProfileWarpScratchBuffer,
} from '../utils/canvasEngines';
import { CephScenarioExportEntry } from '../utils/cephReportExporter';
import {
  buildVtoCompareOptions,
  computeHeadToHeadVtoComparison,
  pickDefaultComparePair,
} from '../utils/cephVtoCompare';
import { Point2D } from '../utils/orthoMath';

export interface CephVtoCompareModalProps {
  open: boolean;
  onClose: () => void;
  state: CephWorkspaceState;
  cephCanvas: HTMLCanvasElement | null;
  photoCanvas: HTMLCanvasElement | null;
  savedScenarios: CephScenarioExportEntry[];
  onApplyPlanToActive: (plan: CephVtoPlanData, label: string) => void;
  onNotify?: (msg: string) => void;
}

type CompareLayoutMode = 'side_by_side' | 'superimposed';
type CompareLayerMode = 'overlay' | 'photo' | 'ceph';

const SOFT_PROFILE_CHAIN = ['G', 'Pn', 'Cm', 'Sn', 'UL', 'LL', "Pog'", "Me'"];

function drawSmoothPolyline(
  ctx: CanvasRenderingContext2D,
  pts: Point2D[],
  color: string,
  lineWidth: number,
  dashed = false
) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dashed) ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const xc = (pts[i].x + pts[i + 1].x) / 2;
    const yc = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

function drawVtoSkeletonAndProfile(
  ctx: CanvasRenderingContext2D,
  lm: Record<string, Point2D>,
  accentColor: string,
  softColor: string,
  lineWidth: number,
  dashed = false
) {
  const seg = (aId: string, bId: string, col = accentColor, lw = lineWidth) => {
    const a = lm[aId];
    const b = lm[bId];
    if (!a || !b) return;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  };

  // Cranial base & facial planes
  seg('S', 'N', accentColor, lineWidth * 0.9);
  seg('N', 'A', accentColor, lineWidth);
  seg('N', 'B', accentColor, lineWidth);
  seg('Po', 'Or', 'rgba(148,163,184,0.55)', lineWidth * 0.8);
  seg('Go', 'Me', accentColor, lineWidth * 1.1);
  seg('Go', 'Gn', accentColor, lineWidth * 0.85);
  seg('A', 'Pog', 'rgba(148,163,184,0.4)', lineWidth * 0.7);
  // Incisor long axes
  seg('U1a', 'U1i', accentColor, lineWidth * 1.35);
  seg('L1a', 'L1i', accentColor, lineWidth * 1.35);

  // Soft-tissue profile contour
  const profilePts = SOFT_PROFILE_CHAIN.map((id) => lm[id]).filter(
    (p): p is Point2D => Boolean(p)
  );
  drawSmoothPolyline(ctx, profilePts, softColor, lineWidth * 1.35, dashed);

  // Ricketts E-Line (Pn -> Pog')
  if (lm.Pn && lm["Pog'"]) {
    seg('Pn', "Pog'", softColor, lineWidth * 0.75);
  }
}

function drawComparePanelCanvas(
  canvas: HTMLCanvasElement,
  state: CephWorkspaceState,
  cephCanvas: HTMLCanvasElement | null,
  photoCanvas: HTMLCanvasElement | null,
  vtoResult: CephVtoResult,
  vtoPlan: CephVtoPlanData,
  layerMode: CompareLayerMode,
  showTracings: boolean,
  showGhost: boolean,
  accentColor: string,
  softColor: string,
  scratch: ProfileWarpScratchBuffer,
  badgeTitle: string,
  extraOverlayVto?: {
    vtoResult: CephVtoResult;
    accentColor: string;
    softColor: string;
  }
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.fillStyle = '#05080f';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // 1. Background Ceph X-Ray (respects radiograph filter identically to main CephPhotoStudio)
  if (cephCanvas && (layerMode === 'ceph' || layerMode === 'overlay')) {
    ctx.save();
    ctx.globalAlpha = layerMode === 'ceph' ? 1 : 0.85;
    if (state.radiographFilter === 'radiograph_crisp') {
      ctx.filter = 'contrast(1.24) brightness(1.04)';
    } else if (state.radiographFilter === 'inverted_xray') {
      ctx.filter = 'invert(1) contrast(1.12)';
    }
    ctx.drawImage(cephCanvas, 0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }

  // 2. Live Morphed Photo Overlay (uses exact Procrustes origin transform from CephPhotoStudio)
  if (photoCanvas && (layerMode === 'photo' || layerMode === 'overlay')) {
    let photoToDraw: HTMLCanvasElement = photoCanvas;
    if (vtoResult.active && !extraOverlayVto) {
      const warp = buildCephPhotoWarpInputs({
        cephLandmarks: state.landmarks,
        photoLandmarks: state.photoLandmarks,
        photoTransform: state.photoTransform,
        vtoResult,
        vtoPlan,
        canvasW: CANVAS_W,
      });
      if (warp.hasMovement) {
        photoToDraw = computeWarpedProfileCanvas(
          photoCanvas,
          warp.pairs,
          CANVAS_W,
          CANVAS_H,
          warp.facingRight,
          warp.craniumAnchor,
          undefined,
          warp.interiorAnchors,
          warp.envelope,
          scratch
        );
      }
    }

    const t = state.photoTransform;
    ctx.save();
    ctx.globalAlpha =
      layerMode === 'photo' ? 1 : Math.max(0.55, t.opacity || 0.65);
    ctx.translate(t.tx, t.ty);
    ctx.rotate(t.rotRad || 0);
    ctx.scale(t.scale, t.scale);
    if (t.flipX) {
      ctx.translate(CANVAS_W, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(photoToDraw, 0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }

  // 3. T0 Baseline Ghost Reference (when Tracings & T0 Ghost are enabled)
  if (showTracings && showGhost && Object.keys(state.landmarks).length > 0) {
    drawVtoSkeletonAndProfile(
      ctx,
      state.landmarks,
      'rgba(148, 163, 184, 0.5)',
      'rgba(203, 213, 225, 0.55)',
      1.6,
      true
    );
  }

  // 4. Primary Plan Tracing (Plan A or single panel plan)
  if (showTracings && Object.keys(vtoResult.t2Landmarks).length > 0) {
    drawVtoSkeletonAndProfile(
      ctx,
      vtoResult.t2Landmarks,
      accentColor,
      softColor,
      2.2,
      false
    );
  }

  // 5. Optional Second Superimposed Plan (Superimposed A vs B mode)
  if (
    showTracings &&
    extraOverlayVto &&
    Object.keys(extraOverlayVto.vtoResult.t2Landmarks).length > 0
  ) {
    drawVtoSkeletonAndProfile(
      ctx,
      extraOverlayVto.vtoResult.t2Landmarks,
      extraOverlayVto.accentColor,
      extraOverlayVto.softColor,
      2.2,
      false
    );
  }

  // 5b. Helpful centered guidance if case has no X-ray, photo, or landmarks yet
  if (
    !cephCanvas &&
    !photoCanvas &&
    Object.keys(state.landmarks).length === 0
  ) {
    ctx.save();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'Upload a Ceph X-Ray or Profile Photo & trace landmarks',
      CANVAS_W / 2,
      CANVAS_H / 2 - 12
    );
    ctx.fillStyle = '#64748b';
    ctx.font = '500 14px "Inter", system-ui, sans-serif';
    ctx.fillText(
      'Live VTO tracings, morphed profiles, and metrics appear here automatically.',
      CANVAS_W / 2,
      CANVAS_H / 2 + 18
    );
    ctx.restore();
  }

  // 6. Crisp corner badge for visual clarity and PNG exports
  if (badgeTitle) {
    ctx.save();
    ctx.font = '700 15px "Inter", system-ui, sans-serif';
    const tw = ctx.measureText(badgeTitle).width;
    ctx.fillStyle = 'rgba(5, 8, 15, 0.86)';
    ctx.beginPath();
    ctx.roundRect(14, 14, tw + 24, 32, 8);
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTitle, 26, 30);
    ctx.restore();
  }

  ctx.restore();
}

function fmtVal(v: number | null, unit: string): string {
  if (v === null) return '—';
  return `${v.toFixed(1)}${unit}`;
}

function fmtSigned(v: number | null, unit: string): string {
  if (v === null) return '—';
  const clean = Math.abs(v) < 0.05 ? 0 : v;
  return `${clean > 0 ? '+' : ''}${clean.toFixed(1)}${unit}`;
}

export const CephVtoCompareModal: React.FC<CephVtoCompareModalProps> = ({
  open,
  onClose,
  state,
  cephCanvas,
  photoCanvas,
  savedScenarios,
  onApplyPlanToActive,
  onNotify,
}) => {
  const options = useMemo(
    () => buildVtoCompareOptions(state, savedScenarios),
    [state, savedScenarios]
  );

  const [slotAId, setSlotAId] = useState<string>('');
  const [slotBId, setSlotBId] = useState<string>('');
  const [layoutMode, setLayoutMode] = useState<CompareLayoutMode>('side_by_side');
  const [layerMode, setLayerMode] = useState<CompareLayerMode>(() =>
    photoCanvas && cephCanvas ? 'overlay' : photoCanvas ? 'photo' : 'ceph'
  );
  const [showTracings, setShowTracings] = useState<boolean>(true);
  const [showGhost, setShowGhost] = useState<boolean>(true);

  const canvasARef = useRef<HTMLCanvasElement | null>(null);
  const canvasBRef = useRef<HTMLCanvasElement | null>(null);
  const canvasSuperRef = useRef<HTMLCanvasElement | null>(null);
  const scratchARef = useRef<ProfileWarpScratchBuffer | null>(null);
  const scratchBRef = useRef<ProfileWarpScratchBuffer | null>(null);

  const prevOpenRef = useRef<boolean>(false);

  // Sync layerMode whenever modal opens so available media (Overlay / Photo / Ceph) is immediately visible
  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!open) return;

    if (justOpened) {
      if (photoCanvas && cephCanvas) {
        setLayerMode('overlay');
      } else if (photoCanvas) {
        setLayerMode('photo');
      } else {
        setLayerMode('ceph');
      }
      return;
    }

    if (layerMode === 'photo' && !photoCanvas && cephCanvas) {
      setLayerMode('ceph');
    } else if (layerMode === 'ceph' && !cephCanvas && photoCanvas) {
      setLayerMode('photo');
    } else if (layerMode === 'overlay' && !cephCanvas && photoCanvas) {
      setLayerMode('photo');
    } else if (layerMode === 'overlay' && cephCanvas && !photoCanvas) {
      setLayerMode('ceph');
    }
  }, [open, photoCanvas, cephCanvas, layerMode]);

  // Initialize sensible Plan A & Plan B whenever modal opens
  useEffect(() => {
    if (!open) return;
    const hasA = options.some((o) => o.id === slotAId);
    const hasB = options.some((o) => o.id === slotBId);
    if (!hasA || !hasB) {
      const [defA, defB] = pickDefaultComparePair(options);
      setSlotAId(defA);
      setSlotBId(defB);
    }
  }, [open, options, slotAId, slotBId]);

  const optionA =
    options.find((o) => o.id === slotAId) || options[0];
  const optionB =
    options.find((o) => o.id === slotBId) || options[1] || options[0];

  const comparison = useMemo(() => {
    if (!optionA || !optionB) return null;
    return computeHeadToHeadVtoComparison(
      state,
      optionA.vtoPlan,
      optionB.vtoPlan
    );
  }, [state, optionA, optionB]);

  useEffect(() => {
    if (!open || !comparison || !optionA || !optionB) return;
    if (!scratchARef.current) {
      scratchARef.current = createProfileWarpScratchBuffer();
    }
    if (!scratchBRef.current) {
      scratchBRef.current = createProfileWarpScratchBuffer();
    }

    if (layoutMode === 'side_by_side') {
      if (canvasARef.current) {
        drawComparePanelCanvas(
          canvasARef.current,
          state,
          cephCanvas,
          photoCanvas,
          comparison.resultA,
          optionA.vtoPlan,
          layerMode,
          showTracings,
          showGhost,
          '#38bdf8',
          '#22d3ee',
          scratchARef.current,
          `A · ${optionA.label}`
        );
      }
      if (canvasBRef.current) {
        drawComparePanelCanvas(
          canvasBRef.current,
          state,
          cephCanvas,
          photoCanvas,
          comparison.resultB,
          optionB.vtoPlan,
          layerMode,
          showTracings,
          showGhost,
          '#a78bfa',
          '#e879f9',
          scratchBRef.current,
          `B · ${optionB.label}`
        );
      }
    } else if (canvasSuperRef.current) {
      drawComparePanelCanvas(
        canvasSuperRef.current,
        state,
        cephCanvas,
        photoCanvas,
        comparison.resultA,
        optionA.vtoPlan,
        layerMode,
        showTracings,
        showGhost,
        '#38bdf8',
        '#22d3ee',
        scratchARef.current,
        `Superimposed · A vs B`,
        {
          vtoResult: comparison.resultB,
          accentColor: '#a78bfa',
          softColor: '#e879f9',
        }
      );
    }
  }, [
    open,
    comparison,
    optionA,
    optionB,
    state,
    cephCanvas,
    photoCanvas,
    layoutMode,
    layerMode,
    showTracings,
    showGhost,
  ]);

  if (!open || !comparison || !optionA || !optionB) return null;

  const handleExportComparisonPng = () => {
    const out = document.createElement('canvas');
    if (layoutMode === 'side_by_side' && canvasARef.current && canvasBRef.current) {
      out.width = CANVAS_W * 2 + 24;
      out.height = CANVAS_H + 24;
      const ctx = out.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#05080f';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(canvasARef.current, 8, 12);
      ctx.drawImage(canvasBRef.current, CANVAS_W + 16, 12);
    } else if (canvasSuperRef.current) {
      out.width = CANVAS_W;
      out.height = CANVAS_H;
      const ctx = out.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(canvasSuperRef.current, 0, 0);
    } else {
      return;
    }

    const link = document.createElement('a');
    link.download = `VTO-Compare-${optionA.label.replace(/\s+/g, '_')}-vs-${optionB.label.replace(/\s+/g, '_')}.png`;
    link.href = out.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onNotify?.('Exported Side-by-Side VTO Comparison PNG');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Side-by-Side VTO Plan Comparison"
      data-testid="ceph-vto-compare-modal"
      className="fixed inset-0 z-[120] bg-slate-900/55 dark:bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4"
    >
      <div className="w-full max-w-[1380px] max-h-[94vh] rounded-2xl bg-white dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.12] shadow-2xl dark:shadow-[0_28px_90px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/70">
          <div className="flex items-center gap-2">
            <SplitSquareHorizontal className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Treatment Plan Comparison
            </h2>
            <span className="hidden md:inline text-xs text-slate-600 dark:text-slate-400">
              Compare saved visits, treatment plans, or presets head-to-head
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Layout Switcher */}
            <div className="flex items-center p-0.5 rounded-lg bg-slate-200/75 dark:bg-slate-900 border border-slate-300/80 dark:border-white/[0.08]">
              <button
                type="button"
                data-testid="compare-layout-side"
                onClick={() => setLayoutMode('side_by_side')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors ${
                  layoutMode === 'side_by_side'
                    ? 'bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5" />
                <span>Side-by-Side</span>
              </button>
              <button
                type="button"
                data-testid="compare-layout-super"
                onClick={() => setLayoutMode('superimposed')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors ${
                  layoutMode === 'superimposed'
                    ? 'bg-violet-600 dark:bg-violet-400 text-white dark:text-slate-950 shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Superimpose A vs B</span>
              </button>
            </div>

            {/* Layer Mode */}
            <div className="flex items-center p-0.5 rounded-lg bg-slate-200/75 dark:bg-slate-900 border border-slate-300/80 dark:border-white/[0.08]">
              {(
                [
                  { id: 'overlay', label: 'Overlay' },
                  { id: 'photo', label: 'Photo' },
                  { id: 'ceph', label: 'Ceph' },
                ] as Array<{ id: CompareLayerMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setLayerMode(m.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    layerMode === m.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="compare-toggle-tracings"
              onClick={() => setShowTracings((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1 transition-colors ${
                showTracings
                  ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-300 dark:border-sky-400/45 text-sky-800 dark:text-sky-200'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-white/[0.08] text-slate-600 dark:text-slate-400'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>{showTracings ? 'Tracings ON' : 'Tracings OFF'}</span>
            </button>

            <button
              type="button"
              data-testid="compare-toggle-ghost"
              disabled={!showTracings}
              onClick={() => setShowGhost((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1 disabled:opacity-40 transition-colors ${
                showGhost && showTracings
                  ? 'bg-slate-200/80 dark:bg-slate-800 border-slate-300 dark:border-white/20 text-slate-900 dark:text-slate-100'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-white/[0.08] text-slate-600 dark:text-slate-400'
              }`}
            >
              {showGhost && showTracings ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              <span>Before Outline</span>
            </button>

            <button
              type="button"
              data-testid="compare-export-png-btn"
              onClick={handleExportComparisonPng}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-400/45 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 flex items-center gap-1 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export PNG</span>
            </button>

            <button
              type="button"
              aria-label="Close VTO Plan Comparison"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Plan A vs Plan B Selector Bar */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-white/[0.07] bg-slate-100/70 dark:bg-slate-950/40 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Plan A Selector */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-500/20 border border-sky-300 dark:border-sky-400/50 text-sky-800 dark:text-sky-300 text-xs font-bold shrink-0">
              Plan A
            </span>
            <select
              aria-label="Select Plan A"
              data-testid="compare-select-a"
              value={optionA.id}
              onChange={(e) => setSlotAId(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-400/35 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 dark:focus:border-sky-400"
            >
              {options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              data-testid="compare-apply-a-btn"
              onClick={() => {
                onApplyPlanToActive(optionA.vtoPlan, optionA.label);
                onClose();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-500/15 border border-sky-300 dark:border-sky-400/40 text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-500/25 text-xs font-semibold whitespace-nowrap flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Use A</span>
            </button>
          </div>

          {/* Swap Button */}
          <button
            type="button"
            aria-label="Swap Plan A and Plan B"
            data-testid="compare-swap-btn"
            onClick={() => {
              const prevA = optionA.id;
              setSlotAId(optionB.id);
              setSlotBId(prevA);
            }}
            className="mx-auto p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:border-sky-400"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          {/* Plan B Selector */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-violet-100 dark:bg-violet-500/20 border border-violet-300 dark:border-violet-400/50 text-violet-800 dark:text-violet-300 text-xs font-bold shrink-0">
              Plan B
            </span>
            <select
              aria-label="Select Plan B"
              data-testid="compare-select-b"
              value={optionB.id}
              onChange={(e) => setSlotBId(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-violet-300 dark:border-violet-400/35 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500 dark:focus:border-violet-400"
            >
              {options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              data-testid="compare-apply-b-btn"
              onClick={() => {
                onApplyPlanToActive(optionB.vtoPlan, optionB.label);
                onClose();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-violet-50 dark:bg-violet-500/15 border border-violet-300 dark:border-violet-400/40 text-violet-800 dark:text-violet-200 hover:bg-violet-100 dark:hover:bg-violet-500/25 text-xs font-semibold whitespace-nowrap flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Use B</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 flex flex-col gap-4 bg-slate-50/70 dark:bg-transparent">
          {/* Canvases */}
          {layoutMode === 'side_by_side' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Plan A Visual Card */}
              <div className="rounded-xl bg-white dark:bg-slate-950/90 border border-sky-300/80 dark:border-sky-400/30 p-2.5 flex flex-col gap-2 shadow-xs dark:shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-sky-800 dark:text-sky-300">
                    Plan A · {optionA.label}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {comparison.movementsA.length === 0 ? (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                        Baseline (0 mm)
                      </span>
                    ) : (
                      comparison.movementsA.map((m) => (
                        <span
                          key={m}
                          className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-400/30 text-[11px] text-sky-800 dark:text-sky-200 font-mono"
                        >
                          {m}
                        </span>
                      ))
                    )}
                  </div>
                </div>
                <canvas
                  ref={canvasARef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  data-testid="compare-canvas-a"
                  className="mt-auto w-full h-auto rounded-lg border border-slate-300/80 dark:border-white/[0.08] bg-[#05080f]"
                  style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
                />
              </div>

              {/* Plan B Visual Card */}
              <div className="rounded-xl bg-white dark:bg-slate-950/90 border border-violet-300/80 dark:border-violet-400/30 p-2.5 flex flex-col gap-2 shadow-xs dark:shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-violet-800 dark:text-violet-300">
                    Plan B · {optionB.label}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {comparison.movementsB.length === 0 ? (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                        Baseline (0 mm)
                      </span>
                    ) : (
                      comparison.movementsB.map((m) => (
                        <span
                          key={m}
                          className="px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-500/15 border border-violet-200 dark:border-violet-400/30 text-[11px] text-violet-800 dark:text-violet-200 font-mono"
                        >
                          {m}
                        </span>
                      ))
                    )}
                  </div>
                </div>
                <canvas
                  ref={canvasBRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  data-testid="compare-canvas-b"
                  className="mt-auto w-full h-auto rounded-lg border border-slate-300/80 dark:border-white/[0.08] bg-[#05080f]"
                  style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
                />
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.1] p-3 flex flex-col gap-2 max-w-[920px] w-full mx-auto shadow-xs dark:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                    <span className="w-4 border-t-2 border-dashed border-slate-500 dark:border-slate-400 inline-block" />
                    T0 Baseline
                  </span>
                  <span className="flex items-center gap-1.5 text-sky-700 dark:text-sky-300 font-semibold">
                    <span className="w-4 border-t-2 border-sky-500 dark:border-sky-400 inline-block" />
                    Plan A ({optionA.label})
                  </span>
                  <span className="flex items-center gap-1.5 text-violet-700 dark:text-violet-300 font-semibold">
                    <span className="w-4 border-t-2 border-violet-500 dark:border-violet-400 inline-block" />
                    Plan B ({optionB.label})
                  </span>
                </div>
                {comparison.chinDiffMm !== null && (
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    Pog&apos; Sep: <strong>{comparison.chinDiffMm.toFixed(1)} mm</strong>
                  </span>
                )}
              </div>
              <canvas
                ref={canvasSuperRef}
                width={CANVAS_W}
                height={CANVAS_H}
                data-testid="compare-canvas-super"
                className="w-full h-auto rounded-lg border border-slate-300/80 dark:border-white/[0.08] bg-[#05080f]"
                style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
              />
            </div>
          )}

          {/* Soft-Tissue Separation Summary Chips */}
          {(comparison.chinDiffMm !== null ||
            comparison.upperLipDiffMm !== null ||
            comparison.lowerLipDiffMm !== null) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="rounded-xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/[0.07] px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Soft-Tissue Chin (Pog&apos;) Diff
                </span>
                <span className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                  {comparison.chinDiffMm !== null
                    ? `${comparison.chinDiffMm.toFixed(1)} mm`
                    : '—'}
                </span>
              </div>
              <div className="rounded-xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/[0.07] px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Upper Lip (UL) Diff
                </span>
                <span className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                  {comparison.upperLipDiffMm !== null
                    ? `${comparison.upperLipDiffMm.toFixed(1)} mm`
                    : '—'}
                </span>
              </div>
              <div className="rounded-xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/[0.07] px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Lower Lip (LL) Diff
                </span>
                <span className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                  {comparison.lowerLipDiffMm !== null
                    ? `${comparison.lowerLipDiffMm.toFixed(1)} mm`
                    : '—'}
                </span>
              </div>
            </div>
          )}

          {/* Head-to-Head Cephalometric Comparison Table */}
          <div className="rounded-xl bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-white/[0.08] overflow-hidden shadow-xs dark:shadow-none">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-white/[0.07] flex items-center justify-between bg-slate-50 dark:bg-transparent">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Head-to-Head Cephalometric Comparison
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Diff = Plan B − Plan A
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900/90 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-white/[0.07]">
                    <th className="py-2 px-3 font-semibold">Parameter</th>
                    <th className="py-2 px-2.5 font-semibold">Norm</th>
                    <th className="py-2 px-2.5 font-semibold text-right">
                      T0 Baseline
                    </th>
                    <th className="py-2 px-2.5 font-semibold text-right text-sky-700 dark:text-sky-300">
                      Plan A (Δ)
                    </th>
                    <th className="py-2 px-2.5 font-semibold text-right text-violet-700 dark:text-violet-300">
                      Plan B (Δ)
                    </th>
                    <th className="py-2 px-3 font-semibold text-right">
                      Diff (B − A)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.05] font-mono">
                  {comparison.metrics.map((row) => (
                    <tr
                      key={row.key}
                      className="hover:bg-slate-50 dark:hover:bg-white/[0.025] transition-colors"
                    >
                      <td className="py-1.5 px-3 font-sans font-medium text-slate-800 dark:text-slate-200">
                        {row.label}
                      </td>
                      <td className="py-1.5 px-2.5 text-slate-500 dark:text-slate-400">
                        {row.normText}
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-slate-700 dark:text-slate-300">
                        {fmtVal(row.baseline, row.unit)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-sky-800 dark:text-sky-200">
                        <span>{fmtVal(row.planA, row.unit)}</span>
                        {row.deltaA !== null && Math.abs(row.deltaA) >= 0.1 && (
                          <span className="ml-1 text-[11px] text-sky-600 dark:text-sky-400/90">
                            ({fmtSigned(row.deltaA, '')})
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-violet-800 dark:text-violet-200">
                        <span>{fmtVal(row.planB, row.unit)}</span>
                        {row.deltaB !== null && Math.abs(row.deltaB) >= 0.1 && (
                          <span className="ml-1 text-[11px] text-violet-600 dark:text-violet-400/90">
                            ({fmtSigned(row.deltaB, '')})
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-1.5 px-3 text-right font-semibold ${
                          row.diffBvsA === null || Math.abs(row.diffBvsA) < 0.1
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {fmtSigned(row.diffBvsA, row.unit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
