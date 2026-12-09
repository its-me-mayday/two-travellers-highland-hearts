// Edinburgh, built from the chapter layout: Holyrood park, the Royal Mile with
// its tenements and shops, St Giles, the Castle Esplanade and the Castle on its
// rock, Arthur's Seat behind. Static parts are batched; moving parts (flags,
// bunting, smoke, water, grass) animate through the shared wind clock.

import * as THREE from "three";
import { Batcher, UNIT_BOX } from "./batch";
import {
  ashlarTexture,
  cobblesTexture,
  flagstonesTexture,
  gravelTexture,
  mat,
  seeded,
  signTexture,
  texMat,
  wind,
  windy,
} from "./materials";
import {
  ESPLANADE,
  GATEHOUSE,
  MOAT,
  PARK,
  PLAZA,
  STREET,
  HEART_MOSAIC,
  PROPS,
  buildings,
  lamps,
  type Building,
} from "../sim/edinburgh";

const F = STREET.facade;

export interface CityView {
  group: THREE.Group;
  /** chimneys that smoke: the fx system puffs from here */
  smokers: THREE.Vector3[];
  update(t: number): void;
}

// ------------------------------------------------------------------ helpers

function prism(width: number, height: number, length: number): THREE.BufferGeometry {
  // triangular roof: base `width` along x, ridge along z
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(0, height);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false });
  g.translate(0, 0, -length / 2);
  return g;
}

function flagGeometry(w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, 12, 6);
  g.translate(w / 2, 0, 0); // x from 0 (the pole) to w: the wind shader needs that
  return g;
}

function saltireTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 120;
  c.height = 80;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1f5aa6";
  g.fillRect(0, 0, 120, 80);
  g.strokeStyle = "#ffffff";
  g.lineWidth = 14;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(120, 80);
  g.moveTo(120, 0);
  g.lineTo(0, 80);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const SALTIRE = () => {
  const m = new THREE.MeshToonMaterial({ map: saltireTexture(), side: THREE.DoubleSide });
  return windy(m, "cloth", 0.12);
};

// ------------------------------------------------------------------ ground

function ground(b: Batcher, group: THREE.Group) {
  const cob = texMat(cobblesTexture([5, 60]));
  const road = new THREE.Mesh(new THREE.PlaneGeometry(STREET.half * 2, STREET.start - STREET.end), cob);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.001, (STREET.start + STREET.end) / 2);
  road.receiveShadow = true;
  group.add(road);

  const flags = texMat(flagstonesTexture([1.2, 40]));
  for (const side of [-1, 1]) {
    const pave = new THREE.Mesh(new THREE.PlaneGeometry(F - STREET.half, STREET.start - STREET.end), flags);
    pave.rotation.x = -Math.PI / 2;
    pave.position.set(side * (STREET.half + F) / 2, 0.12, (STREET.start + STREET.end) / 2);
    pave.receiveShadow = true;
    group.add(pave);
    // kerb
    b.box(mat("#9a9389"), side * STREET.half - 0.12, side * STREET.half + 0.12, 0, 0.12, STREET.end, STREET.start);
    b.box(mat("#8b8478"), side * (STREET.half + 0.12), side * F, 0, 0.115, STREET.end, STREET.start);
  }

  // Parliament Square
  const sq = new THREE.Mesh(new THREE.PlaneGeometry(-F - PLAZA.x, PLAZA.z0 - PLAZA.z1), texMat(flagstonesTexture([3, 4])));
  sq.rotation.x = -Math.PI / 2;
  sq.position.set((PLAZA.x - F) / 2, 0.13, (PLAZA.z0 + PLAZA.z1) / 2);
  sq.receiveShadow = true;
  group.add(sq);

  // the Heart of Midlothian, set in the cobbles of the square
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.9);
  heart.bezierCurveTo(-1.2, 0.0, -1.0, 0.85, -0.5, 0.85);
  heart.bezierCurveTo(-0.2, 0.85, 0, 0.6, 0, 0.45);
  heart.bezierCurveTo(0, 0.6, 0.2, 0.85, 0.5, 0.85);
  heart.bezierCurveTo(1.0, 0.85, 1.2, 0.0, 0, -0.9);
  const rim = new THREE.Mesh(new THREE.ShapeGeometry(heart, 16), mat("#e2d6bd"));
  rim.rotation.x = -Math.PI / 2;
  rim.scale.setScalar(1.15);
  rim.position.set(HEART_MOSAIC.x, 0.134, HEART_MOSAIC.z);
  rim.receiveShadow = true;
  group.add(rim);
  const inlay = new THREE.Mesh(new THREE.ShapeGeometry(heart, 16), texMat(cobblesTexture([0.6, 0.6]), "#b48a7a"));
  inlay.rotation.x = -Math.PI / 2;
  inlay.position.set(HEART_MOSAIC.x, 0.137, HEART_MOSAIC.z);
  inlay.receiveShadow = true;
  group.add(inlay);

  // esplanade gravel and the castle approach
  const grav = new THREE.Mesh(new THREE.PlaneGeometry(ESPLANADE.half * 2, ESPLANADE.z0 - ESPLANADE.z1), texMat(gravelTexture([6, 5])));
  grav.rotation.x = -Math.PI / 2;
  grav.position.set(0, 0.004, (ESPLANADE.z0 + ESPLANADE.z1) / 2);
  grav.receiveShadow = true;
  group.add(grav);
  b.box(mat("#b9ab8b"), -ESPLANADE.half, ESPLANADE.half, -0.4, 0, ESPLANADE.z1, ESPLANADE.z0);
  const gh = new THREE.Mesh(new THREE.PlaneGeometry(GATEHOUSE.half * 2, GATEHOUSE.z0 - GATEHOUSE.z1), texMat(cobblesTexture([1.5, 1.5])));
  gh.rotation.x = -Math.PI / 2;
  gh.position.set(0, 0.002, (GATEHOUSE.z0 + GATEHOUSE.z1) / 2);
  gh.receiveShadow = true;
  group.add(gh);
  b.box(mat("#6f675a"), -GATEHOUSE.half, GATEHOUSE.half, -0.6, 0, GATEHOUSE.z1, GATEHOUSE.z0);

  // park lawn
  b.box(mat("#7fae5a"), -PARK.half, PARK.half, -0.5, 0, PARK.z1, PARK.z0);
  // gravel path from the palace to the street
  b.box(mat("#d6c8a4"), -2.2, 2.2, 0, 0.03, PARK.z1, PARK.z0 - 2);
}

