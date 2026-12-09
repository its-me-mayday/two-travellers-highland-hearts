// Everyone else in Edinburgh: Hamish the Highland cow, the sheep, the midge
// swarms, and the people the Cailleach froze in place.

import * as THREE from "three";
import { toon } from "./driver";

/** Icy look for anything frozen by the Cailleach. */
export const ICE = new THREE.MeshToonMaterial({ color: "#a9d4ee", transparent: true, opacity: 0.92, emissive: "#3b6f99", emissiveIntensity: 0.25 });

/**
 * Swap every mesh material for ICE (and back). Remembers the originals.
 * amount: 1 frozen, 0 thawed.
 */
export function setFrozen(root: THREE.Object3D, frozen: boolean) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.noFreeze) return;
    if (frozen) {
      m.userData.warm ??= m.material;
      m.material = ICE;
    } else if (m.userData.warm) {
      m.material = m.userData.warm;
    }
  });
}

// ------------------------------------------------------------------ Hamish

export interface CowView {
  root: THREE.Group;
  animate(t: number, talking: boolean): void;
}

export function buildHamish(): CowView {
  const root = new THREE.Group();
  const fur = toon("#b8652e");
  const furDark = toon("#9a5225");
  const horn = toon("#efe3c6");
  const dark = toon("#2a1d16");

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.1, 6, 12), fur);
  body.rotation.z = Math.PI / 2;
  body.position.y = 1.05;
  root.add(body);
  // shaggy coat: tufts along the back and sides
  for (let i = 0; i < 14; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 5), i % 2 ? fur : furDark);
    const a = (i / 14) * Math.PI * 2;
    t.position.set(-0.7 + (i % 7) * 0.24, 1.05 + Math.sin(a) * 0.55, Math.cos(a) * 0.55);
    t.rotation.set(Math.cos(a) * 1.2, 0, -Math.sin(a) * 0.4 + Math.PI);
    root.add(t);
  }
  const legs: THREE.Group[] = [];
  for (const [x, z] of [
    [0.55, 0.32],
    [0.55, -0.32],
    [-0.55, 0.32],
    [-0.55, -0.32],
  ]) {
    const g = new THREE.Group();
    g.position.set(x, 0.75, z);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.72, 8), furDark);
    leg.position.y = -0.38;
    g.add(leg);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.1, 8), dark);
    hoof.position.y = -0.72;
    g.add(hoof);
    root.add(g);
    legs.push(g);
  }
  const tail = new THREE.Group();
  tail.position.set(-1.15, 1.25, 0);
  const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.7, 6), furDark);
  tailMesh.position.y = -0.35;
  tail.add(tailMesh);
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 6), furDark);
  tuft.position.y = -0.75;
  tuft.rotation.x = Math.PI;
  tail.add(tuft);
  root.add(tail);

  const head = new THREE.Group();
  head.position.set(1.1, 1.35, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.55), fur);
  skull.geometry.translate(0.15, 0, 0);
  head.add(skull);
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.46), toon("#d08a6a"));
  muzzle.position.set(0.52, -0.1, 0);
  head.add(muzzle);
  for (const z of [-0.1, 0.1]) {
    const nos = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), dark);
    nos.position.set(0.68, -0.08, z);
    head.add(nos);
  }
  // the famous fringe hiding the eyes
  for (let i = 0; i < 7; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 5), i % 2 ? fur : furDark);
    f.position.set(0.42, 0.12, -0.26 + i * 0.087);
    f.rotation.z = Math.PI - 0.35;
    head.add(f);
  }
  for (const side of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.06, 6, 12, Math.PI * 0.75), horn);
    h.position.set(0.15, 0.2, side * 0.28);
    h.rotation.set(Math.PI / 2, 0, side > 0 ? -0.2 : Math.PI + 0.2);
    h.scale.set(1, side, 1);
    head.add(h);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), furDark);
    ear.scale.set(0.6, 0.4, 1.2);
    ear.position.set(0.1, 0.05, side * 0.36);
    head.add(ear);
  }
  // a tartan bonnet, because Hamish
  const bonnet = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.1, 14), toon("#244a7a"));
  bonnet.position.set(0.1, 0.3, 0);
  bonnet.rotation.z = -0.25;
  head.add(bonnet);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), toon("#c8553d"));
  pom.position.set(0.12, 0.38, 0);
  head.add(pom);
  root.add(head);

  root.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : 0));

  return {
    root,
    animate(t, talking) {
      head.rotation.z = Math.sin(t * (talking ? 9 : 1.2)) * (talking ? 0.12 : 0.04);
      head.rotation.y = Math.sin(t * 0.4) * 0.25;
      muzzle.position.y = -0.1 + (talking ? Math.abs(Math.sin(t * 12)) * 0.04 : Math.sin(t * 3) * 0.01); // chewing
      tail.rotation.x = Math.sin(t * 2.3) * 0.5;
      body.scale.y = 1 + Math.sin(t * 1.6) * 0.015;
      legs.forEach((l, i) => (l.rotation.z = talking ? Math.sin(t * 6 + i) * 0.05 : 0));
    },
  };
}

// ------------------------------------------------------------------ sheep

