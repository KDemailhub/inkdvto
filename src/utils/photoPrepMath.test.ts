import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampCropRect,
  computeOrientedDimensions,
  fullFrameCropRect,
  normalizeRotationDeg,
  suggestAutoCropRect,
} from './photoPrepMath';

test('normalizeRotationDeg wraps arbitrary rotations into 0/90/180/270', () => {
  assert.equal(normalizeRotationDeg(0), 0);
  assert.equal(normalizeRotationDeg(90), 90);
  assert.equal(normalizeRotationDeg(360), 0);
  assert.equal(normalizeRotationDeg(-90), 270);
  assert.equal(normalizeRotationDeg(450), 90);
});

test('computeOrientedDimensions swaps width and height on 90/270 degree turns', () => {
  assert.deepEqual(computeOrientedDimensions(1200, 800, 0), { width: 1200, height: 800 });
  assert.deepEqual(computeOrientedDimensions(1200, 800, 90), { width: 800, height: 1200 });
  assert.deepEqual(computeOrientedDimensions(1200, 800, 180), { width: 1200, height: 800 });
  assert.deepEqual(computeOrientedDimensions(1200, 800, 270), { width: 800, height: 1200 });
});

test('clampCropRect enforces bounds inside [0, 1] and minimum dimensions', () => {
  const c1 = clampCropRect({ x: -0.5, y: 0.95, w: 0.05, h: 2.0 });
  assert.ok(c1.x >= 0 && c1.x + c1.w <= 1.0001);
  assert.ok(c1.y >= 0 && c1.y + c1.h <= 1.0001);
  assert.ok(c1.w >= 0.18 && c1.h >= 0.18);
});

test('suggestAutoCropRect returns centered valid framing for profile, occlusal, and radiograph', () => {
  const profileCrop = suggestAutoCropRect(1600, 1200, 'profile');
  assert.ok(profileCrop.w > 0.3 && profileCrop.w < 0.95);
  assert.ok(profileCrop.x >= 0 && profileCrop.x + profileCrop.w <= 1);

  const occlusalCrop = suggestAutoCropRect(1200, 1600, 'occlusal');
  assert.ok(occlusalCrop.h > 0.3 && occlusalCrop.h < 0.95);
  assert.ok(occlusalCrop.y >= 0 && occlusalCrop.y + occlusalCrop.h <= 1);

  const radioCrop = suggestAutoCropRect(1400, 1100, 'radiograph');
  assert.deepEqual(radioCrop, { x: 0.02, y: 0.02, w: 0.96, h: 0.96 });
  assert.deepEqual(fullFrameCropRect(), { x: 0, y: 0, w: 1, h: 1 });
});
