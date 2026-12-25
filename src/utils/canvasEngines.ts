import {
  Point2D,
  pointInPolygon,
  evaluateCatmullRomSpline,
  AnatomicalWarpEnvelope,
  evaluateAnatomicalEnvelopeWeight,
} from './orthoMath';

export interface WarpPair {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
}

export interface WeightedWarpPair extends WarpPair {
  weight?: number;
}

export interface ProfileWarpScratchBuffer {
  srcCanvas: HTMLCanvasElement | null;
  width: number;
  height: number;
  srcData: Uint8ClampedArray | null;
  outCanvas: HTMLCanvasElement | null;
  outCtx: CanvasRenderingContext2D | null;
  dstImg: ImageData | null;
  fieldDx: Float32Array | null;
  fieldDy: Float32Array | null;
  basePaintedForSrc: HTMLCanvasElement | null;
  prevDirtyRect: { x0: number; y0: number; x1: number; y1: number } | null;
}

export function createProfileWarpScratchBuffer(): ProfileWarpScratchBuffer {
  return {
    srcCanvas: null,
    width: 0,
    height: 0,
    srcData: null,
    outCanvas: null,
    outCtx: null,
    dstImg: null,
    fieldDx: null,
    fieldDy: null,
    basePaintedForSrc: null,
    prevDirtyRect: null,
  };
}

/**
 * Full-Resolution (900x660) Anatomically-Gated 4-Tap Bilinear Sub-Pixel Profile Warper.
 *
 * 1. Enforces a strict anatomical envelope (`envelope`) so forehead, eyes, nasal bridge/tip
 *    (in non-surgical orthodontics), cheeks, ears, posterior jaw, and lower neck receive
 *    mathematically guaranteed 0.0px displacement.
 * 2. Applies localized spatial proximity falloff around actively moving control nodes so
 *    distant background pixels never pick up phantom Shepard bleed.
 * 3. Uses clinician-traced silhouette contour (`tracedPairs`) when available for exact contour fidelity.
 * 4. Supports an optional reusable `scratch` buffer and localized active-region bounding box
 *    so 60fps spring-interpolated VTO morphs render without GC churn or frame drops.
 */
