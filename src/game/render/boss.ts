// MacGelo, the Cailleach's ice piper, and the pieces of his arena: the
// portcullis, the frozen standing stones that feed his shield, frost rings
// and ice shards.

import * as THREE from "three";
import { toon } from "./driver";
import { mat } from "./materials";
import { ICE } from "./creatures";

const ICY = (c: string) => new THREE.MeshToonMaterial({ color: c, emissive: "#3b6f99", emissiveIntensity: 0.25 });

export type BossMood = "play" | "march" | "stun" | "hurt" | "rage" | "shatter";

export interface BossView {
  root: THREE.Group;
  /** shield: bubble of ice; armor: thick ice plates (phase 3) */
  set(opts: { shield: boolean; armor: number; mood: BossMood; speed: number; t: number; hurt: number; shatter: number }): void;
  /** where shards leave from (the drones of the pipes) */
  muzzle(out: THREE.Vector3): THREE.Vector3;
}

function tartanTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#2c5a8a";
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = "rgba(255,255,255,0.35)";
  for (const p of [8, 40]) {
    g.fillRect(p, 0, 10, 64);
    g.fillRect(0, p, 64, 10);
  }
  g.fillStyle = "rgba(160,220,255,0.6)";
  for (const p of [30]) {
    g.fillRect(p, 0, 3, 64);
    g.fillRect(0, p, 64, 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildMacGelo(): BossView {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const S = 2.4; // he's big
  body.scale.setScalar(S);

  const skin = ICY("#b9dcef");
  const jacket = ICY("#1f3550");
  const kiltMat = new THREE.MeshToonMaterial({ map: tartanTexture(), emissive: "#204a70", emissiveIntensity: 0.2 });
  const white = toon("#eef6fb");
  const black = toon("#121820");

  // legs in white hose with dark brogues
  const legs: THREE.Group[] = [];
  for (const z of [-0.16, 0.16]) {
    const g = new THREE.Group();
    g.position.set(0, 0.55, z);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.35, 4, 8), white);
    shin.position.y = -0.28;
    g.add(shin);
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), black);
    shoe.scale.set(1.5, 0.7, 1);
    shoe.position.set(0.06, -0.52, 0);
    g.add(shoe);
    body.add(g);
    legs.push(g);
  }
  // kilt and sporran
  const kilt = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 0.42, 16, 1, true), kiltMat);
  kilt.position.y = 0.62;
  kilt.material.side = THREE.DoubleSide;
  body.add(kilt);
  const sporran = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), toon("#eaf4fa"));
  sporran.scale.set(0.6, 1, 1);
  sporran.position.set(0.38, 0.62, 0);
  body.add(sporran);
  // torso
  const torso = new THREE.Group();
  torso.position.y = 0.82;
  body.add(torso);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.33, 0.3, 6, 14), jacket);
  chest.position.y = 0.28;
  chest.scale.set(1, 1, 1.15);
  torso.add(chest);
  for (let i = 0; i < 3; i++) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), toon("#cfe8f6"));
    button.position.set(0.33, 0.12 + i * 0.13, 0);
    torso.add(button);
  }
  // head with icicle beard, glowing eyes and a tall feather bonnet
  const head = new THREE.Group();
  head.position.y = 0.88;
  torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), skin);
  head.add(skull);
  for (let i = 0; i < 7; i++) {
    const ic = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28 + (i % 3) * 0.08, 5), ICE);
    ic.rotation.z = Math.PI;
    ic.position.set(0.28, -0.25 - (i % 2) * 0.04, -0.18 + i * 0.06);
    head.add(ic);
  }
  const eyes: THREE.Mesh[] = [];
  for (const z of [-0.12, 0.12]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: "#7fe6ff" }));
    e.position.set(0.3, 0.06, z);
    head.add(e);
    eyes.push(e);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.16), black);
    brow.position.set(0.32, 0.17, z);
    brow.rotation.x = z > 0 ? -0.4 : 0.4;
    head.add(brow);
  }
  const bonnet = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.7, 16), black);
  bonnet.position.y = 0.48;
  head.add(bonnet);
  const plume = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.5, 8), ICE);
  plume.position.set(0, 0.95, 0.24);
  head.add(plume);
  // arms holding the pipes
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  for (const [arm, z] of [
    [armL, -0.38],
    [armR, 0.38],
  ] as const) {
    arm.position.set(0.05, 0.42, z);
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.35, 4, 8), jacket);
    a.rotation.z = -1.1;
    a.position.set(0.2, -0.08, 0);
    arm.add(a);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), white);
    hand.position.set(0.42, -0.18, -Math.sign(z) * 0.1);
    arm.add(hand);
    torso.add(arm);
  }
  // the bagpipes: a bag under the arm, three drones over the shoulder, a chanter
  const pipes = new THREE.Group();
  pipes.position.set(0.15, 0.3, 0.22);
  torso.add(pipes);
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), kiltMat);
  bag.scale.set(1.2, 0.8, 0.7);
  pipes.add(bag);
  const drones: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.9 - i * 0.15, 8), ICE);
    d.position.set(-0.15 - i * 0.05, 0.5, -0.05 + i * 0.1);
    d.rotation.z = 0.35;
    pipes.add(d);
    drones.push(d);
  }
  const chanter = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.6, 8), black);
  chanter.position.set(0.35, -0.2, -0.15);
  chanter.rotation.z = -0.5;
  pipes.add(chanter);

  // shield bubble and ice armor
  const shield = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.4, 2),
    new THREE.MeshToonMaterial({ color: "#bfe6ff", transparent: true, opacity: 0.28, emissive: "#5aa8e0", emissiveIntensity: 0.4, depthWrite: false }),
  );
  shield.position.y = 2.3;
  root.add(shield);
  const armor = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const plate = new THREE.Mesh(new THREE.OctahedronGeometry(0.5 + (i % 3) * 0.15, 0), ICE);
    plate.position.set(Math.cos(a) * 0.9, 1.2 + (i % 4) * 0.7, Math.sin(a) * 0.9);
    plate.scale.set(0.6, 1.4, 0.6);
    plate.rotation.set(Math.random(), a, Math.random() * 0.5);
    armor.add(plate);
  }
  root.add(armor);

  // dizzy stars when stunned
  const stars = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), new THREE.MeshBasicMaterial({ color: "#ffe28a" }));
    s.userData.a = (i / 4) * Math.PI * 2;
    stars.add(s);
  }
  stars.position.y = S * 2.35;
  root.add(stars);

  root.traverse((o) => ((o as THREE.Mesh).isMesh && o !== shield ? (o.castShadow = true) : 0));

  let phase = 0;
  return {
    root,
    muzzle(out) {
      return drones[0].getWorldPosition(out);
    },
    set({ shield: sh, armor: arm, mood, speed, t, hurt, shatter }) {
      shield.visible = sh;
      shield.rotation.y = t * 0.4;
      shield.scale.setScalar(1 + Math.sin(t * 3) * 0.02);
      armor.visible = arm > 0;
      armor.children.forEach((p, i) => (p.visible = i / armor.children.length < arm));
      phase += 0.016 * (3 + speed * 6);
      const walk = Math.min(1, speed);
      legs[0].rotation.z = Math.sin(phase) * 0.5 * walk;
      legs[1].rotation.z = -Math.sin(phase) * 0.5 * walk;
      const playing = mood === "play" || mood === "march" || mood === "rage";
      // the bag squeezes in time with the tune
      bag.scale.set(1.2 + (playing ? Math.sin(t * 8) * 0.12 : 0), 0.8, 0.7);
      drones.forEach((d, i) => (d.rotation.x = playing ? Math.sin(t * 6 + i) * 0.08 : 0));
      body.position.y = playing ? Math.abs(Math.sin(t * (mood === "rage" ? 8 : 4))) * 0.12 : 0;
      torso.rotation.z = mood === "stun" ? Math.sin(t * 3) * 0.25 : mood === "march" ? -0.08 : 0;
      head.rotation.x = mood === "stun" ? Math.sin(t * 2.3) * 0.3 : 0;
      stars.visible = mood === "stun";
      stars.children.forEach((s) => {
        const a = (s.userData.a as number) + t * 3;
        s.position.set(Math.cos(a) * 0.9, Math.sin(t * 6 + a) * 0.1, Math.sin(a) * 0.9);
      });
      const glow = mood === "rage" ? "#ff8a7a" : "#7fe6ff";
      eyes.forEach((e) => (e.material as THREE.MeshBasicMaterial).color.set(glow));
      // hit flash and the final shatter
      body.visible = shatter < 0.5 && (hurt <= 0 || Math.sin(t * 50) > 0);
      const sc = 1 + shatter * 0.4;
      root.scale.set(sc, 1 - shatter * 0.6, sc);
    },
  };
}

