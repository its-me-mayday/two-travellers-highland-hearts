// Traveller movement, independent of the physics engine so it can be unit-tested.
//
// Conventions: y is up. A yaw angle a points along (cos a, 0, -sin a), so
// yaw = π/2 looks towards -z. The chibi model faces +x, so rotation.y = yaw
// turns it the same way.

import type { PadInput } from "../../shared/protocol";

export const MOVE = {
  /** top walking speed, m/s */
  speed: 6.2,
  /** how fast we reach it on the ground / in the air, m/s² */
  accel: 38,
  airAccel: 16,
  /** ground friction when the stick is released, m/s² */
  brake: 46,
  jumpSpeed: 9.4,
  gravity: 27,
  /** extra gravity when the jump button is released early (short hops) */
  cutGravity: 30,
  maxFall: 32,
  /** a jump still works this long after walking off a ledge, s */
  coyote: 0.12,
  /** a jump pressed this long before landing still fires, s */
  buffer: 0.14,
  /** turning speed of the model, rad/s */
  turn: 14,
} as const;

export interface Motion {
  vx: number;
  vy: number;
  vz: number;
  /** model yaw */
  facing: number;
  grounded: boolean;
  coyote: number;
  buffer: number;
  jumpHeld: boolean;
  /** true on the frame a jump starts (for sound / anim) */
  jumped: boolean;
}

export function newMotion(facing: number): Motion {
  return { vx: 0, vy: 0, vz: 0, facing, grounded: true, coyote: 0, buffer: 0, jumpHeld: false, jumped: false };
}

/** Stick (x right, y forward) → world direction, relative to where the camera looks. */
export function cameraRelative(x: number, y: number, camYaw: number): { dx: number; dz: number } {
  const c = Math.cos(camYaw);
  const s = Math.sin(camYaw);
  return { dx: c * y + s * x, dz: -s * y + c * x };
}

export function yawOf(dx: number, dz: number): number {
  return Math.atan2(-dz, dx);
}

/** Shortest signed angle from a to b, in (-π, π]. */
export function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

function approach(v: number, target: number, step: number): number {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}

/**
 * Advance velocity by one fixed step and return the displacement the
 * physics engine should try to apply. `grounded` is last step's result.
 */
export function stepMotion(m: Motion, input: PadInput, camYaw: number, dt: number): { x: number; y: number; z: number } {
  m.jumped = false;

  // --- horizontal
  const { dx, dz } = cameraRelative(input.x, input.y, camYaw);
  const amount = Math.min(1, Math.hypot(dx, dz));
  const tx = dx * MOVE.speed;
  const tz = dz * MOVE.speed;
  const rate = (m.grounded ? (amount > 0 ? MOVE.accel : MOVE.brake) : MOVE.airAccel) * dt;
  // approach the target velocity as a vector so diagonals feel the same
  const ex = tx - m.vx;
  const ez = tz - m.vz;
  const err = Math.hypot(ex, ez);
  if (err <= rate || err === 0) {
    m.vx = tx;
    m.vz = tz;
  } else {
    m.vx += (ex / err) * rate;
    m.vz += (ez / err) * rate;
  }
  if (amount > 0.05) {
    const want = yawOf(dx, dz);
    const d = angleDiff(m.facing, want);
    const maxTurn = MOVE.turn * dt;
    m.facing += Math.abs(d) <= maxTurn ? d : Math.sign(d) * maxTurn;
  }

  // --- vertical
  m.coyote = m.grounded ? MOVE.coyote : Math.max(0, m.coyote - dt);
  if (input.jump && !m.jumpHeld) m.buffer = MOVE.buffer;
  else m.buffer = Math.max(0, m.buffer - dt);
  m.jumpHeld = input.jump;

  if (m.buffer > 0 && m.coyote > 0) {
    m.vy = MOVE.jumpSpeed;
    m.buffer = 0;
    m.coyote = 0;
    m.grounded = false;
    m.jumped = true;
  } else if (m.grounded) {
    m.vy = -2; // keep pressed onto slopes and steps
  } else {
    const g = MOVE.gravity + (m.vy > 0 && !input.jump ? MOVE.cutGravity : 0);
    m.vy = approach(m.vy, -MOVE.maxFall, g * dt);
  }

  return { x: m.vx * dt, y: m.vy * dt, z: m.vz * dt };
}

/** Called after the physics step with what actually happened. */
export function landMotion(m: Motion, wanted: { y: number }, moved: { y: number }, grounded: boolean): number {
  const impact = grounded && !m.grounded ? -m.vy : 0;
  // bumped our head: stop rising
  if (wanted.y > 0 && moved.y < wanted.y * 0.5) m.vy = Math.min(m.vy, 0);
  m.grounded = grounded && !m.jumped;
  if (m.grounded && m.vy < 0) m.vy = -2;
  return impact;
}