// ------------------------------------------------------------------ buildings

function building(b: Batcher, group: THREE.Group, bd: Building, r: () => number, lit: THREE.Material, dark: THREE.Material, smokers: THREE.Vector3[]) {
  const s = bd.side;
  const x0 = s * F; // facade plane
  const depth = 10;
  const xc = s * (F + depth / 2);
  const w = bd.z0 - bd.z1;
  const zc = (bd.z0 + bd.z1) / 2;
  const stone = mat(bd.stone);
  const trim = mat(new THREE.Color(bd.stone).multiplyScalar(0.82).getStyle());
  const H = bd.height;

  // body
  b.box(stone, s * F, s * (F + depth), 0, H, bd.z1, bd.z0);
  // plinth and floor bands
  b.box(trim, x0 - s * 0.08, x0 + s * 0.02, 0, 0.5, bd.z1, bd.z0);
  for (let f = 1; f <= bd.floors; f++) {
    const y = 3.6 + (f - 1) * 3;
    b.box(trim, x0 - s * 0.1, x0, y - 0.12, y + 0.06, bd.z1, bd.z0);
  }
  // cornice
  b.box(trim, x0 - s * 0.25, x0, H - 0.1, H + 0.25, bd.z1 - 0.05, bd.z0 + 0.05);

  // windows: frame, glass, sill
  const frame = mat("#ece6da");
  const cols = Math.max(2, Math.floor(w / 1.9));
  const step = w / cols;
  for (let f = 1; f <= bd.floors; f++) {
    const y = 3.6 + (f - 1) * 3 + 1.45;
    for (let c = 0; c < cols; c++) {
      const z = bd.z0 - step * (c + 0.5);
      const rot: [number, number, number] = [0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0];
      b.add(UNIT_BOX, frame, [x0 - s * 0.03, y, z], [0, 0, 0], [0.06, 1.75, 1.05]);
      b.add(new THREE.PlaneGeometry(0.85, 1.55), r() < 0.22 ? lit : dark, [x0 - s * 0.07, y, z], rot);
      b.add(UNIT_BOX, frame, [x0 - s * 0.07, y, z], [0, 0, 0], [0.02, 0.06, 0.85]); // glazing bar
      b.add(UNIT_BOX, trim, [x0 - s * 0.12, y - 0.88, z], [0, 0, 0], [0.24, 0.1, 1.15]);
    }
  }

  // ground floor: shop or plain door
  if (bd.shop) {
    const fascia = mat(bd.shop.color);
    b.box(fascia, x0 - s * 0.3, x0, 2.55, 3.35, bd.z1 + 0.3, bd.z0 - 0.3);
    b.box(fascia, x0 - s * 0.18, x0, 0.4, 2.55, bd.z1 + 0.3, bd.z1 + 0.6);
    b.box(fascia, x0 - s * 0.18, x0, 0.4, 2.55, bd.z0 - 0.6, bd.z0 - 0.3);
    // two display windows, a door between
    const mid = zc;
    for (const dz of [-1, 1]) {
      const wz = mid + dz * (w / 4 + 0.3);
      b.add(new THREE.PlaneGeometry(w / 2 - 1.6, 1.8), lit, [x0 - s * 0.05, 1.45, wz], [0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0]);
      b.box(fascia, x0 - s * 0.2, x0, 0.4, 0.6, wz - (w / 4 - 0.8), wz + (w / 4 - 0.8));
    }
    b.box(mat("#2c2a2e"), x0 - s * 0.06, x0 + s * 0.02, 0, 2.3, mid - 0.55, mid + 0.55);
    // shop sign on the fascia
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(4.2, w - 1.4), 0.62), new THREE.MeshToonMaterial({ map: signTexture(bd.shop.name, bd.shop.color) }));
    sign.position.set(x0 - s * 0.32, 2.95, zc);
    sign.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(sign);
    // hanging bracket sign
    if (r() < 0.6) {
      const bz = bd.z0 - 0.7;
      b.box(mat("#1e1e22"), x0 - s * 1.2, x0, 5.2, 5.26, bz - 0.03, bz + 0.03);
      const hang = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.7), new THREE.MeshToonMaterial({ map: signTexture(bd.shop.name.split(" ")[0], "#1e2a3a"), side: THREE.DoubleSide }));
      hang.position.set(x0 - s * 0.7, 4.75, bz);
      group.add(hang);
    }
  } else {
    const door = mat(["#2c4a3a", "#5a1f24", "#1f2f4f", "#3a2a1f"][Math.floor(r() * 4)]);
    b.box(door, x0 - s * 0.06, x0 + s * 0.02, 0, 2.4, zc - 0.6, zc + 0.6);
    b.box(trim, x0 - s * 0.14, x0, 2.4, 2.7, zc - 0.85, zc + 0.85);
    for (let c = 0; c < 2; c++) {
      const z = bd.z0 - (c === 0 ? 1.4 : w - 1.4);
      b.add(new THREE.PlaneGeometry(1.0, 1.5), dark, [x0 - s * 0.05, 1.6, z], [0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0]);
      b.add(UNIT_BOX, frame, [x0 - s * 0.02, 1.6, z], [0, 0, 0], [0.04, 1.7, 1.2]);
    }
  }

  // roof: slate, ridge along the street, chimney stacks on the party walls
  const roofH = 3.2;
  b.add(prism(depth + 0.6, roofH, w + 0.1), mat(bd.roof), [xc, H, zc]);
  for (let c = 0; c < bd.chimneys; c++) {
    const cz = c === 0 ? bd.z0 - 0.6 : bd.z1 + 0.6;
    const cx = xc + s * 1.2;
    b.box(stone, cx - 0.6, cx + 0.6, H + 1.2, H + roofH + 1.4, cz - 0.5, cz + 0.5);
    b.box(trim, cx - 0.7, cx + 0.7, H + roofH + 1.4, H + roofH + 1.6, cz - 0.6, cz + 0.6);
    for (const dx of [-0.3, 0.3]) b.add(new THREE.CylinderGeometry(0.12, 0.15, 0.5, 8), mat("#b5653d"), [cx + dx, H + roofH + 1.85, cz]);
    if (bd.smoke && c === 0) smokers.push(new THREE.Vector3(cx, H + roofH + 2.2, cz));
  }

  // crow-stepped gable on the street front
  if (bd.crow) {
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const half = (w / 2) * (1 - i / steps);
      b.box(stone, x0 - s * 0.1, x0 + s * 0.6, H + i * 0.9, H + (i + 1) * 0.9, zc - half, zc + half);
    }
    b.box(stone, x0 - s * 0.1, x0 + s * 0.6, H + steps * 0.9, H + steps * 0.9 + 0.5, zc - 0.25, zc + 0.25);
  }
}

