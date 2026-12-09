// Keyboard stand-in for the phones, for development on one PC (?keys=1).
// Luca: WASD move, Q/E camera, Space jump, F action, R ability.
// Nicole: IJKL move, U/O camera, Enter jump, H action, Y ability.

import { NO_INPUT, type HeroIndex, type PadInput } from "../shared/protocol";

const MAPS = [
  { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD", camL: "KeyQ", camR: "KeyE", jump: "Space", action: "KeyF", ability: "KeyR" },
  { up: "KeyI", down: "KeyK", left: "KeyJ", right: "KeyL", camL: "KeyU", camR: "KeyO", jump: "Enter", action: "KeyH", ability: "KeyY" },
] as const;

const down = new Set<string>();
let attached = false;

export function attachKeyboard() {
  if (attached) return;
  attached = true;
  addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement) return;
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
  return {
    x,
    y,
    cam: on(k.camR) - on(k.camL),
    jump: !!on(k.jump),
    action: !!on(k.action),
    ability: !!on(k.ability),
  };
}

/** Phone and keyboard together: whichever is pushed harder wins. */
export function mergeInput(a: PadInput, b: PadInput): PadInput {
  const stick = Math.hypot(a.x, a.y) >= Math.hypot(b.x, b.y) ? a : b;
  return {
    x: stick.x,
    y: stick.y,
    cam: Math.abs(a.cam) >= Math.abs(b.cam) ? a.cam : b.cam,
    jump: a.jump || b.jump,
    action: a.action || b.action,
    ability: a.ability || b.ability,
  };
}
