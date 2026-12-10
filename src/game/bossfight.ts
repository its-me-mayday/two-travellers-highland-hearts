// The boss of chapter 1: MacGelo, the Cailleach's ice piper, in Crown Square.
//
// Phase 1, the shield: two frozen standing stones feed an ice bubble. Luca
//   hacks them while MacGelo throws ice shards at him; Nicole's umbrella (or
//   Luca's flash) smashes shards. With both stones down he's dazed: hit him.
// Phase 2, the parade: a piper can't resist a parade. Nicole's guide flag
//   makes him march after her; she leads him into the One O'Clock Gun's lane,
//   Luca hacks the gun, BOOM.
// Phase 3, the armour: thick ice nothing gets through. Only the couple move
//   (bond meter full, Ability together, side by side) melts it. Then: hit him.
// All along: rings of frost spread from him on the ground. Jump them.

import * as THREE from "three";
import type RAPIER from "@dimforge/rapier3d-compat";
import type { Actor, World } from "./chapter1";
import type { Body } from "./physics";
import type { Speaker } from "./hud";
import type { Shot } from "./cinema";
import type { Bond } from "./sim/bond";
import { ARENA, ARCH, COURTYARD } from "./sim/edinburgh";
import { buildBeam, buildFrostRing, buildMacGelo, buildPortcullis, buildPylon, buildShard, type BossMood, type BossView, type PortcullisView, type PylonView } from "./render/boss";
import { buildHackBox, type BoxView } from "./render/props";

export const BOSS_NAME = "MacGelo · il cornamusaro della Cailleach";

/** A box the chapter's hack logic drives (same rules as the street ones). */
export interface FightBox {
  view: { root: THREE.Object3D; set(progress: number, done: boolean, locked: boolean, t: number): void };
  pos: THREE.Vector3;
  progress: number;
  done: boolean;
  locked: boolean;
  /** seconds of holding Ability to finish it */
  time?: number;
  /** how fast progress drains when you stop, per second (default 0.6) */
  decay?: number;
  onDone(): void;
}

export interface FightHost {
  w: World;
  bond: Bond;
  /** add boxes for Luca to hack */
  addBox(b: FightBox): void;
  spawnSwarm(at: THREE.Vector3): void;
  say(lines: { who: Speaker; text: string }[]): void;
  onDefeated(): void;
}

type Phase = "waiting" | "intro" | "shield" | "dazed" | "parade" | "armour" | "melted" | "down";

const HP = { dazed: 6, melted: 6 } as const;
const RING_SPEED = 5.5;
const RING_MAX = 17;
const SHARD_SPEED = 10;

interface Ring {
  mesh: THREE.Mesh;
  r: number;
  hit: Set<number>;
}

interface Shard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
}

const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

/** things MacGelo walks round: [x, z, clearance] */
const OBSTACLES: [number, number, number][] = [
  ...ARENA.pylons.map(([x, z]) => [x, z, 1.9] as [number, number, number]),
  [ARENA.cannon.x, ARENA.cannon.z, 2.2],
  [ARENA.cannonBox[0], ARENA.cannonBox[2], 1.6],
];

export class BossFight {
  phase: Phase = "waiting";
  /** 0..1 over the three phases, for the HUD */
  health = 1;

  private boss: BossView;
  private body: Body | null = null;
  private pos = new THREE.Vector3(ARENA.bossStart[0], 0, ARENA.bossStart[1]);
  private facing = Math.PI / 2 + Math.PI; // facing the gate (+z)
  private mood: BossMood = "play";
  private speed = 0;
  private t = 0;
  private phaseT = 0;
  private hp = 0;
  private meltHp = 0;
  private hurtT = 0;
  private shatter = 0;
  private armour = 0;
  private ringT = 2;
  private shardT = 2;
  private rings: Ring[] = [];
  private shards: Shard[] = [];
  private pylons: { view: PylonView; box: FightBox; beam: THREE.Mesh }[] = [];
  private cannonBox: FightBox;
  private portcullis: PortcullisView;
  private portcullisOpen = 0;
  private portcullisTarget = 0;
  private gate: RAPIER.Collider | null;
  private said = new Set<string>();
  private swarmsSpawned = false;
  private wasLured = false;
  /** after the parade he stops to take a bow: the moment to fire */
  private bowT = 0;

