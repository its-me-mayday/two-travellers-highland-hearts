// The chapter's moving pieces: the frozen gate, the hack boxes, the livestock
// scale and the drawbridge.

import * as THREE from "three";
import { mat } from "./materials";
import { ICE } from "./creatures";

// ------------------------------------------------------------------ gate

export interface GateView {
  root: THREE.Group;
  /** 0 closed and frozen, 1 wide open */
  setOpen(k: number): void;
}

export function buildGate(width: number): GateView {
  const root = new THREE.Group();
  const iron = mat("#22252a");
  const gold = mat("#c9a24a");
  const halves: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.x = side * (width / 2);
    const leaf = new THREE.Group();
    const w = width / 2;
    for (let i = 0; i <= 10; i++) {
      const x = -side * (i / 10) * w;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.2, 6), iron);
      bar.position.set(x, 1.6, 0);
      leaf.add(bar);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.25, 6), gold);
      spike.position.set(x, 3.3, 0);
      leaf.add(spike);
    }
    for (const y of [0.3, 1.6, 2.9]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.06), iron);
      rail.position.set(-side * w / 2, y, 0);
      leaf.add(rail);
    }
    // icicles and frost along the top rail
    for (let i = 0; i < 9; i++) {
      const ic = new THREE.Mesh(new THREE.ConeGeometry(0.05 + Math.random() * 0.04, 0.3 + Math.random() * 0.4, 5), ICE);
      ic.rotation.x = Math.PI;
      ic.position.set(-side * (0.3 + i * (w - 0.5) / 8), 2.7, 0.04);
      ic.name = "frost";
      leaf.add(ic);
    }
    const crust = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, 0.35, 0.16), ICE);
    crust.position.set(-side * w / 2, 2.95, 0);
    crust.name = "frost";
    leaf.add(crust);
    hinge.add(leaf);
    root.add(hinge);
    halves.push(hinge);
    // stone pier
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.8, 0.7), mat("#8d8474"));
    pier.position.set(side * (width / 2 + 0.35), 1.9, 0);
    root.add(pier);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.6, 4), mat("#7a7264"));
    cap.position.set(side * (width / 2 + 0.35), 4.1, 0);
    cap.rotation.y = Math.PI / 4;
    root.add(cap);
  }
  // the Cailleach's snowflake seal in the middle
  const seal = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.05), ICE);
    arm.rotation.z = (i * Math.PI) / 3;
    seal.add(arm);
  }
  seal.add(new THREE.Mesh(new THREE.CircleGeometry(0.25, 6), ICE));
  seal.position.set(0, 1.9, 0.12);
  seal.name = "frost";
  root.add(seal);
  root.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : 0));

  return {
    root,
    setOpen(k) {
      const frostOn = k <= 0;
      root.traverse((o) => {
        if (o.name === "frost") o.visible = frostOn;
      });
      halves[0].rotation.y = -k * 1.6;
      halves[1].rotation.y = k * 1.6;
    },
  };
}

// ------------------------------------------------------------------ hack box

export interface BoxView {
  root: THREE.Group;
  /** progress 0..1, done, locked under ice, blink time */
  set(progress: number, done: boolean, locked: boolean, t: number): void;
}

export function buildHackBox(): BoxView {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.25, 0.8), mat("#5d6a6f"));
  body.position.y = 0.62;
  root.add(body);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.88), mat("#4a5458"));
  lid.position.y = 1.28;
  root.add(lid);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.32), new THREE.MeshBasicMaterial({ color: "#16302a" }));
  screen.position.set(-0.26, 0.92, 0);
  screen.rotation.y = -Math.PI / 2;
  root.add(screen);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: "#ff4a4a" }));
  led.position.set(-0.26, 1.15, 0.28);
  root.add(led);
  // a ring that fills up while Luca hacks
  const ringBg = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 40), new THREE.MeshBasicMaterial({ color: "#16212a", transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthTest: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 40, 1, 0, 0.001), new THREE.MeshBasicMaterial({ color: "#3f8cff", side: THREE.DoubleSide, depthTest: false }));
  const ringGroup = new THREE.Group();
  ringGroup.add(ringBg, ring);
  ringGroup.position.y = 2.1;
  ringGroup.renderOrder = 10;
  ring.renderOrder = 11;
  root.add(ringGroup);
  const ice = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 1.2), ICE);
  ice.position.y = 0.8;
  root.add(ice);
  root.traverse((o) => ((o as THREE.Mesh).isMesh && o !== ringBg && o !== ring ? (o.castShadow = true) : 0));

  let shown = -1;
  return {
    root,
    set(progress, done, locked, t) {
      ice.visible = locked;
      ringGroup.visible = false; // the HUD draws the progress ring over the box
      if (Math.abs(progress - shown) > 0.01) {
        ring.geometry.dispose();
        ring.geometry = new THREE.RingGeometry(0.32, 0.42, 40, 1, Math.PI / 2, -Math.max(0.001, progress) * Math.PI * 2);
        shown = progress;
      }
      const color = done ? "#3fd47a" : locked ? "#7fc6ff" : Math.sin(t * 6) > 0 ? "#ff4a4a" : "#5a1f1f";
      (led.material as THREE.MeshBasicMaterial).color.set(color);
      (screen.material as THREE.MeshBasicMaterial).color.set(done ? "#1e6a3a" : progress > 0 ? (Math.sin(t * 20) > 0 ? "#2a6a5a" : "#16302a") : "#16302a");
    },
  };
}

