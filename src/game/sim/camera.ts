// Third-person camera, one per traveller.
//
// Rule of thumb: the camera always drifts back behind the traveller, but the
// player can look around freely (drag on the phone) and it waits a moment
// before taking over again. A tap on the phone snaps it back behind at once.
//
// Yaw uses the same convention as movement: yaw a looks along (cos a, 0, -sin a).
// Pitch is how far the camera looks down at the traveller (0 = level).

import { angleDiff } from "./movement";

export const CAM = {
  distance: 6.6,
  /** where the camera aims, above the feet, m */
  aim: 1.25,
  /** resting pitch, rad (looking a bit down) */
  pitch: 0.34,
  minPitch: -0.3,
  maxPitch: 1.2,
  /** after looking around, wait this long before drifting back, s */
  holdWalking: 0.9,
  holdStill: 1.8,
  /** drift speeds back behind the traveller, rad/s */
  followWalking: 2.2,
  followStill: 1.6,
  /** after a tap: quick swing behind, rad/s */
  snap: 9,
  /** pitch drifting back to rest, rad/s */
  pitchBack: 0.9,
} as const;

export interface CamRig {
  yaw: number;
  pitch: number;
  /** seconds since the player last looked around */
  idle: number;
  snapping: boolean;
}

/** Look input gathered since the last frame. */
export interface Look {
  /** radians, positive = turn right */
  dx: number;
  /** radians, positive = look more from above */
  dy: number;
  /** tap: get back behind me */
  recenter: boolean;
}

export const NO_LOOK: Look = { dx: 0, dy: 0, recenter: false };

export function newRig(yaw: number): CamRig {
  return { yaw, pitch: CAM.pitch, idle: 99, snapping: false };
}

/** Move `from` towards `to` by at most `max`, slowing down for the last bit so it never pops. */
function ease(from: number, diff: number, max: number): number {
  const step = Math.min(Math.abs(diff), max * Math.min(1, Math.abs(diff) * 2.5 + 0.15));
  return from + Math.sign(diff) * step;
}

/**
 * facing: traveller yaw. speed: 0..1 of top speed.
 */
export function stepCamera(rig: CamRig, look: Look, facing: number, speed: number, dt: number): CamRig {
  step(rig, look, facing, speed, dt);
  rig.yaw = angleDiff(0, rig.yaw); // keep it in (-π, π]
  return rig;
}

function step(rig: CamRig, look: Look, facing: number, speed: number, dt: number) {
  if (look.recenter) rig.snapping = true;

  if (look.dx !== 0 || look.dy !== 0) {
    // turning right means looking more towards +x from -z, i.e. a smaller yaw
    rig.yaw -= look.dx;
    rig.pitch = Math.min(CAM.maxPitch, Math.max(CAM.minPitch, rig.pitch + look.dy));
    rig.idle = 0;
    rig.snapping = false;
  } else {
    rig.idle += dt;
  }

  const behind = angleDiff(rig.yaw, facing);
  const moving = speed > 0.15;

  if (rig.snapping) {
    rig.yaw = ease(rig.yaw, behind, CAM.snap * dt);
    rig.pitch = ease(rig.pitch, CAM.pitch - rig.pitch, CAM.snap * 0.5 * dt);
    if (Math.abs(behind) < 0.01 && Math.abs(rig.pitch - CAM.pitch) < 0.01) rig.snapping = false;
    return;
  }

  if (rig.idle > (moving ? CAM.holdWalking : CAM.holdStill)) {
    // Only walking away from the camera pulls it round. Walking sideways or
    // towards it must not: the stick is camera-relative, so the path would curl.
    const along = Math.cos(behind); // 1 = walking away, 0 = sideways, -1 = towards us
    const rate = moving
      ? CAM.followWalking * speed * Math.min(1, Math.max(0, (along - 0.2) / 0.8))
      : CAM.followStill;
    rig.yaw = ease(rig.yaw, behind, rate * dt);
    rig.pitch = ease(rig.pitch, CAM.pitch - rig.pitch, CAM.pitchBack * dt);
  }
}

/** Unit vector from the aim point towards the camera. */
export function camOffset(yaw: number, pitch: number): { x: number; y: number; z: number } {
  const c = Math.cos(pitch);
  return { x: -Math.cos(yaw) * c, y: Math.sin(pitch), z: Math.sin(yaw) * c };
}