/** Lower-detail blocks behind the street rows, so the city doesn't stop at the facades. */
function skyline(b: Batcher, r: () => number) {
  for (const side of [-1, 1]) {
    for (let ring = 0; ring < 2; ring++) {
      let z = 30;
      while (z > -130) {
        const w = 7 + r() * 8;
        const x0 = side * (F + 12 + ring * 13);
        const h = 10 + r() * 12 + ring * 4;
        const stone = mat(["#9c8e78", "#8b8274", "#a89a82", "#7d756a"][Math.floor(r() * 4)]);
        b.box(stone, x0, x0 + side * 11, 0, h, z - w, z);
        b.add(prism(11.4, 2.8, w), mat("#4d525b"), [x0 + side * 5.5, h, z - w / 2]);
        z -= w + r() * 1.5;
      }
    }
  }
}

// ------------------------------------------------------------------ landmarks

function stGiles(b: Batcher, group: THREE.Group) {
  const x0 = PLAZA.x - 14;
  const x1 = PLAZA.x;
  const z0 = PLAZA.z0 + 4;
  const z1 = PLAZA.z1 - 4;
  const stone = texMat(ashlarTexture([6, 3], "#8f8676"));
  const dark = mat("#5f594f");
  // nave and aisles
  b.box(stone, x0, x1, 0, 12, z1, z0);
  b.add(prism(14.6, 5, z0 - z1), mat("#58606a"), [(x0 + x1) / 2, 12, (z0 + z1) / 2]);
  // buttresses with pinnacles along the square side
  for (let z = z0 - 2; z > z1; z -= 4) {
    b.box(stone, x1, x1 + 0.8, 0, 11, z - 0.4, z + 0.4);
    b.add(new THREE.ConeGeometry(0.35, 1.6, 4), dark, [x1 + 0.4, 12, z]);
    // tall gothic window
    b.add(new THREE.PlaneGeometry(1.6, 5.5), mat("#3d5a8a"), [x1 + 0.02, 6, z - 2], [0, Math.PI / 2, 0]);
    b.add(new THREE.CircleGeometry(0.8, 12, 0, Math.PI), mat("#3d5a8a"), [x1 + 0.02, 8.75, z - 2], [0, Math.PI / 2, 0]);
  }
  // the crown spire tower
  const tx = (x0 + x1) / 2 + 2;
  const tz = (z0 + z1) / 2;
  b.box(stone, tx - 3.2, tx + 3.2, 0, 26, tz - 3.2, tz + 3.2);
  b.box(dark, tx - 3.5, tx + 3.5, 26, 26.8, tz - 3.5, tz + 3.5);
  for (const [dx, dz] of [
    [-3, -3],
    [3, -3],
    [-3, 3],
    [3, 3],
  ])
    b.add(new THREE.ConeGeometry(0.45, 3, 4), dark, [tx + dx, 28.3, tz + dz]);
  // the crown: four flying ribs meeting at the top
  const rib = new THREE.TorusGeometry(3, 0.22, 6, 16, Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const g = rib.clone();
    g.rotateY(a);
    b.add(g, dark, [tx + Math.cos(a) * 0, 26.8, tz]);
  }
  b.add(new THREE.ConeGeometry(0.5, 4.5, 8), dark, [tx, 32, tz]);
  b.add(new THREE.SphereGeometry(0.35, 8, 6), mat("#d8b44a"), [tx, 34.4, tz]);
  void group;
}