// ------------------------------------------------------------------ livestock scale

export interface ScaleView {
  root: THREE.Group;
  /** n sheep on it, need for the lock */
  set(n: number, need: number, t: number): void;
}

export function buildScale(radius: number, label: THREE.Texture): ScaleView {
  const root = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius + 0.1, 0.16, 28), mat("#7a5a3a"));
  deck.position.y = 0.08;
  deck.receiveShadow = true;
  root.add(deck);
  for (let i = 0; i < 8; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(radius * 2 * 0.95, 0.02, 0.06), mat("#5e4329"));
    plank.position.set(0, 0.17, -radius + (i + 0.5) * (radius * 2) / 8);
    plank.scale.x = Math.sqrt(Math.max(0.05, 1 - ((-radius + (i + 0.5) * (radius * 2) / 8) / radius) ** 2));
    root.add(plank);
  }
  // the dial on a post
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.2, 0.2), mat("#3a3530"));
  post.position.set(0, 1.1, -radius - 0.4);
  root.add(post);
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.55, 28), mat("#f4ecd8"));
  dial.position.set(0, 2.1, -radius - 0.28);
  root.add(dial);
  const marks = new THREE.Group();
  for (let i = 0; i <= 3; i++) {
    const a = Math.PI * 0.75 - (i / 3) * Math.PI * 1.5;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.01), mat(i === 3 ? "#c8303a" : "#2a2622"));
    m.position.set(Math.cos(a) * 0.43, Math.sin(a) * 0.43, 0.01);
    m.rotation.z = a - Math.PI / 2;
    marks.add(m);
  }
  marks.position.copy(dial.position);
  root.add(marks);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.02), mat("#c8303a"));
  needle.geometry.translate(0, 0.2, 0);
  const needleGroup = new THREE.Group();
  needleGroup.add(needle);
  needleGroup.position.copy(dial.position).add(new THREE.Vector3(0, 0, 0.03));
  root.add(needleGroup);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.56), new THREE.MeshToonMaterial({ map: label }));
  sign.position.set(0, 2.95, -radius - 0.28);
  root.add(sign);
  root.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : 0));
  let shown = 0;
  return {
    root,
    set(n, need, t) {
      shown += (Math.min(n, need) - shown) * 0.08;
      const wobble = n >= need ? Math.sin(t * 20) * 0.03 : 0;
      // same angles as the marks: 0 at upper left, `need` at lower right
      needleGroup.rotation.z = Math.PI * 0.75 - (shown / need) * Math.PI * 1.5 - Math.PI / 2 + wobble;
      deck.position.y = 0.08 - Math.min(n, need) * 0.02;
    },
  };
}

// ------------------------------------------------------------------ drawbridge

export interface BridgeView {
  root: THREE.Group;
  /** 0 raised, 1 down */
  setDown(k: number): void;
}

/** Hinged at the castle end (local z = 0); the deck runs towards +z (the esplanade). */
export function buildBridge(width: number, length: number): BridgeView {
  const root = new THREE.Group();
  const deck = new THREE.Group();
  const wood = mat("#7d5634");
  const wood2 = mat("#6a4829");
  for (let i = 0; i < Math.round(length / 0.5); i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, 0.46), i % 2 ? wood : wood2);
    p.position.set(0, -0.08, 0.25 + i * 0.5);
    p.castShadow = p.receiveShadow = true;
    deck.add(p);
  }
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, length), mat("#4a3420"));
    beam.position.set(side * (width / 2 - 0.1), -0.22, length / 2);
    deck.add(beam);
  }
  root.add(deck);
  // chains from the deck tip up to the gatehouse
  const chains: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), mat("#2a2a2e"));
    c.userData.side = side;
    root.add(c);
    chains.push(c);
  }
  const top = new THREE.Vector3();
  const tip = new THREE.Vector3();
  return {
    root,
    setDown(k) {
      deck.rotation.x = -(1 - k) * (Math.PI / 2 - 0.05);
      for (const c of chains) {
        const side = c.userData.side as number;
        top.set(side * (width / 2 - 0.1), 7, -0.4);
        tip.set(side * (width / 2 - 0.1), 0, length - 0.3).applyEuler(deck.rotation);
        c.position.copy(top).add(tip).multiplyScalar(0.5);
        c.scale.y = top.distanceTo(tip);
        c.lookAt(tip.clone().add(root.position));
        c.rotateX(Math.PI / 2);
      }
    },
  };
}

