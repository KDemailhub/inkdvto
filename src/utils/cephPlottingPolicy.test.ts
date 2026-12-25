import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLandmarkHitRadiusWorld,
  computeLandmarkMarkerMetrics,
  hasExceededLandmarkDragDeadzone,
} from './cephPlottingPolicy';

test('computeLandmarkHitRadiusWorld tightens grab radius when plotting an unplaced landmark', () => {
  const unplacedMouse = computeLandmarkHitRadiusWorld({
    zoom: 1,
    pointerType: 'mouse',
    activeLandmarkIsUnplaced: true,
  });
  const placedMouse = computeLandmarkHitRadiusWorld({
    zoom: 1,
    pointerType: 'mouse',
    activeLandmarkIsUnplaced: false,
  });
  assert.ok(
    unplacedMouse < placedMouse && unplacedMouse <= 7,
    `Expected tight unplaced mouse radius (<=7px), got ${unplacedMouse}`
  );

  // Touch gets a slightly larger radius than stylus/mouse, still tightly bounded
  const unplacedTouch = computeLandmarkHitRadiusWorld({
    zoom: 1,
    pointerType: 'touch',
    activeLandmarkIsUnplaced: true,
  });
  assert.ok(unplacedTouch > unplacedMouse && unplacedTouch <= 10);

  // Higher zoom shrinks world-space hit radius proportionally
  const zoomedIn = computeLandmarkHitRadiusWorld({
    zoom: 2.5,
    pointerType: 'pen',
    activeLandmarkIsUnplaced: true,
  });
  assert.ok(zoomedIn < unplacedMouse / 2);
});

test('computeLandmarkMarkerMetrics renders smaller pinpoint dots and scales cleanly with zoom', () => {
  const normal1x = computeLandmarkMarkerMetrics(1, false);
  const selected1x = computeLandmarkMarkerMetrics(1, true);
  const normal3x = computeLandmarkMarkerMetrics(3, false);

  assert.ok(normal1x.outerRadius <= 3.5);
  assert.ok(normal1x.innerRadius <= 1.6);
  assert.ok(selected1x.outerRadius > normal1x.outerRadius && selected1x.outerRadius <= 6.2);
  assert.ok(normal3x.outerRadius < normal1x.outerRadius);
  assert.ok(normal3x.outerRadius >= 1.8);
});

test('hasExceededLandmarkDragDeadzone blocks accidental micro-nudges on tap', () => {
  assert.equal(hasExceededLandmarkDragDeadzone(100, 100, 102, 101, 'mouse'), false);
  assert.equal(hasExceededLandmarkDragDeadzone(100, 100, 104, 101, 'mouse'), true);
  assert.equal(hasExceededLandmarkDragDeadzone(100, 100, 103, 103, 'touch'), false);
  assert.equal(hasExceededLandmarkDragDeadzone(100, 100, 105, 103, 'touch'), true);
});
