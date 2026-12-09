// Level data: one list drives both the physics colliders and the meshes.
//
// The first level is a test meadow below Arthur's Seat (Holyrood Park,
// Edinburgh): enough ground, rocks, steps and jumps to feel the controls.
// It will be replaced by the real chapter 1 built with the Kenney kits.

/** "invisible": collider only, the chapter draws its own meshes */
export type Material = "grass" | "rock" | "stone" | "wood" | "path" | "invisible";

export interface Block {
  /** centre, metres */
  p: [number, number, number];
  /** full size, metres */
  s: [number, number, number];
  /** rotation around x / y / z, radians (ramps tilt around x or z) */
  r?: [number, number, number];
  m: Material;
  /** false: an invisible boundary the camera may look through */
  cam?: boolean;
}

export type Decor =
  | { k: "tree"; p: [number, number]; h: number }
  | { k: "heather"; p: [number, number]; r: number }
  | { k: "loch"; p: [number, number]; s: [number, number] }
  | { k: "hill"; p: [number, number]; r: number; h: number };

export interface Level {
  name: string;
  /** where Luca and Nicole start: x, y (feet), z */
  spawn: [[number, number, number], [number, number, number]];
  /** yaw both face at the start */
  spawnYaw: number;
  /** falling below this respawns at the last safe spot */
  killY: number;
  blocks: Block[];
  decor: Decor[];
}

const steps = (x: number, z: number, n: number, rise: number, run: number, width: number): Block[] =>
  Array.from({ length: n }, (_, i) => ({
    p: [x, rise * (i + 0.5), z - run * i] as [number, number, number],
    s: [width, rise * (i + 1), run] as [number, number, number],
    m: "stone" as const,
  })).map((b) => ({ ...b, p: [b.p[0], b.s[1] / 2, b.p[2]] as [number, number, number] }));

export const MEADOW: Level = {
  name: "Holyrood Park",
  spawn: [
    [-1.4, 0, 6],
    [1.4, 0, 6],
  ],
  spawnYaw: Math.PI / 2,
  killY: -12,
  blocks: [
    // ground
    { p: [0, -0.5, 0], s: [140, 1, 140], m: "grass" },
    // a gravel path heading north
    { p: [0, 0.01, 0.25], s: [3.2, 0.04, 17.5], m: "path" },

    // scattered boulders to walk around and climb
    { p: [-8.5, 0.6, 3], s: [2.4, 1.2, 2], r: [0, 0.4, 0], m: "rock" },
    { p: [8, 0.45, 0], s: [1.6, 0.9, 1.8], r: [0, -0.3, 0], m: "rock" },
    { p: [6.5, 0.3, 4], s: [1, 0.6, 1], r: [0, 0.8, 0], m: "rock" },

    // stairs up to the first terrace
    ...steps(0, -9, 6, 0.32, 0.9, 3.2),
    // terrace
    { p: [0, 0.96, -17.4], s: [12, 1.92, 9], m: "grass" },
    // ramp off the side of the terrace back to the meadow
    { p: [-8.2, 0.9, -17.4], s: [5, 0.3, 4], r: [0, 0, 0.38], m: "wood" },

    // stepping stones floating over a dip: a jump course
    { p: [3.5, 2.6, -23.5], s: [2, 0.4, 2], m: "stone" },
    { p: [6.2, 3.4, -26.5], s: [1.8, 0.4, 1.8], m: "stone" },
    { p: [3.4, 4.2, -29.5], s: [1.8, 0.4, 1.8], m: "stone" },
    { p: [0, 4.6, -32.5], s: [2.4, 0.4, 2.4], m: "stone" },

    // the summit plateau with a low wall
    { p: [0, 2.2, -39], s: [14, 4.4, 10], m: "rock" },
    { p: [-6.6, 4.8, -42.5], s: [0.6, 0.8, 3], m: "stone" },
    { p: [-6.6, 4.8, -35.5], s: [0.6, 0.8, 3], m: "stone" },
    { p: [6.6, 4.8, -39], s: [0.6, 0.8, 10], m: "stone" },
    { p: [0, 4.8, -43.7], s: [14, 0.8, 0.6], m: "stone" },
    // a long ramp up the back of the plateau, so nobody gets stuck below
    { p: [-11.4, 2.1, -39], s: [10.4, 0.4, 4], r: [0, 0, 0.42], m: "wood" },

    // a stone arch on the meadow
    { p: [-6.2, 1.6, -3], s: [0.8, 3.2, 0.8], m: "stone" },
    { p: [-3.2, 1.6, -3], s: [0.8, 3.2, 0.8], m: "stone" },
    { p: [-4.7, 3.5, -3], s: [3.8, 0.6, 1], m: "stone" },
  ],
  decor: [
    { k: "loch", p: [14, -6], s: [12, 9] },
    { k: "tree", p: [-12, 6], h: 5.5 },
    { k: "tree", p: [-15, -2], h: 6.5 },
    { k: "tree", p: [12, 9], h: 5 },
    { k: "tree", p: [17, 4], h: 6 },
    { k: "tree", p: [-13, -26], h: 6 },
    { k: "tree", p: [11, -18], h: 5.5 },
    { k: "heather", p: [-5, 8], r: 1.4 },
    { k: "heather", p: [4.5, 9.5], r: 1.1 },
    { k: "heather", p: [9, -8], r: 1.6 },
    { k: "heather", p: [-9.5, -9], r: 1.3 },
    { k: "heather", p: [3.2, -5], r: 1 },
    { k: "heather", p: [-11, -12], r: 0.9 },
    // the distant Highlands
    { k: "hill", p: [-60, -80], r: 40, h: 26 },
    { k: "hill", p: [10, -95], r: 50, h: 34 },
    { k: "hill", p: [70, -70], r: 38, h: 22 },
    { k: "hill", p: [-85, 10], r: 36, h: 18 },
    { k: "hill", p: [85, 20], r: 40, h: 20 },
  ],
};

/** Trees get a thin trunk collider; the rest of the decor is walk-through. */
export function decorColliders(level: Level): Block[] {
  return level.decor
    .filter((d): d is Extract<Decor, { k: "tree" }> => d.k === "tree")
    .map((t) => ({ p: [t.p[0], t.h * 0.25, t.p[1]], s: [0.5, t.h * 0.5, 0.5], m: "wood" }));
}
