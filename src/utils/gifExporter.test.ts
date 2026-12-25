import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMentalisRelaxationDeltas,
  MAX_MENTALIS_RELAX_MM,
  PX_PER_MM,
} from './orthoMath';
import {
  applyPaletteWithDither,
  buildBeforeAfterTimeline,
  easeInOutCubic,
  encodeFramesToGifBytes,
} from './gifExporter';

test('computeMentalisRelaxationDeltas strictly caps at 1.5 mm and locks upper/midface', () => {
  const zero = computeMentalisRelaxationDeltas(0, true);
  assert.equal(zero.Pg.dx, 0);
  assert.equal(zero.Pg.dy, 0);
  assert.equal(zero.Ls.dx, 0);

  const mid = computeMentalisRelaxationDeltas(1.0, true);
  assert.ok(mid.Pg.dx > 0, 'Pg relaxes slightly forward when facing right');
  assert.ok(mid.Pg.dy < 0, 'Pg uncurls subtly upward');
  assert.equal(mid.Sn.dx, 0);
  assert.equal(mid.Ls.dx, 0);

  // Excessive input must be strictly clamped to MAX_MENTALIS_RELAX_MM (1.5 mm)
  const over = computeMentalisRelaxationDeltas(10, true);
  assert.ok(
    Math.abs(over.Pg.dx - MAX_MENTALIS_RELAX_MM * PX_PER_MM) < 1e-6,
    'Mentalis relaxation must never exceed 1.5 mm cap'
  );

  // Left-facing profile reverses horizontal direction
  const left = computeMentalisRelaxationDeltas(1.2, false);
  assert.ok(left.Pg.dx < 0, 'Left-facing Pg relaxes toward negative X');
});

test('buildBeforeAfterTimeline starts at Before (0), reaches After (1), and loops smoothly', () => {
  const timeline = buildBeforeAfterTimeline();
  assert.ok(timeline.length >= 12);
  assert.equal(timeline[0].t, 0);
  assert.equal(timeline[0].phase, 'before_hold');
  const afterHold = timeline.find((s) => s.phase === 'after_hold');
  assert.ok(afterHold && afterHold.t === 1 && afterHold.delayMs >= 1000);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
  assert.equal(easeInOutCubic(0.5), 0.5);

  const calm = buildBeforeAfterTimeline('calm');
  const quick = buildBeforeAfterTimeline('quick');
  assert.ok(calm.length > quick.length, 'Calm preset generates smoother slower frames than quick');
  assert.ok(calm[0].delayMs > quick[0].delayMs, 'Calm preset holds Before longer than quick');
});

test('applyPaletteWithDither diffuses quantization error across smooth skin-tone gradients', () => {
  const w = 32;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Smooth skin-tone midtone gradient that sits halfway between 2 coarse palette entries
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = 185;
      rgba[idx + 1] = 132;
      rgba[idx + 2] = 104;
      rgba[idx + 3] = 255;
    }
  }
  const palette = [
    [170, 120, 92],
    [200, 144, 116],
  ];
  const dithered = applyPaletteWithDither(rgba, palette, w, h, 0.8);
  assert.equal(dithered.length, w * h);
  let count0 = 0;
  let count1 = 0;
  for (let i = 0; i < dithered.length; i++) {
    if (dithered[i] === 0) count0++;
    else if (dithered[i] === 1) count1++;
  }
  assert.ok(
    count0 > w * h * 0.25 && count1 > w * h * 0.25,
    'Error-diffusion dithering must blend neighboring tones instead of flat posterizing'
  );
});

test('encodeFramesToGifBytes outputs a valid GIF89a binary with looping header', () => {
  const w = 16;
  const h = 12;
  const makeSolidFrame = (r: number, g: number, b: number) => {
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = r;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = b;
      rgba[i * 4 + 3] = 255;
    }
    return { rgba, width: w, height: h, delayMs: 120 };
  };

  const bytes = encodeFramesToGifBytes([
    makeSolidFrame(184, 92, 104),
    makeSolidFrame(56, 189, 248),
    makeSolidFrame(15, 23, 42),
  ]);

  assert.ok(bytes.length > 64, 'GIF binary must be non-empty');
  const header = String.fromCharCode(...bytes.slice(0, 6));
  assert.equal(header, 'GIF89a', 'Must emit standard GIF89a header');
  // Trailer byte for GIF89a is always 0x3B (';')
  assert.equal(bytes[bytes.length - 1], 0x3b, 'Must terminate with GIF trailer byte 0x3B');
});