function castle(b: Batcher, group: THREE.Group) {
  const wall = texMat(ashlarTexture([8, 4], "#a39784"));
  const dark = mat("#4a4640");
  const zf = MOAT.z0; // front of the castle wall faces the esplanade
  // moat walls and dark water
  b.box(dark, -GATEHOUSE.half, GATEHOUSE.half, -8, -7.6, MOAT.z1, MOAT.z0);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(GATEHOUSE.half * 2, MOAT.z0 - MOAT.z1),
    new THREE.MeshToonMaterial({ color: "#2f4b5a", transparent: true, opacity: 0.92 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -6.5, (MOAT.z0 + MOAT.z1) / 2);
  group.add(water);
  for (const z of [MOAT.z0, MOAT.z1]) b.box(wall, -GATEHOUSE.half, GATEHOUSE.half, -8, 0, z - 0.3, z + 0.3);

  // curtain wall either side of the gatehouse, with crenellations
  for (const side of [-1, 1]) {
    const xa = side * GATEHOUSE.half;
    const xb = side * (ESPLANADE.half + 8);
    b.box(wall, Math.min(xa, xb), Math.max(xa, xb), -2, 11, GATEHOUSE.z1 - 2, zf);
    for (let x = Math.min(xa, xb) + 0.6; x < Math.max(xa, xb); x += 1.6) b.box(wall, x, x + 0.9, 11, 12.2, zf - 1, zf);
  }
  // gatehouse: taller block with an arched gate and two niches
  b.box(wall, -GATEHOUSE.half - 1, GATEHOUSE.half + 1, 0, 15, GATEHOUSE.z1 - 3, GATEHOUSE.z1 + 0.1);
  for (let x = -GATEHOUSE.half - 0.6; x < GATEHOUSE.half + 1; x += 1.6) b.box(wall, x, x + 0.9, 15, 16.3, GATEHOUSE.z1 - 0.4, GATEHOUSE.z1 + 0.1);
  // passage walls between the moat and the gate
  for (const side of [-1, 1]) b.box(wall, side * GATEHOUSE.half, side * (GATEHOUSE.half + 0.8), 0, 11, GATEHOUSE.z1, GATEHOUSE.z0);
  // the gate: dark arch with a portcullis
  const archZ = GATEHOUSE.z1 + 0.12;
  b.box(mat("#2a2622"), -2.2, 2.2, 0, 4, archZ - 0.02, archZ);
  b.add(new THREE.CircleGeometry(2.2, 16, 0, Math.PI), mat("#2a2622"), [0, 4, archZ]);
  for (let x = -2; x <= 2; x += 0.5) b.box(mat("#3b3732"), x - 0.05, x + 0.05, 0.3, 5.8, archZ + 0.02, archZ + 0.1);
  for (let y = 0.8; y < 5.8; y += 0.8) b.box(mat("#3b3732"), -2.1, 2.1, y - 0.05, y + 0.05, archZ + 0.02, archZ + 0.1);
  for (const side of [-1, 1]) {
    b.box(dark, side * 3.6 - 0.7, side * 3.6 + 0.7, 2.2, 4.6, archZ, archZ + 0.05);
    b.box(mat("#8a8378"), side * 3.6 - 0.35, side * 3.6 + 0.35, 2.3, 4.3, archZ + 0.05, archZ + 0.55); // statues
  }

  // the rock and the buildings on it
  const rock = mat("#6e6a63");
  const rockGeo = new THREE.IcosahedronGeometry(1, 1);
  const r = seeded(77);
  for (let i = 0; i < 14; i++) {
    const s: [number, number, number] = [16 + r() * 14, 14 + r() * 16, 12 + r() * 12];
    b.add(rockGeo, rock, [(r() - 0.5) * 70, -6 + r() * 6, GATEHOUSE.z1 - 16 - r() * 40], [r(), r(), r()], s);
  }
  const keep = texMat(ashlarTexture([4, 3], "#b2a58f"));
  const houses: [number, number, number, number, number][] = [
    // x, z, w, d, h
    [-14, -136, 18, 10, 14],
    [10, -140, 14, 12, 16],
    [-2, -153, 24, 12, 18],
    [20, -158, 10, 10, 12],
    [-24, -158, 12, 10, 11],
  ];
  for (const [x, z, w, d, h] of houses) {
    b.box(keep, x - w / 2, x + w / 2, 4, 4 + h, z - d / 2, z + d / 2);
    b.add(prism(d + 0.6, 4, w + 0.4), mat("#4d525b"), [x, 4 + h, z], [0, Math.PI / 2, 0]);
    for (let wx = x - w / 2 + 1.5; wx < x + w / 2 - 1; wx += 2.4)
      b.add(new THREE.PlaneGeometry(0.8, 1.4), mat("#3a4656"), [wx, 4 + h * 0.6, z + d / 2 + 0.02]);
  }
  // half-moon battery
  b.add(new THREE.CylinderGeometry(14, 15, 14, 24, 1, false, -Math.PI / 2, Math.PI), keep, [16, 4, -130]);
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI;
    b.add(UNIT_BOX, keep, [16 + Math.sin(a) * 14.6, 11.6, -130 + Math.cos(a) * 14.6], [0, a, 0], [1.2, 1.2, 1]);
  }
  // a round tower with a cone roof and the flag on top
  b.add(new THREE.CylinderGeometry(3.4, 3.6, 22, 16), keep, [-6, 15, -146]);
  b.add(new THREE.ConeGeometry(4, 6, 16), mat("#4d525b"), [-6, 29, -146]);
  b.add(new THREE.CylinderGeometry(0.1, 0.1, 6, 6), mat("#e6e0d4"), [-6, 35, -146]);
  const flag = new THREE.Mesh(flagGeometry(3.6, 2.4), SALTIRE());
  flag.position.set(-6, 36.6, -146);
  group.add(flag);
  // two round turrets either side of the gatehouse, with their own flags
  for (const side of [-1, 1]) {
    const tx = side * (GATEHOUSE.half + 2.2);
    const tz = GATEHOUSE.z1 - 0.5;
    b.add(new THREE.CylinderGeometry(2.2, 2.4, 19, 16), wall, [tx, 9.5, tz]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      b.add(UNIT_BOX, wall, [tx + Math.cos(a) * 2.25, 19.5, tz + Math.sin(a) * 2.25], [0, -a, 0], [0.6, 1.1, 0.8]);
    }
    b.add(new THREE.CylinderGeometry(0.06, 0.06, 4, 6), mat("#e6e0d4"), [tx, 21.5, tz]);
    const f = new THREE.Mesh(flagGeometry(1.8, 1.2), SALTIRE());
    f.position.set(tx, 22.8, tz);
    group.add(f);
    // arrow slits
    for (const y of [6, 11, 15]) b.add(new THREE.PlaneGeometry(0.25, 1.1), mat("#2a2622"), [tx, y, tz + 2.41]);
  }
}

