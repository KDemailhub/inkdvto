import React, { useEffect, useRef, useState } from 'react';
import {
  RotateCw,
  FlipHorizontal2,
  Crop,
  Maximize2,
  Check,
  X,
  Lock,
} from 'lucide-react';
import {
  NormalizedCropRect,
  PhotoSlotPreset,
  clampCropRect,
  computeOrientedDimensions,
  fullFrameCropRect,
  normalizeRotationDeg,
  renderPreparedPhotoCanvas,
  suggestAutoCropRect,
} from '../utils/photoPrepMath';

export interface PhotoPrepModalProps {
  open: boolean;
  imageSrc: string | null;
  slotLabel: string;
  preset: PhotoSlotPreset;
  targetWidth?: number;
  targetHeight?: number;
  locksOnApproval?: boolean;
  onCancel: () => void;
  onApprove: (preparedCanvas: HTMLCanvasElement, preparedDataUrl: string) => void;
}

export const PhotoPrepModal: React.FC<PhotoPrepModalProps> = ({
  open,
  imageSrc,
  slotLabel,
  preset,
  targetWidth = 900,
  targetHeight = 660,
  locksOnApproval = false,
  onCancel,
  onApprove,
}) => {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [rotationDeg, setRotationDeg] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [crop, setCrop] = useState<NormalizedCropRect>(fullFrameCropRect());
  const [loadError, setLoadError] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    mode: 'move' | 'se' | 'nw';
    startX: number;
    startY: number;
    orig: NormalizedCropRect;
  } | null>(null);

  useEffect(() => {
    if (!open || !imageSrc) {
      setImgEl(null);
      setLoadError(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      setImgEl(img);
      setRotationDeg(0);
      setFlipH(false);
      setCrop(suggestAutoCropRect(img.naturalWidth, img.naturalHeight, preset));
      setLoadError(null);
    };
    img.onerror = () => {
      if (cancelled) return;
      setLoadError('Could not decode this image file. Please try another photo.');
    };
    img.src = imageSrc;
    return () => {
      cancelled = true;
    };
  }, [open, imageSrc, preset]);

  const oriented = imgEl
    ? computeOrientedDimensions(imgEl.naturalWidth, imgEl.naturalHeight, rotationDeg)
    : { width: 900, height: 660 };

  const previewCanvasUrl = React.useMemo(() => {
    if (!open || !imgEl) return null;
    const c = document.createElement('canvas');
    const maxDim = 760;
    const scale = Math.min(1, maxDim / Math.max(oriented.width, oriented.height));
    c.width = Math.max(1, Math.round(oriented.width * scale));
    c.height = Math.max(1, Math.round(oriented.height * scale));
    const cx = c.getContext('2d');
    if (cx) {
      cx.save();
      cx.translate(c.width / 2, c.height / 2);
      if (flipH) cx.scale(-1, 1);
      cx.rotate((rotationDeg * Math.PI) / 180);
      cx.drawImage(
        imgEl,
        (-imgEl.naturalWidth * scale) / 2,
        (-imgEl.naturalHeight * scale) / 2,
        imgEl.naturalWidth * scale,
        imgEl.naturalHeight * scale
      );
      cx.restore();
    }
    return c.toDataURL('image/jpeg', 0.85);
  }, [open, imgEl, oriented.width, oriented.height, rotationDeg, flipH]);

  if (!open || !imageSrc) return null;

  const handlePointerDown = (
    e: React.PointerEvent,
    mode: 'move' | 'se' | 'nw'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      orig: crop,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const box = stageRef.current?.getBoundingClientRect();
    if (!drag || !box || box.width < 10 || box.height < 10) return;
    const dx = (e.clientX - drag.startX) / box.width;
    const dy = (e.clientY - drag.startY) / box.height;

    if (drag.mode === 'move') {
      setCrop(
        clampCropRect({
          x: drag.orig.x + dx,
          y: drag.orig.y + dy,
          w: drag.orig.w,
          h: drag.orig.h,
        })
      );
    } else if (drag.mode === 'se') {
      setCrop(
        clampCropRect({
          x: drag.orig.x,
          y: drag.orig.y,
          w: Math.min(1 - drag.orig.x, drag.orig.w + dx),
          h: Math.min(1 - drag.orig.y, drag.orig.h + dy),
        })
      );
    } else if (drag.mode === 'nw') {
      const nextX = Math.max(0, Math.min(drag.orig.x + drag.orig.w - 0.18, drag.orig.x + dx));
      const nextY = Math.max(0, Math.min(drag.orig.y + drag.orig.h - 0.18, drag.orig.y + dy));
      setCrop(
        clampCropRect({
          x: nextX,
          y: nextY,
          w: drag.orig.w + (drag.orig.x - nextX),
          h: drag.orig.h + (drag.orig.y - nextY),
        })
      );
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleRotate = () => {
    const nextRot = normalizeRotationDeg(rotationDeg + 90);
    setRotationDeg(nextRot);
    if (imgEl) {
      const nextDim = computeOrientedDimensions(
        imgEl.naturalWidth,
        imgEl.naturalHeight,
        nextRot
      );
      setCrop(suggestAutoCropRect(nextDim.width, nextDim.height, preset));
    }
  };

  const handleApprove = () => {
    if (!imgEl) return;
    const preparedCanvas = renderPreparedPhotoCanvas(
      imgEl,
      { rotationDeg, flipH, crop },
      targetWidth,
      targetHeight
    );
    const dataUrl = preparedCanvas.toDataURL('image/jpeg', 0.9);
    onApprove(preparedCanvas, dataUrl);
  };

  return (
    <div
      data-testid="photo-prep-modal"
      className="fixed inset-0 z-50 bg-slate-900/75 dark:bg-[#04070e]/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0b111d] border border-slate-200 dark:border-white/[0.12] shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Review, Auto-Crop &amp; Orient — {slotLabel}
            </h2>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
              Drag the crop frame or flip/rotate upright before committing to the patient case.
            </p>
          </div>
          <button
            type="button"
            aria-label="Cancel photo upload"
            onClick={onCancel}
            className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] flex items-center justify-center text-slate-600 dark:text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Orientation & Framing Controls */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#090e18] border-b border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="photo-prep-rotate-btn"
              onClick={handleRotate}
              className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] text-xs font-semibold flex items-center gap-1.5 hover:border-sky-400"
            >
              <RotateCw className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Rotate 90°</span>
            </button>
            <button
              type="button"
              data-testid="photo-prep-flip-btn"
              onClick={() => setFlipH((v) => !v)}
              className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 ${
                flipH
                  ? 'bg-sky-50 dark:bg-sky-500/20 border-sky-400 text-sky-800 dark:text-sky-200'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-white/[0.12] hover:border-sky-400'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Mirror Flip</span>
            </button>
            <button
              type="button"
              data-testid="photo-prep-auto-frame-btn"
              onClick={() =>
                imgEl &&
                setCrop(suggestAutoCropRect(oriented.width, oriented.height, preset))
              }
              className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] text-xs font-semibold flex items-center gap-1.5 hover:border-emerald-400"
            >
              <Crop className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Auto-Frame</span>
            </button>
            <button
              type="button"
              onClick={() => setCrop(fullFrameCropRect())}
              className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/[0.12] text-xs font-semibold flex items-center gap-1.5 hover:border-slate-400"
            >
              <Maximize2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Full Frame</span>
            </button>
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {rotationDeg}°{flipH ? ' · Mirrored' : ''}
          </span>
        </div>

        {/* Interactive Crop Preview */}
        <div className="p-4 bg-slate-950 flex items-center justify-center min-h-[300px] max-h-[55vh] overflow-hidden select-none">
          {loadError ? (
            <div className="text-xs text-rose-300">{loadError}</div>
          ) : previewCanvasUrl ? (
            <div
              ref={stageRef}
              className="relative inline-block max-w-full max-h-[48vh] touch-none"
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              <img
                src={previewCanvasUrl}
                alt="Clinical photo framing preview"
                draggable={false}
                className="block max-w-full max-h-[48vh] object-contain rounded-lg opacity-55"
              />
              {/* Active Crop Frame */}
              <div
                onPointerDown={(e) => handlePointerDown(e, 'move')}
                style={{
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.w * 100}%`,
                  height: `${crop.h * 100}%`,
                }}
                className="absolute border-2 border-sky-400 bg-sky-400/10 cursor-move shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]"
              >
                {/* Rule-of-thirds guides */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-35">
                  <div className="border-r border-b border-white/60" />
                  <div className="border-r border-b border-white/60" />
                  <div className="border-b border-white/60" />
                  <div className="border-r border-b border-white/60" />
                  <div className="border-r border-b border-white/60" />
                  <div className="border-b border-white/60" />
                  <div className="border-r border-white/60" />
                  <div className="border-r border-white/60" />
                  <div />
                </div>

                {/* Top-left resize handle */}
                <button
                  type="button"
                  aria-label="Resize top-left crop corner"
                  onPointerDown={(e) => handlePointerDown(e, 'nw')}
                  className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-sky-400 border-2 border-white shadow cursor-nwse-resize"
                />
                {/* Bottom-right resize handle */}
                <button
                  type="button"
                  aria-label="Resize bottom-right crop corner"
                  onPointerDown={(e) => handlePointerDown(e, 'se')}
                  className="absolute -bottom-2 -right-2 w-5 h-5 rounded-full bg-sky-400 border-2 border-white shadow cursor-nwse-resize"
                />
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400">Preparing preview…</div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-white dark:bg-[#090e18] border-t border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          {locksOnApproval ? (
            <div className="flex items-center gap-1.5 text-[11.5px] text-amber-700 dark:text-amber-300">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Once approved, this photo locks to the case slot.</span>
            </div>
          ) : (
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
              No cloud data is written until you tap Approve.
            </span>
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onCancel}
              className="h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Retake / Cancel
            </button>
            <button
              type="button"
              data-testid="photo-prep-approve-btn"
              disabled={!imgEl}
              onClick={handleApprove}
              className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 dark:hover:bg-emerald-300 disabled:opacity-50 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>Approve &amp; Use Photo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
