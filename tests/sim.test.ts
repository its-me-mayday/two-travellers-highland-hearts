import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeInput, sanitizeLook, stickCurve, stickFromDrag, NO_INPUT } from "../src/shared/protocol";
import { MOVE, angleDiff, cameraRelative, landMotion, newMotion, stepMotion, yawOf } from "../src/game/sim/movement";
import { CAM, NO_LOOK, newRig, stepCamera } from "../src/game/sim/camera";
import { MEADOW } from "../src/game/sim/level";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const DT = 1 / 60;

test("sanitizeInput keeps the stick inside the unit circle and rejects junk", () => {
  const i = sanitizeInput({ x: 5, y: 5, j: 1, a: "yes", k: 0 });
  near(Math.hypot(i.x, i.y), 1);
  assert.equal(i.jump, true);
  assert.equal(i.action, false);
  assert.deepEqual(sanitizeInput({ x: NaN, y: Infinity }), { ...NO_INPUT });
});

test("sanitizeLook caps a single message to half a turn", () => {
  assert.deepEqual(sanitizeLook({ lx: 99, ly: -99 }), { dx: Math.PI, dy: -Math.PI / 2 });
  assert.deepEqual(sanitizeLook({ lx: "x" }), { dx: 0, dy: 0 });
});

test("stickCurve: fine control near the centre, full speed at the rim", () => {
  const small = stickCurve(0.3, 0);
  assert.ok(small.x < 0.3 && small.x > 0.1);
  const full = stickCurve(0, 1);
  near(full.y, 1);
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

test("camera: drifts back behind a traveller walking away", () => {
  const rig = newRig(0);
  for (let i = 0; i < 300; i++) stepCamera(rig, NO_LOOK, 1, 1, DT);
  near(rig.yaw, 1, 1e-3);
});

test("camera: looking around holds, then it comes back behind", () => {
  const rig = newRig(0);
  stepCamera(rig, { dx: 0.8, dy: 0.3, recenter: false }, 0, 0, DT);
  near(rig.yaw, -0.8);
  near(rig.pitch, CAM.pitch + 0.3);
  // standing still: holds for a while...
  for (let i = 0; i < 60; i++) stepCamera(rig, NO_LOOK, 0, 0, DT);
  near(rig.yaw, -0.8);
  // ...then drifts back behind and to the resting pitch
  for (let i = 0; i < 240; i++) stepCamera(rig, NO_LOOK, 0, 0, DT);
  near(rig.yaw, 0, 1e-3);
  near(rig.pitch, CAM.pitch, 1e-3);
});

test("camera: a tap snaps behind quickly", () => {
  const rig = newRig(Math.PI);
  stepCamera(rig, { dx: 0, dy: 0, recenter: true }, 0, 0, DT);
  for (let i = 0; i < 40; i++) stepCamera(rig, NO_LOOK, 0, 0, DT);
  near(rig.yaw, 0, 1e-2);
});

test("camera: walking towards or across the camera does not spin it", () => {
  for (const facing of [Math.PI, Math.PI / 2]) {
    const rig = newRig(0);
    for (let i = 0; i < 120; i++) stepCamera(rig, NO_LOOK, facing, 1, DT);
    near(rig.yaw, 0);
  }
});

test("camera: pitch stays within limits", () => {
  const rig = newRig(0);
  stepCamera(rig, { dx: 0, dy: 10, recenter: false }, 0, 0, DT);
  assert.equal(rig.pitch, CAM.maxPitch);
  stepCamera(rig, { dx: 0, dy: -10, recenter: false }, 0, 0, DT);
  assert.equal(rig.pitch, CAM.minPitch);
});

test("level: both spawns are on the ground and apart", () => {
  const [a, b] = MEADOW.spawn;
  assert.equal(a[1], 0);
  assert.equal(b[1], 0);
  assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > 1.5);
});
