// A traveller on foot: the Love Racing chibi with legs (thigh + shin), boots,
// a backpack, and the props for each hero's tricks. The model faces +x and
// the root sits at the feet.

import * as THREE from "three";
import { buildDriver, toon, type Driver } from "./driver";
import { windy } from "./materials";
import type { Look } from "../../shared/look";

const SCALE = 0.74;
const HIP = 0.5; // leg length in model units
const THIGH = 0.24;
const ARM_DOWN = -1.05; // arms hang by the sides

export type Pose = "none" | "hack" | "flag" | "flash" | "umbrella" | "hurt" | "cheer";

export interface HeroState {
  /** 0..1 of top speed */
  speed: number;
  grounded: boolean;
  /** vertical speed, m/s */
  vy: number;
  /** how fast the traveller is turning, rad/s (for leaning into turns) */
  turn: number;
  pose: Pose;
  /** seconds since the pose started */
  poseT: number;
  /** seconds without moving */
  idleT: number;
  /** blinking red after a hit */
  hurtFlash: boolean;
}

export interface HeroView {
  root: THREE.Group;
  animate(dt: number, s: HeroState): { footstep: boolean };
  land(strength: number): void;
  /** where the trick happens, world space (laptop screen, flag tip, camera lens) */
  propPoint(out: THREE.Vector3): THREE.Vector3;
}

function leg(side: number, trousers: THREE.Material, boot: THREE.Material) {
  const hip = new THREE.Group();
  hip.position.set(0, HIP, side * 0.15);
  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, THIGH - 0.08, 4, 10), trousers);
  thigh.position.y = -THIGH / 2;
  hip.add(thigh);
  const knee = new THREE.Group();
  knee.position.y = -THIGH;
  hip.add(knee);
  const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, HIP - THIGH - 0.14, 4, 10), trousers);
  shin.position.y = -(HIP - THIGH) / 2 + 0.02;
  knee.add(shin);
  const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), boot);
  shoe.scale.set(1.4, 0.7, 0.95);
  shoe.position.set(0.05, -(HIP - THIGH) + 0.08, 0);
  knee.add(shoe);
  return { hip, knee };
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

function laptop(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.46), toon("#c9ccd2"));
  g.add(base);
  const lid = new THREE.Group();
  lid.position.set(-0.17, 0.015, 0);
  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.32, 0.46), toon("#c9ccd2"));
  shell.position.set(0, 0.16, 0);
  lid.add(shell);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), new THREE.MeshBasicMaterial({ color: "#3fd4a0" }));
  screen.position.set(0.012, 0.16, 0);
  screen.rotation.y = Math.PI / 2;
  screen.name = "screen";
  lid.add(screen);
  lid.rotation.z = -0.35;
  g.add(lid);
  // a tiny sticker of a heart, obviously
  const sticker = new THREE.Mesh(new THREE.CircleGeometry(0.035, 10), toon("#e0567f"));
  sticker.position.set(-0.012, 0.18, 0);
  sticker.rotation.y = -Math.PI / 2;
  lid.add(sticker);
  return g;
}

function camera(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.2), toon("#26272b"));
  g.add(body);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 12), toon("#3a3b40"));
  lens.rotation.z = Math.PI / 2;
  lens.position.x = 0.1;
  g.add(lens);
  const flashBulb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.06), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  flashBulb.position.set(0.05, 0.08, 0.05);
  g.add(flashBulb);
  return g;
}

function guideFlag(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.3, 6), toon("#e8e2d6"));
  pole.position.y = 0.55;
  g.add(pole);
  const geo = new THREE.PlaneGeometry(0.5, 0.34, 8, 4);
  geo.translate(0.25, 0, 0);
  const cloth = new THREE.Mesh(geo, windy(new THREE.MeshToonMaterial({ color: "#e0567f", side: THREE.DoubleSide }), "cloth", 0.12));
  cloth.position.set(0, 1.03, 0);
  cloth.rotation.y = Math.PI; // flies backwards over the shoulder
  g.add(cloth);
  const heart = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), toon("#ffffff"));
  heart.position.set(-0.22, 1.03, 0.006);
  g.add(heart);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), toon("#e8b44a"));
  ball.position.y = 1.22;
  g.add(ball);
  return g;
}