// ------------------------------------------------------------------ easter eggs

function postcardTexture(title: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 170;
  const g = c.getContext("2d")!;
  // sky, hills and a loch, like every Scottish postcard ever
  const sky = g.createLinearGradient(0, 0, 0, 170);
  sky.addColorStop(0, "#7fa8c9");
  sky.addColorStop(1, "#efe3cf");
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 170);
  g.fillStyle = "#6f8f5a";
  g.beginPath();
  g.moveTo(0, 120);
  g.lineTo(70, 70);
  g.lineTo(130, 110);
  g.lineTo(190, 60);
  g.lineTo(256, 105);
  g.lineTo(256, 170);
  g.lineTo(0, 170);
  g.fill();
  g.fillStyle = "#5d8fa8";
  g.fillRect(0, 135, 256, 35);
  g.strokeStyle = "#ffffff";
  g.lineWidth = 10;
  g.strokeRect(5, 5, 246, 160);
  // stamp with a heart
  g.fillStyle = "#f4ecd8";
  g.fillRect(196, 14, 44, 52);
  g.fillStyle = "#e0567f";
  g.font = "36px serif";
  g.fillText("♥", 203, 54);
  g.fillStyle = "#16212a";
  g.font = "italic bold 22px Georgia, serif";
  g.fillText(title.length > 18 ? title.slice(0, 17) + "…" : title, 16, 34, 175);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface PostcardView {
  root: THREE.Group;
  animate(t: number): void;
}

/** A postcard floating and turning, waiting to be picked up. */
export function buildPostcard(title: string): PostcardView {
  const root = new THREE.Group();
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.4), new THREE.MeshBasicMaterial({ map: postcardTexture(title), side: THREE.DoubleSide }));
  root.add(card);
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.42, 32), new THREE.MeshBasicMaterial({ color: "#ffe28a", transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -0.85;
  root.add(glow);
  return {
    root,
    animate(t) {
      card.rotation.y = t * 1.6;
      card.position.y = Math.sin(t * 2.2) * 0.08;
      glow.scale.setScalar(1 + Math.sin(t * 3) * 0.12);
    },
  };
}

function plateTexture(text: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 56;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f2c230"; // UK rear plates are yellow
  g.fillRect(0, 0, 256, 56);
  g.strokeStyle = "#1a1a1a";
  g.lineWidth = 4;
  g.strokeRect(2, 2, 252, 52);
  g.fillStyle = "#1a1a1a";
  g.font = "bold 30px Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 128, 30, 236);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The road-trip hire car: a little hatchback, rear plate "NON IMPAZZIRE". */
export function buildHireCar(): THREE.Group {
  const root = new THREE.Group();
  const paint = mat("#d9dde2");
  const dark = mat("#26282c");
  const glass = mat("#4a6074");
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.75, 1.7), paint);
  body.position.y = 0.65;
  root.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.65, 1.55), paint);
  cabin.position.set(-0.35, 1.32, 0);
  root.add(cabin);
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.5), glass);
    w.position.set(-0.35, 1.35, side * 0.78);
    if (side < 0) w.rotation.y = Math.PI;
    root.add(w);
  }
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.55), glass);
  ws.position.set(0.81, 1.33, 0);
  ws.rotation.y = Math.PI / 2;
  ws.rotation.x = 0;
  root.add(ws);
  const rear = ws.clone();
  rear.position.x = -1.51;
  rear.rotation.y = -Math.PI / 2;
  root.add(rear);
  for (const [x, z] of [
    [1.2, 0.8],
    [1.2, -0.8],
    [-1.2, 0.8],
    [-1.2, -0.8],
  ]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 16), dark);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, 0.34, z);
    root.add(wheel);
  }
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.3), new THREE.MeshBasicMaterial({ color: "#fff2c4" }));
    lamp.position.set(1.91, 0.8, side * 0.6);
    root.add(lamp);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.26), new THREE.MeshBasicMaterial({ color: "#c8303a" }));
    tail.position.set(-1.91, 0.85, side * 0.62);
    root.add(tail);
  }
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.2), new THREE.MeshBasicMaterial({ map: plateTexture("NON IMPAZZIRE") }));
  plate.position.set(-1.92, 0.6, 0);
  plate.rotation.y = -Math.PI / 2;
  root.add(plate);
  // a heart on the boot, and the suitcases on the roof
  const heart = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), mat("#e0567f"));
  heart.position.set(-1.92, 1.0, -0.5);
  heart.rotation.y = -Math.PI / 2;
  root.add(heart);
  for (const [x, c] of [
    [-0.7, "#b8462e"],
    [0.0, "#3f6b45"],
  ] as const) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 0.9), mat(c));
    bag.position.set(x, 1.83, 0);
    root.add(bag);
  }
  root.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o.castShadow = true), (o.receiveShadow = true)) : 0));
  return root;
}