  constructor(private h: FightHost) {
    const w = h.w;
    this.boss = buildMacGelo();
    this.boss.root.position.copy(this.pos);
    this.boss.root.rotation.y = this.facing;
    w.scene.add(this.boss.root);

    this.portcullis = buildPortcullis(ARCH.half * 2, 5.8);
    this.portcullis.root.position.set(0, 0, ARCH.z0 - 0.3);
    w.scene.add(this.portcullis.root);
    this.gate = w.physics.addDynamicBlock({ p: [0, 3, ARCH.z0 - 0.3], s: [ARCH.half * 2, 6, 0.3], m: "invisible" });

    // the standing stones: Luca hacks them to drop the shield
    for (const [x, z] of ARENA.pylons) {
      const view = buildPylon();
      view.root.position.set(x, 0, z);
      w.scene.add(view.root);
      const beam = buildBeam();
      w.scene.add(beam);
      const box: FightBox = {
        view: { root: view.root, set: (_p, done, _l, t) => view.set(!done, t) },
        pos: new THREE.Vector3(x, 0, z + 0.9), // hacked from the gate side of the stone
        progress: 0,
        done: false,
        locked: true, // only once the fight starts
        time: 2,
        decay: 0.15, // jump a ring and come back: the work isn't lost
        onDone: () => this.pylonDown(),
      };
      h.addBox(box);
      this.pylons.push({ view, box, beam });
    }
    // the One O'Clock Gun's control box
    const cv: BoxView = buildHackBox();
    cv.root.position.set(...ARENA.cannonBox);
    cv.root.rotation.y = Math.PI / 2;
    w.scene.add(cv.root);
    w.physics.addDynamicBlock({ p: [ARENA.cannonBox[0], 0.65, ARENA.cannonBox[2]], s: [0.9, 1.3, 0.6], m: "invisible" });
    this.cannonBox = { view: cv, pos: new THREE.Vector3(...ARENA.cannonBox), progress: 0, done: false, locked: true, time: 1.3, onDone: () => this.fire() };
    h.addBox(this.cannonBox);
  }

  get active(): boolean {
    return this.phase !== "waiting" && this.phase !== "down";
  }

  /** for the HUD: name and health once the fight is on */
  get bar(): { name: string; v: number } | null {
    return this.phase === "waiting" || this.phase === "intro" || this.phase === "down" ? null : { name: BOSS_NAME, v: this.health };
  }

  /** The portcullis rises once the drawbridge is down. */
  openGate() {
    this.portcullisTarget = 1;
    if (this.gate) this.h.w.physics.removeCollider(this.gate);
    this.gate = null;
  }

  private closeGate() {
    this.portcullisTarget = 0;
    this.gate ??= this.h.w.physics.addDynamicBlock({ p: [0, 3, ARCH.z0 - 0.3], s: [ARCH.half * 2, 6, 0.3], m: "invisible" });
  }

  private line(key: string, lines: { who: Speaker; text: string }[]) {
    if (this.said.has(key)) return;
    this.said.add(key);
    this.h.say(lines);
  }

  // ------------------------------------------------------------ phases

  private start() {
    this.phase = "intro";
    this.closeGate();
    this.body = this.h.w.physics.addTraveller([this.pos.x, 0, this.pos.z], { half: 1.2, radius: 1.1 });
    const w = this.h.w;
    w.setCheckpoint(new THREE.Vector3(0, 0, COURTYARD.z0 - 3));
    const P = this.pos;
    const shots: Shot[] = [
      {
        from: [[0, 3, -129], [0, 3, -140]],
        to: [[0, 2.2, -133], [0, 4.5, -140]],
        dur: 5,
        say: { who: "Cailleach", text: "Credevate di cavarvela così? MacGelo, suona per loro qualcosa di… gelido." },
      },
      {
        from: [[4, 2, P.z + 6], [P.x, 4.5, P.z]],
        to: [[2.2, 5.5, P.z + 4.5], [P.x, 5.2, P.z]],
        dur: 5,
        say: { who: "MacGelo", text: "Nessun cuore caldo passa da Crown Square. Ballate al ritmo del ghiaccio!" },
        card: { kicker: "Boss", title: "MacGelo", sub: "il cornamusaro della Cailleach" },
      },
      {
        from: [[-8, 4, -128], [0, 1.5, -140]],
        to: [[8, 4, -128], [0, 1.5, -140]],
        dur: 3.5,
        say: { who: "Nicole", text: "Uno scudo di ghiaccio… alimentato da quelle pietre." },
      },
    ];
    w.cinematic(shots, () => {
      this.phase = "shield";
      this.phaseT = 0;
      for (const p of this.pylons) p.box.locked = false;
    });
  }