export interface SheepView {
  root: THREE.Group;
  animate(dt: number, speed: number, mood: "frozen" | "charge" | "calm", t: number): void;
}

export function buildSheep(): SheepView {
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const wool = toon("#f3efe6");
  const black = toon("#24212a");
  const fluff = new THREE.Group();
  fluff.position.y = 0.75;
  const geo = new THREE.IcosahedronGeometry(0.28, 1);
  for (const [x, y, z] of [
    [0, 0, 0],
    [0.3, 0.05, 0.15],
    [0.3, 0.05, -0.15],
    [-0.3, 0.05, 0.15],
    [-0.3, 0.05, -0.15],
    [0, 0.2, 0.18],
    [0, 0.2, -0.18],
    [0.15, 0.25, 0],
    [-0.2, 0.22, 0],
  ]) {
    const p = new THREE.Mesh(geo, wool);
    p.position.set(x, y, z);
    fluff.add(p);
  }
  model.add(fluff);
  const head = new THREE.Group();
  head.position.set(0.5, 0.95, 0);
  const face = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.18, 4, 8), black);
  face.rotation.z = Math.PI / 2 - 0.3;
  head.add(face);
  const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), wool);
  cap.position.set(-0.05, 0.13, 0);
  head.add(cap);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), black);
    ear.scale.set(0.5, 0.4, 1.3);
    ear.position.set(-0.04, 0.05, side * 0.18);
    head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), toon("#ffffff"));
    eye.position.set(0.12, 0.04, side * 0.08);
    eye.userData.noFreeze = true;
    head.add(eye);
  }
  // angry brows, shown while frozen/charging
  const brows = new THREE.Group();
  for (const side of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.08), toon("#ffffff"));
    b.position.set(0.15, 0.1, side * 0.08);
    b.rotation.x = side * 0.5;
    b.userData.noFreeze = true;
    brows.add(b);
  }
  head.add(brows);
  model.add(head);
  const legs: THREE.Mesh[] = [];
  for (const [x, z] of [
    [0.25, 0.14],
    [0.25, -0.14],
    [-0.25, 0.14],
    [-0.25, -0.14],
  ]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.5, 6), black);
    l.geometry.translate(0, -0.25, 0);
    l.position.set(x, 0.55, z);
    model.add(l);
    legs.push(l);
  }
  root.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : 0));

  let phase = 0;
  let wasFrozen = false;
  let hop = 0;
  return {
    root,
    animate(dt, speed, mood, t) {
      const frozen = mood !== "calm";
      if (frozen !== wasFrozen) {
        setFrozen(model, frozen);
        wasFrozen = frozen;
        if (!frozen) hop = 1;
      }
      phase += dt * (6 + speed * 14);
      legs.forEach((l, i) => (l.rotation.z = Math.sin(phase + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.6 * Math.min(1, speed)));
      brows.visible = frozen;
      head.rotation.z = mood === "charge" ? -0.45 : Math.sin(t * 1.3) * 0.08;
      hop = Math.max(0, hop - dt * 1.5);
      model.position.y = Math.abs(Math.sin(hop * Math.PI * 3)) * 0.4 * hop + Math.abs(Math.sin(phase)) * 0.04 * Math.min(1, speed);
      fluff.scale.setScalar(1 + Math.sin(t * 2.2) * 0.02);
    },
  };
}

// ------------------------------------------------------------------ midges

export interface SwarmView {
  root: THREE.Group;
  /** n: how many midges are left (0..1 of the full swarm) */
  animate(t: number, strength: number, angry: boolean): void;
}

export function buildSwarm(): SwarmView {
  const root = new THREE.Group();
  const N = 60;
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 4, 3), new THREE.MeshBasicMaterial({ color: "#1d1b22" }), N);
  root.add(mesh);
  const seeds = Array.from({ length: N }, () => [Math.random() * 10, Math.random() * 10, Math.random() * 10, 0.4 + Math.random() * 0.8]);
  // a grumpy little face in the middle of the cloud
  const face = new THREE.Group();
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    eye.position.set(0, 0, side * 0.1);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), new THREE.MeshBasicMaterial({ color: "#c8303a" }));
    pupil.position.set(0.05, 0, side * 0.1);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.14), new THREE.MeshBasicMaterial({ color: "#1d1b22" }));
    brow.position.set(0.03, 0.09, side * 0.1);
    brow.rotation.x = side * 0.5;
    face.add(eye, pupil, brow);
  }
  root.add(face);
  const m = new THREE.Matrix4();
  return {
    root,
    animate(t, strength, angry) {
      const n = Math.round(N * strength);
      mesh.count = n;
      const r = 0.5 + 0.35 * strength;
      for (let i = 0; i < n; i++) {
        const [a, b, c, s] = seeds[i];
        m.makeTranslation(
          Math.sin(t * 3.1 * s + a) * r + Math.sin(t * 7 + b) * 0.08,
          Math.sin(t * 2.3 * s + b) * r * 0.7,
          Math.cos(t * 2.7 * s + c) * r,
        );
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      face.visible = strength > 0.05;
      face.scale.setScalar(angry ? 1.2 : 1);
      face.position.y = Math.sin(t * 4) * 0.05;
    },
  };
}