// ------------------------------------------------------------------ arena pieces

export interface PortcullisView {
  root: THREE.Group;
  setOpen(k: number): void;
}

export function buildPortcullis(width: number, height: number): PortcullisView {
  const root = new THREE.Group();
  const grid = new THREE.Group();
  const iron = mat("#3b3732");
  for (let x = -width / 2 + 0.2; x <= width / 2 - 0.2; x += 0.45) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, height, 0.1), iron);
    bar.position.set(x, height / 2, 0);
    grid.add(bar);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 4), iron);
    spike.rotation.x = Math.PI;
    spike.position.set(x, -0.1, 0);
    grid.add(spike);
  }
  for (let y = 0.7; y < height; y += 0.8) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.1, 0.1), iron);
    rail.position.set(0, y, 0);
    grid.add(rail);
  }
  root.add(grid);
  root.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : 0));
  return {
    root,
    setOpen(k) {
      grid.position.y = k * (height - 0.3);
    },
  };
}

export interface PylonView {
  root: THREE.Group;
  /** frozen: feeding the shield; progress of Luca's hack */
  set(frozen: boolean, t: number): void;
}

/** A standing stone with a hacked-in control panel, glowing while it feeds the shield. */
export function buildPylon(): PylonView {
  const root = new THREE.Group();
  const stone = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.2, 0.8), mat("#77736b"));
  stone.position.y = 1.6;
  stone.rotation.z = 0.04;
  root.add(stone);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 0.9), mat("#6a665e"));
  cap.position.y = 3.25;
  root.add(cap);
  const rune = new THREE.Mesh(new THREE.CircleGeometry(0.28, 6), new THREE.MeshBasicMaterial({ color: "#7fe6ff" }));
  rune.position.set(0, 2.1, 0.41);
  root.add(rune);
  const ice = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.6, 1.1), ICE);
  ice.position.y = 1.8;
  root.add(ice);
  // the beam from the stone to the boss is drawn by the fight (it moves with him)
  root.traverse((o) => ((o as THREE.Mesh).isMesh && o !== rune ? (o.castShadow = true) : 0));
  return {
    root,
    set(frozen, t) {
      ice.visible = frozen;
      (rune.material as THREE.MeshBasicMaterial).color.set(frozen ? (Math.sin(t * 5) > 0 ? "#7fe6ff" : "#3fa8d0") : "#3a3a3a");
    },
  };
}

/** A ring of frost spreading on the ground: jump it. */
export function buildFrostRing(): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.18, 6, 48),
    new THREE.MeshToonMaterial({ color: "#bfe6ff", emissive: "#5aa8e0", emissiveIntensity: 0.6, transparent: true, opacity: 0.9 }),
  );
  m.rotation.x = Math.PI / 2;
  return m;
}

export function buildShard(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 6), ICE);
  m.castShadow = true;
  return m;
}

/** The beam that feeds the shield from a standing stone. */
export function buildBeam(): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 1, 6, 1, true),
    new THREE.MeshBasicMaterial({ color: "#7fe6ff", transparent: true, opacity: 0.6, depthWrite: false }),
  );
  return m;
}
