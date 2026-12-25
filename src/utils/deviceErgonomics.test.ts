import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getFormFactor,
  computeZoomTowardPoint,
  clampPanForZoom,
  reconcilePanForZoom,
  resolveStylusPolicy,
  computeLoupeCorner,
  computeClinicalArchSummary,
} from './deviceErgonomics';
import { PX_PER_MM, ToothStickerState } from './orthoMath';

test('getFormFactor classifies mobile, tablet, and desktop breakpoints accurately', () => {
  assert.equal(getFormFactor(390), 'mobile');
  assert.equal(getFormFactor(767), 'mobile');
  assert.equal(getFormFactor(768), 'tablet');
  assert.equal(getFormFactor(1023), 'tablet');
  assert.equal(getFormFactor(1024), 'desktop');
  assert.equal(getFormFactor(1440), 'desktop');
});

test('computeZoomTowardPoint keeps the world point under the cursor stationary', () => {
  const canvasW = 900;
  const canvasH = 660;
  const anchor = { x: 620, y: 240 };
  const initialPan = { x: 18, y: -12 };
  const z1 = 1.25;
  const z2 = 2.0;

  // World point before zoom
  const worldBeforeX = (anchor.x - canvasW / 2 - initialPan.x) / z1 + canvasW / 2;
  const worldBeforeY = (anchor.y - canvasH / 2 - initialPan.y) / z1 + canvasH / 2;

  const nextPan = computeZoomTowardPoint(z1, z2, initialPan, anchor, canvasW, canvasH);

  // World point after zoom
  const worldAfterX = (anchor.x - canvasW / 2 - nextPan.x) / z2 + canvasW / 2;
  const worldAfterY = (anchor.y - canvasH / 2 - nextPan.y) / z2 + canvasH / 2;

  assert.ok(Math.abs(worldAfterX - worldBeforeX) < 0.05);
  assert.ok(Math.abs(worldAfterY - worldBeforeY) < 0.05);
});

test('resolveStylusPolicy handles mouse, active pen, smart stylus finger-pan, and strict palm lock', () => {
  assert.equal(resolveStylusPolicy('pen', 'stylus_only', true, true), 'draw');
  assert.equal(resolveStylusPolicy('mouse', 'stylus_only', true, true), 'draw');
  // Strict palm rejection ignores touch
  assert.equal(resolveStylusPolicy('touch', 'stylus_only', true, true), 'ignore');
  // Auto mode with stylus detected lets finger smoothly pan while drawing tool is active
  assert.equal(resolveStylusPolicy('touch', 'auto', true, true), 'pan');
  // Auto mode without stylus detected lets mobile finger draw directly
  assert.equal(resolveStylusPolicy('touch', 'auto', false, true), 'draw');
  // Auto mode with stylus detected still allows finger to tap/move non-drawing tools
  assert.equal(resolveStylusPolicy('touch', 'auto', true, false), 'draw');
});

test('computeLoupeCorner dodges the active pointer target so it never occludes the landmark', () => {
  const rightHandedRightTarget = computeLoupeCorner(
    { x: 650, y: 340 },
    900,
    660,
    112,
    'right'
  );
  assert.equal(rightHandedRightTarget.x, 22);
  assert.equal(rightHandedRightTarget.y, 22);

  // If clinician is working on the far top-left, loupe moves to bottom-right
  const topLeftTarget = computeLoupeCorner(
    { x: 140, y: 120 },
    900,
    660,
    112,
    'right'
  );
  assert.equal(topLeftTarget.x, 900 - 22 - 112);
  assert.equal(topLeftTarget.y, 660 - 22 - 112);
});

test('computeClinicalArchSummary calculates moved count, total IPR, extractions, and max displacement', () => {
  const baseTooth = (overrides: Partial<ToothStickerState>): ToothStickerState => ({
    id: 't1',
    fdi: '11',
    label: 'UR1',
    ox: 400,
    oy: 200,
    x: 400,
    y: 200,
    rot: 0,
    scaleX: 1,
    scaleY: 1,
    w: 40,
    h: 40,
    ghost: false,
    iprMm: 0,
    polyLocal: [],
    ...overrides,
  });

  const summary = computeClinicalArchSummary([
    baseTooth({ id: '1', fdi: '11', x: 400 + 2 * PX_PER_MM, iprMm: 0.3 }),
    baseTooth({ id: '2', fdi: '14', ghost: true }),
    baseTooth({ id: '3', fdi: '21', rot: 0.12, iprMm: 0.2 }),
    baseTooth({ id: '4', fdi: '24', ghost: true }),
  ]);

  assert.equal(summary.totalTeeth, 4);
  assert.equal(summary.movedCount, 2);
  assert.deepEqual(summary.extractedFdis, ['14', '24']);
  assert.equal(summary.totalIprMm, 0.5);
  assert.equal(summary.maxMoveMm, 2.0);
});

test('reconcilePanForZoom and clampPanForZoom cleanly recenter on zoom-out and prevent off-screen drift', () => {
  // Zoomed in & panned far right/down, then zooming out to 1.0x or 0.8x must cleanly recenter to (0, 0)
  const recentered1 = reconcilePanForZoom(2.5, 1.0, { x: -420, y: 280 }, 900, 660);
  assert.deepEqual(recentered1, { x: 0, y: 0 });

  const recenteredOut = reconcilePanForZoom(2.0, 0.8, { x: 300, y: -220 }, 900, 660);
  assert.deepEqual(recenteredOut, { x: 0, y: 0 });

  // Extreme pan at 1.5x zoom is clamped to safe bounds
  const clamped = clampPanForZoom(1.5, { x: 2500, y: -1900 }, 900, 660);
  assert.ok(Math.abs(clamped.x) <= 400);
  assert.ok(Math.abs(clamped.y) <= 300);
});

