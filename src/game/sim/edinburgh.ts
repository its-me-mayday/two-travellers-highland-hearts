// Chapter 1, Edinburgh: the layout as plain data.
//
// Walking direction is -z: Holyrood park at the bottom of the Royal Mile,
// up the street past St Giles, to the Castle Esplanade and the drawbridge.
// Pure data (no three.js), so the physics and the tests can use it too;
// render/city.ts turns it into meshes.

import { seeded } from "./random";
import type { Block, Level } from "./level";

export const STREET = {
  /** half width of the cobbled road, m */
  half: 4,
  /** facades stand at x = ±facade */
  facade: 6,
  /** z where the street starts (park side) and ends (esplanade side) */
  start: 2,
  end: -92,
} as const;

export const PLAZA = { z0: -50, z1: -64, x: -15 } as const;
export const ESPLANADE = { z0: -92, z1: -112, half: 14 } as const;
export const MOAT = { z0: -112, z1: -118, bridgeHalf: 2.2 } as const;
export const GATEHOUSE = { z0: -118, z1: -124, half: 6 } as const;
export const PARK = { z0: 26, z1: 2, half: 26 } as const;
/** the gatehouse arch you walk through, and Crown Square behind it (the boss arena) */
export const ARCH = { half: 2.2, z0: -124, z1: -127 } as const;
export const COURTYARD = { z0: -127, z1: -153, half: 13 } as const;

/** The boss fight in Crown Square. */
export const ARENA = {
  bossStart: [0, -140] as [number, number],
  /** frozen standing stones that feed MacGelo's shield; Luca hacks them */
  pylons: [
    [-9, -136],
    [9, -136],
  ] as [number, number][],
  /** the One O'Clock Gun, its hack box, and the lane it fires down */
  cannon: { x: -11.4, z: -147 },
  cannonBox: [-10.6, 0, -143.8] as [number, number, number],
  lane: { z0: -146, z1: -148.2, x0: -9.5, x1: 12.5 },
  /** where you stand when the fight starts, and the entrance trigger */
  enter: -129,
} as const;

/** The caber toss of the Highland Games, in the park. */
export const CABER = { x: 14, z: 4.5, r: 1.3, dir: -Math.PI / 2 } as const;

export interface Building {
  side: -1 | 1;
  z0: number;
  z1: number;
  height: number;
  floors: number;
  stone: string;
  roof: string;
  /** a crow-stepped gable facing the street */
  crow: boolean;
  shop?: { color: string; name: string };
  chimneys: number;
  smoke: boolean;
}

/** Things the chapter logic places and drives. */
export const SPOTS = {
  spawn: [
    [-1.4, 0, 14],
    [1.4, 0, 14],
  ] as [[number, number, number], [number, number, number]],
  ciuffo: [5.5, 0, 9] as [number, number, number],
  gate: { z: -22 },
  /** Luca's first hack: the box that opens the frozen gate */
  gateBox: [5.1, 0, -19] as [number, number, number],
  /** the tourists queueing for a selfie right in front of it */
  /** a half ring around the box, wall to wall: nobody gets through (the gaps are narrower than a traveller) */
  crowd: [0, 1, 2, 3, 4].map((i) => {
    const a = (i / 4) * Math.PI;
    return [5.1 - 1.3 * Math.sin(a), -19 + 1.3 * Math.cos(a)];
  }) as [number, number][],
  swarms: [
    [0, 2.2, -31],
    [-2.5, 2.2, -38],
    [2.5, 2.2, -45],
  ] as [number, number, number][],
  sheep: [
    [-8, -54],
    [-12, -61],
    [-6, -61],
    [-2, -56],
  ] as [number, number][],
  /** the livestock scale on the esplanade: three sheep hold the winch's frost lock open */
  plate: { x: -8, z: -101, r: 2.5, need: 3 },
  winchBox: [8.6, 0, -108] as [number, number, number],
  checkpoints: [
    { z: 99, at: [0, 0, 12] },
    { z: -24, at: [0, 0, -25] },
    { z: -49, at: [0, 0, -50] },
    { z: -90, at: [0, 0, -91] },
  ] as { z: number; at: [number, number, number] }[],
  /** reaching this z ends the chapter */
  finish: -120,
  /** people frozen by the Cailleach; they thaw when the area around them is freed */
  statues: [
    { p: [-5, -8], zone: "gate" },
    { p: [5, -12], zone: "gate" },
    { p: [-5, -33], zone: "midges" },
    { p: [5.2, -41], zone: "midges" },
    { p: [-9, -52], zone: "sheep" },
    { p: [-12.5, -62], zone: "sheep" },
    { p: [5, -78], zone: "castle" },
    { p: [-5, -84], zone: "castle" },
    { p: [-11, -95], zone: "castle" },
  ] as { p: [number, number]; zone: Zone }[],
} as const;

