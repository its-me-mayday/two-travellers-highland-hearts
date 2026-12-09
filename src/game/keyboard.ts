// Keyboard stand-in for the phones, for development on one PC (?keys=1).
// Luca: WASD move, Q/E look left/right, Z/X look down/up, C camera behind, Space jump, F action, R ability.
// Nicole: IJKL move, U/O look left/right, N/M look down/up, B camera behind, Enter jump, H action, Y ability.

import { NO_INPUT, type HeroIndex, type PadInput } from "../shared/protocol";
import type { Look } from "./sim/camera";

const MAPS = [
  { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD", lookL: "KeyQ", lookR: "KeyE", lookD: "KeyZ", lookU: "KeyX", behind: "KeyC", jump: "Space", action: "KeyF", ability: "KeyR" },
  { up: "KeyI", down: "KeyK", left: "KeyJ", right: "KeyL", lookL: "KeyU", lookR: "KeyO", lookD: "KeyN", lookU: "KeyM", behind: "KeyB", jump: "Enter", action: "KeyH", ability: "KeyY" },
] as const;

/** keyboard look speed, rad/s */
const LOOK_RATE = 2.2;

const down = new Set<string>();
const pressed = new Set<string>();
let attached = false;

export function attachKeyboard() {
  if (attached) return;
  attached = true;
  addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (!e.repeat) pressed.add(e.code);
    down.add(e.code);
    if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  });
  addEventListener("keyup", (e) => down.delete(e.code));
  addEventListener("blur", () => down.clear());
}

export function keyboardInput(hero: HeroIndex): PadInput {
  if (!attached) return NO_INPUT;
  const k = MAPS[hero];
  const on = (c: string) => (down.has(c) ? 1 : 0);
  let x = on(k.right) - on(k.left);
  let y = on(k.up) - on(k.down);
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  return { x, y, jump: !!on(k.jump), action: !!on(k.action), ability: !!on(k.ability) };
}

/** Look input for this frame. */
export function keyboardLook(hero: HeroIndex, dt: number): Look {
  if (!attached) return { dx: 0, dy: 0, recenter: false };
  const k = MAPS[hero];
  const on = (c: string) => (down.has(c) ? 1 : 0);
  const recenter = pressed.has(k.behind);
  pressed.delete(k.behind);
  return {
    dx: (on(k.lookR) - on(k.lookL)) * LOOK_RATE * dt,
    dy: (on(k.lookU) - on(k.lookD)) * LOOK_RATE * 0.6 * dt,
    recenter,
  };
}

/** Phone and keyboard together: whichever stick is pushed harder wins. */
export function mergeInput(a: PadInput, b: PadInput): PadInput {
  const stick = Math.hypot(a.x, a.y) >= Math.hypot(b.x, b.y) ? a : b;
  return {
    x: stick.x,
    y: stick.y,
    jump: a.jump || b.jump,
    action: a.action || b.action,
    ability: a.ability || b.ability,
  };
}

export function mergeLook(a: Look, b: Look): Look {
  return { dx: a.dx + b.dx, dy: a.dy + b.dy, recenter: a.recenter || b.recenter };
}