function umbrella(): { g: THREE.Group; canopy: THREE.Mesh } {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 6), toon("#2a2622"));
  shaft.position.y = 0.35;
  g.add(shaft);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 10, Math.PI), toon("#6a4a2a"));
  handle.position.y = -0.1;
  handle.rotation.z = Math.PI;
  g.add(handle);
  // tartan-ish canopy: a red cone with dark ribs
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.3, 8, 1, true), new THREE.MeshToonMaterial({ color: "#b8462e", side: THREE.DoubleSide }));
  canopy.position.y = 0.72;
  g.add(canopy);
  return { g, canopy };
}

export function buildHero(look: Look, kind: "luca" | "nicole" | "plain" = "plain"): HeroView {
  const root = new THREE.Group();
  const model = new THREE.Group();
  model.scale.setScalar(SCALE);
  root.add(model);

  const trousers = toon(look.legs);
  const boot = toon("#5a3b2a");
  const legL = leg(-1, trousers, boot);
  const legR = leg(1, trousers, boot);
  model.add(legL.hip, legR.hip);

  const d: Driver = buildDriver(look);
  d.root.position.y = HIP;
  model.add(d.root);
  d.torso.add(backpack(look.pack));
  d.armL.rotation.z = ARM_DOWN;
  d.armR.rotation.z = ARM_DOWN;

  // props live in the right hand (or in front of the chest for the laptop);
  // only the travellers carry them
  const handR = new THREE.Group();
  handR.position.set(0.38, -0.16, -0.06);
  d.armR.add(handR);
  const lap = laptop();
  lap.position.set(0.5, 0.46, 0);
  lap.visible = false;
  const cam = camera();
  cam.name = "cameraProp";
  cam.visible = false;
  const flag = guideFlag();
  flag.name = "guideFlag";
  flag.visible = false;
  const umb = umbrella();
  umb.g.visible = false;
  if (kind === "luca") {
    d.torso.add(lap);
    handR.add(cam);
  }
  if (kind === "nicole") {
    handR.add(flag);
    handR.add(umb.g);
  }

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });

  let phase = 0;
  let time = 0;
  let squash = 0;
  let air = 0; // 0 on the ground, 1 fully in the air
  let lean = 0;
  let lastSin = 0;
  let blink = 0;

  return {
    root,
    land(strength) {
      squash = Math.min(1, Math.max(squash, strength));
    },
    propPoint(out) {
      if (lap.visible) return (lap.getObjectByName("screen") as THREE.Object3D).getWorldPosition(out);
      if (flag.visible) return flag.localToWorld(out.set(0, 1.22, 0));
      if (cam.visible) return cam.localToWorld(out.set(0.2, 0, 0));
      if (umb.g.visible) return umb.g.localToWorld(out.set(0, 0.72, 0));
      return root.localToWorld(out.set(0.4, 1.1, 0));
    },
    animate(dt, s) {
      time += dt;
      const speed = s.speed;
      phase += dt * (5 + 8.5 * speed) * (s.grounded ? 1 : 0.25);
      air += ((s.grounded ? 0 : 1) - air) * Math.min(1, dt * 12);
      squash = Math.max(0, squash - dt * 5);
      lean += (THREE.MathUtils.clamp(-s.turn * 0.06 * speed, -0.25, 0.25) - lean) * Math.min(1, dt * 8);

      // --- legs: swing from the hip, bend the knee while the foot comes forward
      const sw = Math.sin(phase);
      const amp = 0.8 * speed * (1 - air);
      legL.hip.rotation.z = sw * amp + air * 0.7;
      legR.hip.rotation.z = -sw * amp - air * 0.2;
      legL.knee.rotation.z = -Math.max(0, Math.cos(phase)) * 1.1 * speed * (1 - air) - air * 1.1;
      legR.knee.rotation.z = -Math.max(0, -Math.cos(phase)) * 1.1 * speed * (1 - air) - air * 0.3;
      const footstep = s.grounded && speed > 0.3 && Math.sign(sw) !== Math.sign(lastSin);
      lastSin = sw;

      // --- body
      const bob = Math.abs(sw) * 0.08 * speed * (1 - air);
      d.root.position.y = HIP + bob - (1 - Math.abs(sw)) * 0.02 * speed;
      d.torso.rotation.z = -0.16 * speed * (1 - air) + (s.vy > 0 ? 0.06 : -0.08) * air;
      d.torso.rotation.x = lean;
      d.torso.scale.y = 1 + Math.sin(time * 2.2) * 0.012 * (1 - speed);

      // --- arms (overridden by poses below)
      let aL = ARM_DOWN - sw * 0.9 * speed - air * 1.1;
      let aR = ARM_DOWN + sw * 0.9 * speed - air * 1.1;
      let aLx = -air * 0.6;
      let aRx = air * 0.6;
      let aRy = 0;
      let headY = 0;
      let headX = Math.sin(phase * 0.5) * 0.04 * speed;
      let expr: "normal" | "happy" | "surprised" | "angry" = !s.grounded && s.vy > 2 ? "happy" : "normal";
      let hop = 0;

      lap.visible = s.pose === "hack" && kind === "luca";
      cam.visible = s.pose === "flash" && kind === "luca";
      flag.visible = s.pose === "flag" && kind === "nicole";
      umb.g.visible = s.pose === "umbrella" && kind === "nicole";

      switch (s.pose) {
        case "hack": {
          // laptop held in front, fingers flying
          aL = -0.25 + Math.sin(time * 28) * 0.08;
          aR = -0.25 + Math.sin(time * 31 + 1) * 0.08;
          aLx = 0.25;
          aRx = -0.25;
          headX = -0.25;
          const scr = lap.getObjectByName("screen") as THREE.Mesh;
          (scr.material as THREE.MeshBasicMaterial).color.set(Math.sin(time * 18) > 0 ? "#3fd4a0" : "#2aa880");
          break;
        }
        case "flag": {
          // flag held high out to the side (clear of the big chibi head), waved like a tour guide
          aR = 1.55 + Math.sin(time * 5) * 0.2;
          aRx = 0.75;
          headY = Math.sin(time * 2) * 0.2;
          expr = "happy";
          break;
        }
        case "flash": {
          const k = Math.min(1, s.poseT / 0.12);
          aR = ARM_DOWN + (ARM_DOWN * -1 - 0.1) * k; // raise to eye level
          aRx = -0.3 * k;
          expr = s.poseT > 0.1 && s.poseT < 0.3 ? "happy" : "normal";
          break;
        }
        case "umbrella": {
          // a wide sideways swing with the umbrella open
          const k = Math.min(1, s.poseT / 0.32);
          aR = -0.35;
          aRy = 1.4 - k * 2.8;
          umb.canopy.scale.setScalar(0.3 + Math.min(1, s.poseT / 0.1) * 0.7);
          d.torso.rotation.y = 0.5 - k * 1.0;
          expr = "angry";
          break;
        }
        case "hurt": {
          d.torso.rotation.z = 0.35;
          aL = 0.3;
          aR = 0.3;
          expr = "surprised";
          break;
        }
        case "cheer": {
          aL = 2.6 + Math.sin(time * 12) * 0.2;
          aR = 2.6 + Math.sin(time * 12 + 1) * 0.2;
          expr = "happy";
          hop = Math.abs(Math.sin(s.poseT * 9)) * 0.25 * Math.max(0, 1 - s.poseT / 1.4);
          break;
        }
      }
      if (s.pose !== "umbrella") d.torso.rotation.y = 0;

      // idle: glance around now and then
      if (s.pose === "none" && s.idleT > 2.5 && speed < 0.05) {
        headY = Math.sin(s.idleT * 0.9) * 0.5;
        headX = Math.sin(s.idleT * 0.5) * 0.1;
      }

      d.armL.rotation.z = aL;
      d.armR.rotation.z = aR;
      // props keep their own orientation whatever the arm does:
      // the flag pole stands up, the umbrella points forward like a shield
      flag.rotation.set(-aRx * 0.8, -aRy, -aR + 0.15, "ZYX");
      umb.g.rotation.z = -Math.PI / 2 - aR;
      d.armL.rotation.x = aLx;
      d.armR.rotation.x = aRx;
      d.armR.rotation.y = aRy;
      d.head.rotation.y += (headY - d.head.rotation.y) * Math.min(1, dt * 6);
      d.head.rotation.x = headX;

      // blink every few seconds (a quick "happy" squint reads as a blink on the chibi)
      blink -= dt;
      if (blink < -3.5 - Math.random() * 2) blink = 0.12;
      if (blink > 0 && expr === "normal") expr = "happy";
      d.setExpression(expr);

      const sq = squash * 0.22;
      model.scale.set(SCALE * (1 + sq * 0.6), SCALE * (1 - sq), SCALE * (1 + sq * 0.6));
      model.position.y = hop;
      model.visible = !s.hurtFlash || Math.sin(time * 40) > 0;
      return { footstep };
    },
  };
}
