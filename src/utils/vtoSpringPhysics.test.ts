import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CEPH_VTO_PLAN, CephVtoPlanData } from './cephMath';
import {
  DEFAULT_VTO_SPRING_CONFIG,
  createVtoSpringState,
  isVtoSpringAtTarget,
  stepVtoSpringState,
  toAnimatedVtoPlan,
} from './vtoSpringPhysics';

test('VTO spring smoothly interpolates toward preset targets with monotonic critically-damped glide and settles cleanly', () => {
  let state = createVtoSpringState(DEFAULT_CEPH_VTO_PLAN);
  const target: CephVtoPlanData = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1ApMm: -5.0,
    bssoApMm: 4.5,
    mandAutorotDeg: -2.0,
  };

  assert.equal(isVtoSpringAtTarget(state, target), false);

  const u1History: number[] = [];
  for (let frame = 0; frame < 90; frame++) {
    state = stepVtoSpringState(state, target, 1 / 60, DEFAULT_VTO_SPRING_CONFIG);
    u1History.push(state.values.u1ApMm);
  }

  // Intermediate frames move smoothly (not jumping immediately on frame 1)
  assert.ok(u1History[0] < 0 && u1History[0] > -0.6, `Frame 1 jumped too abruptly: ${u1History[0]}`);
  assert.ok(u1History[10] < -1.8 && u1History[10] > -4.6, `Frame 11 not mid-glide: ${u1History[10]}`);

  // No wild rubbery overshoot past target
  const minU1 = Math.min(...u1History);
  assert.ok(minU1 >= -5.15, `Excessive overshoot detected: ${minU1}`);

  // Settles cleanly to exact target within 1.5s
  assert.equal(state.settled, true);
  assert.equal(state.values.u1ApMm, -5.0);
  assert.equal(state.values.bssoApMm, 4.5);
  assert.equal(state.values.mandAutorotDeg, -2.0);
});

test('VTO spring handles rapid mid-flight slider reversals and large dt spikes without instability', () => {
  let state = createVtoSpringState(DEFAULT_CEPH_VTO_PLAN);
  const targetA: CephVtoPlanData = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1ApMm: -8.0,
  };
  const targetB: CephVtoPlanData = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1ApMm: 4.0,
  };

  // Scrub left for 12 frames, simulate a 500ms tab stall, then reverse direction
  for (let i = 0; i < 12; i++) {
    state = stepVtoSpringState(state, targetA, 1 / 60);
  }
  const midVal = state.values.u1ApMm;
  assert.ok(midVal < -2 && midVal > -7.5);

  state = stepVtoSpringState(state, targetB, 0.5); // Large dt spike must clamp safely
  assert.ok(Number.isFinite(state.values.u1ApMm));
  assert.ok(Math.abs(state.values.u1ApMm) < 12);

  for (let i = 0; i < 90; i++) {
    state = stepVtoSpringState(state, targetB, 1 / 60);
  }
  assert.equal(state.settled, true);
  assert.equal(state.values.u1ApMm, 4.0);
});

test('Disabling VTO glides facial morph smoothly back to baseline while keeping animated plan active until settled', () => {
  const initialOn: CephVtoPlanData = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    u1ApMm: -4.5,
    l1ApMm: -3.5,
  };
  let state = createVtoSpringState(initialOn);
  const targetOff: CephVtoPlanData = { ...initialOn, enabled: false };

  // After 8 frames of toggling OFF, profile is mid-glide back toward 0 and still enabled for rendering
  for (let i = 0; i < 8; i++) {
    state = stepVtoSpringState(state, targetOff, 1 / 60);
  }
  const midPlan = toAnimatedVtoPlan(state, targetOff);
  assert.equal(midPlan.enabled, true);
  assert.ok(midPlan.u1ApMm < -0.5 && midPlan.u1ApMm > -4.2);

  // After settling, plan cleanly reaches 0 and enabled becomes false
  for (let i = 0; i < 90; i++) {
    state = stepVtoSpringState(state, targetOff, 1 / 60);
  }
  const endPlan = toAnimatedVtoPlan(state, targetOff);
  assert.equal(state.settled, true);
  assert.equal(endPlan.u1ApMm, 0);
  assert.equal(endPlan.enabled, false);
});

test('13-channel spring smoothly converges on BSSO vertical, Genioplasty vertical, and Growth years', () => {
  let state = createVtoSpringState(DEFAULT_CEPH_VTO_PLAN);
  const target: CephVtoPlanData = {
    ...DEFAULT_CEPH_VTO_PLAN,
    enabled: true,
    bssoApMm: 5,
    bssoVertMm: 2.5,
    genioApMm: 4,
    genioVertMm: -1.5,
    growthYears: 2.5,
    growthPattern: 'anterior',
    growthVelocity: 'male',
  };

  for (let i = 0; i < 90; i++) {
    state = stepVtoSpringState(state, target, 1 / 60);
  }
  const settledPlan = toAnimatedVtoPlan(state, target);
  assert.equal(state.settled, true);
  assert.equal(settledPlan.bssoVertMm, 2.5);
  assert.equal(settledPlan.genioVertMm, -1.5);
  assert.equal(settledPlan.growthYears, 2.5);
  assert.equal(settledPlan.growthPattern, 'anterior');
  assert.equal(settledPlan.growthVelocity, 'male');
});

