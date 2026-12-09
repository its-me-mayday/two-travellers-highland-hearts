// Third-person camera yaw: turned by the player (drag on the phone), and
// gently swinging behind the traveller while they walk away from it.

import { angleDiff } from "./movement";

export const CAM = {
  /** manual turn speed at full drag, rad/s */
  turn: 2.6,
  /** auto-follow speed when walking straight away from the camera, rad/s */
  follow: 1.1,
  distance: 6.8,
  height: 3.3,
  /** where the camera aims, above the feet */
  aim: 1.25,
} as const;

/**
 * cam: -1..1 (positive = turn right), forward: stick forward component,
 * facing: traveller yaw, speed: 0..1.
 */
export function stepCamYaw(yaw: number, cam: number, forward: number, facing: number, speed: number, dt: number): number {
  // turning right = looking more towards +x from -z = smaller yaw
  yaw -= cam * CAM.turn * dt;
  if (Math.abs(cam) < 0.05 && forward > 0.2 && speed > 0.2) {
    const d = angleDiff(yaw, facing);
    const step = CAM.follow * forward * speed * dt;
    yaw += Math.abs(d) <= step ? d : Math.sign(d) * step;
  }
  return yaw;
}