export type Zone = "gate" | "midges" | "sheep" | "castle";

/**
 * Collectibles: postcards hidden around the city, each one about the place
 * where you find it. [x, z], title, text.
 */
export const POSTCARDS: { at: [number, number]; title: string; text: string }[] = [
  {
    at: [-12, 9.5],
    title: "Arthur's Seat",
    text: "La collina dietro il parco è un vulcano spento da circa 350 milioni di anni. Dalla cima si vede tutta Edimburgo e il mare.",
  },
  {
    at: [-4, 24.5],
    title: "Holyroodhouse",
    text: "Il palazzo in fondo al parco è la residenza ufficiale del re in Scozia. Accanto ci sono le rovine di un'abbazia del XII secolo.",
  },
  {
    at: [5.2, -5.6],
    title: "Il Royal Mile",
    text: "Dal palazzo al castello è lungo circa un miglio scozzese: un po' più del miglio inglese, quasi 1,8 km.",
  },
  {
    at: [-5.2, -25.4],
    title: "Il Saltire",
    text: "La croce bianca su fondo blu è una delle bandiere più antiche ancora in uso. La leggenda la fa risalire a una battaglia del IX secolo.",
  },
  {
    at: [-11.5, -50.5],
    title: "Il Cuore di Midlothian",
    text: "Quel cuore nel selciato segna dove sorgeva una vecchia prigione. Gli abitanti ci sputano sopra: dicono porti fortuna.",
  },
  {
    at: [5.3, -59.6],
    title: "Whisky",
    text: "Per chiamarsi Scotch, un whisky deve invecchiare almeno tre anni in botti di rovere, in Scozia.",
  },
  {
    at: [-3, -95],
    title: "La spianata",
    text: "Ogni agosto qui si tiene il Tattoo: cornamuse, tamburi e bande militari da tutto il mondo, davanti al castello.",
  },
  {
    at: [11.4, -97.5],
    title: "Il cannone dell'una",
    text: "Dal castello, ogni giorno tranne la domenica, alle 13 in punto spara un colpo di cannone. Serviva alle navi per regolare gli orologi.",
  },
  {
    at: [4.6, -121.5],
    title: "Castle Rock",
    text: "Il castello sta sopra il camino di un antico vulcano. È uno dei luoghi più assediati della storia britannica.",
  },
];

/** The heart-shaped mosaic in the cobbles of Parliament Square. */
export const HEART_MOSAIC = { x: -10, z: -52 } as const;

/** The road-trip hire car, parked by the palace. */
export const HIRE_CAR = { x: 13, z: 21, yaw: 0.4 } as const;

const STONES = ["#b8a27f", "#a3927a", "#8e8577", "#c4b08a", "#9f9a8e", "#b5ab98", "#7f776c"];
const ROOFS = ["#4a4f58", "#565a63", "#3f444c"];
const SHOPS: { color: string; name: string }[] = [
  { color: "#2f5d46", name: "Tartan & Co" },
  { color: "#7a2430", name: "Talisker" },
  { color: "#243d6b", name: "Viaggi di Nicole" },
  { color: "#5b2f4f", name: "Fudge Kitchen" },
  { color: "#3a3a3a", name: "Haggis Hut" },
  { color: "#6b4a23", name: "Tea Room" },
  { color: "#1f4f5f", name: "Bagpipes" },
  { color: "#7a3f22", name: "Shortbread" },
  { color: "#2d4b2d", name: "Bugfix Café" },
  { color: "#4b2a6b", name: "Ghost Tours" },
];

/** The tenement rows on both sides of the street. */
export function buildings(): Building[] {
  const r = seeded(1592);
  const out: Building[] = [];
  let shop = 0;
  for (const side of [-1, 1] as const) {
    let z: number = STREET.start;
    while (z > STREET.end) {
      // leave room for Parliament Square on the left
      if (side === -1 && z <= PLAZA.z0 && z > PLAZA.z1) {
        z = PLAZA.z1;
        continue;
      }
      let w = 6 + Math.floor(r() * 4);
      if (side === -1 && z > PLAZA.z0 && z - w < PLAZA.z0) w = z - PLAZA.z0;
      const z1 = Math.max(STREET.end, z - w);
      const floors = 4 + Math.floor(r() * 3);
      const b: Building = {
        side,
        z0: z,
        z1,
        floors,
        height: 3.6 + floors * 3,
        stone: STONES[Math.floor(r() * STONES.length)],
        roof: ROOFS[Math.floor(r() * ROOFS.length)],
        crow: r() < 0.3,
        chimneys: 1 + Math.floor(r() * 2),
        smoke: r() < 0.35,
      };
      if (r() < 0.7) b.shop = SHOPS[shop++ % SHOPS.length];
      out.push(b);
      z = z1;
    }
  }
  return out;
}