  private pylonDown() {
    const w = this.h.w;
    w.fx.ice(this.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 20);
    this.h.bond.add(10);
    if (this.pylons.every((p) => p.box.done)) {
      // the shield bursts: he's dazed
      w.fx.ice(this.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 90);
      this.phase = "dazed";
      this.phaseT = 0;
      if (this.hp <= 0) this.hp = HP.dazed; // damage done in an earlier daze stays done
      this.shards.forEach((s) => s.mesh.removeFromParent());
      this.shards = [];
      this.line("shieldDown", [{ who: "Luca", text: "Scudo giù! Adesso, tutti addosso!" }]);
    }
  }

  private fire() {
    const w = this.h.w;
    const c = ARENA.cannon;
    const muzzle = new THREE.Vector3(c.x + 2.3, 0.95, c.z);
    w.fx.flash(muzzle, w.scene);
    for (let i = 0; i < 4; i++) w.fx.dust(muzzle.clone().add(new THREE.Vector3(i * 0.6, 0, 0)), 8);
    for (const a of w.actors) w.buzz(a.hero, 160);
    const L = ARENA.lane;
    const inLane = (p: THREE.Vector3) => p.z < L.z0 + 0.8 && p.z > L.z1 - 0.8 && p.x > L.x0 - 1;
    // anyone standing in the lane gets blown over too
    for (const a of w.actors) if (inLane(a.feet)) w.hurt(a, muzzle);
    if (this.phase === "parade" && inLane(this.pos)) {
      w.fx.sparkle(this.pos.clone().add(new THREE.Vector3(0, 3, 0)), "#ffe28a", 40);
      w.fx.ice(this.pos.clone().add(new THREE.Vector3(0, 2, 0)), 60);
      this.health = 1 / 3;
      w.hud.hitBoss();
      this.h.bond.add(25);
      this.phase = "armour";
      this.phaseT = 0;
      this.armour = 1;
      this.mood = "rage";
      w.cinematic(
        [
          {
            from: [[c.x - 1, 2.5, c.z + 4], [this.pos.x, 2, this.pos.z]],
            to: [[c.x + 2, 2.8, c.z + 5], [this.pos.x, 2.5, this.pos.z]],
            dur: 3.4,
            say: { who: "MacGelo", text: "L'una in punto?! Nessuno spara cannonate durante il mio assolo!" },
          },
          {
            from: [[this.pos.x + 5, 3, this.pos.z + 5], [this.pos.x, 3, this.pos.z]],
            to: [[this.pos.x + 3, 4, this.pos.z + 6], [this.pos.x, 3.5, this.pos.z]],
            dur: 3.2,
            say: { who: "MacGelo", text: "Ora basta. Ghiaccio. Su. Tutto." },
          },
        ],
        () => this.h.say([{ who: "Nicole", text: "È coperto di ghiaccio spesso… i nostri colpi non passano." }]),
      );
    } else {
      this.line("miss", [{ who: "Luca", text: "Mancato! Deve stare proprio sulla linea rossa." }]);
      setTimeout(() => {
        this.cannonBox.done = false;
        this.cannonBox.progress = 0;
      }, 2500);
    }
  }

  /** The couple move went off near the boss. */
  combo(at: THREE.Vector3) {
    if (this.phase !== "armour" || flat(at, this.pos) > 10) return;
    const w = this.h.w;
    this.armour = 0;
    this.phase = "melted";
    this.phaseT = 0;
    if (this.meltHp <= 0) this.meltHp = HP.melted;
    this.hp = this.meltHp;
    w.fx.ice(this.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 100);
    this.line("melted", [{ who: "MacGelo", text: "Che… cos'è questo calore? Smettetela di volervi bene!" }]);
  }

