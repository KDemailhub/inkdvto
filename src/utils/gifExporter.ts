import * as gifencNs from 'gifenc';
import {
  MANDATORY_SIMULATION_DISCLAIMER,
  PrivacyMaskShape,
  clampPrivacyMask,
} from './exportCompliance';

interface GifEncModule {
  GIFEncoder: () => {
    writeFrame: (
      index: Uint8Array,
      width: number,
      height: number,
      opts?: { palette?: number[][]; delay?: number; repeat?: number }
    ) => void;
    finish: () => void;
    bytes: () => Uint8Array;
  };
  quantize: (
    rgba: Uint8ClampedArray | Uint8Array,
    maxColors: number,
    opts?: { format?: string }
  ) => number[][];
  applyPalette: (
    rgba: Uint8ClampedArray | Uint8Array,
    palette: number[][],
    format?: string
  ) => Uint8Array;
}

const gifencLib: GifEncModule =
  (gifencNs as unknown as { default?: GifEncModule }).default ||
  (gifencNs as unknown as GifEncModule);

export interface GifTimelineStep {
  /** Normalized progress between Before (0) and After (1) */
  t: number;
  /** Frame display duration in milliseconds */
  delayMs: number;
  /** Optional stage label for diagnostics */
  phase: 'before_hold' | 'forward' | 'after_hold' | 'reverse';
}

export interface RawRgbaFrame {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  delayMs: number;
}

export type GifTransitionStyle = 'morph' | 'wipe';

export type GifSpeedPreset = 'calm' | 'standard' | 'quick';