/** Street lamps along both kerbs, kept clear of the puzzles. */
export function lamps(): [number, number][] {
  const out: [number, number][] = [];
  for (let z = -4; z > STREET.end + 2; z -= 11) {
    for (const side of [-1, 1]) {
      if (side > 0 && Math.abs(z - SPOTS.gateBox[2]) < 4) continue;
      if (Math.abs(z - SPOTS.gate.z) < 2) continue;
      out.push([side * (STREET.half + 0.6), z]);
    }
  }
  return out;
}

/** Street furniture you can't walk through: [x, z, half-width x, half-depth z]. */
export const PROPS: { phoneBox: [number, number]; planters: [number, number][]; barrels: [number, number, number]; trees: [number, number, number][] } = {
  phoneBox: [5.3, -7],
  planters: [
    [-5.3, -15],
    [5.3, -29],
    [-5.3, -47],
    [5.3, -73],
    [-5.3, -80],
    [-13, -52],
  ],
  /** x, first z, count (one every 0.8 m towards -z) */
  barrels: [5.3, -54, 6],
  trees: [
    [-18, 6, 7],
    [-21, 18, 8],
    [16, 18, 7.5],
    [20, 6, 6.5],
    [10, 22, 7],
    [-6, 22, 6],
  ],
};

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, cam = true): Block => ({
  p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
  s: [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)],
  m: "invisible",
  cam,
});
/** a boundary: walls you can't climb, but the camera sees over */
const fence = (x0: number, x1: number, z0: number, z1: number): Block => box(x0, x1, -1, 6, z0, z1, false);

