// Rapier physics: static level colliders + one kinematic capsule per traveller.

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { decorColliders, type Block, type Level } from "./sim/level";

/** Capsule: total height 1.66 m, feet at body.y - FOOT. */
export const CAPSULE = { half: 0.45, radius: 0.38 } as const;
export const FOOT = CAPSULE.half + CAPSULE.radius;
/** horizontal stride used to test whether a blocked move could climb a step, m */
const STEP_PROBE = 0.14;

let ready: Promise<void> | null = null;
/** Load the WASM once; safe to call early (e.g. while the lobby is shown). */
export function initPhysics(): Promise<void> {
  ready ??= RAPIER.init();
  return ready;
}

export interface Body {
  /** height from the feet to the capsule centre */
  foot: number;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  controller: RAPIER.KinematicCharacterController;
}

export interface MoveResult {
  moved: { x: number; y: number; z: number };
  grounded: boolean;
  /** feet position after the move */
  feet: THREE.Vector3;
}

const quat = new THREE.Quaternion();
const euler = new THREE.Euler();

export class Physics {
  readonly world: RAPIER.World;

  constructor(level: Level) {
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 }); // gravity is ours (sim/movement)
    for (const b of [...level.blocks, ...decorColliders(level)]) this.addBlock(b);
  }

  /** colliders the camera looks through (invisible boundaries) */
  private seeThrough = new Set<number>();

  private addBlock(b: Block) {
    const desc = RAPIER.ColliderDesc.cuboid(b.s[0] / 2, b.s[1] / 2, b.s[2] / 2).setTranslation(...b.p);
    if (b.r) {
      quat.setFromEuler(euler.set(b.r[0], b.r[1], b.r[2]));
      desc.setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w });
    }
    desc.setFriction(0.8);
    const c = this.world.createCollider(desc);
    if (b.cam === false) this.seeThrough.add(c.handle);
  }

  /** A collider that can come and go (gates, the drawbridge deck). */
  addDynamicBlock(b: Block): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.cuboid(b.s[0] / 2, b.s[1] / 2, b.s[2] / 2).setTranslation(...b.p);
    if (b.r) {
      quat.setFromEuler(euler.set(b.r[0], b.r[1], b.r[2]));
      desc.setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w });
    }
    return this.world.createCollider(desc);
  }

  removeCollider(c: RAPIER.Collider) {
    this.world.removeCollider(c, true);
  }

  /**
   * A walking capsule (travellers, and smaller ones for tourists and sheep).
   * `feet` is where the bottom of the capsule starts.
   */
  addTraveller(feet: [number, number, number], size: { half: number; radius: number } = CAPSULE): Body {
    const foot = size.half + size.radius;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(feet[0], feet[1] + foot, feet[2]),
    );
    const collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(size.half, size.radius), body);

    const controller = this.world.createCharacterController(0.02);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.enableAutostep(0.4, 0.25, false);
    controller.enableSnapToGround(0.3);
    controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((55 * Math.PI) / 180);
    controller.setSlideEnabled(true);
    return { foot, body, collider, controller };
  }

  /** Try to move by `want`; walls, steps and slopes are resolved by Rapier. */
  move(t: Body, want: { x: number; y: number; z: number }): MoveResult {
    t.controller.computeColliderMovement(t.collider, want);
    let m = t.controller.computedMovement();
    let grounded = t.controller.computedGrounded();

    // Rapier only climbs a step when enough of the move is left after touching it,
    // so slow walking (or the last centimetres before the step) gets stuck. If we're
    // blocked on the ground, probe with a longer stride and take it if it climbs.
    const h = Math.hypot(want.x, want.z);
    if (want.y <= 0 && h > 1e-4 && h < STEP_PROBE && Math.hypot(m.x, m.z) < h * 0.5) {
      const k = STEP_PROBE / h;
      t.controller.computeColliderMovement(t.collider, { x: want.x * k, y: want.y, z: want.z * k });
      const probe = t.controller.computedMovement();
      if (probe.y > 0.02) {
        m = probe;
        grounded = t.controller.computedGrounded();
      }
    }

    const p = t.body.translation();
    const next = { x: p.x + m.x, y: p.y + m.y, z: p.z + m.z };
    t.body.setNextKinematicTranslation(next);
    return {
      moved: { x: m.x, y: m.y, z: m.z },
      grounded,
      feet: new THREE.Vector3(next.x, next.y - t.foot, next.z),
    };
  }

  teleport(t: Body, feet: THREE.Vector3) {
    t.body.setTranslation({ x: feet.x, y: feet.y + t.foot, z: feet.z }, true);
    t.body.setNextKinematicTranslation({ x: feet.x, y: feet.y + t.foot, z: feet.z });
  }

  /**
   * Distance along a ray to the first piece of level (travellers ignored),
   * or `max` if nothing is in the way. Used to keep cameras out of walls.
   */
  rayToLevel(from: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    const ray = new RAPIER.Ray({ x: from.x, y: from.y, z: from.z }, { x: dir.x, y: dir.y, z: dir.z });
    const hit = this.world.castRay(ray, max, true, undefined, undefined, undefined, undefined, (c) => c.parent() === null && !this.seeThrough.has(c.handle));
    return hit ? hit.timeOfImpact : max;
  }

  step(dt: number) {
    this.world.timestep = dt;
    this.world.step();
  }
}