export function easeInOutCubic(x: number): number {
  const clamped = Math.max(0, Math.min(1, x));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

/**
 * Generates a smooth, chairside-paced Before -> After -> Hold -> Before ping-pong
 * animation timeline so patients clearly see Day-1, the transition, and the final result.
 */
export function buildBeforeAfterTimeline(
  speed: GifSpeedPreset = 'standard'
): GifTimelineStep[] {
  const steps: GifTimelineStep[] = [];
  const timing =
    speed === 'calm'
      ? { beforeMs: 1050, fwdMs: 95, afterMs: 1650, revMs: 85, fwdCount: 12, revCount: 7 }
      : speed === 'quick'
      ? { beforeMs: 560, fwdMs: 55, afterMs: 900, revMs: 50, fwdCount: 8, revCount: 5 }
      : { beforeMs: 820, fwdMs: 75, afterMs: 1250, revMs: 70, fwdCount: 10, revCount: 6 };

  // Hold Day-1 (Before) cleanly
  steps.push({ t: 0, delayMs: timing.beforeMs, phase: 'before_hold' });

  // Smooth eased transition Before -> After
  for (let i = 1; i < timing.fwdCount; i++) {
    steps.push({
      t: Number(easeInOutCubic(i / timing.fwdCount).toFixed(4)),
      delayMs: timing.fwdMs,
      phase: 'forward',
    });
  }

  // Hold Simulated (After) cleanly so patient/clinician sees final result
  steps.push({ t: 1, delayMs: timing.afterMs, phase: 'after_hold' });

  // Smooth eased return After -> Before for seamless loop
  for (let i = 1; i < timing.revCount; i++) {
    steps.push({
      t: Number((1 - easeInOutCubic(i / timing.revCount)).toFixed(4)),
      delayMs: timing.revMs,
      phase: 'reverse',
    });
  }

  return steps;
}

/**
 * Maps RGBA pixels to a 256-color palette using damped Floyd-Steinberg error-diffusion
 * dithering with a fast RGB565 cache. This eliminates flat "watercolor / posterization"
 * banding on real clinical photographs (skin tones, lips, hair, gingiva, radiographs).
 */
export function applyPaletteWithDither(
  rgba: Uint8ClampedArray | Uint8Array,
  palette: number[][],
  width: number,
  height: number,
  ditherStrength = 0.78
): Uint8Array {
  const pixelCount = width * height;
  const indices = new Uint8Array(pixelCount);
  const palLen = palette.length;
  if (palLen === 0 || pixelCount === 0) return indices;

  // Flatten palette into typed arrays for fast tight-loop lookup
  const pr = new Int16Array(palLen);
  const pg = new Int16Array(palLen);
  const pb = new Int16Array(palLen);
  for (let i = 0; i < palLen; i++) {
    pr[i] = palette[i][0] ?? 0;
    pg[i] = palette[i][1] ?? 0;
    pb[i] = palette[i][2] ?? 0;
  }

  // Lazy RGB565 nearest-palette cache (65,536 entries -> instant lookup after warm-up)
  const cache = new Int16Array(65536);
  cache.fill(-1);

  const findNearest = (r: number, g: number, b: number): number => {
    const key = ((r & 0xf8) << 8) | ((g & 0xfc) << 3) | (b >> 3);
    const cached = cache[key];
    if (cached !== -1) return cached;

    let bestIdx = 0;
    let bestDist = 0x7fffffff;
    for (let i = 0; i < palLen; i++) {
      const dr = r - pr[i];
      const dg = g - pg[i];
      const db = b - pb[i];
      // Perceptually weighted Euclidean distance (human eye is most sensitive to green & red skin tones)
      const dist = dr * dr * 2 + dg * dg * 4 + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
        if (dist === 0) break;
      }
    }
    cache[key] = bestIdx;
    return bestIdx;
  };

  // Two-row floating-point error buffer (current row + next row) for low memory footprint
  const rowLen = (width + 2) * 3;
  let curErr = new Float32Array(rowLen);
  let nxtErr = new Float32Array(rowLen);
  const s = Math.max(0, Math.min(1, ditherStrength));

  for (let y = 0; y < height; y++) {
    nxtErr.fill(0);
    // Serpentine scan (alternating left->right and right->left) removes directional dither worms
    const leftToRight = (y & 1) === 0;
    const xStart = leftToRight ? 0 : width - 1;
    const xEnd = leftToRight ? width : -1;
    const xStep = leftToRight ? 1 : -1;

    for (let x = xStart; x !== xEnd; x += xStep) {
      const pIdx = y * width + x;
      const srcOff = pIdx * 4;
      const errOff = (x + 1) * 3;

      const r = Math.max(0, Math.min(255, Math.round(rgba[srcOff] + curErr[errOff])));
      const g = Math.max(0, Math.min(255, Math.round(rgba[srcOff + 1] + curErr[errOff + 1])));
      const b = Math.max(0, Math.min(255, Math.round(rgba[srcOff + 2] + curErr[errOff + 2])));

      const best = findNearest(r, g, b);
      indices[pIdx] = best;

      if (s > 0) {
        // Clamp diffused error gently so high-contrast clinical overlay edges stay razor-sharp
        const er = Math.max(-48, Math.min(48, (r - pr[best]) * s));
        const eg = Math.max(-48, Math.min(48, (g - pg[best]) * s));
        const eb = Math.max(-48, Math.min(48, (b - pb[best]) * s));

        // Floyd-Steinberg weights: (x+step, y): 7/16, (x-step, y+1): 3/16, (x, y+1): 5/16, (x+step, y+1): 1/16
        const oFwd = (x + 1 + xStep) * 3;
        curErr[oFwd] += er * 0.4375;
        curErr[oFwd + 1] += eg * 0.4375;
        curErr[oFwd + 2] += eb * 0.4375;

        const oBackDown = (x + 1 - xStep) * 3;
        nxtErr[oBackDown] += er * 0.1875;
        nxtErr[oBackDown + 1] += eg * 0.1875;
        nxtErr[oBackDown + 2] += eb * 0.1875;

        const oDown = (x + 1) * 3;
        nxtErr[oDown] += er * 0.3125;
        nxtErr[oDown + 1] += eg * 0.3125;
        nxtErr[oDown + 2] += eb * 0.3125;

        const oFwdDown = (x + 1 + xStep) * 3;
        nxtErr[oFwdDown] += er * 0.0625;
        nxtErr[oFwdDown + 1] += eg * 0.0625;
        nxtErr[oFwdDown + 2] += eb * 0.0625;
      }
    }

    const tmp = curErr;
    curErr = nxtErr;
    nxtErr = tmp;
  }

  return indices;
}