function esplanade(b: Batcher, group: THREE.Group) {
  const stone = texMat(ashlarTexture([6, 1], "#a39784"));
  const cope = mat("#8b8172");
  for (const side of [-1, 1]) {
    const x = side * ESPLANADE.half;
    // parapet with a coping, and the drop beyond it
    b.box(stone, x - 0.4, x + 0.4, 0, 1.1, ESPLANADE.z1, ESPLANADE.z0);
    b.box(cope, x - 0.5, x + 0.5, 1.1, 1.25, ESPLANADE.z1, ESPLANADE.z0);
    b.box(mat("#6e6a63"), x + side * 0.4, x + side * 6, -14, 0, ESPLANADE.z1, ESPLANADE.z0 + 8);
    // lamps and flagpoles along the parapets
    for (let z = ESPLANADE.z0 - 3; z > ESPLANADE.z1 + 1; z -= 6) {
      const lx = x - side * 0.9;
      lamp(b, lx, z, new THREE.MeshBasicMaterial({ color: "#ffe2a8" }));
    }
    // an old cannon peering over the wall
    const cz = (ESPLANADE.z0 + ESPLANADE.z1) / 2 + side * 3;
    const iron = mat("#2c2e31");
    b.add(new THREE.CylinderGeometry(0.16, 0.24, 2, 12), iron, [x - side * 1.6, 0.75, cz], [0, 0, side * (Math.PI / 2 - 0.15)]);
    for (const dz of [-0.35, 0.35]) b.add(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 12), mat("#6a4a2a"), [x - side * 2.1, 0.4, cz + dz], [Math.PI / 2, 0, 0]);
    b.box(mat("#6a4a2a"), x - side * 2.6, x - side * 1.4, 0.3, 0.55, cz - 0.3, cz + 0.3);
  }
  // a statue on a plinth by the castle side
  b.box(mat("#8a8378"), -11.5, -9.5, 0, 1.8, ESPLANADE.z1 + 2, ESPLANADE.z1 + 4);
  b.box(mat("#7a7366"), -11.7, -9.3, 1.8, 2.0, ESPLANADE.z1 + 1.8, ESPLANADE.z1 + 4.2);
  b.add(new THREE.CapsuleGeometry(0.35, 0.8, 4, 10), mat("#6f7b6a"), [-10.5, 2.8, ESPLANADE.z1 + 3]);
  b.add(new THREE.SphereGeometry(0.35, 12, 10), mat("#6f7b6a"), [-10.5, 3.75, ESPLANADE.z1 + 3]);
  void group;
}

