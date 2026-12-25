import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PAN_JOYSTICK_CONFIG,
  computeJoystickFrameDelta,
  computeJoystickVector,
} from './panJoystick';

test('computeJoystickVector ignores tiny jitter inside the deadzone', () => {
  const vec = computeJoystickVector(2, -1.5);
  assert.equal(vec.active, false);
  assert.equal(vec.vx, 0);
  assert.equal(vec.vy, 0);
  assert.equal(vec.magnitude, 0);
});

test('computeJoystickVector produces continuous rightward velocity when held right', () => {
  const gentle = computeJoystickVector(14, 0);
  const fullRight = computeJoystickVector(60, 0);

  assert.equal(gentle.active, true);
  assert.equal(fullRight.active, true);
  assert.equal(fullRight.nx, 1);
  assert.equal(fullRight.ny, 0);
  assert.equal(fullRight.magnitude, 1);
  assert.ok(fullRight.vx > gentle.vx * 2, 'full rim deflection accelerates smoothly');
  assert.ok(
    Math.hypot(fullRight.puckX, fullRight.puckY) <=
      DEFAULT_PAN_JOYSTICK_CONFIG.maxPuckOffsetPx + 0.01,
    'visual puck stays circularly clamped inside ring'
  );
});

test('computeJoystickFrameDelta integrates steady motion and clamps large dt spikes', () => {
  const vec = computeJoystickVector(40, 0);
  const oneFrame = computeJoystickFrameDelta(vec, 1 / 60);
  const spikeFrame = computeJoystickFrameDelta(vec, 0.5);

  assert.ok(oneFrame.dx > 5 && oneFrame.dx < 15);
  assert.equal(oneFrame.dy, 0);
  assert.equal(
    spikeFrame.dx,
    vec.vx * 0.05,
    'frame delta clamps dt to 50ms to prevent canvas teleportation'
  );
});