/**
 * Encodes an array of RGBA pixel buffers into a valid infinite-looping GIF89a binary.
 * Uses high-precision RGB565 quantization + serpentine Floyd-Steinberg dithering so
 * clinical skin tones, enamel, gingiva, and radiographs render cleanly without watercolor banding.
 */
export function encodeFramesToGifBytes(frames: RawRgbaFrame[]): Uint8Array {
  if (frames.length === 0) {
    throw new Error('Cannot encode GIF with zero frames.');
  }

  const gif = gifencLib.GIFEncoder();

  frames.forEach((frame, idx) => {
    const palette = gifencLib.quantize(frame.rgba, 256, { format: 'rgb565' });
    const index = applyPaletteWithDither(
      frame.rgba,
      palette,
      frame.width,
      frame.height,
      0.78
    );
    gif.writeFrame(index, frame.width, frame.height, {
      palette,
      delay: Math.max(20, Math.round(frame.delayMs)),
      repeat: idx === 0 ? 0 : undefined, // 0 = infinite loop
    });
  });

  gif.finish();
  return gif.bytes();
}

export interface CanvasGifExportOptions {
  width?: number;
  height?: number;
  speed?: GifSpeedPreset;
  style?: GifTransitionStyle;
  showLabels?: boolean;
  includeDisclaimer?: boolean;
  privacyMasks?: PrivacyMaskShape[];
  beforeLabel?: string;
  afterLabel?: string;
  onProgress?: (pct: number) => void;
}

function drawCaptionBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  align: 'left' | 'right',
  accentColor: string
) {
  ctx.save();
  ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
  const padX = 10;
  const h = 26;
  const w = Math.ceil(ctx.measureText(text).width) + padX * 2;
  const rx = align === 'left' ? x : x - w;

  ctx.fillStyle = 'rgba(7, 11, 20, 0.78)';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(rx, y, w, h, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, rx + padX, y + h / 2 + 0.5);
  ctx.restore();
}

/**
 * Renders strictly the clinical media canvas (NEVER app chrome/UI) across the
 * Before -> After timeline using the active studio's WYSIWYG frame renderer,
 * and encodes a smooth, photographic-clarity looping GIF Blob.
 */