function arthursSeat(b: Batcher) {
  // the old volcano east of the city, with the crags facing it
  const r = seeded(9);
  const green = mat("#7f9466");
  const brown = mat("#8f8364");
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pieces: [number, number, number, number, number, number][] = [
    [140, 0, -20, 70, 40, 55],
    [120, 0, 30, 60, 26, 50],
    [175, 0, 10, 50, 30, 40],
    [110, 0, -70, 40, 18, 40],
  ];
  for (const [x, y, z, sx, sy, sz] of pieces) b.add(geo, r() < 0.5 ? green : brown, [x, y - 4, z], [0, r() * 3, 0], [sx, sy, sz]);
  // Salisbury Crags: a long cliff band
  b.add(UNIT_BOX, mat("#7d6f5c"), [96, 8, -5], [0, 0.5, 0.25], [8, 22, 90]);
  // more hills all round, softly in the haze
  const far = mat("#8d9c86");
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const d = 260 + r() * 60;
    b.add(geo, far, [Math.cos(a) * d, -10, Math.sin(a) * d - 40], [0, r() * 3, 0], [60 + r() * 50, 30 + r() * 30, 50 + r() * 40]);
  }
}

function holyrood(b: Batcher) {
  // the palace across the end of the park, with its round towers
  const stone = texMat(ashlarTexture([6, 2], "#a99b84"));
  const z = PARK.z0 + 8;
  b.box(stone, -22, 22, 0, 11, z - 6, z);
  for (const x of [-18, -10]) {
    b.add(new THREE.CylinderGeometry(3, 3, 16, 16), stone, [x, 8, z - 6.5]);
    b.add(new THREE.ConeGeometry(3.4, 4.5, 16), mat("#4d525b"), [x, 18.2, z - 6.5]);
  }
  for (let x = -20; x < 21; x += 2.6) {
    b.add(new THREE.PlaneGeometry(0.9, 1.6), mat("#3a4656"), [x, 4, z - 6.02], [0, Math.PI, 0]);
    b.add(new THREE.PlaneGeometry(0.9, 1.6), mat("#3a4656"), [x, 8, z - 6.02], [0, Math.PI, 0]);
  }
  // park wall and gate piers
  b.box(mat("#8f877a"), -PARK.half, PARK.half, 0, 1.1, PARK.z0, PARK.z0 + 0.6);
  for (const side of [-1, 1]) {
    b.box(mat("#8f877a"), side * PARK.half, side * (PARK.half + 0.6), 0, 1.1, PARK.z1, PARK.z0);
    b.box(mat("#8f877a"), side * F, side * PARK.half, 0, 1.1, PARK.z1 - 0.6, PARK.z1);
    b.box(mat("#7c7468"), side * (F - 0.2) - 0.5, side * (F - 0.2) + 0.5, 0, 3, PARK.z1 - 0.8, PARK.z1 + 0.2);
    b.add(new THREE.SphereGeometry(0.45, 10, 8), mat("#7c7468"), [side * (F - 0.2), 3.4, PARK.z1 - 0.3]);
  }
}

// ------------------------------------------------------------------ street props

