import {
  Point2D,
  ToothStickerState,
  generateIdealArchCurve,
} from './orthoMath';
import {
  DEFAULT_GUM_FILL_HEX,
  fillGingivaSocket,
} from './canvasEngines';

export const CANVAS_W = 900;
export const CANVAS_H = 660;

export interface ToothStickerWithCanvas extends ToothStickerState {
  canvas: HTMLCanvasElement;
}

export interface DemoClinicalData {
  profileCanvas: HTMLCanvasElement;
  profilePins: Record<string, Point2D>;
  cephCanvas: HTMLCanvasElement;
  cephPins: Record<string, Point2D>;
  photoPins: Record<string, Point2D>;
  occlusalOrigCanvas: HTMLCanvasElement;
  occlusalHealedCanvas: HTMLCanvasElement;
  occlusalStickers: ToothStickerWithCanvas[];
  occlusalTargetArch: Point2D[];
  lowerOrigCanvas: HTMLCanvasElement;
  lowerHealedCanvas: HTMLCanvasElement;
  lowerStickers: ToothStickerWithCanvas[];
  lowerTargetArch: Point2D[];
  frontalOrigCanvas: HTMLCanvasElement;
  frontalHealedCanvas: HTMLCanvasElement;
  frontalStickers: ToothStickerWithCanvas[];
  frontalTargetArch: Point2D[];
}

export function duplicateToothSticker(
  source: ToothStickerWithCanvas,
  mirrorHorizontal = false
): ToothStickerWithCanvas {
  const newCanvas = document.createElement('canvas');
  newCanvas.width = source.canvas.width;
  newCanvas.height = source.canvas.height;
  const ctx = newCanvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.save();
    if (mirrorHorizontal) {
      ctx.translate(newCanvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source.canvas, 0, 0);
    ctx.restore();
  }

  const offsetX = Math.max(24, Math.min(54, source.w * 0.85));
  const nextX =
    source.x + offsetX < CANVAS_W - 40 ? source.x + offsetX : source.x - offsetX;

  return {
    ...source,
    id: `tooth_copy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    fdi: mirrorHorizontal ? `${source.fdi}M` : `${source.fdi}+`,
    label: mirrorHorizontal
      ? `Mirror #${source.fdi}`
      : `Copy #${source.fdi}`,
    ox: nextX,
    oy: source.y,
    x: nextX,
    y: source.y,
    rot: mirrorHorizontal ? -source.rot : source.rot,
    ghost: false,
    opacity: source.opacity ?? 1,
    isDuplicate: true,
    polyLocal: source.polyLocal.map((p) => ({
      x: mirrorHorizontal ? -p.x : p.x,
      y: p.y,
    })),
    canvas: newCanvas,
  };
}

function createPolygonForEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  steps = 20
): Point2D[] {
  const pts: Point2D[] = [];
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const lx = Math.cos(a) * rx;
    const ly = Math.sin(a) * ry;
    pts.push({
      x: cx + lx * c - ly * s,
      y: cy + lx * s + ly * c,
    });
  }
  return pts;
}

export function extractStickerFromPolygon(
  sourceCanvas: HTMLCanvasElement,
  healedBgCanvas: HTMLCanvasElement | null,
  poly: Point2D[],
  fdi: string,
  label: string,
  socketFillHex = DEFAULT_GUM_FILL_HEX
): ToothStickerWithCanvas | null {
  if (poly.length < 3) return null;
  let minX = CANVAS_W;
  let minY = CANVAS_H;
  let maxX = 0;
  let maxY = 0;
  for (const p of poly) {
    if (p.x < minX) minX = Math.floor(p.x);
    if (p.y < minY) minY = Math.floor(p.y);
    if (p.x > maxX) maxX = Math.ceil(p.x);
    if (p.y > maxY) maxY = Math.ceil(p.y);
  }
  minX = Math.max(0, minX - 2);
  minY = Math.max(0, minY - 2);
  maxX = Math.min(CANVAS_W - 1, maxX + 2);
  maxY = Math.min(CANVAS_H - 1, maxY + 2);

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw < 8 || bh < 8) return null;

  const sc = document.createElement('canvas');
  sc.width = bw;
  sc.height = bh;
  const sx = sc.getContext('2d');
  if (sx) {
    sx.save();
    sx.beginPath();
    poly.forEach((p, idx) => {
      if (idx === 0) sx.moveTo(p.x - minX, p.y - minY);
      else sx.lineTo(p.x - minX, p.y - minY);
    });
    sx.closePath();
    sx.clip();
    sx.drawImage(sourceCanvas, minX, minY, bw, bh, 0, 0, bw, bh);
    sx.restore();
  }

  if (healedBgCanvas) {
    fillGingivaSocket(healedBgCanvas, poly, socketFillHex);
  }

  const cx = minX + bw / 2;
  const cy = minY + bh / 2;
  const polyLocal = poly.map((p) => ({ x: p.x - cx, y: p.y - cy }));

  return {
    id: `tooth_${fdi}_${Math.random().toString(36).slice(2, 7)}`,
    fdi,
    label,
    canvas: sc,
    w: bw,
    h: bh,
    ox: cx,
    oy: cy,
    x: cx,
    y: cy,
    rot: 0,
    scaleX: 1,
    scaleY: 1,
    ghost: false,
    iprMm: 0,
    polyLocal,
  };
}

