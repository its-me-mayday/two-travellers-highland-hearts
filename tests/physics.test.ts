import { test } from "node:test";
import assert from "node:assert/strict";
import { Physics, initPhysics } from "../src/game/physics";
import { MEADOW, type Level } from "../src/game/sim/level";

const DT = 1 / 60;

function walk(physics: Physics, level: Level, from: [number, number, number], vz: number, seconds: number) {
  const t = physics.addTraveller(from);
  let feet = { x: from[0], y: from[1], z: from[2] };
  let top = feet.y;
  for (let i = 0; i < seconds / DT; i++) {
    const r = physics.move(t, { x: 0, y: -2 * DT, z: vz * DT });
    feet = r.feet;
    top = Math.max(top, feet.y);
    physics.step(DT);
  }
  return { ...feet, top };
}

test("walking up the meadow stairs reaches the terrace, even slowly and near the edge", async () => {
  await initPhysics();
  for (const [x, speed] of [
    [0, 6.2],
    [-1.4, 6.2],
    [0.5, 1.2],
  ] as const) {
    const physics = new Physics(MEADOW);
    const feet = walk(physics, MEADOW, [x, 0, -6], -speed, 9 / speed);
    assert.ok(feet.top > 1.85, `x=${x} speed=${speed}: stuck at y=${feet.y.toFixed(2)} z=${feet.z.toFixed(2)}`);
  }
});
