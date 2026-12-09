// What a traveller looks like. Same chibi system as Love Racing, minus the kart.
// For now each hero has a fixed look; the phone editor comes in a later milestone.

export const HAIR_STYLES = ["short", "quiff", "long", "ponytail", "bun", "curly", "buzz"] as const;
export const GLASSES = ["none", "round", "square", "sun"] as const;
export const BEARDS = ["none", "stubble", "full"] as const;

export type HairStyle = (typeof HAIR_STYLES)[number];
export type Glasses = (typeof GLASSES)[number];
export type Beard = (typeof BEARDS)[number];

export interface Look {
  hair: HairStyle;
  hairColor: string;
  skin: string;
  glasses: Glasses;
  beard: Beard;
  /** jacket colour */
  suit: string;
  /** trousers colour */
  legs: string;
  /** backpack colour */
  pack: string;
  /** unused here, kept for the shared chibi builder */
  wings?: boolean;
}

export const HERO_LOOKS: readonly [Look, Look] = [
  // Luca: blue rain jacket, dark backpack
  { hair: "short", hairColor: "#4a2f24", skin: "#f6c9a4", glasses: "none", beard: "stubble", suit: "#3f8cff", legs: "#2a2638", pack: "#43664a" },
  // Nicole: raspberry jacket, tartan-red backpack
  { hair: "long", hairColor: "#7a4b2a", skin: "#f6c9a4", glasses: "none", beard: "none", suit: "#e0567f", legs: "#3a3550", pack: "#b8462e" },
];
