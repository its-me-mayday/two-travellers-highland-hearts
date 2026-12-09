// Meshes for the level: blocks, decor, sky, light. Toon shading to match the chibis.

import * as THREE from "three";
import { toon } from "./driver";
import type { Block, Decor, Level, Material } from "../sim/level";

const COLORS: Record<Material, string> = {
  grass: "#7fae5a",
  rock: "#8f8b99",
  stone: "#b9b2a4",
  wood: "#9a6b43",
  path: "#d2c29c",
};

export const SKY = "#bcd3df";
const FOG = "#c9d6dc";

function blockMesh(b: Block): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.s[0], b.s[1], b.s[2]), toon(COLORS[b.m]));
  mesh.position.set(...b.p);
  if (b.r) mesh.rotation.set(b.r[0], b.r[1], b.r[2]);
  mesh.castShadow = b.m !== "grass" && b.m !== "path";
  mesh.receiveShadow = true;
  // grassy top on rocks and terraces reads better from far away
  if (b.m === "grass" && b.s[1] > 1 && b.s[0] < 100) {
    // a lighter band at the top, inside the collider so it never hides anyone
    const lip = new THREE.Mesh(new THREE.BoxGeometry(b.s[0] + 0.01, 0.14, b.s[2] + 0.01), toon("#8fbe66"));
    lip.position.y = b.s[1] / 2 - 0.065;
    lip.receiveShadow = true;
    mesh.add(lip);
  }
  return mesh;
}

function tree(x: number, z: number, h: number): THREE.Group {
  // Scots pine: tall bare trunk, dark crown on top
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, h * 0.62, 8), toon("#8a5a3c"));
  trunk.position.y = h * 0.31;
  g.add(trunk);
  const crownMat = toon("#3f6b45");
  for (const [y, r, s] of [
    [0.62, 1.0, 1],
    [0.78, 0.8, 0.85],
    [0.92, 0.55, 0.7],
  ] as const) {
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(r * h * 0.26, 0), crownMat);
    c.position.y = h * y;
    c.scale.set(1.2 * s, 0.7, 1.2 * s);
    g.add(c);
  }
  g.position.set(x, 0, z);
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o.castShadow = true), (o.receiveShadow = true)) : 0));
  return g;
}

function heather(x: number, z: number, r: number, rand: () => number): THREE.Group {
  const g = new THREE.Group();
  const mats = [toon("#9b5fa8"), toon("#b77cc4"), toon("#7f4a8f")];
  const n = Math.round(r * 9);
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * r;
    const s = 0.18 + rand() * 0.22;
    const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), mats[i % mats.length]);
    tuft.position.set(Math.cos(a) * d, s * 0.6, Math.sin(a) * d);
    tuft.scale.y = 0.8;
    g.add(tuft);
  }
  g.position.set(x, 0, z);
  return g;
}

function loch(x: number, z: number, w: number, d: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 40),
    new THREE.MeshToonMaterial({ color: "#5d8fa8", transparent: true, opacity: 0.9 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.scale.set(w, d, 1);
  m.position.set(x, 0.02, z);
  m.receiveShadow = true;
  return m;
}

function hill(x: number, z: number, r: number, h: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1), toon("#7a8f6a"));
  m.position.set(x, h / 2 - 0.5, z);
  m.scale.z = 0.7;
  return m;
}

/** Deterministic random, so the meadow looks the same every time. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function grassTufts(rand: () => number, blocks: Block[]): THREE.InstancedMesh {
  const geo = new THREE.ConeGeometry(0.06, 0.32, 4);
  geo.translate(0, 0.16, 0);
  const n = 900;
  const mesh = new THREE.InstancedMesh(geo, toon("#6c9a4b"), n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const solid = blocks.filter((b) => b.m !== "grass" || b.s[0] < 100);
  let i = 0;
  while (i < n) {
    const x = (rand() - 0.5) * 60;
    const z = (rand() - 0.5) * 60 - 5;
    // keep tufts off the path and out of anything solid
    const inside = solid.some(
      (b) => Math.abs(x - b.p[0]) < b.s[0] / 2 + 0.3 && Math.abs(z - b.p[2]) < b.s[2] / 2 + 0.3,
    );
    if (inside) continue;
    q.setFromAxisAngle(new THREE.Vector3(rand() - 0.5, 0, rand() - 0.5).normalize(), rand() * 0.3);
    const s = 0.7 + rand() * 0.8;
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s));
    mesh.setMatrixAt(i++, m);
  }
  mesh.receiveShadow = true;
  return mesh;
}

function decorMesh(d: Decor, rand: () => number): THREE.Object3D {
  switch (d.k) {
    case "tree":
      return tree(d.p[0], d.p[1], d.h);
    case "heather":
      return heather(d.p[0], d.p[1], d.r, rand);
    case "loch":
      return loch(d.p[0], d.p[1], d.s[0], d.s[1]);
    case "hill":
      return hill(d.p[0], d.p[1], d.r, d.h);
  }
}

export interface WorldView {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  /** keep the shadow camera around whoever needs it */
  followSun(center: THREE.Vector3): void;
}

export function buildWorld(level: Level): WorldView {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(FOG, 35, 140);

  scene.add(new THREE.HemisphereLight("#e8f0ff", "#6d7f58", 1.3));
  const sun = new THREE.DirectionalLight("#fff2dc", 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -30;
  sc.right = sc.top = 30;
  sc.near = 1;
  sc.far = 120;
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);
  const sunOffset = new THREE.Vector3(18, 34, 14);

  const rand = seeded(7);
  for (const b of level.blocks) scene.add(blockMesh(b));
  for (const d of level.decor) scene.add(decorMesh(d, rand));
  scene.add(grassTufts(rand, level.blocks));

  return {
    scene,
    sun,
    followSun(center) {
      sun.position.copy(center).add(sunOffset);
      sun.target.position.copy(center);
    },
  };
}