function lamp(b: Batcher, x: number, z: number, glow: THREE.Material) {
  const iron = mat("#1f2124");
  b.add(new THREE.CylinderGeometry(0.07, 0.11, 4, 8), iron, [x, 2, z]);
  b.add(new THREE.CylinderGeometry(0.2, 0.25, 0.3, 8), iron, [x, 0.15, z]);
  b.add(new THREE.CylinderGeometry(0.22, 0.12, 0.5, 6), glow, [x, 4.25, z]);
  b.add(new THREE.ConeGeometry(0.32, 0.3, 6), iron, [x, 4.65, z]);
}

function bench(b: Batcher, x: number, z: number, along: boolean) {
  const wood = mat("#7a5232");
  const iron = mat("#26282b");
  const [w, d] = along ? [0.5, 1.6] : [1.6, 0.5];
  b.box(wood, x - w / 2, x + w / 2, 0.45, 0.52, z - d / 2, z + d / 2);
  for (const dz of [-1, 1]) {
    const lx = along ? x : x + dz * 0.7;
    const lz = along ? z + dz * 0.7 : z;
    b.box(iron, lx - 0.05, lx + 0.05, 0, 0.45, lz - 0.2, lz + 0.2);
  }
}

function phoneBox(b: Batcher, x: number, z: number) {
  const red = mat("#c4252b");
  b.box(red, x - 0.5, x + 0.5, 0.12, 2.5, z - 0.5, z + 0.5);
  b.add(new THREE.CylinderGeometry(0.62, 0.62, 1.04, 12, 1, false, 0, Math.PI), red, [x, 2.5, z], [Math.PI / 2, 0, Math.PI / 2], [1, 1, 0.35]);
  for (const dx of [-0.51, 0.51]) b.add(new THREE.PlaneGeometry(0.7, 1.4), mat("#cfe0e6"), [x + dx, 1.5, z], [0, dx > 0 ? Math.PI / 2 : -Math.PI / 2, 0]);
}

function planter(b: Batcher, x: number, z: number, r: () => number) {
  b.box(mat("#6b5a47"), x - 0.4, x + 0.4, 0.12, 0.7, z - 0.7, z + 0.7);
  const cols = ["#d8425a", "#f0c23b", "#b77cc4", "#ffffff"];
  for (let i = 0; i < 6; i++) b.add(new THREE.IcosahedronGeometry(0.16, 0), mat(cols[Math.floor(r() * cols.length)]), [x + (r() - 0.5) * 0.6, 0.82, z + (r() - 0.5) * 1.1]);
  b.add(new THREE.IcosahedronGeometry(0.4, 0), mat("#4f7d3e"), [x, 0.8, z], [0, 0, 0], [0.9, 0.5, 1.6]);
}

const BUNTING = ["#c8553d", "#f4e7c5", "#1f5aa6", "#e8b44a", "#2f7a4a"];
let buntingMats: THREE.Material[] | null = null;

function bunting(group: THREE.Group, z: number, r: () => number) {
  buntingMats ??= BUNTING.map((c) => windy(new THREE.MeshToonMaterial({ color: c, side: THREE.DoubleSide }), "cloth", 0.06));
  const span = F * 2;
  const n = 18;
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, span, 4), mat("#3a3530"));
  line.rotation.z = Math.PI / 2;
  line.position.set(0, 6.6, z);
  group.add(line);
  for (let i = 0; i < n; i++) {
    const x = -span / 2 + ((i + 0.5) / n) * span;
    const sag = 0.6 * (1 - Math.pow((x / (span / 2)) ** 2, 1));
    const tri = new THREE.BufferGeometry();
    // pivot along the top edge (x = 0..0.5) so the cloth shader swings the tip
    tri.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0.55, 0, 0, 0.27, -0.55, 0], 3));
    tri.computeVertexNormals();
    const flag = new THREE.Mesh(tri, buntingMats[Math.floor(r() * buntingMats.length)]);
    flag.position.set(x - 0.27, 6.6 - sag, z);
    group.add(flag);
  }
}

function wallFlag(b: Batcher, group: THREE.Group, side: number, z: number, sal: THREE.Material) {
  const x0 = side * F;
  // a pole straight out of the wall, the flag flying from it over the pavement
  b.add(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 6), mat("#e6e0d4"), [x0 - side * 1.0, 8.4, z], [0, 0, Math.PI / 2]);
  const f = new THREE.Mesh(flagGeometry(1.5, 1.0), sal);
  f.position.set(x0 - side * 0.35, 7.85, z);
  f.rotation.y = side > 0 ? Math.PI : 0; // x runs from the wall outwards
  f.castShadow = true;
  group.add(f);
}

function tree(b: Batcher, group: THREE.Group, x: number, z: number, h: number, r: () => number, leaf: THREE.Material) {
  b.add(new THREE.CylinderGeometry(0.2, 0.32, h * 0.55, 8), mat("#7a5236"), [x, h * 0.27, z]);
  const crown = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const s = h * (0.2 + r() * 0.1);
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), leaf);
    c.position.set((r() - 0.5) * h * 0.3, h * (0.62 + r() * 0.2), (r() - 0.5) * h * 0.3);
    c.castShadow = true;
    crown.add(c);
  }
  crown.position.set(x, 0, z);
  group.add(crown);
}