  /** An attack landed in front of a traveller; returns true if it hit something here. */
  onAttack(a: Actor, inFront: (p: THREE.Vector3) => boolean): boolean {
    let hit = false;
    // smash shards out of the air
    for (const s of this.shards) {
      if (inFront(s.mesh.position) || flat(s.mesh.position, a.feet) < 1.6) {
        s.age = 99;
        this.h.w.fx.ice(s.mesh.position.clone(), 8);
        hit = true;
      }
    }
    if (!this.active || this.phase === "intro") return hit;
    const body = this.pos.clone().add(new THREE.Vector3(0, 0, 0));
    const reach = flat(a.feet, body) < 3.2 || inFront(body);
    if (!reach) return hit;
    const w = this.h.w;
    if (this.phase === "dazed" || this.phase === "melted") {
      this.hp--;
      this.hurtT = 0.25;
      this.h.bond.hit(a.hero);
      w.hud.hitBoss();
      w.fx.sparkle(this.pos.clone().add(new THREE.Vector3(0, 3, 0)), "#ffffff", 10);
      const per = this.phase === "dazed" ? [1, 2 / 3] : [1 / 3, 0];
      this.health = per[1] + ((per[0] - per[1]) * this.hp) / HP[this.phase];
      if (this.phase === "melted") this.meltHp = this.hp;
      if (this.hp <= 0) this.phase === "dazed" ? this.toParade() : this.defeat();
      return true;
    }
    if (this.phase === "armour") {
      // clink: the armour holds, but fighting together still builds the bond
      this.h.bond.hit(a.hero);
      w.fx.sparkle(this.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), "#bfe6ff", 6);
      return true;
    }
    return hit;
  }

  private toParade() {
    this.phase = "parade";
    this.phaseT = 0;
    this.health = 2 / 3;
    this.mood = "play";
    this.cannonBox.locked = false;
    this.h.w.cinematic([
      {
        from: [[this.pos.x + 4, 2.5, this.pos.z + 5], [this.pos.x, 3.5, this.pos.z]],
        to: [[this.pos.x + 2, 3.5, this.pos.z + 6], [this.pos.x, 4, this.pos.z]],
        dur: 3.5,
        say: { who: "MacGelo", text: "Basta così! Un vero cornamusaro vive per la parata!" },
      },
    ]);
    if (!this.swarmsSpawned) {
      this.swarmsSpawned = true;
      this.h.spawnSwarm(new THREE.Vector3(-6, 2.2, -133));
      this.h.spawnSwarm(new THREE.Vector3(6, 2.2, -147));
    }
  }

  private defeat() {
    this.phase = "down";
    this.health = 0;
    this.mood = "shatter";
    this.rings.forEach((r) => r.mesh.removeFromParent());
    this.rings = [];
    this.shards.forEach((s) => s.mesh.removeFromParent());
    this.shards = [];
    this.portcullisTarget = 1;
    if (this.gate) this.h.w.physics.removeCollider(this.gate);
    this.gate = null;
    this.h.onDefeated();
  }

  /** the finale animates his shattering through this */
  setShatter(k: number) {
    this.shatter = k;
    if (k > 0.5) this.boss.root.visible = false;
  }

  get position(): THREE.Vector3 {
    return this.pos.clone();
  }

  // ------------------------------------------------------------ per frame

  update(dt: number) {
    const w = this.h.w;
    this.t += dt;
    this.phaseT += dt;
    this.hurtT = Math.max(0, this.hurtT - dt);

    // portcullis
    this.portcullisOpen += Math.sign(this.portcullisTarget - this.portcullisOpen) * Math.min(Math.abs(this.portcullisTarget - this.portcullisOpen), dt * (this.portcullisTarget > 0 ? 0.6 : 2.5));
    this.portcullis.setOpen(this.portcullisOpen);

    const [a0, a1] = w.actors;
    if (this.phase === "waiting") {
      if (this.portcullisTarget > 0 && a0.feet.z < ARENA.enter && a1.feet.z < ARENA.enter) this.start();
    }

    // MacGelo moves (fixed-ish step is fine here, he's slow)
    const fighting = this.phase === "shield" || this.phase === "parade" || this.phase === "armour" || this.phase === "dazed" || this.phase === "melted";
    let target: THREE.Vector3 | null = null;
    let speed = 0;
    this.bowT = Math.max(0, this.bowT - dt);
    if (this.phase === "parade") {
      const nicole = a1;
      // holding the flag up is what counts: a knock from a midge doesn't break the spell
      const lured = nicole.input.ability && nicole.pose !== "caber" && flat(nicole.feet, this.pos) < 16;
      if (this.wasLured && !lured) this.bowT = 3.5;
      this.wasLured = lured;
      if (this.bowT > 0 && !lured) {
        // a proud bow to an imaginary crowd (and no attacks meanwhile)
        speed = 0;
        this.mood = "march";
      } else if (lured) {
        // he marches behind the guide, piping happily
        const back = new THREE.Vector3(Math.cos(nicole.motion.facing), 0, -Math.sin(nicole.motion.facing)).multiplyScalar(-3);
        target = nicole.feet.clone().add(back);
        speed = 2.6;
        this.mood = "march";
        this.line("lured", [{ who: "MacGelo", text: "Una bandierina?! Una parata! Non resisto, non resisto!" }]);
      } else {
        const near = this.nearest();
        target = near ? near.feet.clone() : null;
        speed = 1.2;
        this.mood = "play";
      }
    } else if (this.phase === "armour") {
      const near = this.nearest();
      target = near ? near.feet.clone() : null;
      speed = 1.6;
      this.mood = "rage";
    } else if (this.phase === "dazed" || this.phase === "melted") {
      this.mood = "stun";
    } else if (this.phase === "shield") this.mood = "play";

    if (target) {
      const d = target.clone().sub(this.pos).setY(0);
      const len = d.length();
      if (len > 2.2) {
        d.multiplyScalar(Math.min(speed, len) / len);
        this.speed = speed;
        this.facing = Math.atan2(-d.z, d.x);
        // He's big and the square is flat: move him directly, steering round the
        // stones and the cannon, and let his capsule shove the travellers.
        this.pos.x += d.x * dt;
        this.pos.z += d.z * dt;
        for (const [ox, oz, r] of OBSTACLES) {
          const dx = this.pos.x - ox;
          const dz = this.pos.z - oz;
          const dd = Math.hypot(dx, dz);
          if (dd < r && dd > 1e-3) {
            this.pos.x = ox + (dx / dd) * r;
            this.pos.z = oz + (dz / dd) * r;
          }
        }
      } else this.speed = 0;
    } else this.speed = 0;
    // clamp to the square
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -COURTYARD.half + 2, COURTYARD.half - 2);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, COURTYARD.z1 + 2, COURTYARD.z0 - 3);
    if (this.phase === "dazed" || this.phase === "melted" || this.phase === "shield") {
      const near = this.nearest();
      if (near) this.facing += Math.atan2(Math.sin(Math.atan2(-(near.feet.z - this.pos.z), near.feet.x - this.pos.x) - this.facing), Math.cos(Math.atan2(-(near.feet.z - this.pos.z), near.feet.x - this.pos.x) - this.facing)) * Math.min(1, dt * 2);
    }

    // daze / melt wear off
    if (this.phase === "dazed" && this.phaseT > 9) {
      this.phase = "shield";
      this.phaseT = 0;
      for (const p of this.pylons) {
        p.box.done = false;
        p.box.progress = 0;
      }
      w.fx.ice(this.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 40);
      this.line("reshield", [{ who: "MacGelo", text: "Ah-ah! Le pietre si ricongelano, piccioncini!" }]);
    }
    if (this.phase === "melted" && this.phaseT > 10) {
      this.phase = "armour";
      this.phaseT = 0;
      this.armour = 1;
      this.line("rearmour", [{ who: "MacGelo", text: "Il ghiaccio torna sempre!" }]);
    }

    // attacks
    if (fighting && this.phase !== "dazed" && this.phase !== "melted" && !w.inCinema()) {
      const lured = this.mood === "march";
      this.ringT -= dt;
      if (this.ringT <= 0 && !lured) {
        this.ringT = this.phase === "armour" ? 2.8 : this.phase === "parade" ? 3.6 : 4.4;
        const mesh = buildFrostRing();
        mesh.position.set(this.pos.x, 0.15, this.pos.z);
        w.scene.add(mesh);
        this.rings.push({ mesh, r: 1.2, hit: new Set() });
        w.fx.ice(this.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 10);
      }
      this.shardT -= dt;
      if (this.shardT <= 0 && !lured && this.phase !== "parade") {
        this.shardT = this.phase === "armour" ? 1.7 : 2.3;
        // in phase 1 he aims at whoever is messing with his stones
        const hacker = a0.pose === "hack" ? a0 : null;
        const tgt = hacker ?? (Math.random() < 0.5 ? a0 : a1);
        const from = this.boss.muzzle(new THREE.Vector3());
        const aim = tgt.feet.clone().add(new THREE.Vector3(0, 1.1, 0));
        const mesh = buildShard();
        mesh.position.copy(from);
        w.scene.add(mesh);
        this.shards.push({ mesh, vel: aim.sub(from).normalize().multiplyScalar(SHARD_SPEED), age: 0 });
      }
    }

    // rings spread; jump to clear them
    for (const r of this.rings) {
      r.r += RING_SPEED * dt;
      r.mesh.scale.set(r.r, r.r, 1);
      (r.mesh.material as THREE.MeshToonMaterial).opacity = Math.max(0, 0.9 * (1 - r.r / RING_MAX));
      for (const a of w.actors) {
        const d = flat(a.feet, r.mesh.position);
        if (!r.hit.has(a.hero) && Math.abs(d - r.r) < 0.45 && a.feet.y < 0.35) {
          r.hit.add(a.hero);
          if (a.invuln <= 0) this.line("ringHit", [{ who: "Nicole", text: "Quegli anelli di gelo… meglio non farseli passare sotto i piedi." }]);
          w.hurt(a, r.mesh.position);
        }
      }
    }
    for (const r of this.rings.filter((r) => r.r > RING_MAX)) r.mesh.removeFromParent();
    this.rings = this.rings.filter((r) => r.r <= RING_MAX);

    // shards fly
    for (const s of this.shards) {
      s.age += dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.vel.clone().normalize());
      for (const a of w.actors) {
        const c = a.feet.clone().add(new THREE.Vector3(0, 1, 0));
        if (s.mesh.position.distanceTo(c) < 0.75) {
          s.age = 99;
          w.hurt(a, s.mesh.position);
        }
      }
    }
    for (const s of this.shards.filter((s) => s.age > 3)) s.mesh.removeFromParent();
    this.shards = this.shards.filter((s) => s.age <= 3);

    // bumping into him hurts (unless he's dazed)
    if (fighting && this.mood !== "stun") for (const a of w.actors) if (flat(a.feet, this.pos) < 1.9) w.hurt(a, this.pos);

    // beams from the stones while the shield holds
    const shieldUp = this.phase === "shield" || this.phase === "intro" || this.phase === "waiting";
    for (const p of this.pylons) {
      const on = shieldUp && !p.box.done;
      p.beam.visible = on;
      if (on) {
        const from = p.view.root.position.clone().add(new THREE.Vector3(0, 2.2, 0));
        const to = this.pos.clone().add(new THREE.Vector3(0, 2.3, 0));
        p.beam.position.copy(from).lerp(to, 0.5);
        p.beam.scale.y = from.distanceTo(to);
        p.beam.lookAt(to);
        p.beam.rotateX(Math.PI / 2);
      }
    }

    if (this.body) this.body.body.setNextKinematicTranslation({ x: this.pos.x, y: this.body.foot, z: this.pos.z });
    this.boss.root.position.copy(this.pos);
    this.boss.root.rotation.y = this.facing;
    this.boss.set({ shield: shieldUp, armor: this.armour, mood: this.mood, speed: this.speed, t: this.t, hurt: this.hurtT, shatter: this.shatter });
  }

  private nearest(): Actor | null {
    let best: Actor | null = null;
    let d = Infinity;
    for (const a of this.h.w.actors) {
      const dd = flat(a.feet, this.pos);
      if (dd < d) {
        d = dd;
        best = a;
      }
    }
    return best;
  }
}
