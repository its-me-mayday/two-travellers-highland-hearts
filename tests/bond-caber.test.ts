import { test } from "node:test";
import assert from "node:assert/strict";
import { BOND, Bond } from "../src/game/sim/bond";
import { caberDistance, newThrow, stepThrow, swing, FLY_TIME } from "../src/game/sim/caber";

test("bond: hits together fill it faster than hits alone", () => {
  const alone = new Bond();
  alone.hit(0);
  alone.update(2, 99, false);
  alone.hit(0);
  const team = new Bond();
  team.hit(0);
  team.update(0.3, 99, false);
  team.hit(1);
  assert.ok(team.value > alone.value);
  assert.equal(team.value, BOND.hit + BOND.syncHit);
});

test("bond: standing together in a fight slowly fills it, apart it doesn't", () => {
  const b = new Bond();
  b.update(10, 2, true);
  assert.ok(b.value > 0);
  const c = new Bond();
  c.update(10, 20, true);
  assert.equal(c.value, 0);
});

test("bond: the couple move needs a full meter, both presses together, side by side", () => {
  const b = new Bond();
  b.add(100);
  assert.equal(b.press(0, 2), false);
  b.update(1, 2, false); // too late for the second press
  assert.equal(b.press(1, 2), false);
  assert.equal(b.press(0, 8), false); // together now, but too far apart
  assert.ok(b.full);
  b.update(0.1, 2, false);
  assert.equal(b.press(1, 2), true);
  assert.equal(b.value, 0);
});

test("caber: a perfect toss beats a crooked one, and nothing goes below 3 m", () => {
  assert.equal(caberDistance(1, 0.5), 14);
  assert.ok(caberDistance(1, 0.5) > caberDistance(1, 0.1));
  assert.ok(caberDistance(0, 0) >= 3);
  assert.ok(swing(0, 3) === 0 && Math.abs(swing(Math.PI / 3, 3) - 1) < 1e-9);
});

test("caber: two presses, then the log flies and lands", () => {
  const c = Object.assign(newThrow(), { phase: "power" as const });
  stepThrow(c, 0.5, false);
  stepThrow(c, 0.01, true);
  assert.equal(c.phase, "angle");
  stepThrow(c, 0.42, true);
  assert.equal(c.phase, "fly");
  assert.ok(c.distance >= 3 && c.distance <= 14);
  stepThrow(c, FLY_TIME + 0.01, false);
  assert.equal(c.phase, "done");
});
