// Messages exchanged between the phones (controllers) and the screen (host).
// The screen owns all game state; phones only send input and show what the screen tells them.

/** Slot 0 is always Luca, slot 1 always Nicole. Co-op needs both. */
export const HEROES = [
  { id: "luca", name: "Luca", role: "L'ingegnere informatico", ability: "Hack", color: "#3f8cff" },
  { id: "nicole", name: "Nicole", role: "L'agente di viaggio", ability: "Bandierina", color: "#e0567f" },
] as const;

export type HeroIndex = 0 | 1;

export type Phase = "lobby" | "play" | "paused";

/**
 * Which controls the phone shows. Every chapter brings its own layout
 * (super phone for Luca, flag for Nicole, ...); "base" is joystick + buttons.
 */
export type PadLayout = "base";

/** One frame of controller input, already cleaned up. */
export interface PadInput {
  /** joystick, right = +x, forward = +y, length ≤ 1 */
  x: number;
  y: number;
  jump: boolean;
  action: boolean;
  ability: boolean;
}

export const NO_INPUT: PadInput = { x: 0, y: 0, jump: false, action: false, ability: false };

/** Controller → screen */
export type ToScreen =
  | { t: "hello"; hero: number; token?: string }
  /**
   * lx/ly: camera look since the previous input message, radians (they add up on the screen).
   * r: tap counter, bumped every time the player taps to put the camera back behind.
   */
  | { t: "input"; x: number; y: number; lx: number; ly: number; r: number; j: 0 | 1; a: 0 | 1; k: 0 | 1 }
  | { t: "start" }
  | { t: "ping"; ts: number }
  | { t: "rtt"; ms: number };

/** Screen → controller */
export type ToController =
  | { t: "welcome"; hero: HeroIndex; token: string; phase: Phase; layout: PadLayout }
  | { t: "error"; code: "hero_taken" | "bad_hero" }
  | { t: "pong"; ts: number }
  | { t: "phase"; phase: Phase }
  /** which heroes have a phone connected */
  | { t: "lobby"; present: [boolean, boolean] }
  | { t: "layout"; layout: PadLayout; ability: string; enabled: boolean }
  | { t: "buzz"; ms: number }
  /** the current objective, for the phone's status bar */
  | { t: "hint"; text: string };

/** Room codes avoid look-alike characters (0/O, 1/I/L). */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 4;

export function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);
}

export function isValidCode(code: string): boolean {
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c));
}

export function randomToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function isHero(v: unknown): v is HeroIndex {
  return v === 0 || v === 1;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Accept only sane values from a phone: joystick inside the unit circle, flags as booleans. */
export function sanitizeInput(msg: { x?: unknown; y?: unknown; j?: unknown; a?: unknown; k?: unknown }): PadInput {
  let x = clamp(num(msg.x), -1, 1);
  let y = clamp(num(msg.y), -1, 1);
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  return { x, y, jump: msg.j === 1, action: msg.a === 1, ability: msg.k === 1 };
}

/** Look deltas from one message: at most half a turn, so a glitch can't spin the camera. */
export function sanitizeLook(msg: { lx?: unknown; ly?: unknown }): { dx: number; dy: number } {
  return { dx: clamp(num(msg.lx), -Math.PI, Math.PI), dy: clamp(num(msg.ly), -Math.PI / 2, Math.PI / 2) };
}

/**
 * Stick response: a gentle curve so small tilts give fine control
 * (sneaking along a ledge) and full tilt still means top speed.
 */
export function stickCurve(x: number, y: number): { x: number; y: number } {
  const len = Math.hypot(x, y);
  if (len === 0) return { x: 0, y: 0 };
  const out = Math.min(1, 0.35 * len + 0.65 * len * len);
  return { x: (x / len) * out, y: (y / len) * out };
}

/** Joystick in screen pixels (y down) → normalised stick (y up), with a dead zone. */
export function stickFromDrag(dx: number, dy: number, radius: number, dead = 0.12): { x: number; y: number } {
  if (radius <= 0) return { x: 0, y: 0 };
  let x = dx / radius;
  let y = -dy / radius;
  const len = Math.hypot(x, y);
  if (len < dead) return { x: 0, y: 0 };
  const scaled = Math.min(1, (len - dead) / (1 - dead));
  x = (x / len) * scaled;
  y = (y / len) * scaled;
  return { x, y };
}
