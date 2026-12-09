import { test } from "node:test";
import assert from "node:assert/strict";
import { Physics, initPhysics } from "../src/game/physics";
import { EDINBURGH, MOAT, PLAZA, SPOTS, buildings } from "../src/game/sim/edinburgh";

const DT = 1 / 60;

function walk(p: Physics, t: ReturnType<Physics["addTraveller"]>, vx: number, vz: number, seconds: number) {
  let feet = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < seconds / DT; i++) {
    feet = p.move(t, { x: vx * DT, y: -3 * DT, z: vz * DT }).feet;
    p.step(DT);
  }
  return feet;
}

test("the tourists' half ring keeps Luca out of hacking range, from every side", async () => {
  await initPhysics();
  const [bx, , bz] = SPOTS.gateBox;
  for (const [x, z] of [
    [2, bz],
    [3, bz + 3],
    [3, bz - 3],
    [5.5, bz + 3],
    [5.5, bz - 3],
  ]) {
    const p = new Physics(EDINBURGH);
    for (const [cx, cz] of SPOTS.crowd) p.addTraveller([cx, 0, cz], { half: 0.4, radius: 0.36 });
    const luca = p.addTraveller([x, 0, z]);
    const dx = bx - x;
    const dz = bz - z;
    const d = Math.hypot(dx, dz);
    const end = walk(p, luca, (dx / d) * 5, (dz / d) * 5, 3);
    const dist = Math.hypot(end.x - bx, end.z - bz);
    assert.ok(dist > 1.7, `from (${x}, ${z}) Luca got to ${dist.toFixed(2)} m from the box`);
  }
});

test("without the crowd, Luca can walk up to the box", async () => {
  await initPhysics();
  const p = new Physics(EDINBURGH);
  const [bx, , bz] = SPOTS.gateBox;
  const luca = p.addTraveller([2, 0, bz]);
  const end = walk(p, luca, 5, 0, 2);
  assert.ok(Math.hypot(end.x - bx, end.z - bz) < 1.7);
});

test("the frozen gate stops you; the street runs from the park to the esplanade", async () => {
  await initPhysics();
  const p = new Physics(EDINBURGH);
  p.addDynamicBlock({ p: [0, 2, SPOTS.gate.z], s: [12, 4, 0.4], m: "invisible" });
  const a = p.addTraveller([0, 0, -10]);
  assert.ok(walk(p, a, 0, -6, 3).z > SPOTS.gate.z);
  const p2 = new Physics(EDINBURGH);
  const b = p2.addTraveller([0, 0, 10]);
  const end = walk(p2, b, 0, -6, 20);
  assert.ok(end.z < -95, `stopped at z=${end.z.toFixed(1)}`);
});

test("the moat swallows you until the bridge is down", async () => {
  await initPhysics();
  const p = new Physics(EDINBURGH);
  const t = p.addTraveller([0, 0, MOAT.z0 + 1]);
  let feet = { x: 0, y: 0, z: 0 };
  let vy = 0;
  for (let i = 0; i < 90; i++) {
    vy -= 27 * DT;
    const r = p.move(t, { x: 0, y: vy * DT, z: -5 * DT });
    if (r.grounded) vy = 0;
    feet = r.feet;
    p.step(DT);
  }
  assert.ok(feet.y < -1, `y=${feet.y.toFixed(2)}`);
});

test("the tenements leave room for Parliament Square and never overlap", () => {
  const bs = buildings();
  for (const b of bs) {
    assert.ok(b.z0 > b.z1);
    if (b.side === -1) assert.ok(b.z1 >= PLAZA.z0 || b.z0 <= PLAZA.z1, `building over the square: ${b.z0}..${b.z1}`);
  }
  for (const side of [-1, 1]) {
    const row = bs.filter((b) => b.side === side).sort((a, b) => b.z0 - a.z0);
    for (let i = 1; i < row.length; i++) assert.ok(row[i].z0 <= row[i - 1].z1 + 1e-9);
  }
  // same layout every time
  assert.deepEqual(buildings(), bs);
});
