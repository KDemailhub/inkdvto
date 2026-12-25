import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TOOLTIP_TIMING,
  computeTooltipPosition,
  parseClinicalTooltipCopy,
  resolveTooltipWarmupDelay,
  shouldSuppressTooltip,
} from './tooltipEngine';

test('computeTooltipPosition places centered above anchor and flips to bottom near top bezel', () => {
  const viewport = { width: 1440, height: 900 };
  const tooltip = { width: 200, height: 52 };

  // Bottom HUD icon — plenty of room above
  const bottomIcon = { left: 680, top: 830, width: 44, height: 42 };
  const topRes = computeTooltipPosition(bottomIcon, tooltip, viewport, 'top', 10, 10);
  assert.equal(topRes.placement, 'top');
  assert.equal(topRes.x, 602);
  assert.equal(topRes.y, 768);
  assert.equal(topRes.arrowOffsetPx, 0);

  // Top ribbon icon near y=8 — not enough room above, must flip to bottom
  const topIcon = { left: 200, top: 8, width: 40, height: 34 };
  const flippedRes = computeTooltipPosition(topIcon, tooltip, viewport, 'top', 10, 10);
  assert.equal(flippedRes.placement, 'bottom');
  assert.equal(flippedRes.y, 52);
});

test('computeTooltipPosition clamps near left/right bezels and preserves caret alignment', () => {
  const viewport = { width: 1024, height: 768 };
  const tooltip = { width: 220, height: 48 };

  // Far-left button near x=8
  const leftEdgeBtn = { left: 8, top: 700, width: 40, height: 40 };
  const res = computeTooltipPosition(leftEdgeBtn, tooltip, viewport, 'top', 10, 10);
  assert.equal(res.x, 10, 'Tooltip must clamp inside left viewport margin');
  assert.ok(res.arrowOffsetPx < -60, `Caret should track left toward anchor center, got ${res.arrowOffsetPx}`);

  // Left-handed edge zoom rail on right edge requesting right -> flips cleanly inward to left
  const rightRailBtn = { left: 978, top: 380, width: 32, height: 32 };
  const inwardRes = computeTooltipPosition(rightRailBtn, tooltip, viewport, 'right', 10, 10);
  assert.equal(inwardRes.placement, 'left');
  assert.ok(inwardRes.x + tooltip.width <= rightRailBtn.left);
});

test('resolveTooltipWarmupDelay applies cold delay and instant 0ms glide within warm-up window', () => {
  // Cold state waits default openDelayMs
  assert.equal(
    resolveTooltipWarmupDelay({ activeId: null, lastClosedAt: 0 }, 1000),
    DEFAULT_TOOLTIP_TIMING.openDelayMs
  );

  // Active sibling open -> instant 0ms glide
  assert.equal(
    resolveTooltipWarmupDelay({ activeId: 'tool-move', lastClosedAt: 0 }, 1000),
    0
  );

  // Just closed 200ms ago (inside 480ms warm-up window) -> instant 0ms glide
  assert.equal(
    resolveTooltipWarmupDelay({ activeId: null, lastClosedAt: 1000 }, 1200),
    0
  );

  // Closed 700ms ago (outside warm-up window) -> resets to cold delay
  assert.equal(
    resolveTooltipWarmupDelay({ activeId: null, lastClosedAt: 1000 }, 1700),
    DEFAULT_TOOLTIP_TIMING.openDelayMs
  );
});

test('shouldSuppressTooltip auto-hides technical tooltips in Patient Consultation Mode', () => {
  assert.equal(shouldSuppressTooltip({ patientMode: false }), false);
  assert.equal(shouldSuppressTooltip({ patientMode: true }), true);
  assert.equal(
    shouldSuppressTooltip({ patientMode: true, allowInPatientMode: true }),
    false
  );
  assert.equal(shouldSuppressTooltip({ disabled: true, patientMode: false }), true);
});

test('parseClinicalTooltipCopy extracts title, shortcut keycap, and clinical hint cleanly', () => {
  const undo = parseClinicalTooltipCopy('Undo (Ctrl+Z)');
  assert.deepEqual(undo, { title: 'Undo', shortcut: 'Ctrl+Z' });

  const before = parseClinicalTooltipCopy('Hold to compare Day-1 original (Shortcut: B)', 'Before');
  assert.equal(before.title, 'Before');
  assert.equal(before.shortcut, 'B');
  assert.equal(before.hint, 'Hold to compare Day-1 original');

  const dashSplit = parseClinicalTooltipCopy(
    'Move & Rotate (V) — Drag teeth or rotate crown torque'
  );
  assert.equal(dashSplit.title, 'Move & Rotate');
  assert.equal(dashSplit.shortcut, 'V');
  assert.equal(dashSplit.hint, 'Drag teeth or rotate crown torque');
});
