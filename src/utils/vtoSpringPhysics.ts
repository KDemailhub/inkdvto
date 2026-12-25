/**
 * Critically-damped spring interpolation physics engine for Cephalometric VTO sliders.
 *
 * Pure, deterministic, zero-DOM module designed to run inside a requestAnimationFrame loop
 * without triggering 60Hz React re-renders. Uses fixed sub-stepped semi-implicit Euler
 * integration so facial soft-tissue morphs stay smooth, responsive, and unconditionally
 * stable across slider scrubs, preset clicks, resets, and frame-rate spikes.
 */

import { CephVtoPlanData, DEFAULT_CEPH_VTO_PLAN } from './cephMath';

export const VTO_SPRING_CHANNELS = [
  'u1ApMm',
  'u1VertMm',
  'u1TorqueDeg',
  'l1ApMm',
  'l1VertMm',
  'l1TorqueDeg',
  'mandAutorotDeg',
  'lefortApMm',
  'lefortVertMm',
  'bssoApMm',
  'bssoVertMm',
  'genioApMm',
  'genioVertMm',
  'growthYears',
] as const;

export type VtoSpringChannel = (typeof VTO_SPRING_CHANNELS)[number];

export interface VtoSpringConfig {
  /** Spring stiffness k (higher = snappier response) */
  stiffness: number;
  /** Viscous damping c (~2 * sqrt(k * mass) for critical damping without rubbery bounce) */
  damping: number;
  /** Virtual mass m */
  mass: number;
  /** Position settle threshold in mm / degrees */
  precision: number;
  /** Velocity settle threshold in units/sec */
  velocityPrecision: number;
}

/**
 * Near-critically-damped clinical feel (zeta ≈ 0.965):
 * Fast initial response on slider drag with velvety deceleration and zero rubbery wobble.
 */
export const DEFAULT_VTO_SPRING_CONFIG: VtoSpringConfig = {
  stiffness: 220,
  damping: 28.6,
  mass: 1,
  precision: 0.004,
  velocityPrecision: 0.015,
};

export interface VtoSpringState {
  values: Record<VtoSpringChannel, number>;
  velocities: Record<VtoSpringChannel, number>;
  settled: boolean;
}

const MAX_FRAME_DT_SEC = 0.05;
const MAX_SUBSTEP_DT_SEC = 0.008;

/**
 * Extracts target numeric values from a CephVtoPlanData.
 * When `plan.enabled` is false, all channels smoothly target 0 (Day-1 baseline)
 * so toggling VTO off glides the profile back fluidly instead of snapping.
 */
export function extractVtoSpringTargets(
  plan: CephVtoPlanData | undefined
): Record<VtoSpringChannel, number> {
  const safe = { ...DEFAULT_CEPH_VTO_PLAN, ...(plan || {}) };
  const active = Boolean(safe.enabled);
  const targets = {} as Record<VtoSpringChannel, number>;
  for (const ch of VTO_SPRING_CHANNELS) {
    const raw = Number(safe[ch]);
    targets[ch] = active && Number.isFinite(raw) ? raw : 0;
  }
  return targets;
}

/**
 * Initializes a settled spring state snapped directly to an initial VTO plan.
 */
export function createVtoSpringState(
  initialPlan?: CephVtoPlanData
): VtoSpringState {
  const values = extractVtoSpringTargets(initialPlan);
  const velocities = {} as Record<VtoSpringChannel, number>;
  for (const ch of VTO_SPRING_CHANNELS) {
    velocities[ch] = 0;
  }
  return {
    values,
    velocities,
    settled: true,
  };
}

/**
 * Advances all 10 VTO channels by `dtSec` toward `targetPlan` using sub-stepped
 * semi-implicit Euler spring integration (`F = -k*(x - target) - c*v`).
 */
export function stepVtoSpringState(
  current: VtoSpringState,
  targetPlan: CephVtoPlanData,
  dtSec: number,
  config: VtoSpringConfig = DEFAULT_VTO_SPRING_CONFIG
): VtoSpringState {
  const targets = extractVtoSpringTargets(targetPlan);
  const clampedDt =
    Number.isFinite(dtSec) && dtSec > 0
      ? Math.min(MAX_FRAME_DT_SEC, dtSec)
      : 0;

  if (clampedDt === 0) {
    return current;
  }

  const subSteps = Math.max(1, Math.ceil(clampedDt / MAX_SUBSTEP_DT_SEC));
  const h = clampedDt / subSteps;
  const invMass = 1 / Math.max(0.05, config.mass);
  const k = Math.max(1, config.stiffness);
  const c = Math.max(0.1, config.damping);

  const nextValues = { ...current.values };
  const nextVelocities = { ...current.velocities };
  let allSettled = true;

  for (const ch of VTO_SPRING_CHANNELS) {
    let x = nextValues[ch];
    let v = nextVelocities[ch];
    const target = targets[ch];

    for (let s = 0; s < subSteps; s++) {
      const disp = x - target;
      const accel = (-k * disp - c * v) * invMass;
      v += accel * h;
      x += v * h;
    }

    if (
      Math.abs(x - target) <= config.precision &&
      Math.abs(v) <= config.velocityPrecision
    ) {
      x = target;
      v = 0;
    } else {
      allSettled = false;
    }

    nextValues[ch] = x;
    nextVelocities[ch] = v;
  }

  return {
    values: nextValues,
    velocities: nextVelocities,
    settled: allSettled,
  };
}

/**
 * Checks whether the current spring state has diverged from a new target plan
 * and therefore requires starting/continuing the requestAnimationFrame loop.
 */
export function isVtoSpringAtTarget(
  state: VtoSpringState,
  targetPlan: CephVtoPlanData,
  config: VtoSpringConfig = DEFAULT_VTO_SPRING_CONFIG
): boolean {
  const targets = extractVtoSpringTargets(targetPlan);
  for (const ch of VTO_SPRING_CHANNELS) {
    if (
      Math.abs(state.values[ch] - targets[ch]) > config.precision ||
      Math.abs(state.velocities[ch]) > config.velocityPrecision
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Projects the animated spring state back into a full `CephVtoPlanData` object
 * ready for `computeCephVto(...)` and `buildCephPhotoWarpInputs(...)`.
 * Keeps `enabled: true` while smoothly gliding back to 0 after VTO is disabled.
 */
export function toAnimatedVtoPlan(
  state: VtoSpringState,
  targetPlan: CephVtoPlanData
): CephVtoPlanData {
  const anyNonZero = VTO_SPRING_CHANNELS.some(
    (ch) => Math.abs(state.values[ch]) > 0.004
  );
  return {
    ...DEFAULT_CEPH_VTO_PLAN,
    ...targetPlan,
    u1ApMm: state.values.u1ApMm,
    u1VertMm: state.values.u1VertMm,
    u1TorqueDeg: state.values.u1TorqueDeg,
    l1ApMm: state.values.l1ApMm,
    l1VertMm: state.values.l1VertMm,
    l1TorqueDeg: state.values.l1TorqueDeg,
    mandAutorotDeg: state.values.mandAutorotDeg,
    lefortApMm: state.values.lefortApMm,
    lefortVertMm: state.values.lefortVertMm,
    bssoApMm: state.values.bssoApMm,
    bssoVertMm: state.values.bssoVertMm,
    genioApMm: state.values.genioApMm,
    genioVertMm: state.values.genioVertMm,
    growthYears: Math.max(0, state.values.growthYears),
    enabled: Boolean(targetPlan.enabled || anyNonZero),
  };
}