/**
 * Deterministically rebuilds the healed gingival background from the untouched original photo
 * and the current active (non-duplicate) tooth sticker polygons.
 * Guarantees that deleting or re-marking any tooth immediately restores the original photo pixels
 * underneath with zero stale pink holes.
 */
export function rebuildHealedCanvas(
  origCanvas: HTMLCanvasElement,
  stickers: ReadonlyArray<ToothStickerWithCanvas>,
  socketFillHex = DEFAULT_GUM_FILL_HEX
): HTMLCanvasElement {
  const healed = document.createElement('canvas');
  healed.width = origCanvas.width;
  healed.height = origCanvas.height;
  const ctx = healed.getContext('2d', { willReadFrequently: true });
  if (!ctx) return healed;
  ctx.drawImage(origCanvas, 0, 0);

  for (const s of stickers) {
    if (s.isDuplicate || !s.polyLocal || s.polyLocal.length < 3) continue;
    const worldPoly = s.polyLocal.map((p) => ({ x: p.x + s.ox, y: p.y + s.oy }));
    fillGingivaSocket(healed, worldPoly, socketFillHex);
  }
  return healed;
}

/**
 * Generates high-detail clinical demo records (Lateral Profile portrait, Lateral Cephalogram,
 * Crowded Upper Occlusal Arch with pre-segmented teeth, and Frontal Intraoral view).
 */
