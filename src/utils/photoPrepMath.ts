export type PhotoSlotPreset =
  | 'occlusal'
  | 'frontal'
  | 'profile'
  | 'radiograph'
  | 'general';

export interface NormalizedCropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PhotoOrientationTransform {
  rotationDeg: 0 | 90 | 180 | 270;
  flipH: boolean;
  crop: NormalizedCropRect;
}

export function normalizeRotationDeg(deg: number): 0 | 90 | 180 | 270 {
  const mod = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  if (mod === 90 || mod === 180 || mod === 270) return mod;
  return 0;
}

export function computeOrientedDimensions(
  width: number,
  height: number,
  rotationDeg: 0 | 90 | 180 | 270
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  if (rotationDeg === 90 || rotationDeg === 270) {
    return { width: safeH, height: safeW };
  }
  return { width: safeW, height: safeH };
}

export function clampCropRect(rect: NormalizedCropRect): NormalizedCropRect {
  const minSize = 0.18;
  const w = Math.max(minSize, Math.min(1, Number.isFinite(rect.w) ? rect.w : 1));
  const h = Math.max(minSize, Math.min(1, Number.isFinite(rect.h) ? rect.h : 1));
  const x = Math.max(0, Math.min(1 - w, Number.isFinite(rect.x) ? rect.x : 0));
  const y = Math.max(0, Math.min(1 - h, Number.isFinite(rect.y) ? rect.y : 0));
  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    w: Number(w.toFixed(4)),
    h: Number(h.toFixed(4)),
  };
}

/**
 * Computes a sensible initial framing suggestion based on clinical view type
 * and oriented image aspect ratio so clinicians spend ~5 seconds preparing photos.
 */
export function suggestAutoCropRect(
  orientedW: number,
  orientedH: number,
  preset: PhotoSlotPreset
): NormalizedCropRect {
  const safeW = Math.max(1, orientedW);
  const safeH = Math.max(1, orientedH);
  const imgAspect = safeW / safeH;

  if (preset === 'radiograph') {
    return { x: 0.02, y: 0.02, w: 0.96, h: 0.96 };
  }

  // Target aspect ratios: occlusal/frontal 4:3 (1.33), profile 4:5 (0.82), general 4:3
  const targetAspect =
    preset === 'profile' ? 0.85 : preset === 'occlusal' ? 1.32 : preset === 'frontal' ? 1.38 : 1.33;

  let w = 0.9;
  let h = 0.9;
  if (imgAspect > targetAspect) {
    h = preset === 'profile' ? 0.92 : 0.88;
    w = Math.min(0.94, (h * targetAspect) / imgAspect);
  } else {
    w = preset === 'profile' ? 0.9 : 0.92;
    h = Math.min(0.94, (w * imgAspect) / targetAspect);
  }

  const x = (1 - w) / 2;
  // Slightly bias profile crops upward to favor facial third / chin framing
  const y = preset === 'profile' ? Math.max(0.02, (1 - h) * 0.42) : (1 - h) / 2;
  return clampCropRect({ x, y, w, h });
}

export function fullFrameCropRect(): NormalizedCropRect {
  return { x: 0, y: 0, w: 1, h: 1 };
}

/**
 * Renders a loaded HTMLImageElement through rotation, horizontal mirror flip,
 * and normalized crop into a clean target canvas ready for clinical studios.
 */
export function renderPreparedPhotoCanvas(
  img: HTMLImageElement,
  transform: PhotoOrientationTransform,
  targetW = 900,
  targetH = 660,
  backgroundColor = '#060911'
): HTMLCanvasElement {
  const natW = Math.max(1, img.naturalWidth || img.width || targetW);
  const natH = Math.max(1, img.naturalHeight || img.height || targetH);
  const rot = normalizeRotationDeg(transform.rotationDeg);
  const oriented = computeOrientedDimensions(natW, natH, rot);

  // Step 1: Orient (rotate + mirror) full image
  const orientedCanvas = document.createElement('canvas');
  orientedCanvas.width = oriented.width;
  orientedCanvas.height = oriented.height;
  const ocx = orientedCanvas.getContext('2d');
  if (ocx) {
    ocx.save();
    ocx.translate(oriented.width / 2, oriented.height / 2);
    if (transform.flipH) {
      ocx.scale(-1, 1);
    }
    ocx.rotate((rot * Math.PI) / 180);
    ocx.drawImage(img, -natW / 2, -natH / 2, natW, natH);
    ocx.restore();
  }

  // Step 2: Crop & letterbox crisply into studio canvas dimensions
  const crop = clampCropRect(transform.crop);
  const sx = Math.round(crop.x * oriented.width);
  const sy = Math.round(crop.y * oriented.height);
  const sw = Math.max(1, Math.round(crop.w * oriented.width));
  const sh = Math.max(1, Math.round(crop.h * oriented.height));

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const cx = out.getContext('2d', { willReadFrequently: true });
  if (cx) {
    cx.fillStyle = backgroundColor;
    cx.fillRect(0, 0, targetW, targetH);
    const scale = Math.min(targetW / sw, targetH / sh);
    const dw = Math.round(sw * scale);
    const dh = Math.round(sh * scale);
    const dx = Math.round((targetW - dw) / 2);
    const dy = Math.round((targetH - dh) / 2);
    cx.imageSmoothingEnabled = true;
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(orientedCanvas, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  return out;
}
