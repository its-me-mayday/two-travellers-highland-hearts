// The bond meter: it fills when Luca and Nicole fight together (hits close in
// time, staying near each other, helping out), and when it's full they can
// unleash the couple move by pressing Ability at the same moment, side by side.

export const BOND = {
  max: 100,
  /** two hits within this window count as a team hit */
  syncWindow: 0.9,
  hit: 4,
  syncHit: 14,
  /** per second while within `nearDist` of each other in a fight */
  near: 1.2,
  nearDist: 5,
  /** both must press within this window, this close, with the meter full */
  comboWindow: 0.45,
  comboDist: 3.6,
} as const;

export class Bond {
  value = 0;
  private time = 0;
  private lastHit: [number, number] = [-99, -99];
  private lastPress: [number, number] = [-99, -99];

  get full(): boolean {
    return this.value >= BOND.max;
  }

  add(n: number) {
    this.value = Math.min(BOND.max, this.value + n);
  }

  /** a hero landed a hit on an enemy */
  hit(hero: 0 | 1) {
    this.lastHit[hero] = this.time;
    const other = this.lastHit[1 - hero];
    this.add(this.time - other <= BOND.syncWindow ? BOND.syncHit : BOND.hit);
  }

  /** inFight: enemies around, so standing together counts */
  update(dt: number, distance: number, inFight: boolean) {
    this.time += dt;
    if (inFight && distance < BOND.nearDist) this.add(BOND.near * dt);
  }

  /**
   * A hero pressed Ability. Returns true when the couple move fires:
   * meter full, both pressed within the window, close to each other.
   */
  press(hero: 0 | 1, distance: number): boolean {
    this.lastPress[hero] = this.time;
    const together = Math.abs(this.lastPress[0] - this.lastPress[1]) <= BOND.comboWindow;
    if (this.full && together && distance <= BOND.comboDist) {
      this.value = 0;
      this.lastPress = [-99, -99];
      return true;
    }
    return false;
  }
}