export function generateDemoClinicalCase(): DemoClinicalData {
  // 1. Lateral Profile Portrait Canvas
  const profileCanvas = document.createElement('canvas');
  profileCanvas.width = CANVAS_W;
  profileCanvas.height = CANVAS_H;
  const px = profileCanvas.getContext('2d', { willReadFrequently: true })!;

  // Clinical studio gradient backdrop
  const bgGrad = px.createRadialGradient(450, 330, 50, 450, 330, 520);
  bgGrad.addColorStop(0, '#1e293b');
  bgGrad.addColorStop(1, '#090e17');
  px.fillStyle = bgGrad;
  px.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Subtle calibration grid lines in background
  px.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  px.lineWidth = 1;
  for (let x = 60; x < CANVAS_W; x += 60) {
    px.beginPath();
    px.moveTo(x, 0);
    px.lineTo(x, CANVAS_H);
    px.stroke();
  }
  for (let y = 60; y < CANVAS_H; y += 60) {
    px.beginPath();
    px.moveTo(0, y);
    px.lineTo(CANVAS_W, y);
    px.stroke();
  }

  // Soft-tissue profile portrait (Class II div 1 bimaxillary/dentoalveolar protrusion with slightly retrusive chin)
  const skinGrad = px.createLinearGradient(250, 120, 570, 550);
  skinGrad.addColorStop(0, '#e2b193');
  skinGrad.addColorStop(0.5, '#d69e7e');
  skinGrad.addColorStop(1, '#b87f60');
  px.fillStyle = skinGrad;

  px.beginPath();
  px.moveTo(225, 660);
  px.lineTo(235, 325);
  px.quadraticCurveTo(230, 82, 410, 85);
  px.quadraticCurveTo(502, 92, 515, 195); // Glabella G' (515, 195)
  px.quadraticCurveTo(510, 215, 524, 232); // Nasion N'
  px.lineTo(568, 290); // Pronasale Pn (568, 290)
  px.quadraticCurveTo(548, 318, 526, 320); // Subnasale Sn (526, 320)
  px.quadraticCurveTo(560, 352, 548, 368); // Labrale Superius Ls (548, 368) - protrusive
  px.lineTo(525, 384); // Stomion St (525, 384)
  px.quadraticCurveTo(555, 404, 542, 416); // Labrale Inferius Li (542, 416) - protrusive
  px.quadraticCurveTo(504, 444, 514, 492); // Soft-tissue Pogonion Pg' (514, 492)
  px.quadraticCurveTo(492, 544, 415, 550); // Cervical C (415, 550)
  px.lineTo(395, 660);
  px.closePath();
  px.fill();

  // Lip vermilion shading
  px.fillStyle = 'rgba(185, 88, 88, 0.55)';
  px.beginPath();
  px.moveTo(526, 355);
  px.quadraticCurveTo(554, 360, 548, 368);
  px.lineTo(525, 384);
  px.quadraticCurveTo(552, 404, 542, 416);
  px.quadraticCurveTo(522, 420, 515, 396);
  px.closePath();
  px.fill();

  // Hair silhouette
  px.fillStyle = '#1b1411';
  px.beginPath();
  px.ellipse(335, 175, 134, 108, -0.18, Math.PI * 0.68, Math.PI * 1.92);
  px.fill();

  // Eyebrow & Eye
  px.strokeStyle = '#291d18';
  px.lineWidth = 4;
  px.beginPath();
  px.moveTo(465, 212);
  px.quadraticCurveTo(486, 206, 502, 213);
  px.stroke();

  px.fillStyle = '#ffffff';
  px.beginPath();
  px.ellipse(480, 232, 14, 6.5, 0.08, 0, Math.PI * 2);
  px.fill();
  px.fillStyle = '#3b261d';
  px.beginPath();
  px.arc(485, 232, 5.5, 0, Math.PI * 2);
  px.fill();

  // Ear & Tragus detail
  px.strokeStyle = '#9e6b50';
  px.lineWidth = 3;
  px.beginPath();
  px.ellipse(342, 290, 17, 32, -0.1, 0, Math.PI * 2);
  px.stroke();
  px.beginPath();
  px.arc(354, 286, 6, -Math.PI * 0.5, Math.PI * 0.5);
  px.stroke();

  const profilePins: Record<string, Point2D> = {
    G: { x: 515, y: 195 },
    Pn: { x: 568, y: 290 },
    Sn: { x: 526, y: 320 },
    Ls: { x: 548, y: 368 },
    St: { x: 525, y: 384 },
    Li: { x: 542, y: 416 },
    Pg: { x: 514, y: 492 },
    Me: { x: 472, y: 534 },
    C: { x: 415, y: 550 },
    Or: { x: 482, y: 245 },
    Al: { x: 498, y: 304 },
    Ch: { x: 488, y: 387 },
    Tr: { x: 354, y: 286 },
    Go: { x: 374, y: 462 },
  };

  // 2. Lateral Cephalogram Radiograph Canvas
  const cephCanvas = document.createElement('canvas');
  cephCanvas.width = CANVAS_W;
  cephCanvas.height = CANVAS_H;
  const cx = cephCanvas.getContext('2d')!;
  cx.fillStyle = '#060a12';
  cx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Radiographic cranial & facial skeleton glow
  cx.strokeStyle = 'rgba(203, 213, 225, 0.52)';
  cx.lineWidth = 3;
  // Cranial vault
  cx.beginPath();
  cx.arc(365, 225, 145, Math.PI * 0.78, Math.PI * 2.04);
  cx.stroke();

  // Cranial base Sella-Nasion
  cx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
  cx.beginPath();
  cx.moveTo(340, 245);
  cx.lineTo(365, 230); // Sella
  cx.lineTo(498, 210); // Nasion
  cx.stroke();

  // Sella turcica fossa
  cx.fillStyle = 'rgba(226, 232, 240, 0.22)';
  cx.beginPath();
  cx.ellipse(365, 230, 16, 11, 0, 0, Math.PI * 2);
  cx.fill();

  // Orbit & Maxilla outline
  cx.beginPath();
  cx.moveTo(498, 210);
  cx.quadraticCurveTo(470, 240, 476, 262); // Orbitale
  cx.moveTo(498, 210);
  cx.lineTo(516, 315); // ANS
  cx.quadraticCurveTo(506, 324, 512, 342); // A-point to alveolar crest
  cx.lineTo(430, 340); // Palatal plane
  cx.stroke();

  // Mandibular ramus, corpus, and symphysis
  cx.beginPath();
  cx.moveTo(348, 265); // Condyle
  cx.lineTo(368, 455); // Gonion
  cx.lineTo(486, 504); // Menton
  cx.quadraticCurveTo(504, 495, 498, 485); // Pogonion
  cx.quadraticCurveTo(486, 450, 488, 430); // B-point
  cx.lineTo(495, 402);
  cx.lineTo(410, 395);
  cx.lineTo(382, 285);
  cx.stroke();

  // Radiographic U1 & L1 incisor roots/crowns and first molar contours
  cx.fillStyle = 'rgba(226, 232, 240, 0.24)';
  cx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
  cx.lineWidth = 2;
  // Upper central incisor (U1a 492,314 -> U1i 526,378)
  cx.beginPath();
  cx.moveTo(492, 314);
  cx.quadraticCurveTo(516, 336, 526, 378);
  cx.quadraticCurveTo(510, 366, 492, 314);
  cx.fill();
  cx.stroke();
  // Lower central incisor (L1a 484,445 -> L1i 514,385)
  cx.beginPath();
  cx.moveTo(484, 445);
  cx.quadraticCurveTo(506, 424, 514, 385);
  cx.quadraticCurveTo(496, 398, 484, 445);
  cx.fill();
  cx.stroke();
  // First molar occlusion silhouette
  cx.beginPath();
  cx.roundRect(422, 344, 28, 22, 5);
  cx.roundRect(424, 370, 28, 22, 5);
  cx.fill();
  cx.stroke();

  // Radiographic 40 mm calibration ruler graticule at x=640, y=120..220 (100 px = 40 mm)
  cx.strokeStyle = 'rgba(203, 213, 225, 0.7)';
  cx.lineWidth = 1.6;
  cx.beginPath();
  cx.moveTo(640, 120);
  cx.lineTo(640, 220);
  for (let tick = 0; tick <= 4; tick++) {
    const ty = 120 + tick * 25;
    cx.moveTo(632, ty);
    cx.lineTo(648, ty);
  }
  cx.stroke();

  // Faint soft-tissue X-ray contour on ceph
  cx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  cx.lineWidth = 2;
  cx.beginPath();
  cx.moveTo(515, 195);
  cx.lineTo(568, 290);
  cx.lineTo(526, 320);
  cx.lineTo(548, 368);
  cx.lineTo(525, 384);
  cx.lineTo(542, 416);
  cx.lineTo(514, 492);
  cx.stroke();

  const cephPins: Record<string, Point2D> = {
    S: { x: 365, y: 230 },
    N: { x: 498, y: 210 },
    Po: { x: 332, y: 255 },
    Or: { x: 476, y: 262 },
    A: { x: 506, y: 324 },
    B: { x: 488, y: 430 },
    Pog: { x: 498, y: 485 },
    Me: { x: 486, y: 504 },
    Go: { x: 368, y: 455 },
    G_p: { x: 515, y: 195 },
    Pn: { x: 568, y: 290 },
    Sn: { x: 526, y: 320 },
    Ls: { x: 548, y: 368 },
    St: { x: 525, y: 384 },
    Li: { x: 542, y: 416 },
    Pg_p: { x: 514, y: 492 },
    U1t: { x: 526, y: 378 },
    U1a: { x: 492, y: 314 },
    L1t: { x: 514, y: 385 },
    L1a: { x: 484, y: 445 },
    U6: { x: 442, y: 368 },
  };

  const photoPins: Record<string, Point2D> = {
    Pupil: { x: 480, y: 232 },
    Tragus: { x: 354, y: 286 },
    C: { x: 415, y: 550 },
  };

  // 3. Crowded Upper Occlusal Arch Canvas + Pre-Segmented Tooth Stickers
  const occlusalOrigCanvas = document.createElement('canvas');
  occlusalOrigCanvas.width = CANVAS_W;
  occlusalOrigCanvas.height = CANVAS_H;
  const ix = occlusalOrigCanvas.getContext('2d')!;

  // Dark oral cavity background
  ix.fillStyle = '#2d0f16';
  ix.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Outer alveolar gingiva horseshoe
  const gumGrad = ix.createRadialGradient(450, 390, 60, 450, 390, 310);
  gumGrad.addColorStop(0, '#b54d5b');
  gumGrad.addColorStop(0.65, '#963845');
  gumGrad.addColorStop(1, '#5e1d27');
  ix.fillStyle = gumGrad;
  ix.beginPath();
  ix.ellipse(450, 395, 250, 290, 0, 0, Math.PI * 2);
  ix.fill();

  // Palatal vault & rugae texture
  const palGrad = ix.createRadialGradient(450, 415, 20, 450, 415, 190);
  palGrad.addColorStop(0, '#c8606d');
  palGrad.addColorStop(1, '#9b3c49');
  ix.fillStyle = palGrad;
  ix.beginPath();
  ix.ellipse(450, 415, 175, 225, 0, 0, Math.PI * 2);
  ix.fill();

  // Mid-palatal raphe & transverse palatal rugae
  ix.strokeStyle = 'rgba(130, 38, 50, 0.45)';
  ix.lineWidth = 2.5;
  ix.beginPath();
  ix.moveTo(450, 215);
  ix.lineTo(450, 540);
  ix.stroke();
  for (let ry = 255; ry <= 345; ry += 28) {
    ix.beginPath();
    ix.moveTo(450, ry);
    ix.quadraticCurveTo(410, ry - 10, 375, ry + 6);
    ix.moveTo(450, ry);
    ix.quadraticCurveTo(490, ry - 10, 525, ry + 6);
    ix.stroke();
  }

  // Crowded upper arch tooth specifications:
  // Notice ectopic buccal canines (#13, #23), rotated laterals (#12, #22), and V-shaped central incisors (#11, #21)
  const occlusalTeethSpecs: Array<{
    fdi: string;
    label: string;
    x: number;
    y: number;
    rw: number;
    rh: number;
    rot: number;
    isMolar?: boolean;
  }> = [
    { fdi: '16', label: 'UR6 1st Molar', x: 295, y: 472, rw: 26, rh: 30, rot: 0.12, isMolar: true },
    { fdi: '15', label: 'UR5 2nd Premolar', x: 308, y: 405, rw: 21, rh: 24, rot: 0.18 },
    { fdi: '14', label: 'UR4 1st Premolar', x: 324, y: 342, rw: 20, rh: 23, rot: 0.24 },
    { fdi: '13', label: 'UR3 Canine (Blocked Out)', x: 325, y: 262, rw: 22, rh: 21, rot: -0.42 },
    { fdi: '12', label: 'UR2 Lateral (Palatal)', x: 386, y: 234, rw: 17, rh: 19, rot: 0.35 },
    { fdi: '11', label: 'UR1 Central Incisor', x: 425, y: 186, rw: 22, rh: 18, rot: -0.22 },
    { fdi: '21', label: 'UL1 Central Incisor', x: 475, y: 188, rw: 22, rh: 18, rot: 0.25 },
    { fdi: '22', label: 'UL2 Lateral (Palatal)', x: 514, y: 236, rw: 17, rh: 19, rot: -0.32 },
    { fdi: '23', label: 'UL3 Canine (Blocked Out)', x: 574, y: 264, rw: 22, rh: 21, rot: 0.45 },
    { fdi: '24', label: 'UL4 1st Premolar', x: 576, y: 342, rw: 20, rh: 23, rot: -0.22 },
    { fdi: '25', label: 'UL5 2nd Premolar', x: 592, y: 405, rw: 21, rh: 24, rot: -0.18 },
    { fdi: '26', label: 'UL6 1st Molar', x: 605, y: 472, rw: 26, rh: 30, rot: -0.12, isMolar: true },
  ];

  // Draw teeth onto occlusalOrigCanvas
  for (const t of occlusalTeethSpecs) {
    ix.save();
    ix.translate(t.x, t.y);
    ix.rotate(t.rot);

    // Gingival collar shadow
    ix.fillStyle = 'rgba(70, 15, 25, 0.45)';
    ix.beginPath();
    ix.ellipse(0, 2, t.rw + 3, t.rh + 3, 0, 0, Math.PI * 2);
    ix.fill();

    // Enamel gradient
    const tGrad = ix.createRadialGradient(-4, -4, 3, 0, 0, Math.max(t.rw, t.rh));
    tGrad.addColorStop(0, '#fffdf7');
    tGrad.addColorStop(0.7, '#f3ebd8');
    tGrad.addColorStop(1, '#d8cbb3');
    ix.fillStyle = tGrad;
    ix.strokeStyle = '#bdaea0';
    ix.lineWidth = 2;
    ix.beginPath();
    ix.ellipse(0, 0, t.rw, t.rh, 0, 0, Math.PI * 2);
    ix.fill();
    ix.stroke();

    // Occlusal anatomy grooves / incisal edge
    ix.strokeStyle = '#c5b59b';
    ix.lineWidth = 1.6;
    ix.beginPath();
    ix.moveTo(-t.rw * 0.55, 0);
    ix.lineTo(t.rw * 0.55, 0);
    if (t.isMolar) {
      ix.moveTo(0, -t.rh * 0.55);
      ix.lineTo(0, t.rh * 0.55);
    }
    ix.stroke();
    ix.restore();
  }

  // Create healed background and pre-extract all 12 occlusal teeth so the doctor can immediately drag/rotate them with stylus!
  const occlusalHealedCanvas = document.createElement('canvas');
  occlusalHealedCanvas.width = CANVAS_W;
  occlusalHealedCanvas.height = CANVAS_H;
  occlusalHealedCanvas
    .getContext('2d', { willReadFrequently: true })!
    .drawImage(occlusalOrigCanvas, 0, 0);

  const occlusalStickers: ToothStickerWithCanvas[] = [];
  for (const t of occlusalTeethSpecs) {
    const poly = createPolygonForEllipse(t.x, t.y, t.rw + 2, t.rh + 2, t.rot, 20);
    const sticker = extractStickerFromPolygon(
      occlusalOrigCanvas,
      occlusalHealedCanvas,
      poly,
      t.fdi,
      t.label
    );
    if (sticker) {
      occlusalStickers.push(sticker);
    }
  }

  const occlusalTargetArch = generateIdealArchCurve(450, 192, 310, 280, true, 50);

  // 3b. Crowded Lower Occlusal Arch Canvas (Open Horseshoe Facing TOP!)
  const lowerOrigCanvas = document.createElement('canvas');
  lowerOrigCanvas.width = CANVAS_W;
  lowerOrigCanvas.height = CANVAS_H;
  const lx = lowerOrigCanvas.getContext('2d')!;

  lx.fillStyle = '#2d0f16';
  lx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Mandibular alveolar horseshoe (opening towards top)
  const lowerGumGrad = lx.createRadialGradient(450, 270, 50, 450, 270, 310);
  lowerGumGrad.addColorStop(0, '#a64352');
  lowerGumGrad.addColorStop(0.65, '#89323f');
  lowerGumGrad.addColorStop(1, '#581a24');
  lx.fillStyle = lowerGumGrad;
  lx.beginPath();
  lx.ellipse(450, 265, 240, 282, 0, 0, Math.PI * 2);
  lx.fill();

  // Floor of mouth & tongue silhouette in the open upper center
  const tongueGrad = lx.createRadialGradient(450, 225, 25, 450, 240, 175);
  tongueGrad.addColorStop(0, '#c76975');
  tongueGrad.addColorStop(1, '#85313e');
  lx.fillStyle = tongueGrad;
  lx.beginPath();
  lx.ellipse(450, 232, 160, 198, 0, 0, Math.PI * 2);
  lx.fill();

  // Subtle lingual frenulum & tongue midline crease
  lx.strokeStyle = 'rgba(115, 32, 44, 0.42)';
  lx.lineWidth = 2.2;
  lx.beginPath();
  lx.moveTo(450, 120);
  lx.lineTo(450, 385);
  lx.stroke();

  const lowerTeethSpecs: Array<{
    fdi: string;
    label: string;
    x: number;
    y: number;
    rw: number;
    rh: number;
    rot: number;
    isMolar?: boolean;
  }> = [
    { fdi: '46', label: 'LR6 1st Molar', x: 302, y: 196, rw: 26, rh: 29, rot: -0.1, isMolar: true },
    { fdi: '45', label: 'LR5 2nd Premolar', x: 314, y: 264, rw: 20, rh: 23, rot: -0.16 },
    { fdi: '44', label: 'LR4 1st Premolar', x: 330, y: 326, rw: 19, rh: 22, rot: -0.22 },
    { fdi: '43', label: 'LR3 Canine', x: 356, y: 392, rw: 19, rh: 20, rot: 0.25 },
    { fdi: '42', label: 'LR2 Lateral (Lingual)', x: 396, y: 422, rw: 15, rh: 17, rot: -0.35 },
    { fdi: '41', label: 'LR1 Central (Crowded)', x: 430, y: 468, rw: 15, rh: 17, rot: 0.22 },
    { fdi: '31', label: 'LL1 Central (Crowded)', x: 470, y: 466, rw: 15, rh: 17, rot: -0.24 },
    { fdi: '32', label: 'LL2 Lateral (Lingual)', x: 504, y: 422, rw: 15, rh: 17, rot: 0.34 },
    { fdi: '33', label: 'LL3 Canine', x: 544, y: 392, rw: 19, rh: 20, rot: -0.22 },
    { fdi: '34', label: 'LL4 1st Premolar', x: 570, y: 326, rw: 19, rh: 22, rot: 0.2 },
    { fdi: '35', label: 'LL5 2nd Premolar', x: 586, y: 264, rw: 20, rh: 23, rot: 0.16 },
    { fdi: '36', label: 'LL6 1st Molar', x: 598, y: 196, rw: 26, rh: 29, rot: 0.1, isMolar: true },
  ];

  for (const t of lowerTeethSpecs) {
    lx.save();
    lx.translate(t.x, t.y);
    lx.rotate(t.rot);

    lx.fillStyle = 'rgba(70, 15, 25, 0.45)';
    lx.beginPath();
    lx.ellipse(0, 2, t.rw + 3, t.rh + 3, 0, 0, Math.PI * 2);
    lx.fill();

    const tGrad = lx.createRadialGradient(-4, -4, 3, 0, 0, Math.max(t.rw, t.rh));
    tGrad.addColorStop(0, '#fffdf7');
    tGrad.addColorStop(0.7, '#f3ebd8');
    tGrad.addColorStop(1, '#d8cbb3');
    lx.fillStyle = tGrad;
    lx.strokeStyle = '#bdaea0';
    lx.lineWidth = 2;
    lx.beginPath();
    lx.ellipse(0, 0, t.rw, t.rh, 0, 0, Math.PI * 2);
    lx.fill();
    lx.stroke();

    lx.strokeStyle = '#c5b59b';
    lx.lineWidth = 1.5;
    lx.beginPath();
    lx.moveTo(-t.rw * 0.55, 0);
    lx.lineTo(t.rw * 0.55, 0);
    if (t.isMolar) {
      lx.moveTo(0, -t.rh * 0.55);
      lx.lineTo(0, t.rh * 0.55);
    }
    lx.stroke();
    lx.restore();
  }

  const lowerHealedCanvas = document.createElement('canvas');
  lowerHealedCanvas.width = CANVAS_W;
  lowerHealedCanvas.height = CANVAS_H;
  lowerHealedCanvas
    .getContext('2d', { willReadFrequently: true })!
    .drawImage(lowerOrigCanvas, 0, 0);

  const lowerStickers: ToothStickerWithCanvas[] = [];
  for (const t of lowerTeethSpecs) {
    const poly = createPolygonForEllipse(t.x, t.y, t.rw + 2, t.rh + 2, t.rot, 20);
    const sticker = extractStickerFromPolygon(
      lowerOrigCanvas,
      lowerHealedCanvas,
      poly,
      t.fdi,
      t.label
    );
    if (sticker) {
      lowerStickers.push(sticker);
    }
  }

  // Open horseshoe facing TOP (incisors at bottom y=468, molars rising up by 270px!)
  const lowerTargetArch = generateIdealArchCurve(450, 466, 296, 272, false, 50);

  // 4. Frontal Intraoral Smile Canvas (BOTH Upper & Lower Anterior Teeth Together!)
  const frontalOrigCanvas = document.createElement('canvas');
  frontalOrigCanvas.width = CANVAS_W;
  frontalOrigCanvas.height = CANVAS_H;
  const fx = frontalOrigCanvas.getContext('2d')!;
  fx.fillStyle = '#38121a';
  fx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Upper & lower gingival frame
  fx.fillStyle = '#a84452';
  fx.beginPath();
  fx.ellipse(450, 330, 315, 205, 0, 0, Math.PI * 2);
  fx.fill();

  // Dark oral corridor
  fx.fillStyle = '#24090e';
  fx.beginPath();
  fx.ellipse(450, 338, 265, 118, 0, 0, Math.PI * 2);
  fx.fill();

  const frontalSpecs: Array<{
    fdi: string;
    label: string;
    x: number;
    y: number;
    rw: number;
    rh: number;
    rot: number;
  }> = [
    // Upper anterior teeth (13–23)
    { fdi: '13', label: 'UR3 Canine (High)', x: 318, y: 266, rw: 21, rh: 34, rot: -0.18 },
    { fdi: '12', label: 'UR2 Lateral', x: 364, y: 292, rw: 19, rh: 31, rot: 0.14 },
    { fdi: '11', label: 'UR1 Central', x: 418, y: 298, rw: 26, rh: 38, rot: -0.1 },
    { fdi: '21', label: 'UL1 Central', x: 482, y: 300, rw: 26, rh: 38, rot: 0.12 },
    { fdi: '22', label: 'UL2 Lateral', x: 536, y: 290, rw: 19, rh: 31, rot: -0.15 },
    { fdi: '23', label: 'UL3 Canine (High)', x: 582, y: 264, rw: 21, rh: 34, rot: 0.2 },
    // Lower anterior teeth (43–33)
    { fdi: '43', label: 'LR3 Canine', x: 342, y: 374, rw: 18, rh: 28, rot: 0.12 },
    { fdi: '42', label: 'LR2 Lateral', x: 384, y: 384, rw: 16, rh: 26, rot: -0.16 },
    { fdi: '41', label: 'LR1 Central', x: 426, y: 378, rw: 16, rh: 27, rot: 0.14 },
    { fdi: '31', label: 'LL1 Central', x: 472, y: 382, rw: 16, rh: 27, rot: -0.12 },
    { fdi: '32', label: 'LL2 Lateral', x: 514, y: 386, rw: 16, rh: 26, rot: 0.16 },
    { fdi: '33', label: 'LL3 Canine', x: 556, y: 374, rw: 18, rh: 28, rot: -0.1 },
  ];

  for (const t of frontalSpecs) {
    fx.save();
    fx.translate(t.x, t.y);
    fx.rotate(t.rot);
    fx.fillStyle = '#f8f2e4';
    fx.strokeStyle = '#c5b69e';
    fx.lineWidth = 2;
    fx.beginPath();
    fx.ellipse(0, 0, t.rw, t.rh, 0, 0, Math.PI * 2);
    fx.fill();
    fx.stroke();
    fx.restore();
  }

  const frontalHealedCanvas = document.createElement('canvas');
  frontalHealedCanvas.width = CANVAS_W;
  frontalHealedCanvas.height = CANVAS_H;
  frontalHealedCanvas
    .getContext('2d', { willReadFrequently: true })!
    .drawImage(frontalOrigCanvas, 0, 0);

  const frontalStickers: ToothStickerWithCanvas[] = [];
  for (const t of frontalSpecs) {
    const poly = createPolygonForEllipse(t.x, t.y, t.rw + 2, t.rh + 2, t.rot, 20);
    const sticker = extractStickerFromPolygon(
      frontalOrigCanvas,
      frontalHealedCanvas,
      poly,
      t.fdi,
      t.label
    );
    if (sticker) {
      frontalStickers.push(sticker);
    }
  }

  const frontalTargetArch = generateIdealArchCurve(450, 306, 290, -32, true, 40);

  return {
    profileCanvas,
    profilePins,
    cephCanvas,
    cephPins,
    photoPins,
    occlusalOrigCanvas,
    occlusalHealedCanvas,
    occlusalStickers,
    occlusalTargetArch,
    lowerOrigCanvas,
    lowerHealedCanvas,
    lowerStickers,
    lowerTargetArch,
    frontalOrigCanvas,
    frontalHealedCanvas,
    frontalStickers,
    frontalTargetArch,
  };
}