export function computeWarpedProfileCanvas(
  srcCanvas: HTMLCanvasElement,
  pairs: WarpPair[],
  width: number,
  height: number,
  facingRight = true,
  craniumAnchor?: Point2D | null,
  tracedPairs?: WarpPair[],
  interiorAnchors?: WeightedWarpPair[],
  envelope?: AnatomicalWarpEnvelope | null,
  scratch?: ProfileWarpScratchBuffer
): HTMLCanvasElement {
  const activeContour =
    tracedPairs && tracedPairs.length >= 6 ? tracedPairs : pairs;
  if (activeContour.length === 0) return srcCanvas;

  const hasMovement =
    pairs.some((p) => Math.hypot(p.tx - p.sx, p.ty - p.sy) > 0.12) ||
    (tracedPairs
      ? tracedPairs.some((p) => Math.hypot(p.tx - p.sx, p.ty - p.sy) > 0.12)
      : false);
  if (!hasMovement) return srcCanvas;

  const ctrl: Array<{
    tx: number;
    ty: number;
    dx: number;
    dy: number;
    weight: number;
  }> = [];

  // Primary anatomical silhouette anchor pins get strong weight for exact 1:1 landmark tracking
  for (let i = 0; i < pairs.length; i++) {
    const p = pairs[i];
    ctrl.push({
      tx: p.tx,
      ty: p.ty,
      dx: p.tx - p.sx,
      dy: p.ty - p.sy,
      weight: 3.6,
    });
  }

  // Dense contour nodes: exact traced silhouette if available, else Catmull-Rom fallback
  if (tracedPairs && tracedPairs.length >= 6) {
    const step = Math.max(1, Math.floor(tracedPairs.length / 48));
    for (let i = 0; i < tracedPairs.length; i += step) {
      const p = tracedPairs[i];
      ctrl.push({
        tx: p.tx,
        ty: p.ty,
        dx: p.tx - p.sx,
        dy: p.ty - p.sy,
        weight: 1.45,
      });
    }
  } else {
    const srcAnchors = pairs.map((p) => ({ x: p.sx, y: p.sy }));
    const dstAnchors = pairs.map((p) => ({ x: p.tx, y: p.ty }));
    const denseSrc = evaluateCatmullRomSpline(srcAnchors, 4);
    const denseDst = evaluateCatmullRomSpline(dstAnchors, 4);
    for (let i = 0; i < denseSrc.length; i++) {
      ctrl.push({
        tx: denseDst[i].x,
        ty: denseDst[i].y,
        dx: denseDst[i].x - denseSrc[i].x,
        dy: denseDst[i].y - denseSrc[i].y,
        weight: 1.2,
      });
    }
  }

  // Interior anatomical lock & limited-morph anchors (Or', Al, Ch, Tr, Go')
  if (interiorAnchors && interiorAnchors.length > 0) {
    for (const a of interiorAnchors) {
      ctrl.push({
        tx: a.tx,
        ty: a.ty,
        dx: a.tx - a.sx,
        dy: a.ty - a.sy,
        weight: a.weight ?? 4.2,
      });
    }

    // Build a continuous protective 0%-lock fence between zero-displacement anchors
    const staticLocks = interiorAnchors.filter(
      (a) => Math.hypot(a.tx - a.sx, a.ty - a.sy) < 0.05
    );
    for (let i = 0; i < staticLocks.length - 1; i++) {
      const a = staticLocks[i];
      const b = staticLocks[i + 1];
      for (const f of [0.25, 0.5, 0.75]) {
        ctrl.push({
          tx: a.tx + (b.tx - a.tx) * f,
          ty: a.ty + (b.ty - a.ty) * f,
          dx: 0,
          dy: 0,
          weight: 3.2,
        });
      }
    }
  }

  // Posterior cranium, forehead, and neck lock fence (0 displacement)
  if (craniumAnchor) {
    const dir = facingRight ? -1 : 1;
    const lockOffsets: Array<[number, number]> = [
      [dir * 125, 30],
      [dir * 145, 130],
      [dir * 145, 225],
      [dir * 120, 320],
      [0, -48],
    ];
    for (const [ox, oy] of lockOffsets) {
      ctrl.push({
        tx: craniumAnchor.x + ox,
        ty: craniumAnchor.y + oy,
        dx: 0,
        dy: 0,
        weight: 2.4,
      });
    }
  }

  // Track actively moving control points for localized spatial proximity attenuation
  const movingCtrl = ctrl.filter(
    (cp) => cp.dx * cp.dx + cp.dy * cp.dy > 0.015
  );
  if (movingCtrl.length === 0) return srcCanvas;

  // 2. Precompute smooth anatomically-gated inverse displacement field on a fine 90x66 lattice (10px cells)
  const cell = 10;
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const stride = cols + 1;
  const latticeLen = (cols + 1) * (rows + 1);

  let fieldDx: Float32Array;
  let fieldDy: Float32Array;
  if (scratch && scratch.fieldDx && scratch.fieldDy && scratch.fieldDx.length === latticeLen) {
    fieldDx = scratch.fieldDx;
    fieldDy = scratch.fieldDy;
    fieldDx.fill(0);
    fieldDy.fill(0);
  } else {
    fieldDx = new Float32Array(latticeLen);
    fieldDy = new Float32Array(latticeLen);
    if (scratch) {
      scratch.fieldDx = fieldDx;
      scratch.fieldDy = fieldDy;
    }
  }

  // Compact support radius so distant air/background/anatomical regions never pick up Shepard bleed
  const maxSupportDist = 115;
  const maxSupportDist2 = maxSupportDist * maxSupportDist;
  const nCtrl = ctrl.length;
  const nMoving = movingCtrl.length;

  // Tight ROI around moving control points (and anatomical envelope) avoids scanning 80% of dead lattice cells
  let mMinX = width;
  let mMaxX = 0;
  let mMinY = height;
  let mMaxY = 0;
  for (let m = 0; m < nMoving; m++) {
    const mc = movingCtrl[m];
    if (mc.tx < mMinX) mMinX = mc.tx;
    if (mc.tx > mMaxX) mMaxX = mc.tx;
    if (mc.ty < mMinY) mMinY = mc.ty;
    if (mc.ty > mMaxY) mMaxY = mc.ty;
  }
  const roiMinX = Math.max(0, mMinX - maxSupportDist);
  const roiMaxX = Math.min(width, mMaxX + maxSupportDist);
  const roiMinY = Math.max(envelope ? envelope.topLockY : 0, mMinY - maxSupportDist);
  const roiMaxY = Math.min(envelope ? envelope.bottomLockY : height, mMaxY + maxSupportDist);

  const rLoopStart = Math.max(1, Math.floor(roiMinY / cell));
  const rLoopEnd = Math.min(rows - 1, Math.ceil(roiMaxY / cell));
  const cLoopStart = Math.max(1, Math.floor(roiMinX / cell));
  const cLoopEnd = Math.min(cols - 1, Math.ceil(roiMaxX / cell));

  let minActiveRow = rows;
  let maxActiveRow = 0;
  let minActiveCol = cols;
  let maxActiveCol = 0;

  for (let r = rLoopStart; r <= rLoopEnd; r++) {
    const gy = r * cell;
    for (let c = cLoopStart; c <= cLoopEnd; c++) {
      const gx = c * cell;

      // Hard anatomical envelope gate (0.0 on forehead, eyes, ear, cheek, nasal bridge, neck)
      const envW = envelope
        ? evaluateAnatomicalEnvelopeWeight(gx, gy, envelope)
        : 1;
      if (envW <= 0.001) continue;

      // Nearest distance to any actively moving node for compact spatial falloff
      let minMovingD2 = Infinity;
      for (let m = 0; m < nMoving; m++) {
        const mc = movingCtrl[m];
        const mvx = gx - mc.tx;
        const mvy = gy - mc.ty;
        const md2 = mvx * mvx + mvy * mvy;
        if (md2 < minMovingD2) minMovingD2 = md2;
      }
      if (minMovingD2 >= maxSupportDist2) continue;

      const normD = Math.sqrt(minMovingD2) / maxSupportDist;
      const proxW =
        normD <= 0.35
          ? 1
          : Math.pow(1 - (normD - 0.35) / 0.65, 2) *
            (1 + 2 * ((normD - 0.35) / 0.65));

      let wSum = 0;
      let dxSum = 0;
      let dySum = 0;
      for (let k = 0; k < nCtrl; k++) {
        const cp = ctrl[k];
        const vx = gx - cp.tx;
        const vy = gy - cp.ty;
        const d2 = vx * vx + vy * vy + 180;
        const w = cp.weight / (d2 * d2);
        wSum += w;
        dxSum += w * cp.dx;
        dySum += w * cp.dy;
      }

      const gate = envW * proxW;
      const ddx = (dxSum / wSum) * gate;
      const ddy = (dySum / wSum) * gate;
      if (Math.abs(ddx) > 0.02 || Math.abs(ddy) > 0.02) {
        const idx = r * stride + c;
        fieldDx[idx] = ddx;
        fieldDy[idx] = ddy;
        if (r < minActiveRow) minActiveRow = r;
        if (r > maxActiveRow) maxActiveRow = r;
        if (c < minActiveCol) minActiveCol = c;
        if (c > maxActiveCol) maxActiveCol = c;
      }
    }
  }

  if (minActiveRow > maxActiveRow || minActiveCol > maxActiveCol) {
    return srcCanvas;
  }

  // 3. Full-resolution 4-tap bilinear sub-pixel image warp with cached source pixels & localized ROI
  let sData: Uint8ClampedArray;
  if (
    scratch &&
    scratch.srcCanvas === srcCanvas &&
    scratch.width === width &&
    scratch.height === height &&
    scratch.srcData
  ) {
    sData = scratch.srcData;
  } else {
    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!srcCtx) return srcCanvas;
    sData = srcCtx.getImageData(0, 0, width, height).data;
    if (scratch) {
      scratch.srcCanvas = srcCanvas;
      scratch.width = width;
      scratch.height = height;
      scratch.srcData = sData;
      scratch.basePaintedForSrc = null;
      scratch.prevDirtyRect = null;
    }
  }

  let out: HTMLCanvasElement;
  let outCtx: CanvasRenderingContext2D;
  let dstImg: ImageData;

  if (
    scratch &&
    scratch.outCanvas &&
    scratch.outCtx &&
    scratch.dstImg &&
    scratch.outCanvas.width === width &&
    scratch.outCanvas.height === height
  ) {
    out = scratch.outCanvas;
    outCtx = scratch.outCtx;
    dstImg = scratch.dstImg;
  } else {
    out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx2 = out.getContext('2d', { willReadFrequently: true });
    if (!ctx2) return srcCanvas;
    outCtx = ctx2;
    dstImg = outCtx.createImageData(width, height);
    if (scratch) {
      scratch.outCanvas = out;
      scratch.outCtx = outCtx;
      scratch.dstImg = dstImg;
      scratch.basePaintedForSrc = null;
      scratch.prevDirtyRect = null;
    }
  }

  const dData = dstImg.data;
  // Only restore previously dirtied ROI rows from sData (~5-12% of pixels) instead of copying 2.59MB every frame!
  if (scratch && scratch.basePaintedForSrc === srcCanvas && scratch.prevDirtyRect) {
    const pr = scratch.prevDirtyRect;
    const px0 = Math.max(0, pr.x0);
    const px1 = Math.min(width, pr.x1);
    const py0 = Math.max(0, pr.y0);
    const py1 = Math.min(height, pr.y1);
    const rowBytes = (px1 - px0) * 4;
    if (rowBytes > 0) {
      for (let ry = py0; ry < py1; ry++) {
        const startByte = (ry * width + px0) * 4;
        dData.set(sData.subarray(startByte, startByte + rowBytes), startByte);
      }
    }
  } else {
    dData.set(sData);
  }

  const invCell = 1 / cell;
  const maxW = width - 2;
  const maxH = height - 2;
  const yStart = Math.max(0, (minActiveRow - 1) * cell);
  const yEnd = Math.min(height, (maxActiveRow + 1) * cell);
  const xStart = Math.max(0, (minActiveCol - 1) * cell);
  const xEnd = Math.min(width, (maxActiveCol + 1) * cell);

  for (let y = yStart; y < yEnd; y++) {
    const gr = y * invCell;
    const r0 = gr | 0;
    const r1 = r0 < rows ? r0 + 1 : rows;
    const fyGrid = gr - r0;
    const rowOff0 = r0 * stride;
    const rowOff1 = r1 * stride;
    const yRowOff = y * width;

    for (let x = xStart; x < xEnd; x++) {
      const gc = x * invCell;
      const c0 = gc | 0;
      const c1 = c0 < cols ? c0 + 1 : cols;
      const fxGrid = gc - c0;

      const i00 = rowOff0 + c0;
      const i10 = rowOff0 + c1;
      const i01 = rowOff1 + c0;
      const i11 = rowOff1 + c1;

      const dx00 = fieldDx[i00];
      const dx10 = fieldDx[i10];
      const dx01 = fieldDx[i01];
      const dx11 = fieldDx[i11];
      const dy00 = fieldDy[i00];
      const dy10 = fieldDy[i10];
      const dy01 = fieldDy[i01];
      const dy11 = fieldDy[i11];

      // Zero-displacement cell fast skip
      if (
        dx00 === 0 &&
        dx10 === 0 &&
        dx01 === 0 &&
        dx11 === 0 &&
        dy00 === 0 &&
        dy10 === 0 &&
        dy01 === 0 &&
        dy11 === 0
      ) {
        continue;
      }

      const w00 = (1 - fxGrid) * (1 - fyGrid);
      const w10 = fxGrid * (1 - fyGrid);
      const w01 = (1 - fxGrid) * fyGrid;
      const w11 = fxGrid * fyGrid;

      const dx = dx00 * w00 + dx10 * w10 + dx01 * w01 + dx11 * w11;
      const dy = dy00 * w00 + dy10 * w10 + dy01 * w01 + dy11 * w11;

      let sx = x - dx;
      let sy = y - dy;
      if (sx < 0) sx = 0;
      else if (sx > maxW) sx = maxW;
      if (sy < 0) sy = 0;
      else if (sy > maxH) sy = maxH;

      const sx0 = sx | 0;
      const sy0 = sy | 0;
      const fx = sx - sx0;
      const fy = sy - sy0;

      const p00 = (sy0 * width + sx0) * 4;
      const p10 = p00 + 4;
      const p01 = p00 + width * 4;
      const p11 = p01 + 4;

      const bw00 = (1 - fx) * (1 - fy);
      const bw10 = fx * (1 - fy);
      const bw01 = (1 - fx) * fy;
      const bw11 = fx * fy;

      const dstIdx = (yRowOff + x) * 4;
      dData[dstIdx] =
        sData[p00] * bw00 +
        sData[p10] * bw10 +
        sData[p01] * bw01 +
        sData[p11] * bw11;
      dData[dstIdx + 1] =
        sData[p00 + 1] * bw00 +
        sData[p10 + 1] * bw10 +
        sData[p01 + 1] * bw01 +
        sData[p11 + 1] * bw11;
      dData[dstIdx + 2] =
        sData[p00 + 2] * bw00 +
        sData[p10 + 2] * bw10 +
        sData[p01 + 2] * bw01 +
        sData[p11 + 2] * bw11;
      dData[dstIdx + 3] = 255;
    }
  }

  if (scratch && scratch.basePaintedForSrc === srcCanvas && scratch.prevDirtyRect) {
    const ux0 = Math.min(scratch.prevDirtyRect.x0, xStart);
    const uy0 = Math.min(scratch.prevDirtyRect.y0, yStart);
    const ux1 = Math.max(scratch.prevDirtyRect.x1, xEnd);
    const uy1 = Math.max(scratch.prevDirtyRect.y1, yEnd);
    outCtx.putImageData(dstImg, 0, 0, ux0, uy0, Math.max(1, ux1 - ux0), Math.max(1, uy1 - uy0));
    scratch.prevDirtyRect = { x0: xStart, y0: yStart, x1: xEnd, y1: yEnd };
  } else {
    outCtx.putImageData(dstImg, 0, 0);
    if (scratch) {
      scratch.basePaintedForSrc = srcCanvas;
      scratch.prevDirtyRect = { x0: xStart, y0: yStart, x1: xEnd, y1: yEnd };
    }
  }
  return out;
}

