// Room state held by the screen: who holds Luca and Nicole, their input, the phase.

import type { Conn, Host } from "../shared/transport";
import { NO_LOOK, type Look } from "../game/sim/camera";
import {
  HEROES,
  NO_INPUT,
  isHero,
  randomToken,
  sanitizeInput,
  sanitizeLook,
  type HeroIndex,
  type PadInput,
  type Phase,
  type ToController,
  type ToScreen,
} from "../shared/protocol";

export interface Seat {
  hero: HeroIndex;
  token: string;
  conn: Conn | null;
  input: PadInput;
  /** look deltas received since the game last read them */
  look: { dx: number; dy: number };
  /** last tap counter seen, and whether a tap is waiting to be read */
  tapCount: number;
  tapped: boolean;
  rtt: number | null;
  lastSeen: number;
}

/** A phone that stops talking for this long counts as gone. */
const STALE_MS = 4000;

export class GameRoom {
  seats: [Seat | null, Seat | null] = [null, null];
  phase: Phase = "lobby";
  /** dev mode: the keyboard can stand in for missing phones */
  keyboard = false;
  private listeners: (() => void)[] = [];
  private startListeners: (() => void)[] = [];

  constructor(host: Host) {
    host.onConnection((conn) => this.accept(conn));
    window.setInterval(() => this.reapStale(), 1000);
  }

  onChange(cb: () => void) {
    this.listeners.push(cb);
  }

  /** Fired once when the adventure starts. */
  onStart(cb: () => void) {
    this.startListeners.push(cb);
  }

  private changed() {
    this.listeners.forEach((cb) => cb());
  }

  present(): [boolean, boolean] {
    return [!!this.seats[0]?.conn, !!this.seats[1]?.conn];
  }

  /** Both travellers are here (a phone each, or the keyboard in dev mode). */
  get canStart(): boolean {
    const [a, b] = this.present();
    return this.keyboard || (a && b);
  }

  input(hero: HeroIndex): PadInput {
    return this.seats[hero]?.conn ? this.seats[hero]!.input : NO_INPUT;
  }

  /** Camera look gathered since the last call (then cleared). */
  takeLook(hero: HeroIndex): Look {
    const seat = this.seats[hero];
    if (!seat?.conn) return NO_LOOK;
    const look = { dx: seat.look.dx, dy: seat.look.dy, recenter: seat.tapped };
    seat.look.dx = seat.look.dy = 0;
    seat.tapped = false;
    return look;
  }

  send(hero: HeroIndex, msg: ToController) {
    this.seats[hero]?.conn?.send(msg);
  }

  buzz(hero: HeroIndex, ms: number) {
    this.send(hero, { t: "buzz", ms });
  }

  private hints: [string, string] = ["", ""];

  hint(hero: HeroIndex, text: string) {
    if (this.hints[hero] === text) return;
    this.hints[hero] = text;
    this.send(hero, { t: "hint", text });
  }

  private broadcast(msg: ToController) {
    this.seats.forEach((s) => s?.conn?.send(msg));
  }

  private setPhase(phase: Phase) {
    if (this.phase === phase) return;
    this.phase = phase;
    this.broadcast({ t: "phase", phase });
    this.changed();
  }

  start() {
    if (this.phase !== "lobby" || !this.canStart) return;
    this.setPhase("play");
    this.startListeners.forEach((cb) => cb());
  }

  /** Co-op needs both: pause while a phone is missing (unless the keyboard covers for it). */
  private checkPause() {
    if (this.phase === "lobby" || this.keyboard) return;
    const [a, b] = this.present();
    this.setPhase(a && b ? "play" : "paused");
  }

  private accept(conn: Conn) {
    let seat: Seat | null = null;

    conn.onMessage((raw) => {
      const msg = raw as ToScreen;
      if (!msg || typeof msg !== "object") return;

      if (!seat) {
        if (msg.t !== "hello") return;
        seat = this.claim(conn, msg.hero, msg.token);
        return;
      }
      if (seat.conn !== conn) return; // superseded by a newer connection
      seat.lastSeen = performance.now();

      switch (msg.t) {
        case "input": {
          seat.input = sanitizeInput(msg);
          const l = sanitizeLook(msg);
          seat.look.dx += l.dx;
          seat.look.dy += l.dy;
          const r = Number(msg.r) | 0;
          if (r !== seat.tapCount) {
            seat.tapCount = r;
            seat.tapped = true;
          }
          return; // read every frame by the game, no redraw needed
        }
        case "ping":
          conn.send({ t: "pong", ts: msg.ts } satisfies ToController);
          return;
        case "rtt":
          seat.rtt = Math.round(Number(msg.ms) || 0);
          break;
        case "start":
          this.start();
          break;
      }
      this.changed();
    });

    conn.onClose(() => {
      if (seat && seat.conn === conn) this.disconnect(seat);
    });
  }

  private claim(conn: Conn, hero: unknown, token?: string): Seat | null {
    if (!isHero(hero)) {
      conn.send({ t: "error", code: "bad_hero" } satisfies ToController);
      setTimeout(() => conn.close(), 300);
      return null;
    }
    let seat = this.seats[hero];
    const sameOwner = !!seat && !!token && seat.token === token;
    if (seat?.conn && !sameOwner) {
      conn.send({ t: "error", code: "hero_taken" } satisfies ToController);
      setTimeout(() => conn.close(), 300);
      return null;
    }
    if (!seat || !sameOwner) {
      // new owner, or a seat whose phone went away
      seat = {
        hero,
        token: randomToken(),
        conn: null,
        input: NO_INPUT,
        look: { dx: 0, dy: 0 },
        tapCount: 0,
        tapped: false,
        rtt: null,
        lastSeen: 0,
      };
      this.seats[hero] = seat;
    }
    if (seat.conn && seat.conn !== conn) seat.conn.close();
    seat.conn = conn;
    seat.lastSeen = performance.now();
    seat.input = NO_INPUT;
    seat.look = { dx: 0, dy: 0 };
    seat.tapCount = 0; // a reconnecting phone restarts its counter
    seat.tapped = false;

    this.send(hero, { t: "welcome", hero, token: seat.token, phase: this.phase, layout: "base" });
    this.send(hero, { t: "layout", layout: "base", ability: HEROES[hero].ability, enabled: true });
    if (this.hints[hero]) this.send(hero, { t: "hint", text: this.hints[hero] });
    this.broadcast({ t: "lobby", present: this.present() });
    this.checkPause();
    this.changed();
    return seat;
  }

  private disconnect(seat: Seat) {
    seat.conn = null;
    seat.input = NO_INPUT;
    seat.rtt = null;
    this.broadcast({ t: "lobby", present: this.present() });
    this.checkPause();
    this.changed();
  }

  private reapStale() {
    const now = performance.now();
    for (const seat of this.seats) {
      if (seat?.conn && now - seat.lastSeen > STALE_MS) {
        const c = seat.conn;
        this.disconnect(seat);
        c.close();
      }
    }
  }
}