function grass(group: THREE.Group, r: () => number) {
  const geo = new THREE.ConeGeometry(0.05, 0.36, 3);
  geo.translate(0, 0.18, 0);
  const m = windy(new THREE.MeshToonMaterial({ color: "#6c9a4b" }), "plant", 0.25, 0);
  const n = 1800;
  const mesh = new THREE.InstancedMesh(geo, m, n);
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let i = 0;
  while (i < n) {
    const x = (r() - 0.5) * PARK.half * 2 * 0.96;
    const z = PARK.z1 + r() * (PARK.z0 - PARK.z1);
    if (Math.abs(x) < 2.6) continue; // the path
    if (Math.hypot(x + 12, z - 14) < 5.5) continue; // the pond
    const s = 0.6 + r() * 0.9;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6);
    mtx.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s));
    mesh.setMatrixAt(i++, mtx);
  }
  mesh.receiveShadow = true;
  group.add(mesh);
}

function pond(group: THREE.Group): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uTime: wind.time },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      void main(){
        float r = length(vUv - 0.5) * 2.0;
        float ripple = sin(r * 30.0 - uTime * 2.0) * 0.5 + 0.5;
        vec3 c = mix(vec3(0.29,0.46,0.55), vec3(0.62,0.78,0.84), ripple * 0.35 + 0.15);
        float edge = smoothstep(1.0, 0.92, r);
        gl_FragColor = vec4(c, 0.92 * edge);
      }`,
  });
  const p = new THREE.Mesh(new THREE.CircleGeometry(5, 40), m);
  p.rotation.x = -Math.PI / 2;
  p.position.set(-12, 0.04, 14);
  group.add(p);
  return m;
}

// ------------------------------------------------------------------ build

export function buildCity(): CityView {
  const group = new THREE.Group();
  const b = new Batcher();
  const bFar = new Batcher();
  const r = seeded(2026);
  const smokers: THREE.Vector3[] = [];

  ground(b, group);

  const lit = new THREE.MeshBasicMaterial({ color: "#ffd99a" });
  const dark = mat("#3b4a5c");
  for (const bd of buildings()) building(b, group, bd, r, lit, dark, smokers);
  skyline(bFar, r);
  stGiles(b, group);
  castle(b, group);
  esplanade(b, group);
  arthursSeat(bFar);
  holyrood(b);

  // street furniture
  const glow = new THREE.MeshBasicMaterial({ color: "#ffe2a8" });
  for (const [x, z] of lamps()) lamp(b, x, z, glow);
  bench(b, -5.4, -36, true);
  bench(b, 5.4, -66, true);
  bench(b, -11, -60, false);
  bench(b, 3, 8, false);
  bench(b, -3, 8, false);
  phoneBox(b, ...PROPS.phoneBox);
  b.box(mat("#c4252b"), -5.6, -5.2, 0.12, 1.3, -27.2, -26.8); // post box
  b.add(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 12), mat("#c4252b"), [-5.4, 1.38, -27]);
  for (const [x, z] of PROPS.planters) planter(b, x, z, r);
  const [bx, bz, bn] = PROPS.barrels;
  for (let i = 0; i < bn; i++) b.add(new THREE.CylinderGeometry(0.35, 0.3, 0.8, 10), mat("#7a5a3a"), [bx, 0.52, bz - i * 0.8]); // whisky barrels
  for (let z = -6; z > STREET.end; z -= 17) bunting(group, z, r);
  const sal = SALTIRE();
  for (let z = -10, side = 1; z > STREET.end; z -= 19, side = -side) wallFlag(b, group, side, z, sal);

  // park trees, heather and the pond
  const leaf = windy(new THREE.MeshToonMaterial({ color: "#4f8442" }), "plant", 0.05, 0);
  const pine = windy(new THREE.MeshToonMaterial({ color: "#3d6a45" }), "plant", 0.05, 0);
  for (const [x, z, h] of PROPS.trees) tree(b, group, x, z, h, r, r() < 0.5 ? leaf : pine);
  const heather = [mat("#9b5fa8"), mat("#b77cc4"), mat("#7f4a8f")];
  for (const [cx, cz, rad] of [
    [12, 10, 2],
    [-14, 4, 1.6],
    [17, 13, 1.4],
    [8, 20, 1.2],
  ]) {
    for (let i = 0; i < rad * 10; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * rad;
      const s = 0.2 + r() * 0.2;
      b.add(new THREE.IcosahedronGeometry(s, 0), heather[i % 3], [cx + Math.cos(a) * d, s * 0.6, cz + Math.sin(a) * d], [0, 0, 0], [1, 0.8, 1]);
    }
  }
  grass(group, r);
  pond(group);

  group.add(b.build());
  group.add(bFar.build({ castShadow: false }));

  return {
    group,
    smokers,
    update() {
      /* wind.time drives every animated material */
    },
  };
}