/** Static colliders: ground pieces, building rows, walls, invisible bounds. */
export function edinburghBlocks(): Block[] {
  const B: Block[] = [];
  const F = STREET.facade;
  // ground
  B.push(box(-PARK.half, PARK.half, -1, 0, PARK.z1, PARK.z0)); // park
  B.push(box(-F, F, -1, 0, STREET.end, STREET.start)); // street + pavements
  B.push(box(PLAZA.x, -F, -1, 0, PLAZA.z1, PLAZA.z0)); // Parliament Square
  B.push(box(-ESPLANADE.half, ESPLANADE.half, -1, 0, ESPLANADE.z1, ESPLANADE.z0)); // esplanade
  B.push(box(-GATEHOUSE.half, GATEHOUSE.half, -1, 0, GATEHOUSE.z1, GATEHOUSE.z0)); // in front of the castle gate

  // building rows (one long box per side, so nobody snags on party walls)
  B.push(box(F, F + 10, 0, 22, STREET.end, STREET.start));
  B.push(box(-F - 10, -F, 0, 22, PLAZA.z0, STREET.start));
  B.push(box(-F - 10, -F, 0, 22, STREET.end, PLAZA.z1));
  // St Giles and the back of the square
  B.push(box(PLAZA.x - 14, PLAZA.x, 0, 22, PLAZA.z1 - 4, PLAZA.z0 + 4));

  // park: low walls with invisible height
  B.push(fence(-PARK.half - 1, -PARK.half, PARK.z1, PARK.z0));
  B.push(fence(PARK.half, PARK.half + 1, PARK.z1, PARK.z0));
  B.push(fence(-PARK.half, PARK.half, PARK.z0, PARK.z0 + 1));
  B.push(fence(-PARK.half, -F, PARK.z1 - 1, PARK.z1)); // the park's far edge either side of the street
  B.push(fence(F, PARK.half, PARK.z1 - 1, PARK.z1));

  // the gate piers where the park meets the street
  for (const side of [-1, 1]) B.push(box(side * (F - 0.2) - 0.5, side * (F - 0.2) + 0.5, 0, 3.8, PARK.z1 - 0.8, PARK.z1 + 0.2));

  // esplanade: parapets either side (and the cliffs beyond)
  B.push(fence(-ESPLANADE.half - 1, -ESPLANADE.half, ESPLANADE.z1, ESPLANADE.z0));
  B.push(fence(ESPLANADE.half, ESPLANADE.half + 1, ESPLANADE.z1, ESPLANADE.z0));
  // the end walls of the esplanade beside the street mouth
  B.push(box(-ESPLANADE.half, -F, -1, 22, ESPLANADE.z0, ESPLANADE.z0 + 1));
  B.push(box(F, ESPLANADE.half, -1, 22, ESPLANADE.z0, ESPLANADE.z0 + 1));
  // castle front wall, with the gate passage open in the middle
  B.push(box(-ESPLANADE.half, -GATEHOUSE.half, -12, 18, GATEHOUSE.z1, MOAT.z0));
  B.push(box(GATEHOUSE.half, ESPLANADE.half, -12, 18, GATEHOUSE.z1, MOAT.z0));
  // the gatehouse, with its arch; the portcullis is a moving part (chapter logic)
  B.push(box(-COURTYARD.half, -ARCH.half, 0, 18, ARCH.z1, ARCH.z0));
  B.push(box(ARCH.half, COURTYARD.half, 0, 18, ARCH.z1, ARCH.z0));
  B.push(box(-ARCH.half, ARCH.half, -1, 0, ARCH.z1, ARCH.z0)); // floor of the arch
  // Crown Square: the floor and the castle buildings all round
  B.push(box(-COURTYARD.half, COURTYARD.half, -1, 0, COURTYARD.z1, COURTYARD.z0));
  B.push(box(-COURTYARD.half - 11, -COURTYARD.half, 0, 22, COURTYARD.z1 - 2, ARCH.z0));
  B.push(box(COURTYARD.half, COURTYARD.half + 11, 0, 22, COURTYARD.z1 - 2, ARCH.z0));
  B.push(box(-COURTYARD.half - 11, COURTYARD.half + 11, 0, 22, COURTYARD.z1 - 10, COURTYARD.z1));
  for (const [x, z] of ARENA.pylons) B.push(box(x - 0.7, x + 0.7, 0, 3.4, z - 0.5, z + 0.5));
  B.push(box(ARENA.cannon.x - 1.4, ARENA.cannon.x + 1.6, 0, 1.2, ARENA.cannon.z - 0.8, ARENA.cannon.z + 0.8));
  // the caber field's rack of logs
  B.push(box(CABER.x + 2.2, CABER.x + 3.0, 0, 1.2, CABER.z - 1.5, CABER.z + 1.5));
  // street furniture
  for (const [x, z] of lamps()) B.push(box(x - 0.15, x + 0.15, 0, 4, z - 0.15, z + 0.15, false)); // thin: the camera may pass
  const [px, pz] = PROPS.phoneBox;
  B.push(box(px - 0.5, px + 0.5, 0, 2.7, pz - 0.5, pz + 0.5));
  for (const [x, z] of PROPS.planters) B.push(box(x - 0.4, x + 0.4, 0, 0.8, z - 0.7, z + 0.7));
  const [bx, bz, bn] = PROPS.barrels;
  B.push(box(bx - 0.35, bx + 0.35, 0, 0.9, bz - (bn - 0.5) * 0.8, bz + 0.4));
  for (const [x, z] of PROPS.trees) B.push(box(x - 0.3, x + 0.3, 0, 4, z - 0.3, z + 0.3));
  // the statue on the esplanade
  B.push(box(-11.7, -9.3, 0, 2, ESPLANADE.z1 + 1.8, ESPLANADE.z1 + 4.2));
  // the hire car
  B.push({ p: [HIRE_CAR.x, 0.75, HIRE_CAR.z], s: [3.9, 1.5, 1.8], r: [0, HIRE_CAR.yaw, 0], m: "invisible" });
  // the post box
  B.push(box(-5.6, -5.2, 0, 1.4, -27.2, -26.8));

  // moat edge: keep people from walking along it sideways under the bridge
  B.push(box(-GATEHOUSE.half - 1, -GATEHOUSE.half, -12, 18, MOAT.z1, MOAT.z0));
  B.push(box(GATEHOUSE.half, GATEHOUSE.half + 1, -12, 18, MOAT.z1, MOAT.z0));
  return B;
}

export const EDINBURGH: Level = {
  name: "Edimburgo · Royal Mile",
  spawn: SPOTS.spawn,
  spawnYaw: Math.PI / 2,
  killY: -8,
  blocks: edinburghBlocks(),
  decor: [],
};

/** Which stage of the chapter we're in; drives objectives and dialogue. */
export type Stage = "intro" | "gate" | "midges" | "sheep" | "scale" | "bridge" | "done" | "boss" | "end";

export const OBJECTIVES: Record<Stage, string> = {
  intro: "Risalite il Royal Mile fino al castello",
  gate: "Superate il cancello congelato",
  midges: "Liberatevi dei moscerini",
  sheep: "Aiutate le pecore congelate",
  scale: "Abbassate il ponte levatoio",
  bridge: "Abbassate il ponte levatoio",
  done: "Entrate nel castello",
  boss: "Sconfiggete MacGelo",
  end: "Edimburgo è libera",
};