export const DEFAULT_GUM_FILL_HEX = '#b85c68';

export const CLINICAL_GUM_SWATCHES: ReadonlyArray<{
  id: string;
  label: string;
  hex: string;
}> = [
  { id: 'neutral_gum', label: 'Neutral Gum', hex: '#b85c68' },
  { id: 'light_mucosa', label: 'Light Pink', hex: '#cf7b84' },
  { id: 'palatal_rose', label: 'Palatal Rose', hex: '#9e4351' },
  { id: 'deep_mucosa', label: 'Deep Gum', hex: '#7e2e3b' },
  { id: 'oral_shadow', label: 'Oral Shadow', hex: '#260c12' },
];

export function normalizeHexColor(
  hex: string,
  fallback = DEFAULT_GUM_FILL_HEX
): string {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned
      .split('')
      .map((c) => c + c)
      .join('')
      .toLowerCase()}`;
  }
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHexColor(hex).slice(1);
  return {
    r: parseInt(norm.slice(0, 2), 16),
    g: parseInt(norm.slice(2, 4), 16),
    b: parseInt(norm.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

export function shadeHexColor(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHex(r * factor, g * factor, b * factor);
}

/**
 * Samples an averaged RGB hex color around (x, y) on an image canvas so JPEG grain
 * never skews the clinician's gingival eyedropper pick.
 */
export function sampleCanvasColorHex(
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  radius = 2
): string {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return DEFAULT_GUM_FILL_HEX;
  const cx = Math.max(0, Math.min(canvas.width - 1, Math.round(x)));
  const cy = Math.max(0, Math.min(canvas.height - 1, Math.round(y)));
  const x0 = Math.max(0, cx - radius);
  const y0 = Math.max(0, cy - radius);
  const x1 = Math.min(canvas.width - 1, cx + radius);
  const y1 = Math.min(canvas.height - 1, cy + radius);
  const w = Math.max(1, x1 - x0 + 1);
  const h = Math.max(1, y1 - y0 + 1);
  const data = ctx.getImageData(x0, y0, w, h).data;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  const count = w * h;
  for (let i = 0; i < data.length; i += 4) {
    rSum += data[i];
    gSum += data[i + 1];
    bSum += data[i + 2];
  }
  return rgbToHex(rSum / count, gSum / count, bSum / count);
}

/**
 * Clean, anatomically neutral feathered gingival socket fill for 2D occlusal / frontal cutouts.
 * Eliminates blotchy diffusion smudges while matching the exact traced contour cleanly with
 * clinician-selectable mucosa color (default neutral gingival pink-red).
 */
export function fillGingivaSocket(
  bgCanvas: HTMLCanvasElement,
  poly: Point2D[],
  fillHex = DEFAULT_GUM_FILL_HEX
): void {
  const cx = bgCanvas.getContext('2d', { willReadFrequently: true });
  if (!cx || poly.length < 3) return;

  const baseHex = normalizeHexColor(fillHex, DEFAULT_GUM_FILL_HEX);
  const edgeHex = shadeHexColor(baseHex, 0.86);

  let sumX = 0;
  let sumY = 0;
  let minX = bgCanvas.width;
  let minY = bgCanvas.height;
  let maxX = 0;
  let maxY = 0;
  for (const p of poly) {
    sumX += p.x;
    sumY += p.y;
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const centerX = sumX / poly.length;
  const centerY = sumY / poly.length;
  const radius = Math.max(10, Math.hypot(maxX - minX, maxY - minY) * 0.56);

  cx.save();
  cx.beginPath();
  poly.forEach((p, idx) => {
    if (idx === 0) cx.moveTo(p.x, p.y);
    else cx.lineTo(p.x, p.y);
  });
  cx.closePath();

  // Gentle soft feather along the exact traced gingival margin
  cx.shadowColor = baseHex;
  cx.shadowBlur = 3.5;

  const grad = cx.createRadialGradient(
    centerX,
    centerY,
    radius * 0.12,
    centerX,
    centerY,
    radius
  );
  grad.addColorStop(0, baseHex);
  grad.addColorStop(1, edgeHex);

  cx.fillStyle = grad;
  cx.fill();

  // Expand by 1px cleanly along the outline to mask any enamel border halo without distorting shape
  cx.lineJoin = 'round';
  cx.lineCap = 'round';
  cx.lineWidth = 2;
  cx.strokeStyle = baseHex;
  cx.stroke();
  cx.restore();
}

// Backwards-compatible alias kept for any external callers
export function inpaintGingivaHole(
  bgCanvas: HTMLCanvasElement,
  poly: Point2D[],
  fillHex = DEFAULT_GUM_FILL_HEX
): void {
  fillGingivaSocket(bgCanvas, poly, fillHex);
}

