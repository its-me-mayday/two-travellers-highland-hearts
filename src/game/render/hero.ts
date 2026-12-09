// A traveller on foot: the Love Racing chibi, plus legs, boots and a backpack.
// The model faces +x; the root sits at the feet.

import * as THREE from "three";
import { buildDriver, toon, type Driver } from "./driver";
import type { Look } from "../../shared/look";

const SCALE = 0.74;
const HIP = 0.5; // leg length in model units
const ARM_DOWN = -1.05; // arms hang by the sides instead of holding a wheel

export interface HeroView {
  root: THREE.Group;
  /**
   * speed: 0..1 of top speed; vy: vertical speed (m/s).
   */
  animate(dt: number, speed: number, grounded: boolean, vy: number): void;
  /** a quick squash when landing */
  land(strength: number): void;
}

function leg(side: number, trousers: THREE.Material, boot: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.position.set(0, HIP, side * 0.15);
  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.24, 4, 10), trousers);
  thigh.position.y = -0.2;
  g.add(thigh);
  const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), boot);
  shoe.scale.set(1.35, 0.7, 0.95);
  shoe.position.set(0.05, -HIP + 0.08, 0);
  g.add(shoe);
  return g;
}

function backpack(color: string): THREE.Group {
  const g = new THREE.Group();
  const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.18, 4, 10), toon(color));
  bag.scale.set(0.75, 1, 1.15);
  g.add(bag);
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.3), toon(new THREE.Color(color).multiplyScalar(0.8).getStyle()));
  pocket.position.set(-0.15, -0.08, 0);
  g.add(pocket);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 10), toon("#d9c8a0"));
  roll.rotation.x = Math.PI / 2;
  roll.position.set(-0.02, 0.3, 0);
  g.add(roll);
  g.position.set(-0.36, 0.5, 0);
  return g;
}

export function buildHero(look: Look): HeroView {
  const root = new THREE.Group();
  const model = new THREE.Group();
  model.scale.setScalar(SCALE);
  root.add(model);

  const trousers = toon(look.legs);
  const boot = toon("#5a3b2a");
  const legL = leg(-1, trousers, boot);
  const legR = leg(1, trousers, boot);
  model.add(legL, legR);

  const d: Driver = buildDriver(look);
  d.root.position.y = HIP;
  model.add(d.root);
  d.torso.add(backpack(look.pack));
  d.armL.rotation.z = ARM_DOWN;
  d.armR.rotation.z = ARM_DOWN;

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });

  let phase = 0;
  let time = 0;
  let squash = 0;
  let airPose = 0; // 0 standing/walking, 1 fully in the air

  return {
    root,
    land(strength) {
      squash = Math.min(1, Math.max(squash, strength));
    },
    animate(dt, speed, grounded, vy) {
      time += dt;
      phase += dt * (4 + 9 * speed) * (grounded ? 1 : 0.3);
      airPose += ((grounded ? 0 : 1) - airPose) * Math.min(1, dt * 12);
      squash = Math.max(0, squash - dt * 5);

      const swing = Math.sin(phase) * 0.75 * speed * (1 - airPose);
      // in the air: one knee up, arms out
      legL.rotation.z = swing + airPose * 0.6;
      legR.rotation.z = -swing - airPose * 0.25;
      d.armL.rotation.z = ARM_DOWN - swing * 0.8 - airPose * 0.9;
      d.armR.rotation.z = ARM_DOWN + swing * 0.8 - airPose * 0.9;
      d.armL.rotation.x = -airPose * 0.5;
      d.armR.rotation.x = airPose * 0.5;

      const bob = Math.abs(Math.sin(phase)) * 0.07 * speed * (1 - airPose);
      const breathe = Math.sin(time * 2.2) * 0.012 * (1 - speed);
      d.root.position.y = HIP + bob;
      d.torso.rotation.z = -0.12 * speed * (1 - airPose) + (vy > 0 ? 0.05 : -0.05) * airPose;
      d.torso.scale.y = 1 + breathe;
      d.head.rotation.x = Math.sin(phase * 0.5) * 0.04 * speed;

      const s = squash * 0.22;
      model.scale.set(SCALE * (1 + s * 0.6), SCALE * (1 - s), SCALE * (1 + s * 0.6));
      d.setExpression(!grounded && vy > 2 ? "happy" : "normal");
    },
  };
}
