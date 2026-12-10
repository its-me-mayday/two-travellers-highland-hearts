// What the game remembers between sessions, in this browser.

const KEY = "two-travellers:save:v1";

export interface Save {
  /** best caber toss per hero, metres */
  caber: [number, number];
  /** titles of every postcard ever found */
  postcards: string[];
  chapter1: { done: boolean; bestTime: number | null };
}

const EMPTY: Save = { caber: [0, 0], postcards: [], chapter1: { done: false, bestTime: null } };

export function loadSave(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(EMPTY);
    const s = JSON.parse(raw) as Partial<Save>;
    return {
      caber: [Number(s.caber?.[0]) || 0, Number(s.caber?.[1]) || 0],
      postcards: Array.isArray(s.postcards) ? s.postcards.filter((p) => typeof p === "string") : [],
      chapter1: { done: !!s.chapter1?.done, bestTime: typeof s.chapter1?.bestTime === "number" ? s.chapter1.bestTime : null },
    };
  } catch {
    return structuredClone(EMPTY);
  }
}

export function writeSave(s: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode or storage full: nothing to do */
  }
}
