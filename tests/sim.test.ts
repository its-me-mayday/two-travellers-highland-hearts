import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeInput, stickFromDrag, NO_INPUT } from "../src/shared/protocol";
import { MOVE, angleDiff, cameraRelative, landMotion, newMotion, stepMotion, yawOf } from "../src/game/sim/movement";
import { stepCamYaw } from "../src/game/sim/camera";
import { MEADOW } from "../src/game/sim/level";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const DT = 1 / 60;

test("sanitizeInput keeps the stick inside the unit circle and rejects junk", () => {
  const i = sanitizeInput({ x: 5, y: 5, c: -9, j: 1, a: "yes", k: 0 });
  near(Math.hypot(i.x, i.y), 1);
  assert.equal(i.cam, -1);
  assert.equal(i.jump, true);
  assert.equal(i.action, false);
  assert.deepEqual(sanitizeInput({ x: NaN, y: Infinity }), { ...NO_INPUT });
});

test("stickFromDrag: dead zone, screen y down → stick y up, full tilt at the rim", () => {
  assert.deepEqual(stickFromDrag(3, 3, 100), { x: 0, y: 0 });
  const up = stickFromDrag(0, -100, 100);
  near(up.x, 0);
  near(up.y, 1);
  const right = stickFromDrag(60, 0, 100);
  assert.ok(right.x > 0.4 && right.x < 0.6);
});

test("stick forward walks where the camera looks", () => {
  // camera yaw π/2 looks towards -z
  const f = cameraRelative(0, 1, Math.PI / 2);
  near(f.dx, 0);
  near(f.dz, -1);
  // stick right with that camera goes towards +x
  const r = cameraRelative(1, 0, Math.PI / 2);
  near(r.dx, 1);
  near(r.dz, 0);
  near(yawOf(0, -1), Math.PI / 2);
});

test("angleDiff takes the short way round", () => {
  near(angleDiff(0.1, -0.1), -0.2);
  near(angleDiff(Math.PI - 0.1, -Math.PI + 0.1), 0.2);
});

test("walking reaches top speed and turns the traveller to face the move", () => {
  const m = newMotion(0);
  for (let i = 0; i < 60; i++) stepMotion(m, { ...NO_INPUT, y: 1 }, Math.PI / 2, DT);
  near(Math.hypot(m.vx, m.vz), MOVE.speed, 1e-3);
  near(m.facing, Math.PI / 2, 1e-3);
});

test("jump: starts on press, buffered before landing, works just after a ledge", () => {
  const m = newMotion(0);
  stepMotion(m, { ...NO_INPUT, jump: true }, 0, DT);
  assert.ok(m.jumped);
  assert.equal(m.vy, MOVE.jumpSpeed);
  // holding the button does not jump again
  landMotion(m, { y: 0.1 }, { y: 0.1 }, false);
  stepMotion(m, { ...NO_INPUT, jump: true }, 0, DT);
  assert.ok(!m.jumped);

  // coyote time: walked off a ledge 0.08 s ago
  const c = newMotion(0);
  c.grounded = false;
  c.coyote = 0.08;
  c.vy = -1;
  stepMotion(c, { ...NO_INPUT, jump: true }, 0, DT);
  assert.ok(c.jumped);
});

test("a jump peaks high enough for the stepping stones (+0.88 m)", () => {
  const m = newMotion(0);
  let y = 0;
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    const d = stepMotion(m, { ...NO_INPUT, jump: true }, 0, DT);
    y += d.y;
    peak = Math.max(peak, y);
    landMotion(m, d, d, false);
  }
  assert.ok(peak > 1.3, `peak ${peak.toFixed(2)} m`);
});

test("camera swings behind a traveller walking away, and turns on drag", () => {
  let yaw = 0;
  for (let i = 0; i < 300; i++) yaw = stepCamYaw(yaw, 0, 1, 1, 1, DT);
  near(yaw, 1, 1e-3);
  const turned = stepCamYaw(0, 1, 0, 0, 0, 0.5);
  assert.ok(turned < 0);
});

test("level: both spawns are on the ground and apart", () => {
  const [a, b] = MEADOW.spawn;
  assert.equal(a[1], 0);
  assert.equal(b[1], 0);
  assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > 1.5);
});
