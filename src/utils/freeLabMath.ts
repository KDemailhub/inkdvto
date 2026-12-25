import { Point2D, PX_PER_MM } from './orthoMath';

export type FreeRegionFillMode =
  | 'acetate_ghost'
  | 'dark_radiograph'
  | 'custom_color';

export interface FreeRegionData {
  id: string;
  name: string;
  color: string;
  polyWorld: Point2D[];
  ox: number;
  oy: number;
  dx: number;
  dy: number;
  rotDeg: number;
  pivotLocal: Point2D;
  scaleX: number;
  scaleY: number;
  opacity: number;
  visible: boolean;
  fillMode: FreeRegionFillMode;
  fillColor: string;
  parentId: string | null;
}

export interface ReferencePlaneLine {
  id: string;
  name: string;
  p1: Point2D;
  p2: Point2D;
  color: string;
}

export interface FreehandOutline {
  id: string;
  name: string;
  points: Point2D[];
  color: string;
  dashed: boolean;
}

export interface CalibrationRuler {
  p1: Point2D;
  p2: Point2D;
  knownMm: number;
  pxPerMm: number;
}

export interface FreeLabWorkspaceState {
  regions: FreeRegionData[];
  planes: ReferencePlaneLine[];
  outlines: FreehandOutline[];
  calibration: CalibrationRuler | null;
  acetateGhostOpacity: number;
  radiographFilter: 'original' | 'radiograph_crisp' | 'inverted_xray';
}

