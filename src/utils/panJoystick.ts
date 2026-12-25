export interface PanJoystickConfig {
  /** Radius (px) within which pointer deflection is treated as centered / tap */
  deadzonePx: number;
  /** Deflection radius (px) that reaches 100% cruise velocity */
  maxDeflectionPx: number;
  /** Maximum visual puck travel (px) inside the circular joystick ring */
  maxPuckOffsetPx: number;
  /** Minimum steady glide speed (canvas px/sec) right outside the deadzone */
  minSpeedPxPerSec: number;
  /** Maximum cruise speed (canvas px/sec) at full rim deflection */
  maxSpeedPxPerSec: number;
}

export const DEFAULT_PAN_JOYSTICK_CONFIG: PanJoystickConfig = {
  deadzonePx: 4,
  maxDeflectionPx: 34,
  maxPuckOffsetPx: 9,
  minSpeedPxPerSec: 45,
  maxSpeedPxPerSec: 520,
};

export interface PanJoystickVector {
  /** True when pointer deflection exceeds the deadzone and continuous motion should run */
  active: boolean;
  /** Normalized direction unit vector (-1..1) */
  nx: number;
  ny: number;
  /** Normalized deflection magnitude (0..1) after deadzone mapping */
  magnitude: number;
  /** Clamped visual puck offset inside the joystick ring (px) */
  puckX: number;
  puckY: number;
  /** Continuous canvas pan velocity (px/sec) */
  vx: number;
  vy: number;
}

/**
 * Maps a raw pointer offset from the joystick press anchor into a smooth,
 * continuous analog velocity vector with a quadratic response curve:
 * gentle micro-panning near center and fast effortless cruising when held at the edge.
 */
export function computeJoystickVector(
  dx: number,
  dy: number,
  config: PanJoystickConfig = DEFAULT_PAN_JOYSTICK_CONFIG
): PanJoystickVector {
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist) || dist <= config.deadzonePx) {
    return {
      active: false,
      nx: 0,
      ny: 0,
      magnitude: 0,
      puckX: dist > 0 ? (dx / Math.max(1, config.deadzonePx)) * 1.2 : 0,
      puckY: dist > 0 ? (dy / Math.max(1, config.deadzonePx)) * 1.2 : 0,
      vx: 0,
      vy: 0,
    };
  }

  const nx = dx / dist;
  const ny = dy / dist;
  const usableSpan = Math.max(1, config.maxDeflectionPx - config.deadzonePx);
  const magnitude = Math.max(0, Math.min(1, (dist - config.deadzonePx) / usableSpan));

  // Quadratic curve gives fine control for small nudges and swift travel when held at full rim
  const eased = magnitude * magnitude;
  const speed =
    config.minSpeedPxPerSec +
    eased * (config.maxSpeedPxPerSec - config.minSpeedPxPerSec);

  const puckTravel = Math.min(
    config.maxPuckOffsetPx,
    1.5 + magnitude * (config.maxPuckOffsetPx - 1.5)
  );

  return {
    active: true,
    nx,
    ny,
    magnitude,
    puckX: nx * puckTravel,
    puckY: ny * puckTravel,
    vx: nx * speed,
    vy: ny * speed,
  };
}

/**
 * Integrates continuous joystick velocity over an animation frame delta,
 * clamping `dtSec` so tab switches or frame hiccups never teleport the stage.
 */
export function computeJoystickFrameDelta(
  vec: PanJoystickVector,
  dtSec: number,
  maxDtSec = 0.05
): { dx: number; dy: number } {
  if (!vec.active || !Number.isFinite(dtSec) || dtSec <= 0) {
    return { dx: 0, dy: 0 };
  }
  const safeDt = Math.min(maxDtSec, dtSec);
  return {
    dx: vec.vx * safeDt,
    dy: vec.vy * safeDt,
  };
}
