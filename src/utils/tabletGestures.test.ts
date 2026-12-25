import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampRadialMenuPosition,
  classifyMultiTouchTap,
  isDoubleTap,
  detectEdgeSwipeOpen,
  detectEdgeSwipeClose,
} from './tabletGestures.ts';

test('clampRadialMenuPosition keeps radial wheel fully inside tablet viewport bezels', () => {
  const topLeft = clampRadialMenuPosition(15, 20, 1024, 768, 128);
  assert.equal(topLeft.x, 128);
  assert.equal(topLeft.y, 128);

  const bottomRight = clampRadialMenuPosition(1010, 750, 1024, 768, 128);
  assert.equal(bottomRight.x, 1024 - 128);
  assert.equal(bottomRight.y, 768 - 128);

  const center = clampRadialMenuPosition(512, 384, 1024, 768, 128);
  assert.equal(center.x, 512);
  assert.equal(center.y, 384);
});

test('classifyMultiTouchTap distinguishes 2-finger undo and 3-finger redo from pinch zooms', () => {
  assert.equal(classifyMultiTouchTap(2, 140, 5), 'undo');
  assert.equal(classifyMultiTouchTap(3, 180, 9), 'redo');
  // Pinch-zoom with large movement must NOT trigger undo
  assert.equal(classifyMultiTouchTap(2, 160, 42), 'none');
  // Long 2-finger hold must NOT trigger undo
  assert.equal(classifyMultiTouchTap(2, 420, 4), 'none');
  // Single tap must NOT trigger multi-touch undo
  assert.equal(classifyMultiTouchTap(1, 100, 2), 'none');
});

test('isDoubleTap recognizes rapid nearby taps and rejects slow or distant taps', () => {
  const first = { x: 450, y: 300, time: 1000 };
  assert.equal(isDoubleTap(first, { x: 458, y: 306, time: 1210 }), true);
  assert.equal(isDoubleTap(first, { x: 455, y: 302, time: 1450 }), false);
  assert.equal(isDoubleTap(first, { x: 520, y: 300, time: 1150 }), false);
  assert.equal(isDoubleTap(null, { x: 450, y: 300, time: 1100 }), false);
});

test('detectEdgeSwipeOpen and detectEdgeSwipeClose mirror accurately for right and left drawers', () => {
  // Right-side drawer (Right-handed mode): swipe left from right bezel opens, swipe right closes
  assert.equal(detectEdgeSwipeOpen(1010, 955, 1024, 'right'), true);
  assert.equal(detectEdgeSwipeOpen(500, 440, 1024, 'right'), false);
  assert.equal(detectEdgeSwipeClose(800, 860, 'right'), true);
  assert.equal(detectEdgeSwipeClose(800, 760, 'right'), false);

  // Left-side drawer (Left-handed mode): swipe right from left bezel opens, swipe left closes
  assert.equal(detectEdgeSwipeOpen(12, 65, 1024, 'left'), true);
  assert.equal(detectEdgeSwipeOpen(500, 560, 1024, 'left'), false);
  assert.equal(detectEdgeSwipeClose(200, 140, 'left'), true);
  assert.equal(detectEdgeSwipeClose(200, 260, 'left'), false);
});