export interface Affine2D {
  // Standard Canvas2D matrix:
  // x' = a*x + c*y + e
  // y' = b*x + d*y + f
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export const FREE_REGION_PRESETS: ReadonlyArray<{
  name: string;
  color: string;
}> = [
  { name: 'U1 Central Incisor', color: '#38bdf8' },
  { name: 'L1 Lower Incisor', color: '#34d399' },
  { name: 'Mandible', color: '#f59e0b' },
  { name: 'Maxilla', color: '#a78bfa' },
  { name: 'Chin / Symphysis', color: '#fb7185' },
  { name: 'U6 First Molar', color: '#2dd4bf' },
  { name: 'Impacted Canine', color: '#f97316' },
  { name: 'Soft-Tissue Lip', color: '#f472b6' },
];

export const REFERENCE_PLANE_PRESETS: ReadonlyArray<{
  name: string;
  color: string;
}> = [
  { name: 'SN Plane', color: '#38bdf8' },
  { name: 'FH Plane', color: '#60a5fa' },
  { name: 'Mandibular Plane', color: '#f59e0b' },
  { name: 'Occlusal Plane', color: '#34d399' },
  { name: 'E-Line (Ricketts)', color: '#f472b6' },
  { name: 'U1 Long Axis', color: '#22d3ee' },
  { name: 'L1 Long Axis', color: '#a3e635' },
];

export function identityAffine(): Affine2D {
  return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
}

export function multiplyAffine(m1: Affine2D, m2: Affine2D): Affine2D {
  return {
    a: m1.a * m2.a + m1.c * m2.b,
    b: m1.b * m2.a + m1.d * m2.b,
    c: m1.a * m2.c + m1.c * m2.d,
    d: m1.b * m2.c + m1.d * m2.d,
    e: m1.a * m2.e + m1.c * m2.f + m1.e,
    f: m1.b * m2.e + m1.d * m2.f + m1.f,
  };
}

export function applyAffineToPoint(m: Affine2D, pt: Point2D): Point2D {
  return {
    x: m.a * pt.x + m.c * pt.y + m.e,
    y: m.b * pt.x + m.d * pt.y + m.f,
  };
}

export function invertAffine(m: Affine2D): Affine2D {
  const det = m.a * m.d - m.b * m.c;
  if (Math.abs(det) < 1e-8) return identityAffine();
  const inv = 1 / det;
  return {
    a: m.d * inv,
    b: -m.b * inv,
    c: -m.c * inv,
    d: m.a * inv,
    e: (m.c * m.f - m.d * m.e) * inv,
    f: (m.b * m.e - m.a * m.f) * inv,
  };
}

/**
 * Local rigid+scale transform of a region in world coordinates around its adjustable
 * Center of Resistance / Condyle hinge pivot (`ox + pivotLocal.x, oy + pivotLocal.y`).
 */
export function buildLocalRegionAffine(region: FreeRegionData): Affine2D {
  const px = region.ox + region.pivotLocal.x;
  const py = region.oy + region.pivotLocal.y;
  const rad = (region.rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = region.scaleX || 1;
  const sy = region.scaleY || 1;

  // M = T(px + dx, py + dy) * R(rad) * S(sx, sy) * T(-px, -py)
  const a = cos * sx;
  const b = sin * sx;
  const c = -sin * sy;
  const d = cos * sy;
  const e = px + region.dx - (a * px + c * py);
  const f = py + region.dy - (b * px + d * py);
  return { a, b, c, d, e, f };
}

export function wouldCreateRegionCycle(
  childId: string,
  candidateParentId: string | null,
  regions: ReadonlyArray<FreeRegionData>
): boolean {
  if (!candidateParentId) return false;
  if (candidateParentId === childId) return true;
  const map = new Map(regions.map((r) => [r.id, r]));
  let cursor: string | null = candidateParentId;
  let hops = 0;
  while (cursor && hops <= regions.length + 1) {
    if (cursor === childId) return true;
    cursor = map.get(cursor)?.parentId ?? null;
    hops++;
  }
  return false;
}

export interface ComposedRegionTransform {
  matrix: Affine2D;
  parentMatrix: Affine2D;
  worldCenter: Point2D;
  worldPivot: Point2D;
  netDxPx: number;
  netDyPx: number;
  totalRotDeg: number;
}

/**
 * Composes the full parent -> child world affine matrix for any region in the hierarchy.
 * If `L1 Lower Incisor` is linked to `Mandible`, rotating `Mandible` around the Condyle
 * automatically carries `L1` along the exact arc while preserving `L1`'s independent
 * retraction/tipping on top!
 */
export function composeRegionWorldTransform(
  regionId: string,
  regions: ReadonlyArray<FreeRegionData>
): ComposedRegionTransform | null {
  const map = new Map(regions.map((r) => [r.id, r]));
  const target = map.get(regionId);
  if (!target) return null;

  const chain: FreeRegionData[] = [];
  const visited = new Set<string>();
  let curr: FreeRegionData | undefined = target;
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    chain.unshift(curr);
    curr = curr.parentId ? map.get(curr.parentId) : undefined;
  }

  let parentMatrix = identityAffine();
  let totalRotDeg = 0;
  for (let i = 0; i < chain.length - 1; i++) {
    parentMatrix = multiplyAffine(parentMatrix, buildLocalRegionAffine(chain[i]));
    totalRotDeg += chain[i].rotDeg;
  }
  const localMatrix = buildLocalRegionAffine(target);
  const matrix = multiplyAffine(parentMatrix, localMatrix);
  totalRotDeg += target.rotDeg;

  const worldCenter = applyAffineToPoint(matrix, { x: target.ox, y: target.oy });
  const worldPivot = applyAffineToPoint(matrix, {
    x: target.ox + target.pivotLocal.x,
    y: target.oy + target.pivotLocal.y,
  });

  return {
    matrix,
    parentMatrix,
    worldCenter,
    worldPivot,
    netDxPx: worldCenter.x - target.ox,
    netDyPx: worldCenter.y - target.oy,
    totalRotDeg,
  };
}

/**
 * Moves a region's pivot point to a new local offset WITHOUT causing the region to jump visually.
 * Adjusts (dx, dy) mathematically so the rendered pixels stay locked in place while the hinge moves.
 */
export function moveRegionPivotPreservingPosition(
  region: FreeRegionData,
  nextPivotLocal: Point2D
): FreeRegionData {
  const before = buildLocalRegionAffine(region);
  const originBefore = applyAffineToPoint(before, { x: region.ox, y: region.oy });

  const candidate: FreeRegionData = {
    ...region,
    pivotLocal: nextPivotLocal,
  };
  const after = buildLocalRegionAffine(candidate);
  const originAfter = applyAffineToPoint(after, { x: region.ox, y: region.oy });

  return {
    ...candidate,
    dx: region.dx + (originBefore.x - originAfter.x),
    dy: region.dy + (originBefore.y - originAfter.y),
  };
}

export function computeCalibrationPxPerMm(
  p1: Point2D,
  p2: Point2D,
  knownMm: number
): number {
  const distPx = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (distPx < 4 || knownMm <= 0.1) return PX_PER_MM;
  return Number((distPx / knownMm).toFixed(3));
}

export function computeLineLengthMm(
  p1: Point2D,
  p2: Point2D,
  pxPerMm: number
): number {
  const safeScale = pxPerMm > 0.1 ? pxPerMm : PX_PER_MM;
  return Number((Math.hypot(p2.x - p1.x, p2.y - p1.y) / safeScale).toFixed(1));
}

/**
 * Computes the acute/interior angle (0° to 180°) between two reference lines/planes
 * (e.g. U1 Long Axis to SN Plane, Mandibular Plane to FH Plane, or Interincisal Angle).
 */
export function computeAngleBetweenLinesDeg(
  a1: Point2D,
  a2: Point2D,
  b1: Point2D,
  b2: Point2D
): number {
  const ux = a2.x - a1.x;
  const uy = a2.y - a1.y;
  const vx = b2.x - b1.x;
  const vy = b2.y - b1.y;
  const magU = Math.hypot(ux, uy);
  const magV = Math.hypot(vx, vy);
  if (magU < 1e-4 || magV < 1e-4) return 0;
  const dot = Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (magU * magV)));
  const deg = (Math.acos(dot) * 180) / Math.PI;
  return Number(deg.toFixed(1));
}

/**
 * Normalizes a human-friendly clinic access code (e.g. "Kartik Dholakia" or "dr patel 01")
 * into a strict Firestore-safe uppercase slug matching `^[A-Z0-9][A-Z0-9_-]{2,47}$`.
 */
export function normalizeAccessCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 48);
  return cleaned;
}

export function isValidNormalizedAccessCode(code: string): boolean {
  return /^[A-Z0-9][A-Z0-9_-]{2,47}$/.test(code);
}

export function generateRandomClinicAccessCode(prefix = 'INKD'): string {
  const safePrefix = normalizeAccessCode(prefix).slice(0, 12) || 'INKD';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    if (i === 4) suffix += '-';
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `${safePrefix}-${suffix}`;
}
