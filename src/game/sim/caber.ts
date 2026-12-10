// Highland Games: the caber toss. Two timing presses: first the power (a bar
// that fills and empties), then the angle (a needle that swings): the caber
// should flip end over end and land pointing straight ahead, "twelve o'clock".

export type CaberPhase = "idle" | "power" | "angle" | "fly" | "done";

export interface CaberThrow {
  phase: CaberPhase;
  /** time in the current phase, s */
  t: number;
  power: number;
  angle: number;
  distance: number;
}

export const CABER_SPEED = { power: 3.1, angle: 3.7 } as const;
export const FLY_TIME = 1.6;

/** A value that swings 0 → 1 → 0 with time. */
export function swing(t: number, speed: number): number {
  return 0.5 - 0.5 * Math.cos(t * speed);
}

/** Metres thrown: 3 m for a feeble lob, up to 14 m for a perfect toss. */
export function caberDistance(power: number, angle: number): number {
  const straight = 1 - Math.min(1, Math.abs(angle - 0.5) * 1.8);
  return Math.round((3 + 11 * power * (0.35 + 0.65 * straight)) * 10) / 10;
}

export function newThrow(): CaberThrow {
  return { phase: "idle", t: 0, power: 0, angle: 0, distance: 0 };
}

/** Advance one throw: `press` is a fresh press of the Action button. */
export function stepThrow(c: CaberThrow, dt: number, press: boolean): CaberThrow {
  c.t += dt;
  switch (c.phase) {
    case "power":
      if (press) {
        c.power = swing(c.t, CABER_SPEED.power);
        c.phase = "angle";
        c.t = 0;
      }
      break;
    case "angle":
      if (press) {
        c.angle = swing(c.t, CABER_SPEED.angle);
        c.distance = caberDistance(c.power, c.angle);
        c.phase = "fly";
        c.t = 0;
      }
      break;
    case "fly":
      if (c.t >= FLY_TIME) {
        c.phase = "done";
        c.t = 0;
      }
      break;
  }
  return c;
}