export async function exportBeforeAfterGifBlob(
  renderFrameToCanvas: (targetCanvas: HTMLCanvasElement, progress01: number) => void,
  options: CanvasGifExportOptions = {}
): Promise<Blob> {
  const width = options.width ?? 720;
  const height = options.height ?? 528;
  const speed = options.speed ?? 'standard';
  const style = options.style ?? 'morph';
  const showLabels = Boolean(options.showLabels);
  const beforeLabel = options.beforeLabel || 'Before';
  const afterLabel = options.afterLabel || 'Simulated';
  const timeline = buildBeforeAfterTimeline(speed);

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('2D canvas context unavailable for GIF export.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  let beforeBuf: HTMLCanvasElement | null = null;
  let afterBuf: HTMLCanvasElement | null = null;
  if (style === 'wipe') {
    beforeBuf = document.createElement('canvas');
    beforeBuf.width = width;
    beforeBuf.height = height;
    renderFrameToCanvas(beforeBuf, 0);

    afterBuf = document.createElement('canvas');
    afterBuf.width = width;
    afterBuf.height = height;
    renderFrameToCanvas(afterBuf, 1);
  }

  const includeDisclaimer = options.includeDisclaimer !== false;
  const privacyMasks = options.privacyMasks ?? [];
  const captured: RawRgbaFrame[] = [];

  for (let i = 0; i < timeline.length; i++) {
    const step = timeline[i];
    if (style === 'wipe' && beforeBuf && afterBuf) {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(beforeBuf, 0, 0);
      const splitX = Math.round(step.t * width);
      if (splitX > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, splitX, height);
        ctx.clip();
        ctx.drawImage(afterBuf, 0, 0);
        ctx.restore();
      }
      if (splitX > 4 && splitX < width - 4) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.95)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(splitX, 0);
        ctx.lineTo(splitX, height);
        ctx.stroke();
        ctx.restore();
      }
      if (showLabels) {
        if (splitX > 90) {
          drawCaptionBadge(ctx, afterLabel, 14, 14, 'left', 'rgba(56, 189, 248, 0.65)');
        }
        if (splitX < width - 90) {
          drawCaptionBadge(ctx, beforeLabel, width - 14, 14, 'right', 'rgba(255, 255, 255, 0.25)');
        }
      }
    } else {
      renderFrameToCanvas(offscreen, step.t);
      if (showLabels) {
        const caption =
          step.t <= 0.15
            ? beforeLabel
            : step.t >= 0.85
            ? afterLabel
            : `${beforeLabel} → ${afterLabel}`;
        const accent =
          step.t >= 0.85
            ? 'rgba(56, 189, 248, 0.7)'
            : step.t <= 0.15
            ? 'rgba(255, 255, 255, 0.28)'
            : 'rgba(52, 211, 153, 0.6)';
        drawCaptionBadge(ctx, caption, 14, 14, 'left', accent);
      }
    }

    // Apply optional drag-and-drop privacy masks on each frame
    for (const rawMask of privacyMasks) {
      const m = clampPrivacyMask(rawMask);
      const rx = Math.round(m.x * width);
      const ry = Math.round(m.y * height);
      const rw = Math.max(6, Math.round(m.w * width));
      const rh = Math.max(6, Math.round(m.h * height));
      ctx.save();
      if (m.kind === 'blur') {
        const pw = Math.max(4, Math.min(16, Math.round(rw / 10)));
        const ph = Math.max(3, Math.min(12, Math.round(rh / 8)));
        const tmp = document.createElement('canvas');
        tmp.width = pw;
        tmp.height = ph;
        const tcx = tmp.getContext('2d');
        if (tcx) {
          tcx.drawImage(offscreen, rx, ry, rw, rh, 0, 0, pw, ph);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(tmp, 0, 0, pw, ph, rx, ry, rw, rh);
          ctx.imageSmoothingEnabled = true;
        }
      } else if (m.kind === 'oval') {
        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.ellipse(rx + rw / 2, ry + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(rx, ry, rw, rh);
      }
      ctx.restore();
    }

    // Stamp subtle non-intrusive simulation disclaimer strip at bottom edge
    if (includeDisclaimer) {
      const barH = 22;
      ctx.save();
      ctx.fillStyle = 'rgba(9, 13, 22, 0.86)';
      ctx.fillRect(0, height - barH, width, barH);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(`inKD · ${MANDATORY_SIMULATION_DISCLAIMER}`, 10, height - barH / 2, width - 20);
      ctx.restore();
    }

    const imgData = ctx.getImageData(0, 0, width, height);
    captured.push({
      rgba: new Uint8ClampedArray(imgData.data),
      width,
      height,
      delayMs: step.delayMs,
    });
    options.onProgress?.(Math.round(((i + 1) / (timeline.length + 2)) * 100));
    // Yield briefly to keep UI responsive during capture
    await new Promise((r) => window.setTimeout(r, 0));
  }

  const bytes = encodeFramesToGifBytes(captured);
  options.onProgress?.(100);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'image/gif' });
}
